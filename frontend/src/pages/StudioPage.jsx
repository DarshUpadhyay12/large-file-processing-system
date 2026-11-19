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
  XCircle,
  ArrowRight,
  Plus,
  Trash2,
  Loader2,
  Sparkles,
  HelpCircle,
  Check,
  Zap,
  Info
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
  const [demoLoading, setDemoLoading] = useState(false);
  const [showGuide, setShowGuide] = useState(true);

  // Preset Selection
  const [activePreset, setActivePreset] = useState('recommended');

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
    enabled: true,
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

  // Load initial stats & files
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

  // Fetch details when selected file changes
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

  // Presets Helper
  const applyPreset = (presetName) => {
    setActivePreset(presetName);
    const cols = selectedFile?.columnHeaders || [];
    const emailCol = cols.find((c) => /email/i.test(c)) || cols[0] || '';
    const phoneCol = cols.find((c) => /phone|mobile/i.test(c));

    if (presetName === 'recommended') {
      setDeduplication({ enabled: true, columns: emailCol ? [emailCol] : [], caseSensitive: false, keep: 'first' });
      setCleaning({ enabled: true, trimWhitespace: true, normalizeEmail: true, normalizeDates: true, fillEmptyPhone: false });
      setValidation({ enabled: true, requiredFields: emailCol ? [emailCol] : [], emailFields: emailCol ? [emailCol] : [], phoneFields: phoneCol ? [phoneCol] : [] });
      setSorting({ enabled: false, column: cols[0] || '', direction: 'asc', dataType: 'text' });
      setFiltering({ enabled: false, logic: 'AND', conditions: [{ column: cols[0] || '', operator: 'eq', value: '' }] });
      setSummary({ enabled: true });
    } else if (presetName === 'dedup_only') {
      setDeduplication({ enabled: true, columns: emailCol ? [emailCol] : [], caseSensitive: false, keep: 'first' });
      setCleaning({ enabled: false, trimWhitespace: false, normalizeEmail: false, normalizeDates: false, fillEmptyPhone: false });
      setValidation({ enabled: false, requiredFields: [], emailFields: [], phoneFields: [] });
      setSorting({ enabled: false, column: cols[0] || '', direction: 'asc', dataType: 'text' });
      setFiltering({ enabled: false, logic: 'AND', conditions: [{ column: cols[0] || '', operator: 'eq', value: '' }] });
      setSummary({ enabled: true });
    } else if (presetName === 'validation_audit') {
      setDeduplication({ enabled: false, columns: [], caseSensitive: false, keep: 'first' });
      setCleaning({ enabled: true, trimWhitespace: true, normalizeEmail: true, normalizeDates: true, fillEmptyPhone: false });
      setValidation({ enabled: true, requiredFields: cols.slice(0, 3), emailFields: emailCol ? [emailCol] : [], phoneFields: phoneCol ? [phoneCol] : [] });
      setSorting({ enabled: false, column: cols[0] || '', direction: 'asc', dataType: 'text' });
      setFiltering({ enabled: false, logic: 'AND', conditions: [{ column: cols[0] || '', operator: 'eq', value: '' }] });
      setSummary({ enabled: true });
    } else if (presetName === 'full_pipeline') {
      setDeduplication({ enabled: true, columns: emailCol ? [emailCol] : [], caseSensitive: false, keep: 'first' });
      setCleaning({ enabled: true, trimWhitespace: true, normalizeEmail: true, normalizeDates: true, fillEmptyPhone: true });
      setValidation({ enabled: true, requiredFields: emailCol ? [emailCol] : [], emailFields: emailCol ? [emailCol] : [], phoneFields: phoneCol ? [phoneCol] : [] });
      setSorting({ enabled: true, column: cols[0] || '', direction: 'asc', dataType: 'text' });
      setFiltering({ enabled: false, logic: 'AND', conditions: [{ column: cols[0] || '', operator: 'eq', value: '' }] });
      setSummary({ enabled: true });
    }
  };

  // One-Click Demo Dataset Creator
  const handleLoadDemoDataset = async () => {
    try {
      setDemoLoading(true);
      setUploadError(null);

      // Generate a realistic 50-row CSV with a couple duplicates, trailing spaces, and an invalid email
      let csvContent = 'id,first_name,last_name,email,phone,department,salary,join_date\n';
      const sampleNames = [
        ['John', 'Smith', 'Engineering', 95000],
        [' Emma ', 'Johnson', 'Marketing', 72000], // Space to test cleaning
        ['Michael', 'Brown', 'Sales', 68000],
        ['Sophia', 'Davis', 'Finance', 105000],
        ['William', 'Wilson', 'Engineering', 112000],
        ['Olivia', 'Taylor', 'Product', 88000]
      ];

      for (let i = 1; i <= 45; i++) {
        const item = sampleNames[i % sampleNames.length];
        const email = `${item[0].trim().toLowerCase()}.${item[1].toLowerCase()}${i}@company.com`;
        csvContent += `${i},${item[0]},${item[1]},${email},+1-555-01${String(i).padStart(2, '0')},${item[2]},${item[3] + (i * 500)},2023-04-15\n`;
      }
      // Add deliberate test cases:
      csvContent += '46,Duplicate,User,duplicate.user@company.com,+1-555-0199,Marketing,70000,2023-01-10\n';
      csvContent += '47,Duplicate,User,duplicate.user@company.com,+1-555-0199,Marketing,70000,2023-01-10\n'; // Duplicate
      csvContent += '48,Messy,Email,  MESSY.SPACES@COMPANY.COM  ,+1-555-0145,Sales,65000,2023-02-12\n'; // Messy spaces
      csvContent += '49,Invalid,Email,not-a-valid-email-format,+1-555-0188,Finance,92000,2023-03-01\n'; // Bad email to quarantine
      csvContent += '50,Jane,Doe,jane.doe@company.com,+1-555-0100,Engineering,115000,2023-05-20\n';

      const demoBlob = new Blob([csvContent], { type: 'text/csv' });
      const demoFile = new File([demoBlob], 'demo_employee_records.csv', { type: 'text/csv' });

      const res = await uploadFile(demoFile, () => {});
      if (res.success) {
        setFiles((prev) => [res.data, ...prev]);
        setSelectedFileId(res.data.id);
        setSelectedFile(res.data);
        applyPreset('recommended');
      }
    } catch (err) {
      setUploadError('Failed to generate demo file: ' + err.message);
    } finally {
      setDemoLoading(false);
    }
  };

  // Upload handler
  const handleFileUpload = async (file) => {
    const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    if (!['.csv', '.xlsx'].includes(ext)) {
      setUploadError(`Please upload a CSV (.csv) or Excel (.xlsx) file. Received: '${ext}'`);
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      setUploadError('File size exceeds the 500 MB limit.');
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
    <div className="space-y-5">
      {/* 3-Step Simple Guide Banner */}
      {showGuide && (
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 relative">
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-2">
              <span className="p-1 bg-[#EFF6FF] text-primary border border-[#BFDBFE] rounded-xs">
                <Info className="w-4 h-4" />
              </span>
              <h2 className="text-sm font-semibold text-app-text">How It Works in 3 Easy Steps</h2>
            </div>
            <button
              onClick={() => setShowGuide(false)}
              className="text-app-muted hover:text-app-text text-xs"
            >
              Dismiss
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3 text-xs">
            <div className="p-2.5 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs">
              <span className="font-semibold text-primary block mb-0.5">1. Select or Upload File</span>
              <p className="text-app-muted leading-relaxed">
                Upload your CSV or Excel file (up to 500 MB), or click the Demo button to test with sample data.
              </p>
            </div>
            <div className="p-2.5 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs">
              <span className="font-semibold text-primary block mb-0.5">2. Choose Cleaning Rules</span>
              <p className="text-app-muted leading-relaxed">
                Pick a 1-click Preset (like "Recommended Clean") or customize which columns to check.
              </p>
            </div>
            <div className="p-2.5 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs">
              <span className="font-semibold text-primary block mb-0.5">3. Run & Download</span>
              <p className="text-app-muted leading-relaxed">
                Click Run. The background worker cleans everything and gives you clean Excel, CSV, PDF reports, or ZIP packages.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* KPI Overview Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <MetricCard title="Total Jobs" value={metrics.totalJobs} subtitle="All processed pipelines" icon={FileText} />
        <MetricCard title="Active" value={metrics.activeJobs} subtitle="Processing right now" icon={Play} />
        <MetricCard title="Completed" value={metrics.completedJobs} subtitle={`${metrics.successRate}% success rate`} icon={CheckCircle2} />
        <MetricCard title="Failed" value={metrics.failedJobs} subtitle="Errors caught" icon={XCircle} />
        <MetricCard title="Files" value={metrics.totalFiles} subtitle="Datasets on disk" icon={Database} />
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-3.5 flex flex-col justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-app-muted">Results</span>
          <Link
            to="/jobs"
            className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 mt-1"
          >
            <span>View All Jobs & Files</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <span className="text-[10px] text-app-muted">Inspect downloads & errors</span>
        </div>
      </div>

      {/* Main Studio Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Step 1: Ingest & Select Dataset */}
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#D8DEE4] pb-2">
            <div className="flex items-center space-x-2">
              <span className="w-5 h-5 bg-primary text-white rounded-xs flex items-center justify-center font-bold text-xs">
                1
              </span>
              <h3 className="text-xs font-bold uppercase tracking-wider text-app-text">
                Select Your Spreadsheet or Dataset
              </h3>
            </div>

            {/* Instant Demo File Button */}
            <button
              type="button"
              onClick={handleLoadDemoDataset}
              disabled={demoLoading}
              className="flex items-center space-x-1.5 px-3 py-1 bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] text-primary text-xs font-semibold rounded-xs transition-colors self-start sm:self-auto cursor-pointer"
            >
              {demoLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Loading Demo...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Try With Sample Dataset (1-Click)</span>
                </>
              )}
            </button>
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
              <p className="text-xs font-semibold text-app-text">
                <span className="text-primary hover:underline">Upload CSV or Excel</span>
              </p>
              <p className="text-[11px] text-app-muted mt-0.5">Drag and drop file here (Max 500 MB)</p>
            </div>

            {/* Pick from Existing Stored Files */}
            <div className="md:col-span-2 space-y-2 text-xs">
              <label className="block text-xs font-medium text-app-text">
                Or pick an uploaded file ({files.length} available):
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
                    <span>Uploading file...</span>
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
                    Columns Found in File ({columns.length}):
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
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#D8DEE4] pb-2">
            <div className="flex items-center space-x-2">
              <span className="w-5 h-5 bg-primary text-white rounded-xs flex items-center justify-center font-bold text-xs">
                2
              </span>
              <h3 className="text-xs font-bold uppercase tracking-wider text-app-text">
                Choose Operations to Perform
              </h3>
            </div>
            <span className="text-[11px] text-app-muted">All selected actions run together in 1 atomic background job</span>
          </div>

          {/* Quick Presets Bar */}
          <div className="p-2.5 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs space-y-1.5">
            <div className="flex items-center space-x-1.5 text-xs font-semibold text-app-text">
              <Zap className="w-3.5 h-3.5 text-primary" />
              <span>1-Click Presets:</span>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() => applyPreset('recommended')}
                className={`px-2.5 py-1 rounded-xs font-medium border transition-colors ${
                  activePreset === 'recommended'
                    ? 'bg-primary text-white border-primary font-semibold'
                    : 'bg-white hover:bg-[#EAECEF] border-[#D8DEE4] text-app-text'
                }`}
              >
                🌟 Recommended Clean (Clean + Validate + Duplicates)
              </button>
              <button
                type="button"
                onClick={() => applyPreset('dedup_only')}
                className={`px-2.5 py-1 rounded-xs font-medium border transition-colors ${
                  activePreset === 'dedup_only'
                    ? 'bg-primary text-white border-primary font-semibold'
                    : 'bg-white hover:bg-[#EAECEF] border-[#D8DEE4] text-app-text'
                }`}
              >
                🧹 Deduplicate Only
              </button>
              <button
                type="button"
                onClick={() => applyPreset('validation_audit')}
                className={`px-2.5 py-1 rounded-xs font-medium border transition-colors ${
                  activePreset === 'validation_audit'
                    ? 'bg-primary text-white border-primary font-semibold'
                    : 'bg-white hover:bg-[#EAECEF] border-[#D8DEE4] text-app-text'
                }`}
              >
                🔍 Data Quality Audit (Find Bad Rows)
              </button>
              <button
                type="button"
                onClick={() => applyPreset('full_pipeline')}
                className={`px-2.5 py-1 rounded-xs font-medium border transition-colors ${
                  activePreset === 'full_pipeline'
                    ? 'bg-primary text-white border-primary font-semibold'
                    : 'bg-white hover:bg-[#EAECEF] border-[#D8DEE4] text-app-text'
                }`}
              >
                ⚡ Full Pipeline (All 6 Operations)
              </button>
            </div>
          </div>

          {/* Operation Cards */}
          <div className="space-y-3">
            {/* Operation 1: Duplicate Removal */}
            <div className="border border-[#D8DEE4] rounded-xs p-3 space-y-2 bg-[#FAFAFA]">
              <div className="flex items-center justify-between">
                <label className="flex items-center space-x-2 text-xs font-semibold text-app-text cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deduplication.enabled}
                    onChange={(e) => {
                      setDeduplication({ ...deduplication, enabled: e.target.checked });
                      setActivePreset('custom');
                    }}
                    className="rounded-xs border-[#D8DEE4] text-primary w-3.5 h-3.5"
                  />
                  <span>1. Remove Duplicates</span>
                </label>
                <span className="text-[11px] text-app-muted">Finds and separates identical rows into a clean file</span>
              </div>

              {deduplication.enabled && (
                <div className="pt-2 border-t border-[#D8DEE4] grid grid-cols-1 md:grid-cols-3 gap-3 text-xs bg-white p-2.5 rounded-xs">
                  <div>
                    <span className="text-[11px] font-medium text-app-text block mb-1">Check uniqueness by column:</span>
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
                    <span className="text-[11px] font-medium text-app-text block mb-1">When duplicates are found:</span>
                    <select
                      value={deduplication.keep}
                      onChange={(e) => setDeduplication({ ...deduplication, keep: e.target.value })}
                      className="w-full bg-white border border-[#D8DEE4] rounded-xs px-2 py-1 text-xs"
                    >
                      <option value="first">Keep the first row, remove later ones</option>
                      <option value="last">Keep the newest row, remove earlier ones</option>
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
                      <span>Case-sensitive match (ABC != abc)</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Operation 2: Data Cleaning */}
            <div className="border border-[#D8DEE4] rounded-xs p-3 space-y-2 bg-[#FAFAFA]">
              <div className="flex items-center justify-between">
                <label className="flex items-center space-x-2 text-xs font-semibold text-app-text cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cleaning.enabled}
                    onChange={(e) => {
                      setCleaning({ ...cleaning, enabled: e.target.checked });
                      setActivePreset('custom');
                    }}
                    className="rounded-xs border-[#D8DEE4] text-primary w-3.5 h-3.5"
                  />
                  <span>2. Clean Messy Text & Standardize Dates</span>
                </label>
                <span className="text-[11px] text-app-muted">Trims spaces, lowercases emails, formats dates</span>
              </div>

              {cleaning.enabled && (
                <div className="pt-2 border-t border-[#D8DEE4] grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-white p-2.5 rounded-xs">
                  <label className="flex items-center space-x-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cleaning.trimWhitespace}
                      onChange={(e) => setCleaning({ ...cleaning, trimWhitespace: e.target.checked })}
                      className="rounded-xs w-3.5 h-3.5 text-primary"
                    />
                    <span>Trim accidental spaces</span>
                  </label>
                  <label className="flex items-center space-x-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cleaning.normalizeEmail}
                      onChange={(e) => setCleaning({ ...cleaning, normalizeEmail: e.target.checked })}
                      className="rounded-xs w-3.5 h-3.5 text-primary"
                    />
                    <span>Lowercase email addresses</span>
                  </label>
                  <label className="flex items-center space-x-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cleaning.normalizeDates}
                      onChange={(e) => setCleaning({ ...cleaning, normalizeDates: e.target.checked })}
                      className="rounded-xs w-3.5 h-3.5 text-primary"
                    />
                    <span>Standardize dates to YYYY-MM-DD</span>
                  </label>
                  <label className="flex items-center space-x-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cleaning.fillEmptyPhone}
                      onChange={(e) => setCleaning({ ...cleaning, fillEmptyPhone: e.target.checked })}
                      className="rounded-xs w-3.5 h-3.5 text-primary"
                    />
                    <span>Fill missing phone with N/A</span>
                  </label>
                </div>
              )}
            </div>

            {/* Operation 3: Data Validation */}
            <div className="border border-[#D8DEE4] rounded-xs p-3 space-y-2 bg-[#FAFAFA]">
              <div className="flex items-center justify-between">
                <label className="flex items-center space-x-2 text-xs font-semibold text-app-text cursor-pointer">
                  <input
                    type="checkbox"
                    checked={validation.enabled}
                    onChange={(e) => {
                      setValidation({ ...validation, enabled: e.target.checked });
                      setActivePreset('custom');
                    }}
                    className="rounded-xs border-[#D8DEE4] text-primary w-3.5 h-3.5"
                  />
                  <span>3. Validate Data Quality & Quarantine Bad Rows</span>
                </label>
                <span className="text-[11px] text-app-muted">Splits bad rows into a separate error audit list</span>
              </div>

              {validation.enabled && (
                <div className="pt-2 border-t border-[#D8DEE4] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-white p-2.5 rounded-xs">
                  <div>
                    <span className="text-[11px] font-medium text-app-text block mb-1">Required Columns (Cannot be empty):</span>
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
                    <span className="text-[11px] font-medium text-app-text block mb-1">Must be valid email format (@):</span>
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
                    <span className="text-[11px] font-medium text-app-text block mb-1">Must be valid phone number:</span>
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

            {/* Operation 4: Sorting */}
            <div className="border border-[#D8DEE4] rounded-xs p-3 space-y-2 bg-[#FAFAFA]">
              <div className="flex items-center justify-between">
                <label className="flex items-center space-x-2 text-xs font-semibold text-app-text cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sorting.enabled}
                    onChange={(e) => {
                      setSorting({ ...sorting, enabled: e.target.checked });
                      setActivePreset('custom');
                    }}
                    className="rounded-xs border-[#D8DEE4] text-primary w-3.5 h-3.5"
                  />
                  <span>4. Sort Rows in Order</span>
                </label>
                <span className="text-[11px] text-app-muted">Arranges rows A→Z, 0→9, or highest-to-lowest</span>
              </div>

              {sorting.enabled && (
                <div className="pt-2 border-t border-[#D8DEE4] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-white p-2.5 rounded-xs">
                  <div>
                    <span className="text-[11px] font-medium text-app-text block mb-1">Sort by Column:</span>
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
                    <span className="text-[11px] font-medium text-app-text block mb-1">Order Direction:</span>
                    <select
                      value={sorting.direction}
                      onChange={(e) => setSorting({ ...sorting, direction: e.target.value })}
                      className="w-full bg-white border border-[#D8DEE4] rounded-xs px-2 py-1 text-xs"
                    >
                      <option value="asc">Ascending (A → Z, 0 → 9)</option>
                      <option value="desc">Descending (Z → A, 9 → 0)</option>
                    </select>
                  </div>
                  <div>
                    <span className="text-[11px] font-medium text-app-text block mb-1">Data Type:</span>
                    <select
                      value={sorting.dataType}
                      onChange={(e) => setSorting({ ...sorting, dataType: e.target.value })}
                      className="w-full bg-white border border-[#D8DEE4] rounded-xs px-2 py-1 text-xs"
                    >
                      <option value="text">Text / Name</option>
                      <option value="numeric">Number / Salary / Amount</option>
                      <option value="date">Date</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Operation 5: Filtering */}
            <div className="border border-[#D8DEE4] rounded-xs p-3 space-y-2 bg-[#FAFAFA]">
              <div className="flex items-center justify-between">
                <label className="flex items-center space-x-2 text-xs font-semibold text-app-text cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filtering.enabled}
                    onChange={(e) => {
                      setFiltering({ ...filtering, enabled: e.target.checked });
                      setActivePreset('custom');
                    }}
                    className="rounded-xs border-[#D8DEE4] text-primary w-3.5 h-3.5"
                  />
                  <span>5. Filter Specific Rows</span>
                </label>
                <span className="text-[11px] text-app-muted">Keep only rows that match your conditions</span>
              </div>

              {filtering.enabled && (
                <div className="pt-2 border-t border-[#D8DEE4] space-y-2 text-xs bg-white p-2.5 rounded-xs">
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
                        <option value="eq">Equals (=)</option>
                        <option value="neq">Does Not Equal (!=)</option>
                        <option value="gt">Greater Than (&gt;)</option>
                        <option value="gte">Greater or Equal (&gt;=)</option>
                        <option value="lt">Less Than (&lt;)</option>
                        <option value="lte">Less or Equal (&lt;=)</option>
                        <option value="contains">Contains text</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Type value to match..."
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
                    className="text-xs text-primary hover:underline flex items-center gap-1 font-medium"
                  >
                    <Plus className="w-3 h-3" /> Add another filter rule
                  </button>
                </div>
              )}
            </div>

            {/* Operation 6: Data Summary */}
            <div className="border border-[#D8DEE4] rounded-xs p-3 flex items-center justify-between bg-[#FAFAFA]">
              <label className="flex items-center space-x-2 text-xs font-semibold text-app-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={summary.enabled}
                  onChange={(e) => {
                    setSummary({ ...summary, enabled: e.target.checked });
                    setActivePreset('custom');
                  }}
                  className="rounded-xs border-[#D8DEE4] text-primary w-3.5 h-3.5"
                />
                <span>6. Generate Analytics Summary Report</span>
              </label>
              <span className="text-[11px] text-app-muted">Calculates row totals, averages, min/max & null rates</span>
            </div>
          </div>
        </div>

        {/* Step 3: Output Artifact Formats */}
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-2.5">
          <div className="flex items-center space-x-2 border-b border-[#D8DEE4] pb-2">
            <span className="w-5 h-5 bg-primary text-white rounded-xs flex items-center justify-center font-bold text-xs">
              3
            </span>
            <h3 className="text-xs font-bold uppercase tracking-wider text-app-text">
              Choose What File Formats You Want to Download
            </h3>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            {[
              { id: 'csv', label: 'CSV (.csv)', desc: 'Clean spreadsheet text' },
              { id: 'xlsx', label: 'Excel (.xlsx)', desc: 'Formatted Excel sheet' },
              { id: 'json', label: 'JSON (.json)', desc: 'Developer data format' },
              { id: 'pdf', label: 'PDF Report (.pdf)', desc: 'Executive visual summary' },
              { id: 'zip', label: 'ZIP Bundle (.zip)', desc: 'All files in one package' }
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

        {/* Action Button */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
          <span className="text-xs text-app-muted">
            The worker runs independently without locking or freezing your browser.
          </span>
          <button
            type="submit"
            disabled={submitting || !selectedFileId}
            className="w-full sm:w-auto flex items-center justify-center space-x-2 px-6 py-2.5 bg-primary hover:bg-primary-hover text-white text-xs font-semibold rounded-xs transition-colors disabled:opacity-50 cursor-pointer shadow-sm"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Submitting to Background Queue...</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>Run Processing Pipeline →</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

export default StudioPage;
