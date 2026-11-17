import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Download,
  RotateCcw,
  Layers,
  ChevronRight,
  ShieldAlert,
  Loader2,
  RefreshCw,
  Archive,
  ArrowLeft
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
  const [retrying, setRetrying] = useState(false);

  const fetchJob = async () => {
    try {
      const res = await getJobDetails(id);
      if (res.success) {
        setJob(res.data);
        if (res.data.status?.toLowerCase() === 'completed') {
          try {
            const sumRes = await getJobSummary(id);
            if (sumRes.success) setSummaryData(sumRes.data);
          } catch {
            // Summary is optional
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
      if (job?.status?.toLowerCase() === 'processing' || job?.status?.toLowerCase() === 'queued') {
        fetchJob();
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [id, job?.status]);

  const handleRetry = async () => {
    try {
      setRetrying(true);
      await retryJob(id);
      fetchJob();
    } catch (err) {
      alert(`Retry failed: ${err.message}`);
    } finally {
      setRetrying(false);
    }
  };

  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  if (loading && !job) {
    return <div className="py-16 text-center text-xs text-app-muted">Loading job details...</div>;
  }

  if (!job) {
    return (
      <div className="py-16 text-center text-xs text-app-muted">
        <p>Job record not found.</p>
        <Link to="/history" className="text-primary hover:underline mt-2 inline-block">
          Return to History
        </Link>
      </div>
    );
  }

  const results = job.results || [];

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Navigation Breadcrumb & Actions */}
      <div className="flex items-center justify-between border-b border-[#D8DEE4] pb-3 text-xs">
        <div className="flex items-center space-x-2 text-app-muted">
          <Link to="/history" className="hover:text-app-text flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Processing History</span>
          </Link>
          <span>/</span>
          <span className="font-mono text-app-text font-semibold">{job.jobId || job.id}</span>
        </div>
        <div className="flex items-center space-x-2">
          {['failed', 'cancelled'].includes(job.status?.toLowerCase()) && (
            <button
              onClick={handleRetry}
              disabled={retrying}
              className="px-2.5 py-1 bg-primary hover:bg-primary-hover text-white font-medium rounded-xs transition-colors flex items-center gap-1.5"
            >
              <RotateCcw className={`w-3 h-3 ${retrying ? 'animate-spin' : ''}`} />
              <span>Retry Pipeline</span>
            </button>
          )}
          <button
            onClick={fetchJob}
            className="p-1 bg-white hover:bg-app-hover border border-[#D8DEE4] text-app-muted rounded-xs"
            title="Refresh"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Primary Header Card */}
      <div className="bg-white border border-[#D8DEE4] rounded-xs p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#EAECEF] pb-4">
          <div>
            <div className="flex items-center space-x-3">
              <h1 className="text-lg font-semibold text-app-text font-mono tracking-tight">
                {job.jobId || job.id}
              </h1>
              <StatusBadge status={job.status} />
            </div>
            <p className="text-xs text-app-muted mt-1">
              Source: <span className="font-medium text-app-text">{job.file?.originalName || 'In-memory source'}</span>
              {job.file?.fileSize && (
                <span className="font-mono ml-2 text-[11px]">({formatBytes(job.file.fileSize)})</span>
              )}
            </p>
          </div>

          <div className="flex items-center space-x-6 text-xs text-app-muted border-t sm:border-t-0 pt-2 sm:pt-0">
            <div>
              <span className="block text-[11px] text-[#8C959F]">Submitted</span>
              <span className="font-mono text-app-text">
                {job.createdAt ? new Date(job.createdAt).toLocaleTimeString() : '-'}
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-[#8C959F]">Retries</span>
              <span className="font-mono text-app-text">{job.retryCount || 0} / {job.maxRetries || 3}</span>
            </div>
            <div>
              <span className="block text-[11px] text-[#8C959F]">Engine</span>
              <span className="font-mono text-app-text">BullMQ Worker</span>
            </div>
          </div>
        </div>

        {/* Live Progress Bar */}
        <div>
          <ProgressBar
            progress={job.progress || 0}
            stage={job.currentStage || job.status}
            showLabel={true}
          />
        </div>

        {/* Failure banner if failed */}
        {job.errorMessage && (
          <div className="p-3 bg-[#FDF2F2] border border-[#FAC7C7] text-xs text-[#CF3A3A] rounded-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold">Execution Failure:</strong> {job.errorMessage}
            </div>
          </div>
        )}

        {/* Record Processing Counts Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-xs">
          <div className="p-2.5 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs">
            <span className="text-[11px] text-app-muted block">Total Ingested</span>
            <span className="text-base font-semibold font-mono text-app-text tabular-nums">
              {(job.totalRecords || 0).toLocaleString()}
            </span>
          </div>
          <div className="p-2.5 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs">
            <span className="text-[11px] text-app-muted block">Processed Records</span>
            <span className="text-base font-semibold font-mono text-app-text tabular-nums">
              {(job.processedRecords || 0).toLocaleString()}
            </span>
          </div>
          <div className="p-2.5 bg-[#EDF7F2] border border-[#BDE4D2] rounded-xs">
            <span className="text-[11px] text-[#16835D] block">Valid Cleaned</span>
            <span className="text-base font-semibold font-mono text-[#16835D] tabular-nums">
              {(job.validRecords != null ? job.validRecords : job.processedRecords || 0).toLocaleString()}
            </span>
          </div>
          <div className="p-2.5 bg-[#FDF2F2] border border-[#FAC7C7] rounded-xs">
            <span className="text-[11px] text-[#CF3A3A] block">Invalid / Quarantined</span>
            <span className="text-base font-semibold font-mono text-[#CF3A3A] tabular-nums">
              {(job.invalidRecords || 0).toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-[#D8DEE4] flex space-x-4 text-xs font-medium">
        <button
          onClick={() => setActiveTab('artifacts')}
          className={`pb-2 transition-colors border-b-2 -mb-[1px] ${
            activeTab === 'artifacts'
              ? 'border-primary text-app-text font-semibold'
              : 'border-transparent text-app-muted hover:text-app-text'
          }`}
        >
          Downloadable Artifacts ({results.length})
        </button>
        <button
          onClick={() => setActiveTab('operations')}
          className={`pb-2 transition-colors border-b-2 -mb-[1px] ${
            activeTab === 'operations'
              ? 'border-primary text-app-text font-semibold'
              : 'border-transparent text-app-muted hover:text-app-text'
          }`}
        >
          Pipeline Config ({job.jobOperations?.length || 0})
        </button>
        <button
          onClick={() => setActiveTab('errors')}
          className={`pb-2 transition-colors border-b-2 -mb-[1px] ${
            activeTab === 'errors'
              ? 'border-primary text-app-text font-semibold'
              : 'border-transparent text-app-muted hover:text-app-text'
          }`}
        >
          Quarantined Records ({errors.length})
        </button>
      </div>

      {/* Tab 1: Artifacts & Downloads */}
      {activeTab === 'artifacts' && (
        <div className="bg-white border border-[#D8DEE4] rounded-xs overflow-hidden">
          {results.length === 0 ? (
            <div className="py-12 text-center text-xs text-app-muted">
              {job.status?.toLowerCase() === 'completed'
                ? 'No artifacts generated for this job.'
                : 'Artifacts will appear here once the worker completes the pipeline.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D8DEE4] bg-[#FAFAFA] text-app-muted font-semibold uppercase tracking-wider text-[11px]">
                    <th className="py-2.5 px-4">Artifact Name</th>
                    <th className="py-2.5 px-4">File Type</th>
                    <th className="py-2.5 px-4">MIME Type</th>
                    <th className="py-2.5 px-4">File Size</th>
                    <th className="py-2.5 px-4">Generated</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECEF]">
                  {results.map((res) => (
                    <tr key={res.id} className="hover:bg-app-hover transition-colors">
                      <td className="py-2.5 px-4 font-mono font-medium text-app-text">
                        {res.fileName}
                      </td>
                      <td className="py-2.5 px-4 uppercase font-mono text-[11px] text-app-muted">
                        {res.fileType ? res.fileType.replace(/_/g, ' ') : '-'}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-app-muted">
                        {res.mimeType}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-app-muted">
                        {formatBytes(res.fileSize)}
                      </td>
                      <td className="py-2.5 px-4 text-app-muted font-mono tabular-nums text-[11px]">
                        {res.createdAt ? new Date(res.createdAt).toLocaleTimeString() : '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <a
                          href={res.downloadUrl}
                          download
                          className="inline-flex items-center space-x-1 px-2.5 py-1 bg-white hover:bg-app-hover border border-[#D8DEE4] text-primary font-medium rounded-xs text-[11px]"
                        >
                          <Download className="w-3 h-3" />
                          <span>Download</span>
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Operations Stack */}
      {activeTab === 'operations' && (
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-app-muted border-b border-[#D8DEE4] pb-2">
            Configured Processing Pipeline
          </div>
          {(!job.jobOperations || job.jobOperations.length === 0) ? (
            <div className="py-6 text-center text-xs text-app-muted">
              No operation metadata recorded.
            </div>
          ) : (
            <div className="space-y-2">
              {job.jobOperations.map((op, idx) => (
                <div key={op.id || idx} className="p-3 bg-[#FAFAFA] border border-[#D8DEE4] rounded-xs text-xs space-y-1">
                  <div className="flex items-center justify-between font-semibold text-app-text">
                    <span className="capitalize">{idx + 1}. {op.operationType ? op.operationType.replace(/_/g, ' ') : 'Operation'}</span>
                    <span className="font-mono text-[11px] text-app-muted">Sequence #{op.executionOrder || idx + 1}</span>
                  </div>
                  <pre className="text-[11px] font-mono text-app-muted bg-white p-2 border border-[#EAECEF] rounded-xs overflow-x-auto">
                    {JSON.stringify(op.parameters, null, 2)}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Quarantined Error Records */}
      {activeTab === 'errors' && (
        <div className="bg-white border border-[#D8DEE4] rounded-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-[#D8DEE4] bg-[#FAFAFA] text-xs font-semibold uppercase tracking-wider text-app-muted">
            Quarantine Audit Log ({errors.length})
          </div>
          {errors.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#16835D]">
              <CheckCircle2 className="w-6 h-6 mx-auto mb-2 text-[#16835D]" />
              <span>Zero records failed validation rules in this run.</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D8DEE4] bg-[#FAFAFA] text-app-muted font-semibold uppercase tracking-wider text-[11px]">
                    <th className="py-2 px-4">Row #</th>
                    <th className="py-2 px-4">Column Name</th>
                    <th className="py-2 px-4">Offending Value</th>
                    <th className="py-2 px-4">Reason for Quarantine</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECEF]">
                  {errors.map((err) => (
                    <tr key={err.id} className="hover:bg-[#FDF2F2]/40 transition-colors">
                      <td className="py-2 px-4 font-mono tabular-nums text-app-muted">
                        {err.rowNumber}
                      </td>
                      <td className="py-2 px-4 font-mono font-medium text-app-text">
                        {err.columnName || '-'}
                      </td>
                      <td className="py-2 px-4 font-mono text-[11px] text-[#CF3A3A] max-w-xs truncate">
                        {err.invalidValue || '(empty)'}
                      </td>
                      <td className="py-2 px-4 text-app-muted">
                        {err.errorMessage}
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
