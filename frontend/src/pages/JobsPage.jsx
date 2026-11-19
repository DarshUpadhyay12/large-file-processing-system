import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  Search,
  RefreshCw,
  Download,
  RotateCcw,
  XCircle,
  CheckCircle2,
  AlertTriangle,
  Play,
  Clock,
  ChevronLeft,
  ChevronRight,
  X,
  FileSpreadsheet,
  FileText,
  Archive,
  ArrowRight,
  Sparkles,
  FileCode,
  FolderDown
} from 'lucide-react';
import {
  getJobs,
  getJobDetails,
  getJobErrors,
  retryJob,
  cancelJob
} from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { ProgressBar } from '../components/ProgressBar';

export const JobsPage = () => {
  const { id: urlJobId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // List State
  const [jobs, setJobs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  // Selected Job Inspector State
  const [selectedJobId, setSelectedJobId] = useState(urlJobId || null);
  const [selectedJob, setSelectedJob] = useState(null);
  const [jobErrors, setJobErrors] = useState([]);
  const [inspectorTab, setInspectorTab] = useState('artifacts');
  const [loadingInspector, setLoadingInspector] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  // Sync urlJobId with selectedJobId
  useEffect(() => {
    if (urlJobId) {
      setSelectedJobId(urlJobId);
    }
  }, [urlJobId]);

  // Fetch Jobs List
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
        // If no job is selected and there are jobs, select the first one on desktop
        if (!selectedJobId && res.data.length > 0 && window.innerWidth >= 1024) {
          setSelectedJobId(res.data[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to fetch jobs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
    const interval = setInterval(fetchJobs, 4000);
    return () => clearInterval(interval);
  }, [pagination.page, statusFilter]);

  // Fetch Selected Job Inspector Data
  const fetchSelectedJobData = async (jobId) => {
    if (!jobId) {
      setSelectedJob(null);
      setJobErrors([]);
      return;
    }
    try {
      setLoadingInspector(true);
      const [jobRes, errRes] = await Promise.all([
        getJobDetails(jobId).catch(() => null),
        getJobErrors(jobId, 1, 50).catch(() => null)
      ]);
      if (jobRes?.success) setSelectedJob(jobRes.data);
      if (errRes?.success) setJobErrors(errRes.data);
    } catch (err) {
      console.error('Inspector fetch error:', err);
    } finally {
      setLoadingInspector(false);
    }
  };

  useEffect(() => {
    fetchSelectedJobData(selectedJobId);
    if (!selectedJobId) return;

    // Polling if job is active
    const pollInterval = setInterval(() => {
      if (selectedJob?.status?.toLowerCase() === 'processing' || selectedJob?.status?.toLowerCase() === 'queued') {
        fetchSelectedJobData(selectedJobId);
      }
    }, 2000);
    return () => clearInterval(pollInterval);
  }, [selectedJobId, selectedJob?.status]);

  const handleSelectJob = (jobId) => {
    setSelectedJobId(jobId);
    navigate(`/jobs/${jobId}`, { replace: true });
  };

  const handleCloseInspector = () => {
    setSelectedJobId(null);
    setSelectedJob(null);
    navigate('/jobs', { replace: true });
  };

  const handleRetry = async (jobId) => {
    try {
      setActionLoading(true);
      await retryJob(jobId);
      fetchJobs();
      if (selectedJobId === jobId) fetchSelectedJobData(jobId);
    } catch (err) {
      alert(`Retry failed: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancel = async (jobId) => {
    if (!window.confirm('Cancel this running/queued job?')) return;
    try {
      setActionLoading(true);
      await cancelJob(jobId);
      fetchJobs();
      if (selectedJobId === jobId) fetchSelectedJobData(jobId);
    } catch (err) {
      alert(`Cancel failed: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  const getFriendlyFileLabel = (fileName = '', fileType = '') => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    if (ext === 'xlsx') return { title: 'Cleaned Excel Spreadsheet', icon: FileSpreadsheet, color: 'text-[#16835D]' };
    if (ext === 'csv') return { title: 'Cleaned CSV File', icon: FileText, color: 'text-primary' };
    if (ext === 'pdf') return { title: 'PDF Executive Report', icon: FileText, color: 'text-[#C47A19]' };
    if (ext === 'zip') return { title: 'All Results Bundle (ZIP)', icon: Archive, color: 'text-[#7C3AED]' };
    if (ext === 'json') return { title: 'Structured JSON Records', icon: FileCode, color: 'text-app-text' };
    return { title: fileName, icon: FileText, color: 'text-app-muted' };
  };

  const filteredJobs = jobs.filter((job) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    const id = (job.jobId || job.id || '').toLowerCase();
    const name = (job.file?.originalName || '').toLowerCase();
    return id.includes(q) || name.includes(q);
  });

  const zipResult = selectedJob?.results?.find((r) => r.fileName?.endsWith('.zip'));

  return (
    <div className="space-y-4">
      {/* Header & Controls Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#D8DEE4] pb-3">
        <div>
          <h1 className="text-xl font-semibold text-app-text tracking-tight">Jobs & Downloads Hub</h1>
          <p className="text-xs text-app-muted mt-0.5">
            Monitor real-time processing, download cleaned files, and inspect any errors caught by the validation rules.
          </p>
        </div>

        <div className="flex items-center space-x-2 text-xs">
          <Link
            to="/"
            className="px-3 py-1.5 bg-primary hover:bg-primary-hover text-white font-medium rounded-xs transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <span>+ Process New File</span>
          </Link>
          <button
            onClick={fetchJobs}
            className="flex items-center space-x-1 px-3 py-1.5 bg-white hover:bg-app-hover border border-[#D8DEE4] text-app-text font-medium rounded-xs transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-app-muted ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white border border-[#D8DEE4] rounded-xs p-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 text-app-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by Job ID or File name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#FAFAFA] border border-[#D8DEE4] rounded-xs pl-8 pr-3 py-1.5 text-xs text-app-text focus:outline-none focus:bg-white focus:border-primary"
          />
        </div>

        {/* Status Filter Buttons */}
        <div className="flex items-center space-x-1 overflow-x-auto w-full sm:w-auto">
          {[
            { id: '', label: 'All Runs' },
            { id: 'processing', label: 'Processing' },
            { id: 'queued', label: 'Queued' },
            { id: 'completed', label: 'Completed' },
            { id: 'failed', label: 'Failed' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setStatusFilter(tab.id);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-xs transition-colors ${
                statusFilter === tab.id
                  ? 'bg-app-text text-white'
                  : 'bg-white hover:bg-app-hover border border-[#D8DEE4] text-app-muted'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Area: Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Jobs Table */}
        <div className={`${selectedJob ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white border border-[#D8DEE4] rounded-xs overflow-hidden transition-all`}>
          <div className="px-4 py-2.5 border-b border-[#D8DEE4] bg-[#FAFAFA] text-xs font-semibold uppercase tracking-wider text-app-muted flex items-center justify-between">
            <span>Processing Jobs ({filteredJobs.length})</span>
            <span className="font-mono text-[11px] text-app-muted">Live Auto-Update: 4s</span>
          </div>

          {loading && jobs.length === 0 ? (
            <div className="py-12 text-center text-xs text-app-muted">Loading pipeline runs...</div>
          ) : filteredJobs.length === 0 ? (
            <div className="py-12 text-center text-xs text-app-muted space-y-3">
              <p className="font-medium text-app-text">No processing jobs found.</p>
              <p className="text-[11px] text-app-muted">You can upload a file and run a pipeline in the Studio.</p>
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary text-white text-xs font-medium rounded-xs hover:bg-primary-hover"
              >
                <span>Go to Processing Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#D8DEE4] bg-[#FAFAFA] text-app-muted font-semibold uppercase tracking-wider text-[11px]">
                    <th className="py-2 px-3">Job ID</th>
                    <th className="py-2 px-3">File Processed</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Progress</th>
                    <th className="py-2 px-3">Rows</th>
                    <th className="py-2 px-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECEF]">
                  {filteredJobs.map((job) => {
                    const isSelected = selectedJobId === job.id;

                    return (
                      <tr
                        key={job.id}
                        onClick={() => handleSelectJob(job.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-primary-subtle border-l-2 border-primary' : 'hover:bg-app-hover'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-mono font-medium text-app-text">
                          <span className={isSelected ? 'text-primary font-bold' : ''}>
                            {job.jobId || job.id.substring(0, 8)}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-app-text max-w-xs truncate" title={job.file?.originalName}>
                          {job.file?.originalName || 'In-memory source'}
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusBadge status={job.status} />
                        </td>
                        <td className="py-2.5 px-3 w-32">
                          <ProgressBar progress={job.progress} showLabel={false} />
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-app-muted">
                          {job.processedRecords != null
                            ? job.processedRecords.toLocaleString()
                            : (job.totalRecords || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span className="text-[11px] font-medium text-primary hover:underline">
                            {isSelected ? 'Viewing' : 'Inspect →'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination Footer */}
          <div className="px-4 py-2 border-t border-[#D8DEE4] bg-[#FAFAFA] flex items-center justify-between text-xs text-app-muted">
            <span>
              Page <strong className="font-mono text-app-text">{pagination.page}</strong> of{' '}
              <strong className="font-mono text-app-text">{pagination.totalPages || 1}</strong>
            </span>
            <div className="flex items-center space-x-1">
              <button
                onClick={() => setPagination((p) => ({ ...p, page: Math.max(1, p.page - 1) }))}
                disabled={pagination.page <= 1}
                className="p-1 bg-white border border-[#D8DEE4] rounded-xs disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setPagination((p) => ({ ...p, page: Math.min(p.totalPages, p.page + 1) }))}
                disabled={pagination.page >= pagination.totalPages}
                className="p-1 bg-white border border-[#D8DEE4] rounded-xs disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Selected Job Inspector Panel */}
        {selectedJob && (
          <div className="lg:col-span-5 bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-4 shadow-sm self-start sticky top-16">
            {/* Header */}
            <div className="flex items-start justify-between border-b border-[#EAECEF] pb-3">
              <div>
                <div className="flex items-center space-x-2">
                  <h3 className="font-mono font-bold text-app-text text-sm">
                    {selectedJob.jobId || selectedJob.id}
                  </h3>
                  <StatusBadge status={selectedJob.status} />
                </div>
                <p className="text-[11px] text-app-muted mt-0.5 truncate">
                  Source: <strong className="text-app-text">{selectedJob.file?.originalName}</strong>
                </p>
              </div>

              <div className="flex items-center space-x-1.5">
                {['failed', 'cancelled'].includes(selectedJob.status?.toLowerCase()) && (
                  <button
                    onClick={() => handleRetry(selectedJob.id)}
                    disabled={actionLoading}
                    className="px-2 py-0.5 bg-primary hover:bg-primary-hover text-white text-[11px] font-medium rounded-xs flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Retry</span>
                  </button>
                )}
                {['processing', 'queued'].includes(selectedJob.status?.toLowerCase()) && (
                  <button
                    onClick={() => handleCancel(selectedJob.id)}
                    disabled={actionLoading}
                    className="px-2 py-0.5 bg-white hover:bg-[#FDF2F2] border border-[#D8DEE4] text-[#CF3A3A] text-[11px] font-medium rounded-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  onClick={handleCloseInspector}
                  className="p-1 hover:bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs text-app-muted cursor-pointer"
                  title="Close Panel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Live Progress Bar */}
            <div>
              <ProgressBar
                progress={selectedJob.progress || 0}
                stage={selectedJob.currentStage || selectedJob.status}
                showLabel={true}
              />
            </div>

            {/* Prominent ZIP Download Button if completed */}
            {zipResult && selectedJob.status?.toLowerCase() === 'completed' && (
              <a
                href={zipResult.downloadUrl}
                download
                className="w-full flex items-center justify-center space-x-2 py-2 bg-[#16835D] hover:bg-[#137150] text-white font-semibold text-xs rounded-xs shadow-sm transition-colors cursor-pointer"
              >
                <FolderDown className="w-4 h-4" />
                <span>Download All Files (ZIP Package • {formatBytes(zipResult.fileSize)})</span>
              </a>
            )}

            {/* Error banner if failed */}
            {selectedJob.errorMessage && (
              <div className="p-2.5 bg-[#FDF2F2] border border-[#FAC7C7] text-xs text-[#CF3A3A] rounded-xs flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-semibold">Failure Reason:</strong> {selectedJob.errorMessage}
                </div>
              </div>
            )}

            {/* Plain-English Statistics Row */}
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs">
                <span className="text-[10px] text-app-muted block">Total Processed</span>
                <span className="font-mono font-semibold text-app-text tabular-nums text-sm">
                  {(selectedJob.processedRecords || 0).toLocaleString()}
                </span>
              </div>
              <div className="p-2 bg-[#EDF7F2] border border-[#BDE4D2] rounded-xs">
                <span className="text-[10px] text-[#16835D] block">Clean Records</span>
                <span className="font-mono font-semibold text-[#16835D] tabular-nums text-sm">
                  {(selectedJob.validRecords != null ? selectedJob.validRecords : selectedJob.processedRecords || 0).toLocaleString()}
                </span>
              </div>
              <div className="p-2 bg-[#FDF2F2] border border-[#FAC7C7] rounded-xs">
                <span className="text-[10px] text-[#CF3A3A] block">Errors Caught</span>
                <span className="font-mono font-semibold text-[#CF3A3A] tabular-nums text-sm">
                  {(selectedJob.invalidRecords || 0).toLocaleString()}
                </span>
              </div>
            </div>

            {/* Tab Navigation */}
            <div className="border-b border-[#D8DEE4] flex space-x-3 text-xs font-medium">
              <button
                onClick={() => setInspectorTab('artifacts')}
                className={`pb-1.5 border-b-2 -mb-[1px] transition-colors cursor-pointer ${
                  inspectorTab === 'artifacts'
                    ? 'border-primary text-app-text font-semibold'
                    : 'border-transparent text-app-muted hover:text-app-text'
                }`}
              >
                Generated Files ({selectedJob.results?.length || 0})
              </button>
              <button
                onClick={() => setInspectorTab('errors')}
                className={`pb-1.5 border-b-2 -mb-[1px] transition-colors cursor-pointer ${
                  inspectorTab === 'errors'
                    ? 'border-primary text-app-text font-semibold'
                    : 'border-transparent text-app-muted hover:text-app-text'
                }`}
              >
                Error Log ({jobErrors.length})
              </button>
              <button
                onClick={() => setInspectorTab('pipeline')}
                className={`pb-1.5 border-b-2 -mb-[1px] transition-colors cursor-pointer ${
                  inspectorTab === 'pipeline'
                    ? 'border-primary text-app-text font-semibold'
                    : 'border-transparent text-app-muted hover:text-app-text'
                }`}
              >
                Rules Applied
              </button>
            </div>

            {/* Tab 1: Downloads / Artifacts */}
            {inspectorTab === 'artifacts' && (
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {(!selectedJob.results || selectedJob.results.length === 0) ? (
                  <div className="py-6 text-center text-xs text-app-muted">
                    {selectedJob.status?.toLowerCase() === 'completed'
                      ? 'No output files generated.'
                      : 'Cleaned files will appear here once the worker finishes.'}
                  </div>
                ) : (
                  selectedJob.results.map((r) => {
                    const fileInfo = getFriendlyFileLabel(r.fileName, r.fileType);
                    const IconComponent = fileInfo.icon;

                    return (
                      <div
                        key={r.id}
                        className="p-2.5 bg-[#FAFAFA] border border-[#D8DEE4] rounded-xs flex items-center justify-between text-xs hover:bg-[#F5F6F7]"
                      >
                        <div className="flex items-center space-x-2.5 truncate mr-2">
                          <IconComponent className={`w-4 h-4 shrink-0 ${fileInfo.color}`} />
                          <div className="truncate">
                            <span className="font-semibold text-app-text block truncate text-xs">
                              {fileInfo.title}
                            </span>
                            <span className="text-[10px] text-app-muted font-mono block truncate">
                              {r.fileName} • {formatBytes(r.fileSize)}
                            </span>
                          </div>
                        </div>

                        <a
                          href={r.downloadUrl}
                          download
                          className="px-2.5 py-1 bg-white hover:bg-app-hover border border-[#D8DEE4] text-primary font-medium rounded-xs text-[11px] shrink-0 flex items-center gap-1 shadow-xs cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>Download</span>
                        </a>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Tab 2: Quarantined Error Logs */}
            {inspectorTab === 'errors' && (
              <div className="max-h-72 overflow-y-auto">
                {jobErrors.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#16835D]">
                    <CheckCircle2 className="w-5 h-5 mx-auto mb-1 text-[#16835D]" />
                    <span className="font-medium">No errors found! Every single row passed the rules.</span>
                  </div>
                ) : (
                  <div className="divide-y divide-[#EAECEF] border border-[#D8DEE4] rounded-xs text-[11px]">
                    {jobErrors.map((err) => (
                      <div key={err.id} className="p-2 space-y-0.5 hover:bg-[#FDF2F2]/40">
                        <div className="flex justify-between font-mono">
                          <span className="font-semibold text-app-text">Row #{err.rowNumber}</span>
                          <span className="text-app-muted">Column: {err.columnName || 'Field'}</span>
                        </div>
                        <p className="text-[#CF3A3A] font-medium">{err.errorMessage}</p>
                        {err.invalidValue && (
                          <p className="text-[10px] text-app-muted font-mono truncate">
                            Offending text: "{err.invalidValue}"
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 3: Pipeline Operations */}
            {inspectorTab === 'pipeline' && (
              <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
                {(!selectedJob.jobOperations || selectedJob.jobOperations.length === 0) ? (
                  <div className="py-6 text-center text-xs text-app-muted">
                    No operations recorded.
                  </div>
                ) : (
                  selectedJob.jobOperations.map((op, idx) => (
                    <div key={idx} className="p-2 bg-[#FAFAFA] border border-[#D8DEE4] rounded-xs text-[11px]">
                      <span className="font-semibold capitalize text-app-text block">
                        Step {idx + 1}: {op.operationType?.replace(/_/g, ' ')}
                      </span>
                      <pre className="font-mono text-app-muted mt-1 bg-white p-1.5 border border-[#EAECEF] rounded-xs overflow-x-auto text-[10px]">
                        {JSON.stringify(op.parameters, null, 2)}
                      </pre>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default JobsPage;
