import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Play, Loader2, XCircle, ArrowRight, CheckCircle2, Clock, RefreshCw } from 'lucide-react';
import { getJobs, cancelJob } from '../api/client';
import { ProgressBar } from '../components/ProgressBar';
import { StatusBadge } from '../components/StatusBadge';

export const ActiveJobsPage = () => {
  const [activeJobs, setActiveJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);

  const fetchActiveJobs = async () => {
    try {
      const [procRes, queuedRes] = await Promise.all([
        getJobs({ status: 'processing', limit: 25 }),
        getJobs({ status: 'queued', limit: 25 })
      ]);
      const combined = [...(procRes.data || []), ...(queuedRes.data || [])];
      setActiveJobs(combined);
    } catch (err) {
      console.error('Failed to fetch active jobs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchActiveJobs();
    const interval = setInterval(fetchActiveJobs, 2000);
    return () => clearInterval(interval);
  }, []);

  const handleCancel = async (jobId) => {
    if (!window.confirm('Cancel this running/queued job?')) return;
    try {
      setCancellingId(jobId);
      await cancelJob(jobId);
      fetchActiveJobs();
    } catch (err) {
      alert(`Cancel failed: ${err.message}`);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#D8DEE4] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-app-text tracking-tight flex items-center gap-2">
            Active Processing Pipeline
            <span className="w-2 h-2 bg-[#2563EB] rounded-none animate-pulse" />
          </h1>
          <p className="text-xs text-app-muted mt-0.5">
            Real-time telemetry and execution state for queued and running background jobs.
          </p>
        </div>
        <div className="flex items-center space-x-2 text-xs">
          <span className="text-app-muted font-mono">Poll: 2s</span>
          <button
            onClick={fetchActiveJobs}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-white hover:bg-app-hover border border-[#D8DEE4] text-app-text rounded-xs"
          >
            <RefreshCw className="w-3 h-3 text-app-muted" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {loading && activeJobs.length === 0 ? (
        <div className="bg-white border border-[#D8DEE4] rounded-xs py-12 text-center text-xs text-app-muted">
          Loading active pipeline telemetry...
        </div>
      ) : activeJobs.length === 0 ? (
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-10 text-center space-y-3">
          <CheckCircle2 className="w-8 h-8 text-[#16835D] mx-auto" />
          <div>
            <h3 className="text-sm font-semibold text-app-text">All Queues Idle</h3>
            <p className="text-xs text-app-muted mt-1">There are currently no active or queued background jobs.</p>
          </div>
          <div className="pt-2 flex justify-center gap-2">
            <Link
              to="/config"
              className="px-3 py-1.5 bg-primary hover:bg-primary-hover text-white text-xs font-medium rounded-xs"
            >
              Start New Job
            </Link>
            <Link
              to="/history"
              className="px-3 py-1.5 bg-white hover:bg-app-hover border border-[#D8DEE4] text-app-text text-xs font-medium rounded-xs"
            >
              View History
            </Link>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#D8DEE4] rounded-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-[#D8DEE4] bg-[#FAFAFA] text-xs font-semibold uppercase tracking-wider text-app-muted">
            Active Jobs ({activeJobs.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#D8DEE4] text-app-muted font-semibold uppercase tracking-wider text-[11px] bg-[#FAFAFA]">
                  <th className="py-2.5 px-4">Job ID</th>
                  <th className="py-2.5 px-4">Dataset</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Current Stage</th>
                  <th className="py-2.5 px-4 w-48">Progress</th>
                  <th className="py-2.5 px-4">Processed</th>
                  <th className="py-2.5 px-4">Started</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECEF]">
                {activeJobs.map((job) => (
                  <tr key={job.id} className="hover:bg-app-hover transition-colors">
                    <td className="py-3 px-4 font-mono font-medium text-app-text">
                      <Link to={`/jobs/${job.id}`} className="text-primary hover:underline">
                        {job.jobId || job.id.substring(0, 8)}
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-app-text max-w-xs truncate" title={job.file?.originalName}>
                      {job.file?.originalName || 'In-memory dataset'}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={job.status} />
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-app-muted capitalize">
                      {job.currentStage ? job.currentStage.replace(/_/g, ' ') : 'Queued'}
                    </td>
                    <td className="py-3 px-4">
                      <ProgressBar progress={job.progress} stage="" showLabel={true} />
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-app-muted">
                      {job.processedRecords != null ? job.processedRecords.toLocaleString() : '-'}
                    </td>
                    <td className="py-3 px-4 text-app-muted font-mono tabular-nums text-[11px]">
                      {job.startedAt ? new Date(job.startedAt).toLocaleTimeString() : '-'}
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5">
                      <Link
                        to={`/jobs/${job.id}`}
                        className="px-2 py-1 bg-white hover:bg-app-hover border border-[#D8DEE4] text-app-text text-[11px] font-medium rounded-xs"
                      >
                        Inspect
                      </Link>
                      <button
                        onClick={() => handleCancel(job.id)}
                        disabled={cancellingId === job.id}
                        className="px-2 py-1 bg-white hover:bg-[#FDF2F2] border border-[#D8DEE4] text-[#CF3A3A] text-[11px] font-medium rounded-xs disabled:opacity-50"
                      >
                        {cancellingId === job.id ? 'Cancelling...' : 'Cancel'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default ActiveJobsPage;
