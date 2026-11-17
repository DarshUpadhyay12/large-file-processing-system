import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  PlayCircle,
  CheckCircle2,
  XCircle,
  Clock,
  TrendingUp,
  UploadCloud,
  ArrowRight,
  RefreshCw,
  HardDrive
} from 'lucide-react';
import { getJobMetrics, getJobs } from '../api/client';
import { MetricCard } from '../components/MetricCard';
import { StatusBadge } from '../components/StatusBadge';
import { ProgressBar } from '../components/ProgressBar';

export const DashboardPage = () => {
  const [metrics, setMetrics] = useState({
    totalFiles: 0,
    totalJobs: 0,
    completedJobs: 0,
    failedJobs: 0,
    activeJobs: 0,
    queuedJobs: 0,
    successRate: 0
  });
  const [recentJobs, setRecentJobs] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [metricsRes, jobsRes] = await Promise.all([
        getJobMetrics(),
        getJobs({ limit: 8 })
      ]);
      if (metricsRes.success) setMetrics(metricsRes.data);
      if (jobsRes.success) setRecentJobs(jobsRes.data);
    } catch (err) {
      console.error('Failed to fetch dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 8000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-6">
      {/* Page Title & Actions */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">System Dashboard</h1>
          <p className="text-sm text-slate-400 mt-1">
            Real-time telemetry and metrics for large-scale file processing pipelines.
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center space-x-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-sm font-medium transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <Link
            to="/upload"
            className="flex items-center space-x-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold transition-colors shadow-lg shadow-sky-600/20"
          >
            <UploadCloud className="w-4 h-4" />
            <span>New Processing Job</span>
          </Link>
        </div>
      </div>

      {/* KPI Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Total Uploaded Files"
          value={metrics.totalFiles}
          subtitle="CSV & XLSX files stored"
          icon={FileText}
          color="indigo"
        />
        <MetricCard
          title="Total Jobs Run"
          value={metrics.totalJobs}
          subtitle={`${metrics.successRate}% pipeline success rate`}
          icon={TrendingUp}
          color="sky"
        />
        <MetricCard
          title="Completed Jobs"
          value={metrics.completedJobs}
          subtitle="Processed and ready to download"
          icon={CheckCircle2}
          color="emerald"
        />
        <MetricCard
          title="Active & Queued"
          value={metrics.activeJobs + metrics.queuedJobs}
          subtitle={`${metrics.activeJobs} processing, ${metrics.queuedJobs} queued`}
          icon={PlayCircle}
          color="amber"
        />
      </div>

      {/* Quick Action & Architecture Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-slate-800/50 border border-slate-700/60 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-white">Recent Processing Activity</h2>
            <Link to="/history" className="text-xs font-semibold text-sky-400 hover:text-sky-300 flex items-center gap-1">
              View All History <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {recentJobs.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-slate-700 rounded-lg">
              <FileText className="w-10 h-10 text-slate-500 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-300">No processing jobs recorded yet</p>
              <p className="text-xs text-slate-500 mt-1">Upload a CSV or Excel file to launch a pipeline.</p>
              <Link
                to="/upload"
                className="inline-flex items-center gap-2 mt-4 px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white transition-colors"
              >
                <UploadCloud className="w-4 h-4" /> Upload File
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-700/80 text-slate-400">
                    <th className="pb-3 font-semibold">Job ID</th>
                    <th className="pb-3 font-semibold">File Name</th>
                    <th className="pb-3 font-semibold">Status</th>
                    <th className="pb-3 font-semibold">Progress</th>
                    <th className="pb-3 font-semibold">Records</th>
                    <th className="pb-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {recentJobs.map((job) => (
                    <tr key={job.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 font-mono text-slate-300">
                        {job.id.substring(0, 8)}...
                      </td>
                      <td className="py-3 text-slate-200 font-medium">
                        {job.file?.originalName || 'Direct upload'}
                      </td>
                      <td className="py-3">
                        <StatusBadge status={job.status} />
                      </td>
                      <td className="py-3 w-36">
                        <ProgressBar progress={job.progress} showLabel={false} />
                      </td>
                      <td className="py-3 font-mono text-slate-400">
                        {job.processedRecords ? job.processedRecords.toLocaleString() : (job.totalRecords || 0).toLocaleString()}
                      </td>
                      <td className="py-3 text-right">
                        <Link
                          to={`/jobs/${job.id}`}
                          className="px-2.5 py-1 rounded bg-slate-700/60 hover:bg-slate-700 text-sky-400 text-xs font-medium transition-colors"
                        >
                          Details
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* System Overview Sidecard */}
        <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-white mb-2">Microservice Architecture</h3>
            <p className="text-xs text-slate-400 leading-relaxed mb-4">
              Decoupled services communicate through event queues and REST APIs with zero whole-file memory buffering.
            </p>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
                <span className="text-slate-300">File Ingestion</span>
                <span className="font-mono text-sky-400">Port 5001</span>
              </div>
              <div className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
                <span className="text-slate-300">Processing Orchestrator</span>
                <span className="font-mono text-sky-400">Port 5002</span>
              </div>
              <div className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
                <span className="text-slate-300">Job Tracking & History</span>
                <span className="font-mono text-sky-400">Port 5003</span>
              </div>
              <div className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
                <span className="text-slate-300">Report & Archive Service</span>
                <span className="font-mono text-sky-400">Port 5004</span>
              </div>
              <div className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-900/60 border border-slate-800">
                <span className="text-slate-300">BullMQ Background Worker</span>
                <span className="text-emerald-400 font-medium">Independent</span>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-700/80">
            <Link
              to="/upload"
              className="w-full flex items-center justify-center space-x-2 py-2.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold transition-colors"
            >
              <UploadCloud className="w-4 h-4" />
              <span>Start New Pipeline</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
