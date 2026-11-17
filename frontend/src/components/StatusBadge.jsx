import React from 'react';

export const StatusBadge = ({ status }) => {
  const normStatus = (status || 'unknown').toLowerCase();

  const styles = {
    completed: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    processing: 'bg-sky-500/15 text-sky-400 border-sky-500/30 animate-pulse',
    queued: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    failed: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    cancelled: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
    uploaded: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30'
  };

  const currentStyle = styles[normStatus] || 'bg-slate-500/15 text-slate-400 border-slate-500/30';

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${currentStyle}`}>
      <span className="w-1.5 h-1.5 mr-1.5 rounded-full bg-current"></span>
      {normStatus.toUpperCase()}
    </span>
  );
};

export default StatusBadge;
