import React from 'react';

export const ProgressBar = ({ progress = 0, stage = '', showLabel = true }) => {
  const cleanProgress = Math.min(100, Math.max(0, Math.round(progress)));

  return (
    <div className="w-full">
      {showLabel && (
        <div className="flex justify-between items-center text-xs text-slate-400 mb-1">
          <span className="font-medium capitalize">{stage ? stage.replace(/_/g, ' ') : 'Progress'}</span>
          <span className="font-mono">{cleanProgress}%</span>
        </div>
      )}
      <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden border border-slate-700/50">
        <div
          className={`h-full transition-all duration-300 rounded-full ${
            cleanProgress >= 100
              ? 'bg-emerald-500'
              : cleanProgress > 0
              ? 'bg-gradient-to-r from-sky-500 to-indigo-500'
              : 'bg-slate-700'
          }`}
          style={{ width: `${cleanProgress}%` }}
        />
      </div>
    </div>
  );
};

export default ProgressBar;
