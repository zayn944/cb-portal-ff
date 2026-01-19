
import { RawRow, DisputeRecord, OpayoRow, PenairRow } from '../types';

// Access the global XLSX variable loaded via script tag
declare const XLSX: any;

/**
 * SMART PARSER: Optimized for large-scale data ingestion.
 * Uses ArrayBuffer and dense-mode parsing to minimize memory footprint.
 */
export const parseFile = async (file: File): Promise<RawRow[]> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        if (typeof XLSX === 'undefined') {
          reject(new Error("Excel Engine (XLSX) failed to load. Check your internet connection."));
          return;
        }
        
        // Use readAsArrayBuffer with dense:true for better performance with 10k+ rows
        const workbook = XLSX.read(data, { 
          type: 'array', 
          cellDates: true,
          dense: true, // Use dense mode for large sheets to save memory
          cellText: false,
          cellNF: false
        });
        
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        
        // 1. Convert to a 2D array first to find the header row
        // Range: 20 limits search but stays efficient
        const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
        
        // 2. Find the "Real" header row by searching for keywords
        const keywords = ['reference', 'case', 'amount', 'merchant', 'date', 'last 4', 'inet', 'folder', 'last 4 digits', 'txn', 'trans', 'received'];
        let headerRowIndex = 0;
        
        // Check first 100 rows for header fingerprint
        for (let i = 0; i < Math.min(rows.length, 100); i++) {
          const rowValues = rows[i].map(v => String(v).toLowerCase());
          const matchCount = rowValues.filter(val => 
            keywords.some(k => val.includes(k))
          ).length;
          
          if (matchCount >= 2) {
            headerRowIndex = i;
            break;
          }
        }

        // 3. Re-parse starting from the detected header row with optimized flags
        const jsonData = XLSX.utils.sheet_to_json(sheet, { 
          range: headerRowIndex,
          raw: false,
          defval: "",
          blankrows: false // Ignore blank rows for large datasets
        });
        
        // Cleanup reference for GC
        (workbook as any) = null;
        
        resolve(jsonData as RawRow[]);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = (err) => reject(new Error("File read failure. The file may be locked or corrupted."));
    reader.readAsArrayBuffer(file);
  });
};

// Helper to find a key in an object case-insensitively and loosely
const findKey = (row: RawRow, possibleKeys: string[]): string | undefined => {
  if (!row) return undefined;
  const keys = Object.keys(row);
  const normalizedKeys = keys.map(k => k.trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
  
  for (const target of possibleKeys) {
    const normalizedTarget = target.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    
    const exactIndex = keys.findIndex(k => k.trim().toLowerCase() === target.trim().toLowerCase());
    if (exactIndex !== -1) return keys[exactIndex];

    const index = normalizedKeys.indexOf(normalizedTarget);
    if (index !== -1) return keys[index];
  }
  
  for (const target of possibleKeys) {
    const normalizedTarget = target.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const index = normalizedKeys.findIndex(k => k.includes(normalizedTarget));
     if (index !== -1) return keys[index];
  }
  
  return undefined;
};

const formatExcelDate = (val: any): string => {
    if (!val || val === 'N/A' || val === '') return 'N/A';
    if (val instanceof Date) return val.toLocaleDateString('en-GB');
    
    const str = String(val).trim();
    // Excel numeric date check
    if (/^\d{5}(\.\d+)?$/.test(str)) {
       const num = parseFloat(str);
       if (num > 25000 && num < 60000) {
           const date = new Date(Math.round((num - 25569) * 86400 * 1000));
           return date.toLocaleDateString('en-GB');
       }
    }

    const d = new Date(str);
    if (!isNaN(d.getTime()) && (str.includes('-') || str.includes('/') || str.includes(','))) {
      return d.toLocaleDateString('en-GB');
    }

    return str;
};

export const normalizeData = (rows: RawRow[]): DisputeRecord[] => {
  if (rows.length === 0) return [];

  const sample = rows[0];
  const keys = Object.keys(sample);
  
  // Specific column mapping logic
  const keyAtQ = keys.length > 16 ? keys[16] : undefined;

  const map = {
    cycle: findKey(sample, ['cycle', 'bill cycle', 'billing cycle']),
    merchant: findKey(sample, ['merchant', 'descriptor', 'merchant name', 'outlet']),
    dueDate: findKey(sample, ['due date', 'reply by', 'response date', 'deadline', 'reply deadline']),
    caseReference: findKey(sample, ['case reference', 'case ref', 'caseid', 'reference', 'case no', 'dispute reference']),
    reasonCode: findKey(sample, ['reason code', 'reason', 'code', 'rc']),
    reasonCategory: findKey(sample, ['reason category', 'category', 'description', 'reason description']),
    transactionDate: keyAtQ || findKey(sample, ['transaction date', 'trans date', 'txn date', 'date', 'trans_date', 'transaction_date', 'activity date', 'posted date', 'event date', 'tran date']),
    transactionAmount: findKey(sample, ['transaction amount', 'trans amount', 'txn amount', 'amount', 'original amount']),
    datePost: findKey(sample, ['date post', 'post date', 'posting date', 'processed date']),
    disputeAmount: findKey(sample, ['dispute amount', 'disputed amount', 'claim amount', 'cb amount', 'chargeback amount']),
    cardLast4: findKey(sample, ['card last 4', 'last 4', 'account number', 'card no', 'cardlast4', 'pan last 4'])
  };

  return rows
    .filter(row => {
      const ref = map.caseReference ? String(row[map.caseReference] || '') : '';
      return ref.length > 2 && !ref.toLowerCase().includes('total');
    })
    .map(row => ({
      cycle: map.cycle ? String(row[map.cycle]) : 'N/A',
      merchant: map.merchant ? String(row[map.merchant]) : 'N/A',
      dueDate: map.dueDate ? formatExcelDate(row[map.dueDate]) : 'N/A',
      caseReference: map.caseReference ? String(row[map.caseReference]).trim() : 'N/A',
      reasonCode: map.reasonCode ? String(row[map.reasonCode]) : 'N/A',
      reasonCategory: map.reasonCategory ? String(row[map.reasonCategory]) : 'N/A',
      transactionDate: map.transactionDate ? formatExcelDate(row[map.transactionDate]) : 'N/A',
      transactionAmount: map.transactionAmount ? row[map.transactionAmount] : 0,
      datePost: map.datePost ? formatExcelDate(row[map.datePost]) : 'N/A',
      disputeAmount: map.disputeAmount ? row[map.disputeAmount] : 0,
      cardLast4: map.cardLast4 ? String(row[map.cardLast4]).replace(/[^0-9]/g, '').slice(-4) : 'N/A',
      opayoMatch: 'N/A',
      originalRow: row
    }));
};

export const parseOpayoData = (rows: RawRow[]): OpayoRow[] => {
  if (rows.length === 0) return [];
  const sample = rows[0];
  const keys = Object.keys(sample);
  
  const keyAtD = keys.length > 3 ? keys[3] : undefined;
  const keyAtF = keys.length > 5 ? keys[5] : undefined;
  const keyAtP = keys.length > 15 ? keys[15] : undefined;
  const keyAtQ = keys.length > 16 ? keys[16] : undefined;

  const map = {
    amount: keyAtD || findKey(sample, ['Amount(Inc. Surcharge)', 'Amount', 'Transaction Amount']),
    last4: keyAtF || findKey(sample, ['received', 'last 4 digits', 'last 4', 'card last 4', 'last4']),
    reference: findKey(sample, ['Reference', 'Ref', 'Transaction ID', 'VendorTxCode']),
    bookingAddress: keyAtP || findKey(sample, ['Booking Address', 'Billing Address', 'Address']),
    transAddress: keyAtQ || findKey(sample, ['Transaction Address', 'Delivery Address', 'Shipping Address'])
  };

  return rows.map(row => {
    const amtRaw = row[map.amount!] || '0';
    const amtStr = String(amtRaw).replace(/[^0-9.-]+/g, "");
    const amt = parseFloat(amtStr);
    const last4Raw = row[map.last4!] || '';
    const last4 = String(last4Raw).replace(/[^0-9]/g, "").slice(-4);
    const reference = map.reference ? String(row[map.reference] || '').trim() : '';
    const bookingAddress = map.bookingAddress ? String(row[map.bookingAddress] || '') : '';
    const transAddress = map.transAddress ? String(row[map.transAddress] || '') : '';

    return {
      amount: isNaN(amt) ? 0 : amt,
      last4: last4,
      reference: reference,
      bookingAddress: bookingAddress,
      transAddress: transAddress
    };
  }).filter(r => r.amount !== 0 && r.last4.length === 4);
};

export const parsePenairData = (rows: RawRow[]): PenairRow[] => {
  if (rows.length === 0) return [];
  const sample = rows[0];
  const keys = Object.keys(sample);
  
  const keyAtK = keys.length > 10 ? keys[10] : undefined;
  const keyAtA = keys.length > 0 ? keys[0] : undefined;
  const keyAtD = keys.length > 3 ? keys[3] : undefined;
  const keyAtF = keys.length > 5 ? keys[5] : undefined;
  const keyAtG = keys.length > 6 ? keys[6] : undefined;
  const keyAtH = keys.length > 7 ? keys[7] : undefined;
  const keyAtI = keys.length > 8 ? keys[8] : undefined;
  const keyAtO = keys.length > 14 ? keys[14] : undefined;
  const keyAtQ = keys.length > 16 ? keys[16] : undefined;

  const map = {
    inetRef: keyAtK || findKey(sample, ['Inet Ref', 'InetRef', 'Inet Reference', 'Reference']),
    folderNumber: keyAtA || findKey(sample, ['Folder Number', 'Folder No', 'Folder']),
    travelDate: keyAtH || findKey(sample, ['Travel Date', 'date of travel', 'Travel']),
    origin: keyAtF || findKey(sample, ['Origin', 'Org', 'Departure']),
    destination: keyAtG || findKey(sample, ['Destination', 'Dest', 'Arrival']),
    airlineCode: keyAtQ || findKey(sample, ['Airline Code', 'Airline', 'Carrier']),
    invoiceDate: keyAtO || findKey(sample, ['Invoice date', 'Invoice Date', 'Inv Date']),
    returnDate: keyAtI || findKey(sample, ['Return Date', 'Ret Date', 'Return']),
    emailId: keyAtD || findKey(sample, ['Email ID', 'Email Address', 'Contact Email'])
  };

  return rows.map(row => {
    const rawRef = row[map.inetRef!];
    const inetRef = rawRef !== undefined && rawRef !== null ? String(rawRef).trim() : '';
    return {
      inetRef: inetRef,
      folderNumber: map.folderNumber ? String(row[map.folderNumber] || '') : '',
      travelDate: map.travelDate ? formatExcelDate(row[map.travelDate]) : '',
      origin: map.origin ? String(row[map.origin] || '') : '',
      destination: map.destination ? String(row[map.destination] || '') : '',
      airlineCode: map.airlineCode ? String(row[map.airlineCode] || '') : '',
      invoiceDate: map.invoiceDate ? formatExcelDate(row[map.invoiceDate]) : '',
      returnDate: map.returnDate ? formatExcelDate(row[map.returnDate]) : '',
      emailId: map.emailId ? String(row[map.emailId] || '') : ''
    };
  }).filter(r => r.inetRef.length > 0);
};
