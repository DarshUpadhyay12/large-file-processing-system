import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { PlayCircle, Loader2, XCircle, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { getJobs, cancelJob } from '../api/client';
import { ProgressBar } from '../components/ProgressBar';
import { StatusBadge } from '../components/StatusBadge';

export const ActiveJobsPage = () => {
  const [activeJobs, setActiveJobs] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchActiveJobs = async () => {
    try {
      const [procRes, queuedRes] = await Promise.all([
        getJobs({ status: 'processing', limit: 20 }),
        getJobs({ status: 'queued', limit: 20 })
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
      await cancelJob(jobId);
      fetchActiveJobs();
    } catch (err) {
      alert(`Cancel failed: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2.5">
            Active Processing Pipeline
            <span className="flex h-2.5 w-2.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-sky-500"></span>
            </span>
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Real-time live progress updates polled directly from the microservice event streams.
          </p>
        </div>
        <span className="text-xs font-mono text-slate-400 px-3 py-1.5 rounded-lg bg-slate-800/80 border border-slate-700">
          Polling: 2s interval
        </span>
      </div>

      {loading && activeJobs.length === 0 ? (
        <div className="text-center py-16 text-slate-400 text-sm">Loading active queue...</div>
      ) : activeJobs.length === 0 ? (
        <div className="text-center py-16 bg-slate-800/30 border border-dashed border-slate-700 rounded-2xl">
          <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-white">All Queues Idle</h3>
          <p className="text-xs text-slate-400 mt-1">There are currently no active or queued file processing jobs.</p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <Link
              to="/config"
              className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors"
            >
              Start New Job
            </Link>
            <Link
              to="/history"
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors border border-slate-700"
            >
              View Processing History
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {activeJobs.map((job) => (
            <div
              key={job.id}
              className="bg-slate-800/70 border border-slate-700/80 rounded-xl p-5 space-y-4 hover:border-slate-600 transition-colors shadow-lg"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <StatusBadge status={job.status} />
                    <span className="text-sm font-bold text-white font-mono">
                      {job.file?.originalName || 'Dataset'}
                    </span>
                    <span className="text-xs text-slate-500 font-mono">
                      (ID: {job.id.substring(0, 8)}...)
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Started: {job.startedAt ? new Date(job.startedAt).toLocaleTimeString() : 'Waiting in BullMQ queue...'}
                  </p>
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => handleCancel(job.id)}
                    className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold border border-rose-500/20 transition-colors"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                  <Link
                    to={`/jobs/${job.id}`}
                    className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors"
                  >
                    <span>View Live Details</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>

              {/* Live Stage & Progress Bar */}
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold text-sky-400 capitalize flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Stage: {job.currentStage ? job.currentStage.replace(/_/g, ' ') : 'Queued'}
                  </span>
                  <span className="font-mono text-slate-300">
                    {job.processedRecords ? job.processedRecords.toLocaleString() : 0} records processed
                  </span>
                </div>
                <ProgressBar progress={job.progress} showLabel={false} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ActiveJobsPage;
