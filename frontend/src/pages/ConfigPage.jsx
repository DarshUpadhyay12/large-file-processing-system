import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Sliders,
  CopyX,
  ShieldCheck,
  Sparkles,
  ArrowUpDown,
  Filter,
  FileSpreadsheet,
  Plus,
  Trash2,
  Play,
  Loader2,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { getFiles, getFileDetails, createProcessingJob } from '../api/client';

export const ConfigPage = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const [files, setFiles] = useState([]);
  const [selectedFileId, setSelectedFileId] = useState(location.state?.fileId || '');
  const [selectedFile, setSelectedFile] = useState(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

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
    phoneFields: [],
    numericFields: []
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

  const [summary, setSummary] = useState({
    enabled: true
  });

  const [outputFormats, setOutputFormats] = useState(['csv', 'xlsx', 'json', 'pdf', 'zip']);

  useEffect(() => {
    const fetchFileList = async () => {
      try {
        const res = await getFiles(1, 100);
        if (res.success && res.data.length > 0) {
          setFiles(res.data);
          if (!selectedFileId) {
            setSelectedFileId(res.data[0].id);
          }
        }
      } catch (err) {
        console.error('Error fetching files:', err);
      }
    };
    fetchFileList();
  }, []);

  useEffect(() => {
    if (!selectedFileId) return;
    const fetchDetails = async () => {
      try {
        setLoadingFile(true);
        const res = await getFileDetails(selectedFileId);
        if (res.success) {
          setSelectedFile(res.data);
          const cols = res.data.columnHeaders || [];
          if (cols.length > 0) {
            // Auto-detect sensible defaults
            const emailCol = cols.find((c) => /email/i.test(c));
            const phoneCol = cols.find((c) => /phone|mobile/i.test(c));
            if (emailCol) {
              setValidation((prev) => ({
                ...prev,
                emailFields: [emailCol],
                requiredFields: prev.requiredFields.includes(emailCol) ? prev.requiredFields : [...prev.requiredFields, emailCol]
              }));
              setDeduplication((prev) => ({
                ...prev,
                columns: [emailCol]
              }));
            }
            if (phoneCol) {
              setValidation((prev) => ({
                ...prev,
                phoneFields: [phoneCol]
              }));
            }
            setSorting((prev) => ({ ...prev, column: cols[0] }));
            setFiltering((prev) => ({
              ...prev,
              conditions: [{ column: cols[0], operator: 'eq', value: '' }]
            }));
          }
        }
      } catch (err) {
        console.error('Error fetching file details:', err);
      } finally {
        setLoadingFile(false);
      }
    };
    fetchDetails();
  }, [selectedFileId]);

  const toggleOutputFormat = (format) => {
    if (outputFormats.includes(format)) {
      if (outputFormats.length === 1) return; // Keep at least one
      setOutputFormats(outputFormats.filter((f) => f !== format));
    } else {
      setOutputFormats([...outputFormats, format]);
    }
  };

  const handleConditionChange = (index, field, val) => {
    const updated = [...filtering.conditions];
    updated[index][field] = val;
    setFiltering({ ...filtering, conditions: updated });
  };

  const addCondition = () => {
    const defaultCol = selectedFile?.columnHeaders?.[0] || '';
    setFiltering({
      ...filtering,
      conditions: [...filtering.conditions, { column: defaultCol, operator: 'eq', value: '' }]
    });
  };

  const removeCondition = (index) => {
    if (filtering.conditions.length === 1) return;
    setFiltering({
      ...filtering,
      conditions: filtering.conditions.filter((_, i) => i !== index)
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFileId) {
      setSubmitError('Please select a dataset to process.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    const operations = [];

    // 1. Deduplication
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

    // 2. Cleaning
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

    // 3. Validation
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

    // 4. Filtering
    if (filtering.enabled && filtering.conditions.length > 0) {
      operations.push({
        type: 'filtering',
        parameters: {
          conditions: filtering.conditions.filter((c) => c.column && c.value !== ''),
          logic: filtering.logic
        }
      });
    }

    // 5. Sorting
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

    // 6. Summary
    if (summary.enabled) {
      operations.push({
        type: 'summary',
        parameters: {
          columns: selectedFile?.columnHeaders || []
        }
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
    <form onSubmit={handleSubmit} className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#D8DEE4] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-app-text tracking-tight">Create Processing Job</h1>
          <p className="text-xs text-app-muted mt-0.5">
            Assemble multi-stage streaming operations into an atomic background worker job.
          </p>
        </div>
        <button
          type="submit"
          disabled={submitting || !selectedFileId}
          className="flex items-center space-x-1.5 px-4 py-1.5 bg-primary hover:bg-primary-hover text-white text-xs font-medium rounded-xs transition-colors disabled:opacity-50"
        >
          {submitting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Queueing Job...</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Submit Background Job</span>
            </>
          )}
        </button>
      </div>

      {submitError && (
        <div className="p-3 bg-[#FDF2F2] border border-[#FAC7C7] text-xs text-[#CF3A3A] rounded-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Dataset Selection */}
      <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-[#D8DEE4] pb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-app-muted">
            1. Target Dataset
          </span>
          <span className="text-xs text-app-muted">
            {files.length} available on disk
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-start">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-app-text mb-1">
              Select Uploaded File
            </label>
            <select
              value={selectedFileId}
              onChange={(e) => setSelectedFileId(e.target.value)}
              className="w-full text-xs bg-white border border-[#D8DEE4] rounded-xs px-2.5 py-1.5 text-app-text focus:outline-none focus:border-primary"
            >
              {files.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.originalName} ({f.fileExtension.toUpperCase()} - {(f.fileSize / 1024).toFixed(1)} KB)
                </option>
              ))}
            </select>
          </div>

          {selectedFile && (
            <div className="p-2.5 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs text-xs space-y-1">
              <div className="flex justify-between text-app-muted text-[11px]">
                <span>Stored Size:</span>
                <span className="font-mono text-app-text">{(selectedFile.fileSize / 1024).toFixed(1)} KB</span>
              </div>
              <div className="flex justify-between text-app-muted text-[11px]">
                <span>Detected Headers:</span>
                <span className="font-mono text-app-text">{columns.length} columns</span>
              </div>
            </div>
          )}
        </div>

        {columns.length > 0 && (
          <div className="pt-2">
            <span className="text-[11px] font-medium text-app-muted block mb-1">Column Schema</span>
            <div className="flex flex-wrap gap-1">
              {columns.map((c, i) => (
                <span key={i} className="px-1.5 py-0.5 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs text-[11px] font-mono text-app-text">
                  {c}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Operations Stack */}
      <div className="space-y-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-app-muted border-b border-[#D8DEE4] pb-1">
          2. Pipeline Operations (6 Core Modules)
        </div>

        {/* Operation 1: Duplicate Removal */}
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="dedupEnabled"
                checked={deduplication.enabled}
                onChange={(e) => setDeduplication({ ...deduplication, enabled: e.target.checked })}
                className="rounded-xs border-[#D8DEE4] text-primary focus:ring-primary w-3.5 h-3.5"
              />
              <label htmlFor="dedupEnabled" className="text-xs font-semibold text-app-text cursor-pointer">
                Duplicate Removal
              </label>
            </div>
            <span className="text-[11px] text-app-muted">Identifies identical rows using selected column hash</span>
          </div>

          {deduplication.enabled && (
            <div className="pt-2 border-t border-[#F5F6F7] grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-app-muted mb-1">
                  Columns for Comparison
                </label>
                <div className="max-h-24 overflow-y-auto border border-[#D8DEE4] p-1.5 space-y-1 rounded-xs bg-[#FAFAFA]">
                  {columns.map((c) => (
                    <label key={c} className="flex items-center space-x-1.5 cursor-pointer text-[11px]">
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
                <label className="block text-[11px] font-medium text-app-muted mb-1">
                  Keep Occurrence
                </label>
                <select
                  value={deduplication.keep}
                  onChange={(e) => setDeduplication({ ...deduplication, keep: e.target.value })}
                  className="w-full text-xs bg-white border border-[#D8DEE4] rounded-xs px-2 py-1"
                >
                  <option value="first">Keep First Occurrence</option>
                  <option value="last">Keep Last Occurrence</option>
                </select>
              </div>

              <div className="flex items-center pt-4">
                <label className="flex items-center space-x-1.5 text-xs text-app-text cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deduplication.caseSensitive}
                    onChange={(e) => setDeduplication({ ...deduplication, caseSensitive: e.target.checked })}
                    className="rounded-xs w-3.5 h-3.5 text-primary"
                  />
                  <span>Case-Sensitive Match</span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Operation 2: Data Cleaning */}
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="cleaningEnabled"
                checked={cleaning.enabled}
                onChange={(e) => setCleaning({ ...cleaning, enabled: e.target.checked })}
                className="rounded-xs border-[#D8DEE4] text-primary focus:ring-primary w-3.5 h-3.5"
              />
              <label htmlFor="cleaningEnabled" className="text-xs font-semibold text-app-text cursor-pointer">
                Data Cleaning & Normalization
              </label>
            </div>
            <span className="text-[11px] text-app-muted">Sanitizes text fields and standardizes ISO formats</span>
          </div>

          {cleaning.enabled && (
            <div className="pt-2 border-t border-[#F5F6F7] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <label className="flex items-center space-x-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cleaning.trimWhitespace}
                  onChange={(e) => setCleaning({ ...cleaning, trimWhitespace: e.target.checked })}
                  className="rounded-xs w-3.5 h-3.5 text-primary"
                />
                <span>Trim Whitespace</span>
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
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="valEnabled"
                checked={validation.enabled}
                onChange={(e) => setValidation({ ...validation, enabled: e.target.checked })}
                className="rounded-xs border-[#D8DEE4] text-primary focus:ring-primary w-3.5 h-3.5"
              />
              <label htmlFor="valEnabled" className="text-xs font-semibold text-app-text cursor-pointer">
                Data Validation & Error Quarantining
              </label>
            </div>
            <span className="text-[11px] text-app-muted">Splits invalid records into dedicated audit logs</span>
          </div>

          {validation.enabled && (
            <div className="pt-2 border-t border-[#F5F6F7] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-app-muted mb-1">
                  Required Fields (Non-Empty)
                </label>
                <div className="max-h-24 overflow-y-auto border border-[#D8DEE4] p-1.5 space-y-1 rounded-xs bg-[#FAFAFA]">
                  {columns.map((c) => (
                    <label key={c} className="flex items-center space-x-1.5 cursor-pointer text-[11px]">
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
                <label className="block text-[11px] font-medium text-app-muted mb-1">
                  Validate Email Syntax
                </label>
                <div className="max-h-24 overflow-y-auto border border-[#D8DEE4] p-1.5 space-y-1 rounded-xs bg-[#FAFAFA]">
                  {columns.map((c) => (
                    <label key={c} className="flex items-center space-x-1.5 cursor-pointer text-[11px]">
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
                <label className="block text-[11px] font-medium text-app-muted mb-1">
                  Validate Phone Format
                </label>
                <div className="max-h-24 overflow-y-auto border border-[#D8DEE4] p-1.5 space-y-1 rounded-xs bg-[#FAFAFA]">
                  {columns.map((c) => (
                    <label key={c} className="flex items-center space-x-1.5 cursor-pointer text-[11px]">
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

        {/* Operation 4: Filtering */}
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="filterEnabled"
                checked={filtering.enabled}
                onChange={(e) => setFiltering({ ...filtering, enabled: e.target.checked })}
                className="rounded-xs border-[#D8DEE4] text-primary focus:ring-primary w-3.5 h-3.5"
              />
              <label htmlFor="filterEnabled" className="text-xs font-semibold text-app-text cursor-pointer">
                Rule-Based Filtering
              </label>
            </div>
            <span className="text-[11px] text-app-muted">Include/exclude records matching logical predicates</span>
          </div>

          {filtering.enabled && (
            <div className="pt-2 border-t border-[#F5F6F7] space-y-2 text-xs">
              <div className="flex items-center space-x-2 mb-2">
                <span className="text-[11px] text-app-muted">Match condition:</span>
                <select
                  value={filtering.logic}
                  onChange={(e) => setFiltering({ ...filtering, logic: e.target.value })}
                  className="bg-white border border-[#D8DEE4] rounded-xs px-2 py-0.5 text-xs font-medium"
                >
                  <option value="AND">AND (All match)</option>
                  <option value="OR">OR (Any match)</option>
                </select>
              </div>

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
                    <option value="neq">Not Equals (!=)</option>
                    <option value="gt">Greater Than (&gt;)</option>
                    <option value="gte">Greater or Equal (&gt;=)</option>
                    <option value="lt">Less Than (&lt;)</option>
                    <option value="lte">Less or Equal (&lt;=)</option>
                    <option value="contains">Contains Substring</option>
                  </select>

                  <input
                    type="text"
                    value={cond.value}
                    placeholder="Value..."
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
                className="mt-2 text-xs text-primary hover:underline flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>Add filter rule</span>
              </button>
            </div>
          )}
        </div>

        {/* Operation 5: External Disk Sorting */}
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="sortEnabled"
                checked={sorting.enabled}
                onChange={(e) => setSorting({ ...sorting, enabled: e.target.checked })}
                className="rounded-xs border-[#D8DEE4] text-primary focus:ring-primary w-3.5 h-3.5"
              />
              <label htmlFor="sortEnabled" className="text-xs font-semibold text-app-text cursor-pointer">
                External Disk Sorting (K-Way Merge)
              </label>
            </div>
            <span className="text-[11px] text-app-muted">Splits large sets into chunks and merges without RAM limits</span>
          </div>

          {sorting.enabled && (
            <div className="pt-2 border-t border-[#F5F6F7] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-app-muted mb-1">Sort Key</label>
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
                <label className="block text-[11px] font-medium text-app-muted mb-1">Direction</label>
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
                <label className="block text-[11px] font-medium text-app-muted mb-1">Data Type</label>
                <select
                  value={sorting.dataType}
                  onChange={(e) => setSorting({ ...sorting, dataType: e.target.value })}
                  className="w-full bg-white border border-[#D8DEE4] rounded-xs px-2 py-1 text-xs"
                >
                  <option value="text">String / Text</option>
                  <option value="numeric">Numeric (Integer/Float)</option>
                  <option value="date">Date / Timestamp</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Operation 6: Data Summary */}
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <input
              type="checkbox"
              id="summaryEnabled"
              checked={summary.enabled}
              onChange={(e) => setSummary({ ...summary, enabled: e.target.checked })}
              className="rounded-xs border-[#D8DEE4] text-primary focus:ring-primary w-3.5 h-3.5"
            />
            <label htmlFor="summaryEnabled" className="text-xs font-semibold text-app-text cursor-pointer">
              Statistical Summary & Metrics
            </label>
          </div>
          <span className="text-[11px] text-app-muted">Calculates numeric aggregates, null rates & categorical frequencies</span>
        </div>
      </div>

      {/* Output Formats */}
      <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-[#D8DEE4] pb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-app-muted">
            3. Output Artifacts & Formats
          </span>
          <span className="text-[11px] text-app-muted">Select desired files for download</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          {[
            { id: 'csv', label: 'CSV (.csv)', desc: 'Cleaned comma-separated' },
            { id: 'xlsx', label: 'Excel (.xlsx)', desc: 'Formatted spreadsheet' },
            { id: 'json', label: 'JSON (.json)', desc: 'Structured object array' },
            { id: 'pdf', label: 'PDF Report (.pdf)', desc: 'Summary report table' },
            { id: 'zip', label: 'ZIP Package (.zip)', desc: 'All outputs bundled' }
          ].map((fmt) => (
            <label
              key={fmt.id}
              className={`p-2.5 border rounded-xs cursor-pointer transition-colors block ${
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
              <p className="text-[10px] text-app-muted mt-1 leading-tight">{fmt.desc}</p>
            </label>
          ))}
        </div>
      </div>

      {/* Submit Action Bar */}
      <div className="flex items-center justify-between pt-2">
        <span className="text-xs text-app-muted">
          Job executes asynchronously in independent BullMQ worker thread
        </span>
        <button
          type="submit"
          disabled={submitting || !selectedFileId}
          className="flex items-center space-x-2 px-5 py-2 bg-primary hover:bg-primary-hover text-white text-xs font-medium rounded-xs transition-colors disabled:opacity-50"
        >
          {submitting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Queueing Job...</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Submit Background Job</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
};

export default ConfigPage;
