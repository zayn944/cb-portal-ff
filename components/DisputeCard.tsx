
import React, { useState, useEffect, useRef } from 'react';
import { 
  CreditCard, Plane, Mail, Cloud, FileText, Ticket, MessageSquare, 
  Save, ClipboardEdit, ShieldAlert, FileSearch, BellRing, 
  Image as ImageIcon, Download, ChevronDown, Lock, Clock, Ban, 
  Undo2, Folder, Calendar, Sparkles, Timer, Eye, Plus, Paperclip
} from 'lucide-react';
import { DisputeRecord } from '../types';

// Access global XLSX
declare const XLSX: any;

interface DisputeCardProps {
  record: DisputeRecord;
  isCloudActive: boolean;
  className?: string;
  onClick?: () => void;
  onUpdateField?: (record: DisputeRecord, field: keyof DisputeRecord, value: any) => void;
  canEdit?: boolean;
}

export const DisputeCard: React.FC<DisputeCardProps> = ({ 
  record, 
  isCloudActive, 
  className, 
  onClick, 
  onUpdateField,
  canEdit = false
}) => {
  const [localRemarks, setLocalRemarks] = useState(record.remarks || '');
  const [localTicketingRemarks, setLocalTicketingRemarks] = useState(record.ticketingRemarks || '');
  const [localChargebackRemarks, setLocalChargebackRemarks] = useState(record.chargebackRemarks || '');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLocalRemarks(record.remarks || '');
  }, [record.remarks]);

  useEffect(() => {
    setLocalTicketingRemarks(record.ticketingRemarks || '');
  }, [record.ticketingRemarks]);

  useEffect(() => {
    setLocalChargebackRemarks(record.chargebackRemarks || '');
  }, [record.chargebackRemarks]);

  const formatCurrency = (amount: any) => {
    const num = Number(String(amount).replace(/[^0-9.-]+/g, ""));
    return isNaN(num) ? '£0.00' : num.toLocaleString('en-GB', { style: 'currency', currency: 'GBP' });
  };

  const handleDownloadExcel = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (typeof XLSX === 'undefined') {
      alert("Spreadsheet engine not loaded. Please check your connection.");
      return;
    }

    const dataToExport = [{
      'Import Date': record.importDate || 'N/A',
      'Source File': record.sourceReport || 'N/A',
      'Cycle': record.cycle,
      'Merchant': record.merchant,
      'Due Date': record.dueDate,
      'Case Reference': record.caseReference,
      'Scam Status': record.scam || 'Unset',
      'Analyst Remarks': record.chargebackRemarks || '',
      'Card Last 4': record.cardLast4,
      'Reason Code': record.reasonCode,
      'Reason Category': record.reasonCategory,
      'Transaction Date': record.transactionDate,
      'Date Post': record.datePost || '',
      'Transaction Amount': record.transactionAmount,
      'Dispute Amount': record.disputeAmount || '',
      'Booking Status': record.bookingStatus || 'Unset',
      'Schedule Change': record.scheduleChange || 'N/A',
      'No Show': record.noShow || 'N/A',
      'Cancellation Penalty': record.cancellationPenalty || 'N/A',
      'Ticketing Remarks': record.ticketingRemarks || '',
      'Refund Status': record.refundStatus || 'N/A',
      'Refund Remarks': record.remarks || '',
      'Opayo Match': record.opayoMatch,
      'Opayo Reference': record.opayoReference || '',
      'Booking Address': record.bookingAddress || '',
      'Trans Address': record.transAddress || '',
      'Penair Folder': record.folderNumber || '',
      'Travel Date': record.travelDate || '',
      'Origin': record.origin || '',
      'Destination': record.destination || '',
      'Airline Code': record.airlineCode || '',
      'Email ID': record.emailId || ''
    }];

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Case Report");
    XLSX.writeFile(wb, `Dispute_${record.caseReference}_${new Date().toISOString().slice(0,10)}.xlsx`);
  };

  const handleChargebackRemarksBlur = () => {
    if (localChargebackRemarks !== (record.chargebackRemarks || '')) {
      onUpdateField?.(record, 'chargebackRemarks', localChargebackRemarks);
    }
  };

  const handleEvidenceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      const evidence = {
        name: file.name,
        data: reader.result as string,
        type: file.type
      };
      onUpdateField?.(record, 'evidenceFile', evidence);
    };
    reader.readAsDataURL(file);
  };

  const getStatusStyles = (val?: string) => {
    if (!val || val === 'N/A' || val === 'No' || val === 'No Scam' || val === 'Unset') return 'bg-gray-50 text-gray-400 border-gray-200';
    if (val === 'Yes' || val === 'Fully Used' || val === 'Full Refund' || val === 'Refunded') return 'bg-emerald-50 text-emerald-700 border-emerald-100';
    if (val === 'Partially Used' || val === 'Partial Refund') return 'bg-blue-50 text-blue-700 border-blue-100';
    if (val === 'Open') return 'bg-indigo-50 text-indigo-700 border-indigo-100';
    if (val === 'Suspended' || val === 'Scam') return 'bg-amber-50 text-amber-700 border-amber-100';
    if (val === 'Voided' || val === 'TDNF') return 'bg-red-50 text-red-700 border-red-100';
    if (val === 'Ticket Not Issued') return 'bg-slate-100 text-slate-700 border-slate-300';
    return 'bg-slate-50 text-slate-700 border-slate-200';
  };

  const DataPoint = ({ label, value, icon, className, truncate }: any) => (
    <div className={`flex flex-col ${className || ''}`}>
      <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">{label}</span>
      <div className={`flex items-center gap-1.5 text-xs font-medium text-gray-700 ${truncate ? 'overflow-hidden' : ''}`}>
        {icon}
        <span className={truncate ? 'truncate' : ''} title={typeof value === 'string' ? value : undefined}>{value || '-'}</span>
      </div>
    </div>
  );

  const isFutureTravel = () => {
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
    return checkDate(record.travelDate) || checkDate(record.returnDate);
  };

  const isSlaBreached = () => {
    if (!(record as any)._ts || record.internalSlaStatus) return false;
    const sixDaysMs = 6 * 24 * 60 * 60 * 1000;
    return (Date.now() - (record as any)._ts) > sixDaysMs;
  };

  const isPendingRfi = record.rfiStatus === 'PENDING';
  const commentCount = record.comments?.length || 0;
  const futureTravel = isFutureTravel();
  const decisionMade = !!record.futureTravelStatus;
  const breached = isSlaBreached();

  return (
    <div 
        className={`bg-white rounded-xl border transition-all duration-300 flex flex-col overflow-hidden group relative 
          ${isPendingRfi ? 'border-indigo-400 shadow-[0_0_20px_rgba(79,70,229,0.15)] ring-2 ring-indigo-100 ring-offset-2 animate-pulse-slow' : 'border-gray-200 shadow-sm hover:shadow-md'} 
          ${futureTravel && !decisionMade ? 'border-purple-400 ring-2 ring-purple-50 ring-offset-1' : ''}
          ${breached ? 'border-red-400 ring-2 ring-red-50 ring-offset-1' : ''}
          ${className || ''}`}
        onClick={onClick}
    >
      <input 
        type="file" 
        className="hidden" 
        ref={fileInputRef} 
        onChange={handleEvidenceUpload}
        onClick={(e) => e.stopPropagation()}
      />

      {/* SLA NOTIFICATION BADGE */}
      {breached && (
        <div className="absolute top-0 left-0 right-0 z-30 bg-red-600 text-white py-1.5 px-3 flex items-center justify-center gap-2 animate-fade-in shadow-lg">
           <Timer size={12} className="animate-pulse" />
           <span className="text-[9px] font-black uppercase tracking-[0.2em]">SLA BREACH: OVERDUE</span>
        </div>
      )}

      {/* RFI NOTIFICATION BADGE */}
      {isPendingRfi && !breached && (
        <div className="absolute top-0 left-0 right-0 z-20 bg-indigo-600 text-white py-1.5 px-3 flex items-center justify-center gap-2 animate-fade-in shadow-lg">
           <BellRing size={12} className="animate-bounce" />
           <span className="text-[9px] font-black uppercase tracking-[0.2em]">Action Required: Analyst Request</span>
        </div>
      )}

      {/* FUTURE TRAVEL PRIORITY BADGE */}
      {futureTravel && !decisionMade && !breached && (
        <div className="absolute top-0 left-0 right-0 z-20 bg-purple-600 text-white py-1.5 px-3 flex items-center justify-center gap-2 animate-fade-in shadow-lg">
           <Sparkles size={12} className="animate-pulse" />
           <span className="text-[9px] font-black uppercase tracking-[0.2em]">Priority: Future Travel</span>
        </div>
      )}

      {/* Header */}
      <div className={`p-4 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white cursor-pointer ${(isPendingRfi || (futureTravel && !decisionMade) || breached) ? 'pt-10' : ''}`}>
        <div className="flex justify-between items-start mb-3">
          <div className="flex flex-col overflow-hidden pr-2">
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">MERCHANT</span>
            <span className="text-xs font-semibold text-gray-800 truncate" title={record.merchant}>{record.merchant}</span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">CYCLE</span>
            <span className="text-[10px] bg-gray-100 text-gray-600 px-1.5 rounded border border-gray-200">{record.cycle}</span>
          </div>
        </div>

        <div className="flex justify-between items-end mb-4">
          <div>
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-0.5">CASE REFERENCE</span>
            <h3 className={`text-lg font-bold font-mono tracking-tight group-hover:text-indigo-700 ${breached ? 'text-red-600' : futureTravel && !decisionMade ? 'text-purple-600' : 'text-indigo-600'}`}>
              {record.caseReference}
            </h3>
          </div>
          <div className="text-right">
            {commentCount > 0 && (
              <div className="flex items-center gap-1.5 bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full mb-1 animate-fade-in">
                <MessageSquare size={10} className="fill-indigo-600/10" />
                <span className="text-[9px] font-black">{commentCount}</span>
              </div>
            )}
            <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block mb-0.5">TRANS AMOUNT</span>
            <span className="text-lg font-bold text-gray-900 leading-none">{formatCurrency(record.transactionAmount)}</span>
          </div>
        </div>
        
        <div className="flex justify-between text-xs pt-3 border-t border-dotted border-gray-200">
            <div className="flex gap-4">
              <div>
                  <span className="text-[10px] text-gray-400 font-bold uppercase block mb-0.5">TRANS DATE</span>
                  <span className="text-slate-600 font-bold">{record.transactionDate || '-'}</span>
              </div>
              <div>
                  <span className="text-[10px] text-gray-400 font-bold uppercase block mb-0.5">DISPUTE</span>
                  <span className="text-red-600 font-bold font-mono">{record.disputeAmount ? formatCurrency(record.disputeAmount) : '-'}</span>
              </div>
            </div>
            <div className="text-right">
                <div className="flex flex-col items-end gap-1">
                  {/* INTERACTIVE SCAM DROPDOWN */}
                  <div className={`relative inline-flex items-center rounded-lg border px-2 py-0.5 transition-all ${getStatusStyles(record.scam)} ${!canEdit ? 'opacity-60 pointer-events-none' : 'hover:ring-2 hover:ring-indigo-100 cursor-pointer'}`} onClick={e => e.stopPropagation()}>
                    <select 
                      value={record.scam || ""} 
                      onChange={(e) => onUpdateField?.(record, 'scam', e.target.value)}
                      disabled={!canEdit}
                      className="appearance-none bg-transparent outline-none text-[9px] font-black uppercase tracking-tight pr-4 z-10 relative cursor-pointer"
                    >
                      <option value="" disabled>UNSET</option>
                      <option value="Scam">SCAM</option>
                      <option value="No Scam">NO SCAM</option>
                    </select>
                    <ChevronDown size={8} className="absolute right-1 opacity-60" />
                  </div>

                  {record.evidenceFile && (
                    <span className="inline-flex items-center gap-1 text-[8px] font-black uppercase text-purple-600 mt-1">
                      <FileSearch size={10} /> Has Evidence
                    </span>
                  )}
                </div>
            </div>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-4 flex-1 bg-white cursor-default" onClick={e => e.stopPropagation()}>
        {/* Evidence Hub (New/Restored Section) */}
        <div className="space-y-1.5">
           <div className="flex items-center justify-between">
              <span className="text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 text-indigo-500">
                <Paperclip size={10} />
                Evidence Hub
              </span>
              {record.evidenceFile ? (
                <div className="flex gap-2">
                   <button 
                     onClick={(e) => { e.stopPropagation(); onClick?.(); }} 
                     className="text-[8px] font-black text-indigo-600 uppercase bg-indigo-50 px-2 py-1 rounded-md hover:bg-indigo-100 transition-all flex items-center gap-1"
                   >
                     <Eye size={10} /> View
                   </button>
                   {canEdit && (
                     <button 
                       onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}
                       className="text-[8px] font-black text-slate-400 uppercase bg-slate-100 px-2 py-1 rounded-md hover:bg-slate-200 transition-all"
                     >
                       Swap
                     </button>
                   )}
                </div>
              ) : (
                canEdit && (
                  <button 
                    onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}
                    className="text-[8px] font-black text-indigo-600 uppercase border border-indigo-200 bg-white px-2 py-1 rounded-md hover:bg-indigo-50 transition-all flex items-center gap-1"
                  >
                    <Plus size={10} /> Manual Link
                  </button>
                )
              )}
           </div>
           {record.evidenceFile ? (
             <div className="flex items-center gap-2 p-2 bg-indigo-50/50 rounded-lg border border-indigo-100 border-dashed">
                <ImageIcon size={12} className="text-indigo-400 shrink-0" />
                <span className="text-[9px] font-bold text-indigo-900 truncate" title={record.evidenceFile.name}>
                   {record.evidenceFile.name}
                </span>
             </div>
           ) : (
             <div className="p-2 text-[9px] font-bold text-slate-400 bg-slate-50 border border-slate-100 border-dashed rounded-lg flex items-center justify-center gap-2">
                <Paperclip size={10} /> No attachment found
             </div>
           )}
        </div>

        {/* Analyst Remarks Card Block */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className={`text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 ${breached ? 'text-red-600' : 'text-purple-600'}`}>
              <ClipboardEdit size={10} />
              Analyst Remarks
            </span>
          </div>
          <textarea 
            value={localChargebackRemarks}
            onChange={(e) => setLocalChargebackRemarks(e.target.value)}
            onBlur={handleChargebackRemarksBlur}
            disabled={!canEdit}
            placeholder={canEdit ? "Chargeback specific notes..." : "No remarks"}
            className={`w-full h-12 p-2 text-[10px] font-medium rounded-lg border transition-all resize-none outline-none ${
              canEdit 
              ? `${breached ? 'bg-red-50/30 border-red-100 focus:border-red-300 text-red-900 placeholder:text-red-300' : 'bg-purple-50/30 border-purple-100 focus:bg-white focus:border-purple-300 text-purple-900 placeholder:text-purple-300'}` 
              : 'bg-slate-50/50 border-transparent text-slate-500 cursor-default'
            }`}
          />
        </div>

        <div className="flex justify-between border-b border-gray-50 pb-3 mb-1">
            <DataPoint label="VERIFICATION" value={
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${record.opayoMatch === 'MATCH' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-orange-50 text-orange-700 border-orange-200'}`}>
                  {record.opayoMatch === 'MATCH' ? 'VERIFIED' : 'UNVERIFIED'}
                </span>
            } />
            <div className="text-right">
              <DataPoint className="items-end" label="LAST 4" icon={<CreditCard size={12}/>} value={<span className="font-mono">•••• {record.cardLast4}</span>} />
            </div>
        </div>

        {/* REASON */}
        <DataPoint label="REASON" value={<span className="bg-gray-100 px-2 py-0.5 rounded border border-gray-200 font-mono text-xs block w-full truncate">{record.reasonCode}</span>} />

        {/* RESOLUTION GRID */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 pt-2 border-t border-slate-50">
          {/* Booking Status */}
          <div className="flex flex-col">
            <span className="text-[9px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">BOOKING STATUS</span>
            <div className={`relative inline-flex items-center rounded-lg border px-2 py-1 transition-all ${getStatusStyles(record.bookingStatus)} ${!canEdit ? 'opacity-60 pointer-events-none' : 'hover:ring-2 hover:ring-indigo-100 cursor-pointer'}`} onClick={e => e.stopPropagation()}>
              <Ticket size={10} className="mr-1.5 opacity-70" />
              <select 
                value={record.bookingStatus || ""} 
                onChange={(e) => onUpdateField?.(record, 'bookingStatus', e.target.value)}
                disabled={!canEdit}
                className="appearance-none bg-transparent outline-none text-[9px] font-black uppercase tracking-tight pr-4 z-10 relative w-full cursor-pointer"
              >
                <option value="" disabled>UNSET</option>
                <option value="Fully Used">Fully Used</option>
                <option value="Partially Used">Partially Used</option>
                <option value="Open">Open</option>
                <option value="Suspended">Suspended</option>
                <option value="Refunded">Refunded</option>
                <option value="Exchanged">Exchanged</option>
                <option value="Ticket Not Issued">Not Issued</option>
                <option value="Voided">Voided</option>
              </select>
              <ChevronDown size={8} className="absolute right-1 opacity-60" />
            </div>
          </div>

          {/* Schedule Change */}
          <div className="flex flex-col">
            <span className="text-[9px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">SCHED CHANGE</span>
            <div className={`relative inline-flex items-center rounded-lg border px-2 py-1 transition-all ${getStatusStyles(record.scheduleChange)} ${!canEdit ? 'opacity-60 pointer-events-none' : 'hover:ring-2 hover:ring-indigo-100 cursor-pointer'}`} onClick={e => e.stopPropagation()}>
              <Clock size={10} className="mr-1.5 opacity-70" />
              <select 
                value={record.scheduleChange || ""} 
                onChange={(e) => onUpdateField?.(record, 'scheduleChange', e.target.value)}
                disabled={!canEdit}
                className="appearance-none bg-transparent outline-none text-[9px] font-black uppercase tracking-tight pr-4 z-10 relative w-full cursor-pointer"
              >
                <option value="" disabled>UNSET</option>
                <option value="Yes">YES</option>
                <option value="No">NO</option>
                <option value="N/A">N/A</option>
              </select>
              <ChevronDown size={8} className="absolute right-1 opacity-60" />
            </div>
          </div>

          {/* No Show */}
          <div className="flex flex-col">
            <span className="text-[9px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">NO SHOW</span>
            <div className={`relative inline-flex items-center rounded-lg border px-2 py-1 transition-all ${getStatusStyles(record.noShow)} ${!canEdit ? 'opacity-60 pointer-events-none' : 'hover:ring-2 hover:ring-indigo-100 cursor-pointer'}`} onClick={e => e.stopPropagation()}>
              <Ban size={10} className="mr-1.5 opacity-70" />
              <select 
                value={record.noShow || ""} 
                onChange={(e) => onUpdateField?.(record, 'noShow', e.target.value)}
                disabled={!canEdit}
                className="appearance-none bg-transparent outline-none text-[9px] font-black uppercase tracking-tight pr-4 z-10 relative w-full cursor-pointer"
              >
                <option value="" disabled>UNSET</option>
                <option value="Yes">YES</option>
                <option value="No">NO</option>
                <option value="N/A">N/A</option>
              </select>
              <ChevronDown size={8} className="absolute right-1 opacity-60" />
            </div>
          </div>

          {/* Cancellation Penalty */}
          <div className="flex flex-col">
            <span className="text-[9px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">PENALTY</span>
            <div className={`relative inline-flex items-center rounded-lg border px-2 py-1 transition-all ${getStatusStyles(record.cancellationPenalty)} ${!canEdit ? 'opacity-60 pointer-events-none' : 'hover:ring-2 hover:ring-indigo-100 cursor-pointer'}`} onClick={e => e.stopPropagation()}>
              <Undo2 size={10} className="mr-1.5 opacity-70" />
              <select 
                value={record.cancellationPenalty || ""} 
                onChange={(e) => onUpdateField?.(record, 'cancellationPenalty', e.target.value)}
                disabled={!canEdit}
                className="appearance-none bg-transparent outline-none text-[9px] font-black uppercase tracking-tight pr-4 z-10 relative w-full cursor-pointer"
              >
                <option value="" disabled>UNSET</option>
                <option value="Full Refund">FULL REFUND</option>
                <option value="Partial Refund">PARTIAL</option>
                <option value="Unused Taxes as per Collection">TAXES ONLY</option>
                <option value="N/A">N/A</option>
              </select>
              <ChevronDown size={8} className="absolute right-1 opacity-60" />
            </div>
          </div>
        </div>

        {/* Enriched Data Restoration */}
        {(record.folderNumber || record.airlineCode || record.emailId || futureTravel || breached) && (
          <div className={`mt-2 pt-3 border-t border-dashed -mx-4 px-4 pb-2 ${breached ? 'bg-red-50 border-red-200' : futureTravel && !decisionMade ? 'bg-purple-50 border-purple-200' : 'bg-gray-50/50 border-gray-200'}`}>
            <span className={`text-[9px] font-bold uppercase tracking-widest mb-2 block text-center ${breached ? 'text-red-700' : futureTravel && !decisionMade ? 'text-purple-600' : 'text-indigo-400'}`}>
              {breached ? '— CRITICAL SLA ALERT —' : futureTravel && !decisionMade ? '— Priority Flight Data —' : '— System Match Data —'}
            </span>
            <div className="grid grid-cols-2 gap-3 mb-2">
              {record.folderNumber && <DataPoint label="PENAIR FOLDER" value={record.folderNumber} icon={<Folder size={12} className="text-blue-400" />} />}
              {record.airlineCode && <DataPoint label="AIRLINE" value={record.airlineCode} icon={<Plane size={12} className="text-indigo-400" />} />}
            </div>
            {record.emailId && <DataPoint label="CONTACT EMAIL" icon={<Mail size={12}/>} truncate value={record.emailId} />}
            {futureTravel && (
              <div className="mt-2 p-2 bg-white rounded-lg border border-purple-100 flex items-center justify-between">
                <span className="text-[8px] font-black text-purple-700 uppercase">DEP/RET: {record.travelDate !== 'N/A' ? record.travelDate : record.returnDate}</span>
                <Sparkles size={10} className="text-purple-500" />
              </div>
            )}
            {breached && (
              <div className="mt-2 p-2 bg-white rounded-lg border border-red-100 flex items-center justify-between">
                <span className="text-[8px] font-black text-red-700 uppercase">OVERDUE > 6 DAYS</span>
                <Timer size={10} className="text-red-600 animate-pulse" />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="bg-gray-50 px-4 py-3 border-t border-gray-200 flex justify-between items-center cursor-pointer" onClick={onClick}>
        <div className="flex flex-col">
            <span className="text-[9px] font-bold text-gray-400 uppercase">SOURCE</span>
            <div className="flex items-center gap-1.5 truncate max-w-[120px]">
              {isCloudActive ? <Cloud size={10} className="text-emerald-500"/> : <FileText size={10} className="text-gray-400"/>}
              <span className="truncate text-[10px] text-gray-500" title={record.sourceReport}>{record.sourceReport}</span>
            </div>
        </div>
        <div className="flex items-center gap-2">
            <button 
              onClick={handleDownloadExcel}
              className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50 transition-all shadow-sm"
              title="Export Case to Excel"
            >
              <Download size={14} />
            </button>
            <div className="flex flex-col items-end border-l border-slate-200 pl-3">
                <span className="text-[9px] font-bold text-gray-400 uppercase">IMPORTED</span>
                <span className="text-[10px] text-gray-500">{record.importDate ? record.importDate.split(' ')[0] : '-'}</span>
            </div>
        </div>
      </div>
    </div>
  );
};
