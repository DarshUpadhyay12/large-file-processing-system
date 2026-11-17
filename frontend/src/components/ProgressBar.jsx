import React from 'react';

export const ProgressBar = ({ progress = 0, stage = '', showLabel = true }) => {
  const cleanProgress = Math.min(100, Math.max(0, Math.round(progress)));
  const isCompleted = cleanProgress >= 100;

  return (
    <div className="w-full">
      {showLabel && (
        <div className="flex justify-between items-center text-xs text-app-muted mb-1 tabular-nums">
          <span className="font-medium text-app-text capitalize">
            {stage ? stage.replace(/_/g, ' ') : 'Progress'}
          </span>
          <span className="font-mono text-app-text font-semibold">{cleanProgress}%</span>
        </div>
      )}
      <div className="w-full h-1.5 bg-[#EAECEF] border border-[#D8DEE4] rounded-xs overflow-hidden">
        <div
          className={`h-full transition-all duration-200 ${
            isCompleted ? 'bg-[#16835D]' : 'bg-[#2563EB]'
          }`}
          style={{ width: `${cleanProgress}%` }}
        />
      </div>
    </div>
  );
};

export default ProgressBar;
