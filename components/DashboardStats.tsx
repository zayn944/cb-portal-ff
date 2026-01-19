
import React, { useMemo } from 'react';
import { DollarSign, BarChart3, AlertCircle, ShieldAlert, Fingerprint } from 'lucide-react';
import { DisputeRecord } from '../types';

interface DashboardStatsProps {
  data: DisputeRecord[];
}

export const DashboardStats: React.FC<DashboardStatsProps> = ({ data }) => {
  const stats = useMemo(() => {
    let totalTrans = 0;
    let scamCount = 0;
    let noScamCount = 0;
    let unsetCount = 0;
    const reasonCounts: Record<string, number> = {};

    data.forEach(row => {
      // clean currency string to number
      const tAmt = Number(String(row.transactionAmount).replace(/[^0-9.-]+/g, ""));
      
      if (!isNaN(tAmt)) totalTrans += tAmt;

      const reason = row.reasonCode || 'Unknown';
      reasonCounts[reason] = (reasonCounts[reason] || 0) + 1;

      // Scam Analysis
      if (row.scam === 'Scam') scamCount++;
      else if (row.scam === 'No Scam') noScamCount++;
      else unsetCount++;
    });

    // Find top reason
    let topReason = 'N/A';
    let maxCount = 0;
    Object.entries(reasonCounts).forEach(([reason, count]) => {
      if (count > maxCount) {
        maxCount = count;
        topReason = reason;
      }
    });

    return {
      totalTrans,
      topReason,
      count: data.length,
      scamCount,
      noScamCount,
      unsetCount
    };
  }, [data]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 animate-fade-in-up">
      {/* Card 1: Volume & Fraud Analysis */}
      <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-lg shadow-gray-200/50 flex flex-col relative overflow-hidden group">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-indigo-600 to-indigo-400"></div>
        <div className="flex items-start justify-between mb-4">
           <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl group-hover:scale-110 transition-transform duration-300">
             <Fingerprint size={24} />
           </div>
           <span className="text-[10px] font-black text-indigo-600 bg-indigo-50 px-2 py-1 rounded-lg uppercase tracking-widest">Global History: {stats.count}</span>
        </div>
        <div>
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] mb-3">Global Security Intel</p>
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-slate-600 flex items-center gap-1.5"><ShieldAlert size={12} className="text-amber-500" /> Scam History:</span>
              <span className="text-sm font-black text-amber-600">{stats.scamCount}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-slate-600 flex items-center gap-1.5"><AlertCircle size={12} className="text-emerald-500" /> No Scam:</span>
              <span className="text-sm font-black text-emerald-600">{stats.noScamCount}</span>
            </div>
            <div className="pt-2 border-t border-slate-50 flex justify-between items-center">
              <span className="text-[9px] font-bold text-slate-400 uppercase">Unclassified:</span>
              <span className="text-[10px] font-black text-slate-400">{stats.unsetCount}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Card 2: Total Impact */}
      <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-lg shadow-gray-200/50 flex flex-col relative overflow-hidden group">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-red-400 to-orange-400"></div>
        <div className="flex items-start justify-between mb-4">
           <div className="p-3 bg-red-50 text-red-500 rounded-xl group-hover:scale-110 transition-transform duration-300">
             <DollarSign size={24} />
           </div>
        </div>
        <div>
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] mb-2">Historical Exposure</p>
          <h3 className="text-3xl font-black text-slate-900 tracking-tight leading-none py-1">
            {stats.totalTrans.toLocaleString('en-GB', { style: 'currency', currency: 'GBP' })}
          </h3>
          <p className="text-[9px] font-bold text-red-500 mt-2 bg-red-50 inline-block px-2 py-0.5 rounded uppercase tracking-widest">Global Risk</p>
        </div>
      </div>

      {/* Card 3: Top Reason */}
      <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-lg shadow-gray-200/50 flex flex-col relative overflow-hidden group">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-violet-400 to-indigo-400"></div>
        <div className="flex items-start justify-between mb-4">
           <div className="p-3 bg-violet-50 text-violet-500 rounded-xl group-hover:scale-110 transition-transform duration-300">
             <AlertCircle size={24} />
           </div>
        </div>
        <div>
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] mb-2">Common Dispute Root</p>
          <h3 className="text-xl font-black text-slate-900 truncate leading-tight py-1" title={stats.topReason}>
            {stats.topReason}
          </h3>
          <p className="text-[9px] font-bold text-indigo-500 mt-1 uppercase tracking-widest">Aggregate Data</p>
        </div>
      </div>

      {/* Card 4: Avg Transaction */}
      <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-lg shadow-gray-200/50 flex flex-col relative overflow-hidden group">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-emerald-400 to-teal-400"></div>
        <div className="flex items-start justify-between mb-4">
           <div className="p-3 bg-emerald-50 text-emerald-500 rounded-xl group-hover:scale-110 transition-transform duration-300">
             <BarChart3 size={24} />
           </div>
        </div>
        <div>
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] mb-2">Aggregate Value</p>
          <h3 className="text-3xl font-black text-slate-900 tracking-tight leading-none py-1">
            {(stats.count > 0 ? stats.totalTrans / stats.count : 0).toLocaleString('en-GB', { style: 'currency', currency: 'GBP' })}
          </h3>
          <p className="text-[9px] font-bold text-emerald-600 mt-2 bg-emerald-50 inline-block px-2 py-0.5 rounded uppercase tracking-widest">Unit exposure</p>
        </div>
      </div>
    </div>
  );
};
