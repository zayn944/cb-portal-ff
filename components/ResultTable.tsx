
// Adding React to the imports to fix the namespace error
import React, { useState, useMemo, useEffect } from 'react';
import { DisputeRecord } from '../types';
import { 
  Copy, Check, Download, ArrowUpDown, ArrowUp, ArrowDown, 
  ChevronDown, Lock, Activity, Ticket, Clock, Ban, Undo2, 
  Banknote, MessageSquare, ClipboardEdit, ShieldAlert, 
  Eye, CheckCircle, XCircle, ChevronLeft, ChevronRight,
  PlaneTakeoff,
  PlaneLanding,
  Link as LinkIcon,
  MapPin,
  Mail,
  Fingerprint,
  Plane,
  Calendar,
  Sparkles,
  Timer
} from 'lucide-react';

declare const XLSX: any;

interface ResultTableProps {
  data: DisputeRecord[];
  canEditTicketing?: boolean;
  canEditRefunds?: boolean;
  canEditChargeback?: boolean;
  onCaseRefClick?: (record: DisputeRecord) => void;
  onUpdateField?: (record: DisputeRecord, field: keyof DisputeRecord, value: any) => void;
  onPreviewFile?: (file: any) => void;
}

type SortKey = keyof DisputeRecord | 'importDate' | 'sourceReport';
type SortDirection = 'asc' | 'desc';

const ROWS_PER_PAGE = 50;

const TableDropdown = ({ value, options, onChange, icon: Icon, colorStyles, disabled }: any) => (
  <div className={`relative inline-flex items-center rounded-full border px-3 py-1.5 transition-all min-w-[120px] ${colorStyles} ${disabled ? 'opacity-60 cursor-not-allowed border-slate-200 bg-slate-50' : 'hover:ring-2 hover:ring-indigo-100'}`}>
    <Icon size={10} className="mr-2 shrink-0 opacity-70" />
    <select 
      value={value || ""} 
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      className={`appearance-none bg-transparent outline-none text-[9px] font-black uppercase tracking-tight pr-5 z-10 relative w-full ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
    >
      <option value="" disabled className="bg-white text-slate-400">Unset</option>
      {options.map((opt: string) => (
        <option key={opt} value={opt} className="text-slate-900 font-bold bg-white">{opt}</option>
      ))}
    </select>
    <div className="absolute right-2.5 pointer-events-none opacity-60">
      {disabled ? <Lock size={10} className="text-slate-300" /> : <ChevronDown size={10} />}
    </div>
  </div>
);

const TableTextInput = ({ value, onChange, placeholder, disabled, icon: Icon, theme = 'slate' }: any) => {
  const [localVal, setLocalVal] = useState(value || "");

  useEffect(() => {
    setLocalVal(value || "");
  }, [value]);

  const themeClasses = theme === 'indigo' 
    ? 'bg-indigo-50/50 focus-within:ring-indigo-100 border-indigo-100 hover:border-indigo-300' 
    : theme === 'purple'
      ? 'bg-purple-50/50 focus-within:ring-purple-100 border-purple-100 hover:border-purple-300'
      : theme === 'red'
        ? 'bg-red-50/50 focus-within:ring-red-100 border-red-100 hover:border-red-300'
        : 'bg-emerald-50/50 focus-within:ring-emerald-100 border-emerald-100 hover:border-emerald-300';

  return (
    <div className={`relative inline-flex items-center rounded-xl border px-3 py-1.5 transition-all min-w-[150px] ${themeClasses} ${disabled ? 'opacity-60 border-slate-200 bg-slate-50' : 'focus-within:bg-white'}`}>
      {Icon && <Icon size={10} className={`mr-2 shrink-0 ${theme === 'indigo' ? 'text-indigo-400' : theme === 'purple' ? 'text-purple-400' : theme === 'red' ? 'text-red-400' : 'text-emerald-400'}`} />}
      <input 
        type="text"
        value={localVal}
        onChange={(e) => setLocalVal(e.target.value)}
        onBlur={() => { if(localVal !== (value || "")) onChange(localVal); }}
        disabled={disabled}
        placeholder={placeholder}
        className="bg-transparent outline-none text-[9px] font-bold text-slate-700 w-full placeholder:text-slate-300 placeholder:font-black placeholder:uppercase"
      />
    </div>
  );
};

export const ResultTable: React.FC<ResultTableProps> = ({ 
  data, 
  canEditTicketing = false, 
  canEditRefunds = false,
  canEditChargeback = false,
  onCaseRefClick, 
  onUpdateField,
  onPreviewFile
}) => {
  const [copied, setCopied] = useState(false);
  const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection } | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  const isHistoryView = data.length > 0 && 'importDate' in data[0];

  const sortedData = useMemo(() => {
    if (!sortConfig) return data;
    return [...data].sort((a, b) => {
      const aValue = a[sortConfig.key as keyof DisputeRecord];
      const bValue = b[sortConfig.key as keyof DisputeRecord];
      if (sortConfig.key === 'transactionAmount' || sortConfig.key === 'disputeAmount') {
        const aNum = Number(String(aValue).replace(/[^0-9.-]+/g, ""));
        const bNum = Number(String(bValue).replace(/[^0-9.-]+/g, ""));
        return sortConfig.direction === 'asc' ? aNum - bNum : bNum - aNum;
      }
      const strA = String(aValue || '');
      const strB = String(bValue || '');
      if (strA < strB) return sortConfig.direction === 'asc' ? -1 : 1;
      if (strA > strB) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [data, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / ROWS_PER_PAGE));
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * ROWS_PER_PAGE;
    return sortedData.slice(start, start + ROWS_PER_PAGE);
  }, [sortedData, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [data.length, sortConfig]);

  const handleSort = (key: SortKey) => {
    let direction: SortDirection = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const handleCopy = async () => {
    try {
      const coreHeaders = [
        'Cycle', 'Merchant', 'Due Date', 'Case Reference', 'Scam Status', 'Chargeback Remarks', 'Last 4', 
        'Reason Code', 'Reason Category', 'Transaction Date', 'Date Post', 'Transaction Amount', 'Dispute Amount', 
        'Booking Status', 'Schedule Change', 'No Show', 'Cancellation Penalty', 'Ticketing Remarks',
        'Refund Status', 'Refund Remarks', 'Opayo Match', 'Link Ref', 'Booking Address', 'Trans. Address',
        'Folder Number', 'Travel Date', 'Origin', 'Destination', 'Airline Code', 'Invoice date', 'Return Date', 'Email ID'
      ];
      const headers = isHistoryView ? ['Import Date', 'Source File', ...coreHeaders] : coreHeaders;
      const rows = sortedData.map(row => {
        const coreCells = [
          row.cycle, row.merchant, row.dueDate, row.caseReference, row.scam || 'Unset', row.chargebackRemarks || '', row.cardLast4,
          row.reasonCode, row.reasonCategory, row.transactionDate, row.datePost || '',
          row.transactionAmount, row.disputeAmount || '', row.bookingStatus || 'N/A',
          row.scheduleChange || 'N/A', row.noShow || 'N/A', row.cancellationPenalty || 'N/A', row.ticketingRemarks || '',
          row.refundStatus || 'N/A', row.remarks || '',
          row.opayoMatch, row.opayoReference || '', row.bookingAddress || '', row.transAddress || '',
          row.folderNumber || '', row.travelDate || '', row.origin || '', row.destination || '',
          row.airlineCode || '', row.invoiceDate || '', row.returnDate || '', row.emailId || ''
        ];
        return isHistoryView ? [row.importDate, row.sourceReport, ...coreCells].join('\t') : coreCells.join('\t');
      }).join('\n');
      await navigator.clipboard.writeText(`${headers.join('\t')}\n${headers.map(() => '---').join('\t')}\n${rows}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) { console.error('Failed to copy:', err); }
  };

  const handleDownloadExcel = () => {
    if (typeof XLSX === 'undefined') { return; }
    const wsData = sortedData.map(row => {
      const base = {
        'Cycle': row.cycle, 'Merchant': row.merchant, 'Due Date': row.dueDate, 'Case Reference': row.caseReference,
        'Scam Status': row.scam || 'Unset', 'Chargeback Remarks': row.chargebackRemarks || '',
        'Card Last 4': row.cardLast4, 'Reason Code': row.reasonCode, 'Reason Category': row.reasonCategory,
        'Transaction Date': row.transactionDate, 'Date Post': row.datePost || '', 'Transaction Amount': row.transactionAmount,
        'Dispute Amount': row.disputeAmount || '', 'Booking Status': row.bookingStatus || 'N/A',
        'Schedule Change': row.scheduleChange || 'N/A', 'No Show': row.noShow || 'N/A', 'Cancellation Penalty': row.cancellationPenalty || 'N/A',
        'Ticketing Remarks': row.ticketingRemarks || '', 'Refund Status': row.refundStatus || 'N/A', 'Refund Remarks': row.remarks || '',
        'Opayo Status': row.opayoMatch, 'Link Ref': row.opayoReference || '', 'Booking Address': row.bookingAddress || '',
        'Trans. Address': row.transAddress || '', 'Folder Number': row.folderNumber || '', 'Travel Date': row.travelDate || '',
        'Origin': row.origin || '', 'Destination': row.destination || '', 'Airline Code': row.airlineCode || '',
        'Invoice date': row.invoiceDate || '', 'Return Date': row.returnDate || '', 'Email ID': row.emailId || ''
      };
      return isHistoryView ? { 'Import Date': row.importDate, 'Source File': row.sourceReport, ...base } : base;
    });
    const ws = XLSX.utils.json_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Anomalies");
    XLSX.writeFile(wb, `Dispute_Anomalies_${new Date().toISOString().slice(0,10)}.xlsx`);
  };

  const SortIcon = ({ column }: { column: SortKey }) => {
    if (sortConfig?.key !== column) return <ArrowUpDown size={12} className="text-gray-300 opacity-0 group-hover/th:opacity-100 transition-opacity" />;
    return sortConfig.direction === 'asc' ? <ArrowUp size={12} className="text-indigo-600" /> : <ArrowDown size={12} className="text-indigo-600" />;
  };

  const renderHeader = (label: string, key: SortKey, align: 'left' | 'right' = 'left', theme: 'normal' | 'enriched' = 'normal') => (
    <th 
      scope="col" 
      className={`px-6 py-4 text-${align} text-[10px] font-black uppercase tracking-widest cursor-pointer hover:bg-gray-100 transition-colors group/th select-none whitespace-nowrap border-b ${
        theme === 'enriched' ? 'bg-indigo-50/50 text-indigo-700 border-indigo-100' : 'bg-gray-50/95 text-gray-500 border-gray-200'
      }`}
      onClick={() => handleSort(key)}
    >
      <div className={`flex items-center gap-1.5 ${align === 'right' ? 'justify-end' : 'justify-start'}`}>
        {label}
        <SortIcon column={key} />
      </div>
    </th>
  );

  const getStatusStyles = (val?: string) => {
    if (!val || val === 'N/A' || val === 'No' || val === 'No Scam') return 'bg-gray-50 text-gray-400 border-gray-200';
    if (val === 'Yes' || val === 'Fully Used' || val === 'Full Refund' || val === 'Refunded') return 'bg-emerald-50 text-emerald-700 border-emerald-100';
    if (val === 'Partially Used' || val === 'Partial Refund') return 'bg-blue-50 text-blue-700 border-blue-100';
    if (val === 'Open') return 'bg-indigo-50 text-indigo-700 border-indigo-100';
    if (val === 'Suspended' || val === 'Scam') return 'bg-amber-50 text-amber-700 border-amber-100';
    if (val === 'TDNF') return 'bg-red-50 text-red-700 border-red-100';
    return 'bg-slate-50 text-slate-700 border-slate-200';
  };

  const isFutureTravel = (row: DisputeRecord) => {
    const checkDate = (dateStr?: string) => {
      if (!dateStr || dateStr === 'N/A') return false;
      const parts = dateStr.split('/');
      if (parts.length !== 3) return false;
      const now = new Date();
      now.setHours(0,0,0,0);
      try {
        const dateObj = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
        return dateObj > now;
      } catch(e) { return false; }
    };
    return checkDate(row.travelDate) || checkDate(row.returnDate);
  };

  const isSlaBreached = (ts?: number, status?: string) => {
    if (!ts || status) return false;
    const sixDaysMs = 6 * 24 * 60 * 60 * 1000;
    return (Date.now() - ts) > sixDaysMs;
  };

  return (
    <div className={`bg-white ${!isHistoryView ? 'rounded-[2rem] shadow-2xl shadow-slate-200/50 border border-slate-100' : ''} overflow-hidden animate-fade-in flex flex-col`}>
      {!isHistoryView && (
        <div className="p-8 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center space-x-5">
            <div className="bg-indigo-600 p-3 rounded-2xl text-white shadow-lg shadow-indigo-100">
              <Activity size={24} />
            </div>
            <div>
              <h2 className="text-xl font-black text-slate-900 tracking-tight">Active Dispute Delta</h2>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">Found {sortedData.length} records</p>
            </div>
          </div>
          <div className="flex gap-3">
            <button onClick={handleDownloadExcel} className="flex items-center gap-2 px-5 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:border-indigo-200 transition-all shadow-sm"><Download size={14} /> Export XLSX</button>
            <button onClick={handleCopy} className={`flex items-center gap-2 px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-all shadow-lg ${copied ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-900 border-transparent text-white hover:bg-indigo-600'}`}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? 'Copied' : 'Copy All Data'}</button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto max-h-[60vh] custom-scrollbar">
        <table className="min-w-full divide-y divide-slate-100 relative table-fixed">
          <thead className="sticky top-0 z-20">
            {/* Group Header Row */}
            <tr className="bg-white">
              <th colSpan={isHistoryView ? 7 : 5} className="bg-slate-50/50 px-6 py-2 border-b border-slate-100 text-[8px] font-black text-slate-400 uppercase tracking-[0.2em] text-left">Core Ledger Data</th>
              <th colSpan={3} className="bg-purple-50/30 px-6 py-2 border-b border-purple-100 text-[8px] font-black text-purple-600 uppercase tracking-[0.2em] text-left">Analyst Status</th>
              <th colSpan={5} className="bg-indigo-50/30 px-6 py-2 border-b border-indigo-100 text-[8px] font-black text-indigo-600 uppercase tracking-[0.2em] text-left">Resolution & Fulfillment</th>
              <th colSpan={2} className="bg-emerald-50/30 px-6 py-2 border-b border-emerald-100 text-[8px] font-black text-emerald-600 uppercase tracking-[0.2em] text-left">Refund Logs</th>
              <th colSpan={3} className="bg-slate-50/50 px-6 py-2 border-b border-slate-100 text-[8px] font-black text-slate-400 uppercase tracking-[0.2em] text-left">Transaction Meta</th>
              <th colSpan={6} className="bg-blue-50/40 px-6 py-2 border-b border-blue-100 text-[8px] font-black text-blue-600 uppercase tracking-[0.2em] text-left">Cross-Reference Hub (Opayo/Penair)</th>
            </tr>
            <tr>
              {isHistoryView && renderHeader('Import Date', 'importDate')}
              {isHistoryView && renderHeader('Source File', 'sourceReport')}
              {renderHeader('Cycle', 'cycle')}
              {renderHeader('Merchant', 'merchant')}
              {renderHeader('Due Date', 'dueDate')}
              {renderHeader('Trans Date', 'transactionDate')}
              {renderHeader('Case Reference', 'caseReference')}
              
              <th className="px-6 py-4 bg-purple-50/30 text-[10px] font-black text-purple-700 uppercase tracking-widest border-b border-purple-100">Scam Status</th>
              <th className="px-6 py-4 bg-purple-50/30 text-[10px] font-black text-purple-700 uppercase tracking-widest border-b border-purple-100">Chargeback Remarks</th>
              <th className="px-6 py-4 bg-purple-50/30 text-[10px] font-black text-purple-700 uppercase tracking-widest border-b border-purple-100">Evidence</th>
              
              <th className="px-6 py-4 bg-indigo-50/30 text-[10px] font-black text-indigo-700 uppercase tracking-widest border-b border-indigo-100">Booking Status</th>
              <th className="px-6 py-4 bg-indigo-50/30 text-[10px] font-black text-indigo-700 uppercase tracking-widest border-b border-indigo-100">Schedule Change</th>
              <th className="px-6 py-4 bg-indigo-50/30 text-[10px] font-black text-indigo-700 uppercase tracking-widest border-b border-indigo-100">No Show</th>
              <th className="px-6 py-4 bg-indigo-50/30 text-[10px] font-black text-indigo-700 uppercase tracking-widest border-b border-indigo-100">Penalty</th>
              <th className="px-6 py-4 bg-indigo-50/30 text-[10px] font-black text-indigo-700 uppercase tracking-widest border-b border-indigo-100">Ticketing Notes</th>
              
              <th className="px-6 py-4 bg-emerald-50/30 text-[10px] font-black text-emerald-700 uppercase tracking-widest border-b border-emerald-100">Refund Status</th>
              <th className="px-6 py-4 bg-emerald-50/30 text-[10px] font-black text-emerald-700 uppercase tracking-widest border-b border-emerald-100">Refund Notes</th>
              
              {renderHeader('Last 4', 'cardLast4')}
              {renderHeader('Code', 'reasonCode')}
              {renderHeader('Amount', 'transactionAmount', 'right')}
              
              <th className="px-6 py-4 bg-blue-50/30 text-[10px] font-black text-blue-700 uppercase tracking-widest border-b border-blue-100">Opayo Link</th>
              <th className="px-6 py-4 bg-blue-50/30 text-[10px] font-black text-blue-700 uppercase tracking-widest border-b border-blue-100">Booking Address</th>
              <th className="px-6 py-4 bg-blue-50/30 text-[10px] font-black text-blue-700 uppercase tracking-widest border-b border-blue-100">Trans Address</th>
              {renderHeader('Folder', 'folderNumber', 'left', 'enriched')}
              <th className="px-6 py-4 bg-blue-50/30 text-[10px] font-black text-blue-700 uppercase tracking-widest border-b border-blue-100">Flight Path</th>
              <th className="px-6 py-4 bg-blue-50/30 text-[10px] font-black text-blue-700 uppercase tracking-widest border-b border-blue-100">Customer Email</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-50">
            {paginatedData.map((row, idx) => {
              const futureTravel = isFutureTravel(row);
              const decisionMade = !!row.futureTravelStatus;
              const breached = isSlaBreached((row as any)._ts, row.internalSlaStatus);
              
              return (
                <tr key={`${row.caseReference}-${idx}`} className={`hover:bg-slate-50/50 transition-colors group ${futureTravel && !decisionMade ? 'bg-purple-50/40' : ''} ${breached ? 'bg-red-50/60' : ''}`}>
                  {isHistoryView && (
                    <>
                      <td className="px-6 py-4 whitespace-nowrap text-[10px] font-bold text-slate-400">{row.importDate}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-[10px] font-black text-indigo-600 max-w-[150px] truncate">{row.sourceReport}</td>
                    </>
                  )}
                  <td className="px-6 py-4 whitespace-nowrap text-[10px] font-black text-slate-500">{row.cycle}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-xs font-black text-slate-900 truncate max-w-[150px]">{row.merchant}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-xs font-black text-red-500">{row.dueDate}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-xs font-bold text-slate-500">{row.transactionDate}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-black text-indigo-600 font-mono tracking-tight cursor-pointer hover:underline" onClick={() => onCaseRefClick?.(row)}>
                    <div className="flex items-center gap-1.5">
                      {breached && <div className="w-1.5 h-1.5 bg-red-600 rounded-full animate-pulse mr-1"></div>}
                      {row.caseReference}
                      {futureTravel && <Sparkles size={12} className="text-purple-500 animate-pulse" />}
                      {breached && <Timer size={12} className="text-red-600 animate-pulse ml-1" />}
                    </div>
                  </td>
                  
                  <td className="px-6 py-4 whitespace-nowrap">
                    <TableDropdown value={row.scam} options={['Scam', 'No Scam']} icon={ShieldAlert} colorStyles={getStatusStyles(row.scam)} disabled={!canEditChargeback} onChange={(val: string) => onUpdateField?.(row, 'scam', val)} />
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <TableTextInput value={row.chargebackRemarks} placeholder="Analyst notes..." icon={ClipboardEdit} theme={breached ? 'red' : 'purple'} disabled={!canEditChargeback} onChange={(val: string) => onUpdateField?.(row, 'chargebackRemarks', val)} />
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {row.evidenceFile ? (
                      <button onClick={() => onPreviewFile?.(row.evidenceFile)} className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border hover:bg-opacity-80 transition-colors text-[9px] font-black uppercase tracking-widest ${breached ? 'bg-red-50 text-red-700 border-red-100' : 'bg-purple-50 text-purple-700 border-purple-100'}`}><Eye size={12} /> View</button>
                    ) : <span className="text-[9px] font-black uppercase tracking-widest text-slate-300">None</span>}
                  </td>
                  
                  <td className="px-6 py-4 whitespace-nowrap">
                    <TableDropdown value={row.bookingStatus} options={['Fully Used', 'Partially Used', 'Open', 'Suspended', 'Refunded', 'Exchanged', 'Ticket Not Issued', 'Voided']} icon={Ticket} colorStyles={getStatusStyles(row.bookingStatus)} disabled={!canEditTicketing} onChange={(val: string) => onUpdateField?.(row, 'bookingStatus', val)} />
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <TableDropdown value={row.scheduleChange} options={['Yes', 'No', 'N/A']} icon={Clock} colorStyles={getStatusStyles(row.scheduleChange)} disabled={!canEditTicketing} onChange={(val: string) => onUpdateField?.(row, 'scheduleChange', val)} />
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <TableDropdown value={row.noShow} options={['Yes', 'No', 'N/A']} icon={Ban} colorStyles={getStatusStyles(row.noShow)} disabled={!canEditTicketing} onChange={(val: string) => onUpdateField?.(row, 'noShow', val)} />
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <TableDropdown value={row.cancellationPenalty} options={['Full Refund', 'Partial Refund', 'Unused Taxes as per Collection', 'N/A']} icon={Undo2} colorStyles={getStatusStyles(row.cancellationPenalty)} disabled={!canEditTicketing} onChange={(val: string) => onUpdateField?.(row, 'cancellationPenalty', val)} />
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <TableTextInput value={row.ticketingRemarks} placeholder="Ticketing notes..." icon={MessageSquare} theme={breached ? 'red' : 'indigo'} disabled={!canEditTicketing} onChange={(val: string) => onUpdateField?.(row, 'ticketingRemarks', val)} />
                  </td>
                  
                  <td className="px-6 py-4 whitespace-nowrap">
                    <TableDropdown value={row.refundStatus} options={['Fully Used', 'Partially Used', 'Open', 'Suspended', 'Refunded', 'Exchanged', 'Tkt Not Issued', 'Voided', 'TDNF', 'Partial Refund']} icon={Banknote} colorStyles={getStatusStyles(row.refundStatus)} disabled={!canEditRefunds} onChange={(val: string) => onUpdateField?.(row, 'refundStatus', val)} />
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <TableTextInput value={row.remarks} placeholder="Refund notes..." icon={MessageSquare} theme={breached ? 'red' : 'emerald'} disabled={!canEditRefunds} onChange={(val: string) => onUpdateField?.(row, 'remarks', val)} />
                  </td>
                  
                  <td className="px-6 py-4 whitespace-nowrap text-xs font-mono text-slate-400">•••• {row.cardLast4}</td>
                  <td className="px-6 py-4 whitespace-nowrap"><span className="px-2 py-0.5 rounded text-[10px] font-black bg-slate-100 text-slate-700 border border-slate-200">{row.reasonCode}</span></td>
                  <td className="px-6 py-4 whitespace-nowrap text-xs font-black text-right">{Number(String(row.transactionAmount).replace(/[^0-9.-]+/g,"")).toLocaleString('en-GB', { style: 'currency', currency: 'GBP' })}</td>
                  
                  {/* ENRICHED DATA CELLS */}
                  <td className="px-6 py-4 whitespace-nowrap bg-indigo-50/10">
                    {row.opayoMatch === 'MATCH' ? (
                      <div className="flex items-center gap-2">
                         <CheckCircle size={10} className="text-emerald-500" />
                         <span className="text-[10px] font-black text-indigo-600 font-mono truncate max-w-[100px]">{row.opayoReference}</span>
                      </div>
                    ) : <span className="text-[10px] font-black text-slate-300">—</span>}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap bg-indigo-50/10 text-[9px] text-slate-500 truncate max-w-[180px]" title={row.bookingAddress}>{row.bookingAddress || '—'}</td>
                  <td className="px-6 py-4 whitespace-nowrap bg-indigo-50/10 text-[9px] text-slate-500 truncate max-w-[180px]" title={row.transAddress}>{row.transAddress || '—'}</td>
                  <td className="px-6 py-4 whitespace-nowrap bg-indigo-50/10 text-[10px] font-black text-indigo-600 font-mono">{row.folderNumber || '—'}</td>
                  <td className={`px-6 py-4 whitespace-nowrap bg-indigo-50/10 ${futureTravel && !decisionMade ? 'ring-2 ring-purple-400 ring-inset' : ''}`}>
                    {(row.origin && row.destination) || futureTravel ? (
                      <div className="flex flex-col gap-1">
                        {row.origin && row.destination && (
                          <div className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-tighter text-indigo-700 bg-white px-2 py-1 rounded-lg border border-indigo-100 shadow-sm w-fit">
                            <span>{row.origin}</span>
                            <ChevronRight size={10} className="text-indigo-300" />
                            <span>{row.destination}</span>
                          </div>
                        )}
                        {futureTravel && (
                           <span className="text-[8px] font-black text-purple-600 uppercase">
                             FUTURE: {row.travelDate !== 'N/A' ? row.travelDate : row.returnDate}
                           </span>
                        )}
                      </div>
                    ) : <span className="text-[10px] font-black text-slate-300">—</span>}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap bg-indigo-50/10 text-[10px] font-bold text-slate-500 flex items-center gap-2">
                    {row.emailId ? <><Mail size={12} className="text-slate-300"/> {row.emailId}</> : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="p-6 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
        <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
          Page {currentPage} of {totalPages} &bull; Showing {paginatedData.length} of {sortedData.length} results
        </div>
        <div className="flex items-center gap-2">
          <button 
            disabled={currentPage === 1} 
            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-white transition-all shadow-sm"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="flex gap-1">
             {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum = currentPage;
                if (currentPage > totalPages - 2) pageNum = Math.max(1, totalPages - 4) + i;
                else if (currentPage > 3) pageNum = currentPage - 2 + i;
                else pageNum = i + 1;
                
                if (pageNum > totalPages) return null;
                
                return (
                  <button 
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`w-10 h-10 rounded-xl text-[10px] font-black transition-all ${currentPage === pageNum ? 'bg-indigo-600 text-white shadow-lg' : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-100'}`}
                  >
                    {pageNum}
                  </button>
                );
             })}
          </div>
          <button 
            disabled={currentPage === totalPages} 
            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-white transition-all shadow-sm"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
    </div>
  );
};
