import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  UploadCloud,
  Play,
  FileText,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Database,
  Clock,
  CheckCircle,
  XCircle,
  ArrowRight,
  Plus,
  Trash2,
  Loader2,
  Cpu
} from 'lucide-react';
import {
  uploadFile,
  getFiles,
  getFileDetails,
  createProcessingJob,
  getJobMetrics
} from '../api/client';
import { MetricCard } from '../components/MetricCard';
import { ProgressBar } from '../components/ProgressBar';

export const StudioPage = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  // System KPI Metrics
  const [metrics, setMetrics] = useState({
    totalJobs: 0,
    activeJobs: 0,
    completedJobs: 0,
    failedJobs: 0,
    totalFiles: 0,
    successRate: 0
  });

  // Stored Files
  const [files, setFiles] = useState([]);
  const [selectedFileId, setSelectedFileId] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);

  // Ingestion State
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState(null);

  // Operations Configuration State
  const [cleaning, setCleaning] = useState({
    enabled: true,
    trimWhitespace: true,
    normalizeEmail: true,
    normalizeDates: true,
    fillEmptyPhone: false
  });

  const [validation, setValidation] = useState({
    enabled: true,
    requiredFields: [],
    emailFields: [],
    phoneFields: []
  });

  const [deduplication, setDeduplication] = useState({
    enabled: false,
    columns: [],
    caseSensitive: false,
    keep: 'first'
  });

  const [filtering, setFiltering] = useState({
    enabled: false,
    logic: 'AND',
    conditions: [{ column: '', operator: 'eq', value: '' }]
  });

  const [sorting, setSorting] = useState({
    enabled: false,
    column: '',
    direction: 'asc',
    dataType: 'text'
  });

  const [summary, setSummary] = useState({ enabled: true });
  const [outputFormats, setOutputFormats] = useState(['csv', 'xlsx', 'json', 'pdf', 'zip']);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [submittedJob, setSubmittedJob] = useState(null);

  // Fetch metrics & stored files on mount
  const loadInitialData = async () => {
    try {
      const [mRes, fRes] = await Promise.all([
        getJobMetrics().catch(() => null),
        getFiles(1, 50).catch(() => null)
      ]);
      if (mRes?.success) setMetrics(mRes.data);
      if (fRes?.success && fRes.data?.length > 0) {
        setFiles(fRes.data);
        if (!selectedFileId) setSelectedFileId(fRes.data[0].id);
      }
    } catch (err) {
      console.error('Initial data load error:', err);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  // Fetch details when selectedFileId changes
  useEffect(() => {
    if (!selectedFileId) return;
    const fetchDetails = async () => {
      try {
        const res = await getFileDetails(selectedFileId);
        if (res.success) {
          setSelectedFile(res.data);
          const cols = res.data.columnHeaders || [];
          if (cols.length > 0) {
            const emailCol = cols.find((c) => /email/i.test(c));
            const phoneCol = cols.find((c) => /phone|mobile/i.test(c));
            if (emailCol) {
              setValidation((p) => ({
                ...p,
                emailFields: [emailCol],
                requiredFields: p.requiredFields.includes(emailCol) ? p.requiredFields : [...p.requiredFields, emailCol]
              }));
              setDeduplication((p) => ({ ...p, columns: [emailCol] }));
            }
            if (phoneCol) {
              setValidation((p) => ({ ...p, phoneFields: [phoneCol] }));
            }
            setSorting((p) => ({ ...p, column: cols[0] }));
            setFiltering((p) => ({
              ...p,
              conditions: [{ column: cols[0], operator: 'eq', value: '' }]
            }));
          }
        }
      } catch (err) {
        console.error('File details fetch error:', err);
      }
    };
    fetchDetails();
  }, [selectedFileId]);

  // Upload handler
  const handleFileUpload = async (file) => {
    const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    if (!['.csv', '.xlsx'].includes(ext)) {
      setUploadError(`Invalid format '${ext}'. Please upload a CSV (.csv) or Excel (.xlsx) file.`);
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      setUploadError('File size exceeds 500 MB limit.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setUploadError(null);

    try {
      const res = await uploadFile(file, (pe) => {
        if (pe.total) setUploadProgress(Math.round((pe.loaded * 100) / pe.total));
      });

      if (res.success) {
        setFiles((prev) => [res.data, ...prev]);
        setSelectedFileId(res.data.id);
        setSelectedFile(res.data);
      } else {
        setUploadError(res.error || 'Upload failed');
      }
    } catch (err) {
      setUploadError(err.response?.data?.error || err.message || 'Upload error');
    } finally {
      setUploading(false);
    }
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(e.type === 'dragenter' || e.type === 'dragover');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files?.[0]) handleFileUpload(e.dataTransfer.files[0]);
  };

  const toggleOutputFormat = (fmt) => {
    if (outputFormats.includes(fmt)) {
      if (outputFormats.length === 1) return;
      setOutputFormats(outputFormats.filter((f) => f !== fmt));
    } else {
      setOutputFormats([...outputFormats, fmt]);
    }
  };

  const handleConditionChange = (idx, field, val) => {
    const updated = [...filtering.conditions];
    updated[idx][field] = val;
    setFiltering({ ...filtering, conditions: updated });
  };

  const addCondition = () => {
    const defaultCol = selectedFile?.columnHeaders?.[0] || '';
    setFiltering({
      ...filtering,
      conditions: [...filtering.conditions, { column: defaultCol, operator: 'eq', value: '' }]
    });
  };

  const removeCondition = (idx) => {
    if (filtering.conditions.length === 1) return;
    setFiltering({
      ...filtering,
      conditions: filtering.conditions.filter((_, i) => i !== idx)
    });
  };

  // Pipeline execution
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFileId) {
      setSubmitError('Please select or upload a dataset first.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setSubmittedJob(null);

    const operations = [];

    if (deduplication.enabled) {
      operations.push({
        type: 'deduplication',
        parameters: {
          columns: deduplication.columns.length > 0 ? deduplication.columns : (selectedFile?.columnHeaders || []),
          keep: deduplication.keep,
          caseSensitive: deduplication.caseSensitive
        }
      });
    }

    if (cleaning.enabled) {
      operations.push({
        type: 'cleaning',
        parameters: {
          trimWhitespace: cleaning.trimWhitespace,
          normalizeEmail: cleaning.normalizeEmail,
          normalizeDates: cleaning.normalizeDates,
          fillEmptyPhone: cleaning.fillEmptyPhone
        }
      });
    }

    if (validation.enabled) {
      operations.push({
        type: 'validation',
        parameters: {
          requiredColumns: validation.requiredFields,
          validateEmails: validation.emailFields.length > 0,
          validatePhones: validation.phoneFields.length > 0
        }
      });
    }

    if (filtering.enabled && filtering.conditions.length > 0) {
      operations.push({
        type: 'filtering',
        parameters: {
          conditions: filtering.conditions.filter((c) => c.column && c.value !== ''),
          logic: filtering.logic
        }
      });
    }

    if (sorting.enabled && sorting.column) {
      operations.push({
        type: 'sorting',
        parameters: {
          column: sorting.column,
          direction: sorting.direction.toUpperCase(),
          dataType: sorting.dataType
        }
      });
    }

    if (summary.enabled) {
      operations.push({
        type: 'summary',
        parameters: { columns: selectedFile?.columnHeaders || [] }
      });
    }

    const payload = {
      fileId: selectedFileId,
      jobType: 'csv_excel_processing',
      operations,
      outputFormats
    };

    try {
      const res = await createProcessingJob(payload);
      if (res.success && res.data) {
        setSubmittedJob(res.data);
        // Navigate directly to the Jobs Hub with this job active
        navigate(`/jobs/${res.data.id}`);
      } else {
        setSubmitError(res.error || 'Job creation failed.');
      }
    } catch (err) {
      setSubmitError(err.response?.data?.error || err.message || 'Job submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const columns = selectedFile?.columnHeaders || [];

  return (
    <div className="space-y-6">
      {/* KPI Overview Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <MetricCard title="Total Jobs" value={metrics.totalJobs} subtitle="All recorded pipelines" icon={FileText} />
        <MetricCard title="Active" value={metrics.activeJobs} subtitle="Processing now" icon={Play} />
        <MetricCard title="Completed" value={metrics.completedJobs} subtitle={`${metrics.successRate}% success rate`} icon={CheckCircle2} />
        <MetricCard title="Failed" value={metrics.failedJobs} subtitle="Recoverable errors" icon={XCircle} />
        <MetricCard title="Datasets" value={metrics.totalFiles} subtitle="Stored on disk" icon={Database} />
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-3.5 flex flex-col justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-app-muted">Quick Jump</span>
          <Link
            to="/jobs"
            className="text-xs font-medium text-primary hover:underline flex items-center gap-1 mt-1"
          >
            <span>View All Jobs & Results</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <span className="text-[10px] text-app-muted">Real-time status & downloads</span>
        </div>
      </div>

      {/* Main Studio Form */}
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Step 1: Ingest & Select Dataset */}
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#D8DEE4] pb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-app-muted">
              Step 1: Ingest or Select Dataset
            </span>
            <span className="text-xs text-app-muted">
              Supported: <strong className="font-mono text-app-text">.csv, .xlsx</strong> (Max 500 MB)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Drag & Drop Upload Zone */}
            <div
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border border-dashed rounded-xs p-5 text-center cursor-pointer transition-colors ${
                dragActive ? 'border-primary bg-primary-subtle' : 'border-[#D8DEE4] hover:border-[#8C959F]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
              />
              <UploadCloud className="w-5 h-5 text-app-muted mx-auto mb-1" />
              <p className="text-xs font-medium text-app-text">
                <span className="text-primary hover:underline">Upload file</span> or drop here
              </p>
              <p className="text-[10px] text-app-muted mt-0.5">Streams to disk without loading into RAM</p>
            </div>

            {/* Pick from Existing Stored Files */}
            <div className="md:col-span-2 space-y-2 text-xs">
              <label className="block text-xs font-medium text-app-text">
                Or select from existing stored datasets ({files.length} available):
              </label>
              <select
                value={selectedFileId}
                onChange={(e) => setSelectedFileId(e.target.value)}
                className="w-full bg-white border border-[#D8DEE4] rounded-xs px-2.5 py-1.5 text-xs text-app-text focus:outline-none focus:border-primary"
              >
                {files.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.originalName} ({f.fileExtension.toUpperCase()} - {(f.fileSize / 1024).toFixed(1)} KB)
                  </option>
                ))}
              </select>

              {uploading && (
                <div className="p-2 bg-[#FAFAFA] border border-[#D8DEE4] rounded-xs space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span>Uploading dataset...</span>
                    <span className="font-mono">{uploadProgress}%</span>
                  </div>
                  <ProgressBar progress={uploadProgress} showLabel={false} />
                </div>
              )}

              {uploadError && (
                <div className="p-2 bg-[#FDF2F2] border border-[#FAC7C7] text-xs text-[#CF3A3A] rounded-xs flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              {/* Detected Schema Tags */}
              {columns.length > 0 && (
                <div className="pt-1.5">
                  <span className="text-[11px] font-medium text-app-muted block mb-1">
                    Detected Schema ({columns.length} columns):
                  </span>
                  <div className="flex flex-wrap gap-1 max-h-16 overflow-y-auto">
                    {columns.map((col, idx) => (
                      <span key={idx} className="px-1.5 py-0.2 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs font-mono text-[10px] text-app-text">
                        {col}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Step 2: Configure 6 Pipeline Operations */}
        <div className="space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-app-muted border-b border-[#D8DEE4] pb-1 flex justify-between items-center">
            <span>Step 2: Processing Pipeline Operations</span>
            <span className="text-[11px] font-normal normal-case text-app-muted">Select desired operations to execute in one job</span>
          </div>

          {/* Operation 1: Duplicate Removal */}
          <div className="bg-white border border-[#D8DEE4] rounded-xs p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <label className="flex items-center space-x-2 text-xs font-semibold text-app-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={deduplication.enabled}
                  onChange={(e) => setDeduplication({ ...deduplication, enabled: e.target.checked })}
                  className="rounded-xs border-[#D8DEE4] text-primary w-3.5 h-3.5"
                />
                <span>1. Duplicate Removal</span>
              </label>
              <span className="text-[11px] text-app-muted">Identifies and quarantines duplicate rows</span>
            </div>

            {deduplication.enabled && (
              <div className="pt-2 border-t border-[#F5F6F7] grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-[11px] text-app-muted block mb-1">Compare Columns</span>
                  <div className="max-h-20 overflow-y-auto border border-[#D8DEE4] p-1.5 rounded-xs bg-[#FAFAFA] space-y-1">
                    {columns.map((c) => (
                      <label key={c} className="flex items-center space-x-1.5 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={deduplication.columns.includes(c)}
                          onChange={(e) => {
                            const updated = e.target.checked
                              ? [...deduplication.columns, c]
                              : deduplication.columns.filter((col) => col !== c);
                            setDeduplication({ ...deduplication, columns: updated });
                          }}
                          className="rounded-xs w-3 h-3 text-primary"
                        />
                        <span className="font-mono">{c}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] text-app-muted block mb-1">Keep Occurrence</span>
                  <select
                    value={deduplication.keep}
                    onChange={(e) => setDeduplication({ ...deduplication, keep: e.target.value })}
                    className="w-full bg-white border border-[#D8DEE4] rounded-xs px-2 py-1 text-xs"
                  >
                    <option value="first">Keep First Occurrence</option>
                    <option value="last">Keep Last Occurrence</option>
                  </select>
                </div>

                <div className="flex items-center pt-3">
                  <label className="flex items-center space-x-1.5 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deduplication.caseSensitive}
                      onChange={(e) => setDeduplication({ ...deduplication, caseSensitive: e.target.checked })}
                      className="rounded-xs w-3.5 h-3.5 text-primary"
                    />
                    <span>Case-Sensitive Comparison</span>
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Operation 2: Data Cleaning */}
          <div className="bg-white border border-[#D8DEE4] rounded-xs p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <label className="flex items-center space-x-2 text-xs font-semibold text-app-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={cleaning.enabled}
                  onChange={(e) => setCleaning({ ...cleaning, enabled: e.target.checked })}
                  className="rounded-xs border-[#D8DEE4] text-primary w-3.5 h-3.5"
                />
                <span>2. Data Cleaning & Normalization</span>
              </label>
              <span className="text-[11px] text-app-muted">Sanitizes text and normalizes ISO dates</span>
            </div>

            {cleaning.enabled && (
              <div className="pt-2 border-t border-[#F5F6F7] grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cleaning.trimWhitespace}
                    onChange={(e) => setCleaning({ ...cleaning, trimWhitespace: e.target.checked })}
                    className="rounded-xs w-3.5 h-3.5 text-primary"
                  />
                  <span>Trim Spaces</span>
                </label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cleaning.normalizeEmail}
                    onChange={(e) => setCleaning({ ...cleaning, normalizeEmail: e.target.checked })}
                    className="rounded-xs w-3.5 h-3.5 text-primary"
                  />
                  <span>Lowercase Emails</span>
                </label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cleaning.normalizeDates}
                    onChange={(e) => setCleaning({ ...cleaning, normalizeDates: e.target.checked })}
                    className="rounded-xs w-3.5 h-3.5 text-primary"
                  />
                  <span>Normalize ISO Dates</span>
                </label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cleaning.fillEmptyPhone}
                    onChange={(e) => setCleaning({ ...cleaning, fillEmptyPhone: e.target.checked })}
                    className="rounded-xs w-3.5 h-3.5 text-primary"
                  />
                  <span>Fill Empty Phone (N/A)</span>
                </label>
              </div>
            )}
          </div>

          {/* Operation 3: Data Validation */}
          <div className="bg-white border border-[#D8DEE4] rounded-xs p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <label className="flex items-center space-x-2 text-xs font-semibold text-app-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={validation.enabled}
                  onChange={(e) => setValidation({ ...validation, enabled: e.target.checked })}
                  className="rounded-xs border-[#D8DEE4] text-primary w-3.5 h-3.5"
                />
                <span>3. Data Validation & Error Quarantine</span>
              </label>
              <span className="text-[11px] text-app-muted">Quarantines bad rows with specific error reasons</span>
            </div>

            {validation.enabled && (
              <div className="pt-2 border-t border-[#F5F6F7] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-[11px] text-app-muted block mb-1">Required Non-Empty Columns</span>
                  <div className="max-h-20 overflow-y-auto border border-[#D8DEE4] p-1.5 rounded-xs bg-[#FAFAFA] space-y-1">
                    {columns.map((c) => (
                      <label key={c} className="flex items-center space-x-1.5 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={validation.requiredFields.includes(c)}
                          onChange={(e) => {
                            const updated = e.target.checked
                              ? [...validation.requiredFields, c]
                              : validation.requiredFields.filter((col) => col !== c);
                            setValidation({ ...validation, requiredFields: updated });
                          }}
                          className="rounded-xs w-3 h-3 text-primary"
                        />
                        <span className="font-mono">{c}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] text-app-muted block mb-1">Validate Email Syntax</span>
                  <div className="max-h-20 overflow-y-auto border border-[#D8DEE4] p-1.5 rounded-xs bg-[#FAFAFA] space-y-1">
                    {columns.map((c) => (
                      <label key={c} className="flex items-center space-x-1.5 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={validation.emailFields.includes(c)}
                          onChange={(e) => {
                            const updated = e.target.checked
                              ? [...validation.emailFields, c]
                              : validation.emailFields.filter((col) => col !== c);
                            setValidation({ ...validation, emailFields: updated });
                          }}
                          className="rounded-xs w-3 h-3 text-primary"
                        />
                        <span className="font-mono">{c}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] text-app-muted block mb-1">Validate Phone Format</span>
                  <div className="max-h-20 overflow-y-auto border border-[#D8DEE4] p-1.5 rounded-xs bg-[#FAFAFA] space-y-1">
                    {columns.map((c) => (
                      <label key={c} className="flex items-center space-x-1.5 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={validation.phoneFields.includes(c)}
                          onChange={(e) => {
                            const updated = e.target.checked
                              ? [...validation.phoneFields, c]
                              : validation.phoneFields.filter((col) => col !== c);
                            setValidation({ ...validation, phoneFields: updated });
                          }}
                          className="rounded-xs w-3 h-3 text-primary"
                        />
                        <span className="font-mono">{c}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Operation 4: External Disk Sorting */}
          <div className="bg-white border border-[#D8DEE4] rounded-xs p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <label className="flex items-center space-x-2 text-xs font-semibold text-app-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={sorting.enabled}
                  onChange={(e) => setSorting({ ...sorting, enabled: e.target.checked })}
                  className="rounded-xs border-[#D8DEE4] text-primary w-3.5 h-3.5"
                />
                <span>4. External Disk Sorting (K-Way Merge)</span>
              </label>
              <span className="text-[11px] text-app-muted">Splits large sets into chunks and merges without RAM limits</span>
            </div>

            {sorting.enabled && (
              <div className="pt-2 border-t border-[#F5F6F7] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-[11px] text-app-muted block mb-1">Sort Column</span>
                  <select
                    value={sorting.column}
                    onChange={(e) => setSorting({ ...sorting, column: e.target.value })}
                    className="w-full bg-white border border-[#D8DEE4] rounded-xs px-2 py-1 text-xs font-mono"
                  >
                    {columns.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="text-[11px] text-app-muted block mb-1">Direction</span>
                  <select
                    value={sorting.direction}
                    onChange={(e) => setSorting({ ...sorting, direction: e.target.value })}
                    className="w-full bg-white border border-[#D8DEE4] rounded-xs px-2 py-1 text-xs"
                  >
                    <option value="asc">Ascending (0 → 9, A → Z)</option>
                    <option value="desc">Descending (9 → 0, Z → A)</option>
                  </select>
                </div>
                <div>
                  <span className="text-[11px] text-app-muted block mb-1">Data Type</span>
                  <select
                    value={sorting.dataType}
                    onChange={(e) => setSorting({ ...sorting, dataType: e.target.value })}
                    className="w-full bg-white border border-[#D8DEE4] rounded-xs px-2 py-1 text-xs"
                  >
                    <option value="text">String / Text</option>
                    <option value="numeric">Numeric</option>
                    <option value="date">Date / Timestamp</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Operation 5: Filtering */}
          <div className="bg-white border border-[#D8DEE4] rounded-xs p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <label className="flex items-center space-x-2 text-xs font-semibold text-app-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={filtering.enabled}
                  onChange={(e) => setFiltering({ ...filtering, enabled: e.target.checked })}
                  className="rounded-xs border-[#D8DEE4] text-primary w-3.5 h-3.5"
                />
                <span>5. Rule-Based Row Filtering</span>
              </label>
              <span className="text-[11px] text-app-muted">Include/exclude rows based on logical conditions</span>
            </div>

            {filtering.enabled && (
              <div className="pt-2 border-t border-[#F5F6F7] space-y-2 text-xs">
                {filtering.conditions.map((cond, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={cond.column}
                      onChange={(e) => handleConditionChange(idx, 'column', e.target.value)}
                      className="bg-white border border-[#D8DEE4] rounded-xs px-2 py-1 text-xs font-mono"
                    >
                      {columns.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <select
                      value={cond.operator}
                      onChange={(e) => handleConditionChange(idx, 'operator', e.target.value)}
                      className="bg-white border border-[#D8DEE4] rounded-xs px-2 py-1 text-xs"
                    >
                      <option value="eq">=</option>
                      <option value="neq">!=</option>
                      <option value="gt">&gt;</option>
                      <option value="gte">&gt;=</option>
                      <option value="lt">&lt;</option>
                      <option value="lte">&lt;=</option>
                      <option value="contains">contains</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Value..."
                      value={cond.value}
                      onChange={(e) => handleConditionChange(idx, 'value', e.target.value)}
                      className="bg-white border border-[#D8DEE4] rounded-xs px-2 py-1 text-xs flex-1"
                    />
                    {filtering.conditions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeCondition(idx)}
                        className="p-1 text-[#CF3A3A] hover:bg-[#FDF2F2] border border-[#D8DEE4] rounded-xs"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addCondition}
                  className="text-xs text-primary hover:underline flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add filter rule
                </button>
              </div>
            )}
          </div>

          {/* Operation 6: Data Summary */}
          <div className="bg-white border border-[#D8DEE4] rounded-xs p-3.5 flex items-center justify-between">
            <label className="flex items-center space-x-2 text-xs font-semibold text-app-text cursor-pointer">
              <input
                type="checkbox"
                checked={summary.enabled}
                onChange={(e) => setSummary({ ...summary, enabled: e.target.checked })}
                className="rounded-xs border-[#D8DEE4] text-primary w-3.5 h-3.5"
              />
              <span>6. Statistical Summary & Metrics</span>
            </label>
            <span className="text-[11px] text-app-muted">Computes numeric bounds, averages & null ratios</span>
          </div>
        </div>

        {/* Step 3: Output Artifact Formats */}
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-app-muted block border-b border-[#D8DEE4] pb-2">
            Step 3: Output Artifacts & Download Formats
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            {[
              { id: 'csv', label: 'CSV (.csv)', desc: 'Cleaned delimited set' },
              { id: 'xlsx', label: 'Excel (.xlsx)', desc: 'Formatted spreadsheet' },
              { id: 'json', label: 'JSON (.json)', desc: 'Structured object array' },
              { id: 'pdf', label: 'PDF Report (.pdf)', desc: 'Summary report table' },
              { id: 'zip', label: 'ZIP Bundle (.zip)', desc: 'All files packaged' }
            ].map((fmt) => (
              <label
                key={fmt.id}
                className={`p-2.5 border rounded-xs cursor-pointer block transition-colors ${
                  outputFormats.includes(fmt.id)
                    ? 'border-primary bg-primary-subtle'
                    : 'border-[#D8DEE4] hover:bg-[#F5F6F7]'
                }`}
              >
                <div className="flex items-center space-x-1.5 font-semibold text-app-text">
                  <input
                    type="checkbox"
                    checked={outputFormats.includes(fmt.id)}
                    onChange={() => toggleOutputFormat(fmt.id)}
                    className="rounded-xs w-3 h-3 text-primary"
                  />
                  <span className="font-mono text-xs">{fmt.label}</span>
                </div>
                <p className="text-[10px] text-app-muted mt-1">{fmt.desc}</p>
              </label>
            ))}
          </div>
        </div>

        {/* Error notification */}
        {submitError && (
          <div className="p-3 bg-[#FDF2F2] border border-[#FAC7C7] text-xs text-[#CF3A3A] rounded-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Submit Execution Action */}
        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-app-muted">
            Job executes asynchronously in BullMQ background queue
          </span>
          <button
            type="submit"
            disabled={submitting || !selectedFileId}
            className="flex items-center space-x-2 px-5 py-2 bg-primary hover:bg-primary-hover text-white text-xs font-medium rounded-xs transition-colors disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Queueing Pipeline...</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Execute Processing Pipeline</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

export default StudioPage;
