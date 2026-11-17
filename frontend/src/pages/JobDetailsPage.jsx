import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Download,
  FileCheck2,
  RotateCcw,
  Layers,
  ChevronRight,
  Archive,
  FileSpreadsheet,
  FileJson,
  FileCode,
  ShieldAlert,
  Loader2
} from 'lucide-react';
import { getJobDetails, getJobErrors, getJobSummary, retryJob } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { ProgressBar } from '../components/ProgressBar';

export const JobDetailsPage = () => {
  const { id } = useParams();

  const [job, setJob] = useState(null);
  const [summaryData, setSummaryData] = useState(null);
  const [errors, setErrors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('artifacts');

  const fetchJob = async () => {
    try {
      const res = await getJobDetails(id);
      if (res.success) {
        setJob(res.data);
        if (res.data.status === 'completed') {
          try {
            const sumRes = await getJobSummary(id);
            if (sumRes.success) setSummaryData(sumRes.data);
          } catch {
            // Summary file might be optional
          }
        }
      }
    } catch (err) {
      console.error('Failed to fetch job details:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchErrors = async () => {
    try {
      const errRes = await getJobErrors(id, 1, 50);
      if (errRes.success) setErrors(errRes.data);
    } catch (err) {
      console.error('Failed to fetch job errors:', err);
    }
  };

  useEffect(() => {
    fetchJob();
    fetchErrors();
    const interval = setInterval(() => {
      if (job?.status === 'processing' || job?.status === 'queued') {
        fetchJob();
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [id, job?.status]);

  const handleRetry = async () => {
    try {
      await retryJob(id);
      alert('Job re-enqueued for retry');
      fetchJob();
    } catch (err) {
      alert(`Retry failed: ${err.message}`);
    }
  };

  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  const getArtifactIcon = (type, name) => {
    if (name.endsWith('.pdf')) return FileText;
    if (name.endsWith('.zip')) return Archive;
    if (name.endsWith('.xlsx')) return FileSpreadsheet;
    if (name.endsWith('.json') || name.endsWith('.jsonl')) return FileJson;
    return FileCheck2;
  };

  if (loading && !job) {
    return <div className="text-center py-20 text-slate-400 text-sm">Loading job telemetry...</div>;
  }

  if (!job) {
    return (
      <div className="text-center py-20">
        <p className="text-sm font-semibold text-rose-400">Job not found</p>
        <Link to="/history" className="text-xs text-sky-400 mt-2 inline-block">Return to History</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Breadcrumb & Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center space-x-2 text-xs text-slate-400 mb-1">
            <Link to="/history" className="hover:text-slate-200">Processing History</Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-slate-300 font-mono">{job.id.substring(0, 8)}...</span>
          </div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-white tracking-tight">
              {job.file?.originalName || 'Dataset Execution'}
            </h1>
            <StatusBadge status={job.status} />
          </div>
          <p className="text-xs text-slate-400 mt-1 font-mono">
            Job ID: {job.id}
          </p>
        </div>

        <div className="flex items-center space-x-3">
          {job.status === 'failed' && (
            <button
              onClick={handleRetry}
              className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-semibold transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Retry Job</span>
            </button>
          )}

          {job.status === 'completed' && (
            <a
              href={`http://localhost:5000/api/reports/download/${job.id}/results_package.zip`}
              className="flex items-center space-x-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition-colors shadow-lg shadow-sky-600/20"
            >
              <Archive className="w-4 h-4" />
              <span>Download ZIP Package</span>
            </a>
          )}
        </div>
      </div>

      {/* Progress & Live Stage Banner (if processing) */}
      {(job.status === 'processing' || job.status === 'queued') && (
        <div className="bg-slate-800/70 border border-sky-500/40 rounded-xl p-5 space-y-3">
          <div className="flex justify-between items-center text-xs">
            <span className="font-semibold text-sky-400 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Current Stage: {job.currentStage ? job.currentStage.replace(/_/g, ' ') : 'Queued'}
            </span>
            <span className="font-mono text-slate-300">
              {job.processedRecords?.toLocaleString() || 0} records processed
            </span>
          </div>
          <ProgressBar progress={job.progress} showLabel={false} />
        </div>
      )}

      {/* Execution KPI Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-4">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Records</p>
          <p className="text-xl font-bold text-white mt-1 font-mono">
            {(job.totalRecords || 0).toLocaleString()}
          </p>
        </div>

        <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-4">
          <p className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">Valid Records</p>
          <p className="text-xl font-bold text-emerald-400 mt-1 font-mono">
            {(job.successfulRecords || 0).toLocaleString()}
          </p>
        </div>

        <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-4">
          <p className="text-[10px] font-bold text-rose-400 uppercase tracking-wider">Invalid Records</p>
          <p className="text-xl font-bold text-rose-400 mt-1 font-mono">
            {(job.failedRecords || 0).toLocaleString()}
          </p>
        </div>

        <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-4">
          <p className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">Duplicates</p>
          <p className="text-xl font-bold text-amber-400 mt-1 font-mono">
            {(job.duplicateRecords || 0).toLocaleString()}
          </p>
        </div>

        <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-4">
          <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider">Execution Time</p>
          <p className="text-xl font-bold text-indigo-300 mt-1 font-mono">
            {job.durationMs ? `${(job.durationMs / 1000).toFixed(2)}s` : '-'}
          </p>
        </div>

        <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-4">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Error Logs</p>
          <p className="text-xl font-bold text-slate-300 mt-1 font-mono">
            {job.errorCount || 0}
          </p>
        </div>
      </div>

      {/* Pipeline Stage Timeline */}
      {job.operations && job.operations.length > 0 && (
        <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-5">
          <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4">
            Pipeline Stage Execution Sequence
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {job.operations.map((op) => (
              <div
                key={op.id}
                className="bg-slate-900/60 border border-slate-800 rounded-lg p-3 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white capitalize">
                    {op.operationOrder}. {op.operationName.replace(/_/g, ' ')}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-mono">
                    {op.status}
                  </span>
                </div>
                <div className="flex justify-between text-slate-400 font-mono text-[11px]">
                  <span>In: {op.recordsIn?.toLocaleString() || 0}</span>
                  <span>Out: {op.recordsOut?.toLocaleString() || 0}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tabs Navigation */}
      <div className="border-b border-slate-800 flex space-x-6 text-sm">
        <button
          onClick={() => setActiveTab('artifacts')}
          className={`pb-3 font-semibold transition-colors flex items-center gap-2 ${
            activeTab === 'artifacts'
              ? 'text-sky-400 border-b-2 border-sky-400'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Download className="w-4 h-4" />
          <span>Downloadable Results ({job.results?.length || 0})</span>
        </button>

        <button
          onClick={() => setActiveTab('errors')}
          className={`pb-3 font-semibold transition-colors flex items-center gap-2 ${
            activeTab === 'errors'
              ? 'text-sky-400 border-b-2 border-sky-400'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>Validation Error Logs ({job.errorCount || 0})</span>
        </button>

        <button
          onClick={() => setActiveTab('summary')}
          className={`pb-3 font-semibold transition-colors flex items-center gap-2 ${
            activeTab === 'summary'
              ? 'text-sky-400 border-b-2 border-sky-400'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <FileCheck2 className="w-4 h-4" />
          <span>Column Metrics Analysis</span>
        </button>
      </div>

      {/* TAB 1: Generated Artifacts & Results */}
      {activeTab === 'artifacts' && (
        <div className="space-y-4">
          {!job.results || job.results.length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-500">
              No artifacts generated yet. They will appear here once the pipeline finishes.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {job.results.map((res) => {
                const Icon = getArtifactIcon(res.fileType, res.fileName);
                return (
                  <div
                    key={res.id}
                    className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-4 flex flex-col justify-between hover:border-slate-600 transition-colors shadow-lg"
                  >
                    <div className="flex items-start space-x-3 mb-4">
                      <div className="p-2.5 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20 shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate" title={res.fileName}>
                          {res.fileName}
                        </p>
                        <p className="text-xs text-slate-400 font-mono mt-0.5">
                          {formatBytes(res.fileSize)}
                          {res.recordCount ? ` • ${res.recordCount.toLocaleString()} rows` : ''}
                        </p>
                        <span className="inline-block mt-2 text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 font-mono">
                          {res.fileType}
                        </span>
                      </div>
                    </div>

                    <a
                      href={`http://localhost:5000${res.downloadUrl}`}
                      className="w-full flex items-center justify-center space-x-1.5 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download File</span>
                    </a>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Error Logs */}
      {activeTab === 'errors' && (
        <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl overflow-hidden shadow-lg">
          {errors.length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-400">
              No validation errors recorded. All evaluated records passed successfully!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/60 border-b border-slate-700 text-slate-400">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Row #</th>
                    <th className="py-3 px-4 font-semibold">Column</th>
                    <th className="py-3 px-4 font-semibold">Error Code</th>
                    <th className="py-3 px-4 font-semibold">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-mono">
                  {errors.map((err) => (
                    <tr key={err.id} className="hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 text-slate-300">{err.rowNumber}</td>
                      <td className="py-2.5 px-4 text-sky-400">{err.columnName}</td>
                      <td className="py-2.5 px-4 text-rose-400">{err.errorCode}</td>
                      <td className="py-2.5 px-4 text-slate-300 font-sans">{err.errorMessage}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Column Summary Analysis */}
      {activeTab === 'summary' && (
        <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-5">
          {!summaryData?.columnSummaries ? (
            <div className="text-center py-12 text-xs text-slate-500">
              Summary metrics data not yet available for this job.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/60 border-b border-slate-700 text-slate-400">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Column</th>
                    <th className="py-3 px-4 font-semibold">Type</th>
                    <th className="py-3 px-4 font-semibold">Missing Values</th>
                    <th className="py-3 px-4 font-semibold">Unique Values</th>
                    <th className="py-3 px-4 font-semibold">Numeric Stats (Min / Max / Avg)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {Object.entries(summaryData.columnSummaries).map(([col, stats]) => (
                    <tr key={col} className="hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono font-medium text-white">{col}</td>
                      <td className="py-3 px-4 text-slate-400">
                        {stats.isNumeric ? (
                          <span className="text-sky-400">Numeric</span>
                        ) : (
                          <span className="text-slate-300">Text / Categorical</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-300 font-mono">
                        {stats.missingValues} ({stats.missingPercentage}%)
                      </td>
                      <td className="py-3 px-4 text-slate-300 font-mono">
                        {stats.uniqueValues.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-300">
                        {stats.numericMetrics ? (
                          <span>
                            Min: {stats.numericMetrics.min} | Max: {stats.numericMetrics.max} | Avg: {stats.numericMetrics.avg}
                          </span>
                        ) : (
                          <span className="text-slate-500">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default JobDetailsPage;
