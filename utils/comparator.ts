import { DisputeRecord, OpayoRow, PenairRow } from '../types';

// Helper to normalize IDs (e.g. handles "123", "123.0", 123, " 123 ")
const cleanId = (val: any): string => {
  if (val === null || val === undefined) return '';
  let str = String(val).trim();
  // Remove .0 or .00 at the end (common Excel artifact) e.g. "12345.0" -> "12345"
  str = str.replace(/\.0+$/, ''); 
  // Lowercase for consistency
  return str.toLowerCase();
};

const cleanAmount = (val: any): number => {
  if (typeof val === 'number') return Math.round(val * 100) / 100;
  const cleaned = String(val || '0').replace(/[^0-9.-]+/g, "");
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : Math.round(num * 100) / 100;
};

export const findAnomalies = (baseData: DisputeRecord[], newData: DisputeRecord[]): DisputeRecord[] => {
  // Create a Set of existing Case References for O(1) lookup complexity
  const existingRefs = new Set(baseData.map(r => r.caseReference.trim().toLowerCase()));
  
  const anomalies: DisputeRecord[] = [];

  for (const record of newData) {
    const ref = record.caseReference.trim().toLowerCase();
    
    // Skip if invalid reference or empty or header artifact
    if (!ref || ref === 'n/a' || ref === 'case reference') continue;

    if (!existingRefs.has(ref)) {
      anomalies.push(record);
    }
  }

  return anomalies;
};

export const crossReferenceOpayo = (anomalies: DisputeRecord[], opayoData: OpayoRow[]): DisputeRecord[] => {
  // PERFORMANCE FIX: Create a Lookup Map for Opayo
  // Key: "Amount_Last4"
  const opayoMap = new Map<string, OpayoRow>();
  
  for (const op of opayoData) {
    const key = `${cleanAmount(op.amount).toFixed(2)}_${op.last4}`;
    opayoMap.set(key, op);
  }
  
  return anomalies.map(record => {
    const recAmt = cleanAmount(record.transactionAmount);
    const recLast4 = String(record.cardLast4 || '').trim();
    
    if (recAmt === 0 || recLast4.length < 4 || recLast4 === 'N/A') {
      return { ...record, opayoMatch: 'N/A' };
    }

    const key = `${recAmt.toFixed(2)}_${recLast4}`;
    const matchRecord = opayoMap.get(key);

    if (matchRecord) {
      return {
        ...record,
        opayoMatch: 'MATCH',
        opayoReference: matchRecord.reference,
        bookingAddress: matchRecord.bookingAddress,
        transAddress: matchRecord.transAddress
      };
    }

    return {
      ...record,
      opayoMatch: 'NO_MATCH'
    };
  });
};

export const crossReferencePenair = (anomalies: DisputeRecord[], penairData: PenairRow[]): DisputeRecord[] => {
  // PERFORMANCE FIX: Create a Lookup Map for Penair
  // Key: "CleanedInetRef"
  const penairMap = new Map<string, PenairRow>();
  
  for (const p of penairData) {
    const key = cleanId(p.inetRef);
    if (key) penairMap.set(key, p);
  }

  return anomalies.map(record => {
    if (record.opayoMatch !== 'MATCH' || !record.opayoReference) {
      return { ...record, penairMatch: 'N/A' };
    }

    const opRef = cleanId(record.opayoReference);
    const matchRecord = penairMap.get(opRef);

    if (matchRecord) {
      return {
        ...record,
        penairMatch: 'MATCH',
        folderNumber: matchRecord.folderNumber,
        travelDate: matchRecord.travelDate,
        origin: matchRecord.origin,
        destination: matchRecord.destination,
        airlineCode: matchRecord.airlineCode,
        invoiceDate: matchRecord.invoiceDate,
        returnDate: matchRecord.returnDate,
        emailId: matchRecord.emailId
      };
    }

    return {
      ...record,
      penairMatch: 'NO_MATCH'
    };
  });
};