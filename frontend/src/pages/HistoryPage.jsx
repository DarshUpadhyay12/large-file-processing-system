import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  History,
  Search,
  Filter,
  FileText,
  RotateCcw,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { getJobs, retryJob } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';

export const HistoryPage = () => {
  const [jobs, setJobs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [retryingId, setRetryingId] = useState(null);

  const fetchJobs = async () => {
    try {
      setLoading(true);
      const params = {
        page: pagination.page,
        limit: pagination.limit
      };
      if (statusFilter) params.status = statusFilter;

      const res = await getJobs(params);
      if (res.success) {
        setJobs(res.data);
        if (res.pagination) setPagination(res.pagination);
      }
    } catch (err) {
      console.error('Failed to fetch history:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, [pagination.page, statusFilter]);

  const handleRetry = async (jobId) => {
    try {
      setRetryingId(jobId);
      await retryJob(jobId);
      fetchJobs();
    } catch (err) {
      alert(`Retry failed: ${err.message}`);
    } finally {
      setRetryingId(null);
    }
  };

  const filteredJobs = jobs.filter((job) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    const id = (job.jobId || job.id || '').toLowerCase();
    const name = (job.file?.originalName || '').toLowerCase();
    return id.includes(q) || name.includes(q);
  });

  const calculateDuration = (start, end) => {
    if (!start) return '-';
    const startTime = new Date(start).getTime();
    const endTime = end ? new Date(end).getTime() : Date.now();
    const diffSec = Math.max(0, (endTime - startTime) / 1000);
    if (diffSec < 60) return `${diffSec.toFixed(1)}s`;
    return `${Math.floor(diffSec / 60)}m ${Math.floor(diffSec % 60)}s`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#D8DEE4] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-app-text tracking-tight">Processing History</h1>
          <p className="text-xs text-app-muted mt-0.5">
            Historical audit log of all background file processing runs, operations, and execution latencies.
          </p>
        </div>
        <button
          onClick={fetchJobs}
          disabled={loading}
          className="flex items-center space-x-1.5 px-3 py-1.5 bg-white hover:bg-app-hover border border-[#D8DEE4] text-app-text text-xs font-medium rounded-xs transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-app-muted ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-[#D8DEE4] rounded-xs p-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 text-app-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by Job ID or Dataset name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#FAFAFA] border border-[#D8DEE4] rounded-xs pl-8 pr-3 py-1.5 text-xs text-app-text focus:outline-none focus:bg-white focus:border-primary"
          />
        </div>

        <div className="flex items-center space-x-2 w-full sm:w-auto">
          <span className="text-app-muted font-medium shrink-0">Filter Status:</span>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPagination((prev) => ({ ...prev, page: 1 }));
            }}
            className="bg-white border border-[#D8DEE4] rounded-xs px-2.5 py-1.5 text-xs text-app-text focus:outline-none focus:border-primary"
          >
            <option value="">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="processing">Processing</option>
            <option value="queued">Queued</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white border border-[#D8DEE4] rounded-xs overflow-hidden">
        {loading && jobs.length === 0 ? (
          <div className="py-12 text-center text-xs text-app-muted">Loading historical audit logs...</div>
        ) : filteredJobs.length === 0 ? (
          <div className="py-12 text-center text-xs text-app-muted">
            No matching jobs found in processing history.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#D8DEE4] bg-[#FAFAFA] text-app-muted font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-2.5 px-4">Job ID</th>
                  <th className="py-2.5 px-4">Dataset Name</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Records</th>
                  <th className="py-2.5 px-4">Execution Time</th>
                  <th className="py-2.5 px-4">Submitted At</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECEF]">
                {filteredJobs.map((job) => (
                  <tr key={job.id} className="hover:bg-app-hover transition-colors">
                    <td className="py-2.5 px-4 font-mono font-medium text-app-text">
                      <Link to={`/jobs/${job.id}`} className="text-primary hover:underline">
                        {job.jobId || job.id.substring(0, 8)}
                      </Link>
                    </td>
                    <td className="py-2.5 px-4 text-app-text max-w-xs truncate" title={job.file?.originalName}>
                      {job.file?.originalName || 'In-memory source'}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusBadge status={job.status} />
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-app-muted">
                      {job.processedRecords != null
                        ? job.processedRecords.toLocaleString()
                        : (job.totalRecords || 0).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-app-muted text-[11px]">
                      {calculateDuration(job.startedAt, job.completedAt)}
                    </td>
                    <td className="py-2.5 px-4 text-app-muted font-mono tabular-nums text-[11px]">
                      {job.createdAt ? new Date(job.createdAt).toLocaleString() : '-'}
                    </td>
                    <td className="py-2.5 px-4 text-right space-x-1.5">
                      <Link
                        to={`/jobs/${job.id}`}
                        className="px-2 py-1 bg-white hover:bg-app-hover border border-[#D8DEE4] text-app-text text-[11px] font-medium rounded-xs"
                      >
                        Inspect
                      </Link>
                      {['failed', 'cancelled'].includes(job.status?.toLowerCase()) && (
                        <button
                          onClick={() => handleRetry(job.id)}
                          disabled={retryingId === job.id}
                          className="px-2 py-1 bg-white hover:bg-app-hover border border-[#D8DEE4] text-primary text-[11px] font-medium rounded-xs disabled:opacity-50"
                        >
                          {retryingId === job.id ? 'Requeueing...' : 'Retry'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        <div className="px-4 py-2.5 border-t border-[#D8DEE4] bg-[#FAFAFA] flex items-center justify-between text-xs text-app-muted">
          <span>
            Showing <strong className="text-app-text font-mono">{filteredJobs.length}</strong> of{' '}
            <strong className="text-app-text font-mono">{pagination.total}</strong> recorded runs
          </span>
          <div className="flex items-center space-x-1.5">
            <button
              onClick={() => setPagination((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }))}
              disabled={pagination.page <= 1}
              className="p-1 bg-white border border-[#D8DEE4] rounded-xs hover:bg-app-hover disabled:opacity-40"
              title="Previous Page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-app-text px-2">
              {pagination.page} / {pagination.totalPages || 1}
            </span>
            <button
              onClick={() => setPagination((prev) => ({ ...prev, page: Math.min(prev.totalPages, prev.page + 1) }))}
              disabled={pagination.page >= pagination.totalPages}
              className="p-1 bg-white border border-[#D8DEE4] rounded-xs hover:bg-app-hover disabled:opacity-40"
              title="Next Page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HistoryPage;
