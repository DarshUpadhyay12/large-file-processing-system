import React from 'react';

export const StatusBadge = ({ status }) => {
  const normStatus = (status || 'unknown').toLowerCase();

  const styles = {
    completed: {
      container: 'bg-[#EDF7F2] text-[#16835D] border-[#BDE4D2]',
      dot: 'bg-[#16835D]'
    },
    processing: {
      container: 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]',
      dot: 'bg-[#2563EB]'
    },
    queued: {
      container: 'bg-[#FEF8EE] text-[#C47A19] border-[#F8DCB5]',
      dot: 'bg-[#C47A19]'
    },
    pending: {
      container: 'bg-[#F5F6F7] text-[#57606A] border-[#D8DEE4]',
      dot: 'bg-[#57606A]'
    },
    failed: {
      container: 'bg-[#FDF2F2] text-[#CF3A3A] border-[#FAC7C7]',
      dot: 'bg-[#CF3A3A]'
    },
    cancelled: {
      container: 'bg-[#F5F6F7] text-[#57606A] border-[#D8DEE4]',
      dot: 'bg-[#57606A]'
    },
    uploaded: {
      container: 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]',
      dot: 'bg-[#2563EB]'
    }
  };

  const current = styles[normStatus] || {
    container: 'bg-[#F5F6F7] text-[#57606A] border-[#D8DEE4]',
    dot: 'bg-[#57606A]'
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium border rounded-xs select-none tabular-nums ${current.container}`}
    >
      <span className={`w-1.5 h-1.5 rounded-none ${current.dot}`} />
      <span>{normStatus.toUpperCase()}</span>
    </span>
  );
};

export default StatusBadge;
