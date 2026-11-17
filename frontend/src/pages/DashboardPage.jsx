import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Play,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Plus,
  ArrowRight,
  Server,
  Database,
  Cpu
} from 'lucide-react';
import { getJobMetrics, getJobs, getSystemHealth } from '../api/client';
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
    pendingJobs: 0,
    queuedJobs: 0,
    successRate: 0
  });
  const [recentJobs, setRecentJobs] = useState([]);
  const [healthData, setHealthData] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [metricsRes, jobsRes, healthRes] = await Promise.all([
        getJobMetrics(),
        getJobs({ limit: 8 }),
        getSystemHealth().catch(() => null)
      ]);
      if (metricsRes?.success) setMetrics(metricsRes.data);
      if (jobsRes?.success) setRecentJobs(jobsRes.data);
      if (healthRes) setHealthData(healthRes);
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

  const queueInfo = healthData?.services?.['processing-service']?.queue || {
    active: metrics.activeJobs || 0,
    waiting: metrics.pendingJobs || 0,
    completed: metrics.completedJobs || 0,
    failed: metrics.failedJobs || 0
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#D8DEE4] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-app-text tracking-tight">System Overview</h1>
          <p className="text-xs text-app-muted mt-0.5">
            Operational metrics, asynchronous queue activity, and recent background jobs.
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-white hover:bg-app-hover border border-[#D8DEE4] text-app-text text-xs font-medium rounded-xs transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-app-muted ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <Link
            to="/upload"
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-primary hover:bg-primary-hover text-white text-xs font-medium rounded-xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Processing Job</span>
          </Link>
        </div>
      </div>

      {/* Primary KPI Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <MetricCard
          title="Total Jobs"
          value={metrics.totalJobs}
          subtitle="All recorded pipelines"
          icon={FileText}
        />
        <MetricCard
          title="Active"
          value={metrics.activeJobs}
          subtitle="Currently running"
          icon={Play}
        />
        <MetricCard
          title="Pending"
          value={metrics.pendingJobs || metrics.queuedJobs}
          subtitle="Awaiting worker"
          icon={Clock}
        />
        <MetricCard
          title="Completed"
          value={metrics.completedJobs}
          subtitle={`${metrics.successRate}% success rate`}
          icon={CheckCircle2}
        />
        <MetricCard
          title="Failed"
          value={metrics.failedJobs}
          subtitle="Recoverable errors"
          icon={XCircle}
        />
        <MetricCard
          title="Files Stored"
          value={metrics.totalFiles}
          subtitle="CSV & XLSX uploads"
          icon={Database}
        />
      </div>

      {/* Telemetry and Queue Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* BullMQ Queue Stats */}
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4">
          <div className="flex items-center justify-between border-b border-[#D8DEE4] pb-2.5 mb-3">
            <span className="text-xs font-semibold text-app-text flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-app-muted" />
              Queue Telemetry (BullMQ)
            </span>
            <span className="text-[11px] font-mono text-app-muted">background-job-queue</span>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between py-1 border-b border-[#F5F6F7]">
              <span className="text-app-muted">Active Workers</span>
              <span className="font-mono font-semibold text-app-text tabular-nums">{queueInfo.active}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-[#F5F6F7]">
              <span className="text-app-muted">Waiting Jobs</span>
              <span className="font-mono font-semibold text-app-text tabular-nums">{queueInfo.waiting}</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-[#F5F6F7]">
              <span className="text-app-muted">Completed in Queue</span>
              <span className="font-mono font-semibold text-[#16835D] tabular-nums">{queueInfo.completed}</span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-app-muted">Failed in Queue</span>
              <span className="font-mono font-semibold text-[#CF3A3A] tabular-nums">{queueInfo.failed}</span>
            </div>
          </div>
        </div>

        {/* Worker & Service Topology */}
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4">
          <div className="flex items-center justify-between border-b border-[#D8DEE4] pb-2.5 mb-3">
            <span className="text-xs font-semibold text-app-text flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-app-muted" />
              Service Status
            </span>
            <span className="text-[11px] font-medium text-[#16835D] bg-[#EDF7F2] border border-[#BDE4D2] px-1.5 py-0.2 rounded-xs">
              Microservices Online
            </span>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between py-1 border-b border-[#F5F6F7]">
              <span className="text-app-muted">API Gateway</span>
              <span className="font-mono text-app-text">Port 5000</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-[#F5F6F7]">
              <span className="text-app-muted">Job Management</span>
              <span className="font-mono text-app-text">Port 5001</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-[#F5F6F7]">
              <span className="text-app-muted">File Service</span>
              <span className="font-mono text-app-text">Port 5002</span>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-app-muted">Processing & Reports</span>
              <span className="font-mono text-app-text">Ports 5003 / 5004</span>
            </div>
          </div>
        </div>

        {/* Engine Capabilities */}
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4">
          <div className="flex items-center justify-between border-b border-[#D8DEE4] pb-2.5 mb-3">
            <span className="text-xs font-semibold text-app-text">Streaming Pipeline Specs</span>
            <span className="text-[11px] font-mono text-app-muted">6 Core Ops</span>
          </div>
          <ul className="text-xs text-app-muted space-y-1.5 leading-relaxed">
            <li className="flex items-center gap-1.5">
              <span className="w-1 h-1 bg-app-muted" />
              <span>Deduplication with custom column hashing</span>
            </li>
            <li className="flex items-center gap-1.5">
              <span className="w-1 h-1 bg-app-muted" />
              <span>Regex & strict date/email/phone validation</span>
            </li>
            <li className="flex items-center gap-1.5">
              <span className="w-1 h-1 bg-app-muted" />
              <span>External K-way merge sort for 100K+ rows</span>
            </li>
            <li className="flex items-center gap-1.5">
              <span className="w-1 h-1 bg-app-muted" />
              <span>Summary analytics, PDF & ZIP report exports</span>
            </li>
          </ul>
        </div>
      </div>

      {/* Recent Activity Table */}
      <div className="bg-white border border-[#D8DEE4] rounded-xs">
        <div className="px-4 py-3 border-b border-[#D8DEE4] flex items-center justify-between">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-app-muted">
              Recent Processing Jobs
            </h2>
          </div>
          <Link
            to="/history"
            className="text-xs font-medium text-primary hover:underline flex items-center gap-1"
          >
            <span>Full History</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        {recentJobs.length === 0 ? (
          <div className="py-12 text-center text-xs text-app-muted">
            <p className="font-medium">No processing jobs recorded yet.</p>
            <p className="text-[#8C959F] mt-1">Upload a dataset to run your first pipeline.</p>
            <Link
              to="/upload"
              className="inline-flex items-center gap-1.5 mt-3 px-3 py-1.5 bg-primary text-white text-xs font-medium rounded-xs hover:bg-primary-hover"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Upload Dataset</span>
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#D8DEE4] bg-[#FAFAFA] text-app-muted font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-2.5 px-4">Job ID</th>
                  <th className="py-2.5 px-4">Source File</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 w-44">Progress</th>
                  <th className="py-2.5 px-4">Records</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECEF]">
                {recentJobs.map((job) => (
                  <tr key={job.id} className="hover:bg-app-hover transition-colors">
                    <td className="py-2.5 px-4 font-mono font-medium text-app-text">
                      <Link to={`/jobs/${job.id}`} className="text-primary hover:underline">
                        {job.jobId || job.id.substring(0, 8)}
                      </Link>
                    </td>
                    <td className="py-2.5 px-4 text-app-text max-w-xs truncate" title={job.file?.originalName}>
                      {job.file?.originalName || 'Uploaded dataset'}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusBadge status={job.status} />
                    </td>
                    <td className="py-2.5 px-4">
                      <ProgressBar progress={job.progress} showLabel={false} />
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-app-muted">
                      {job.processedRecords != null
                        ? job.processedRecords.toLocaleString()
                        : (job.totalRecords || 0).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <Link
                        to={`/jobs/${job.id}`}
                        className="px-2 py-1 border border-[#D8DEE4] bg-white hover:bg-app-hover text-app-text font-medium rounded-xs text-[11px]"
                      >
                        Inspect
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default DashboardPage;
