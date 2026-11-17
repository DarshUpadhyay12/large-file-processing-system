import React from 'react';

export const MetricCard = ({ title, value, subtitle, icon: Icon }) => {
  return (
    <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 shadow-none hover:border-[#B0B8C1] transition-colors">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-app-muted">
          {title}
        </span>
        {Icon && (
          <div className="p-1.5 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs text-app-muted">
            <Icon className="w-3.5 h-3.5" />
          </div>
        )}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-2xl font-semibold text-app-text font-mono tabular-nums tracking-tight">
          {typeof value === 'number' ? value.toLocaleString() : value}
        </span>
      </div>
      {subtitle && (
        <p className="text-xs text-app-muted mt-1.5 truncate border-t border-[#F5F6F7] pt-2">
          {subtitle}
        </p>
      )}
    </div>
  );
};

export default MetricCard;
