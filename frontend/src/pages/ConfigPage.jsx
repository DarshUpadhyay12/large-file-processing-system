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
  FileCheck,
  Plus,
  Trash2,
  Play,
  Loader2,
  CheckCircle2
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
    fillEmptyPhone: true
  });

  const [validation, setValidation] = useState({
    enabled: true,
    requiredFields: [],
    emailFields: [],
    phoneFields: [],
    numericFields: {},
    dateFields: []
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
    conditions: [
      { column: '', operator: 'gte', value: '', secondValue: '' }
    ]
  });

  const [sorting, setSorting] = useState({
    enabled: false,
    column: '',
    direction: 'asc',
    type: 'auto'
  });

  const [summary, setSummary] = useState({
    enabled: true
  });

  const [outputFormats, setOutputFormats] = useState(['csv', 'excel', 'json']);

  // Fetch all files for selection dropdown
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

  // Fetch selected file details (to populate column dropdowns)
  useEffect(() => {
    if (!selectedFileId) return;
    const fetchDetails = async () => {
      try {
        setLoadingFile(true);
        const res = await getFileDetails(selectedFileId);
        if (res.success) {
          setSelectedFile(res.data);
          // Set sensible defaults if headers exist
          const headers = res.data.columnHeaders || [];
          if (headers.length > 0) {
            // Auto detect likely email, name, salary columns
            const emailCol = headers.find((h) => h.toLowerCase().includes('email'));
            const dateCol = headers.find((h) => h.toLowerCase().includes('date'));
            const salaryCol = headers.find((h) => h.toLowerCase().includes('salary') || h.toLowerCase().includes('amount'));

            if (emailCol) {
              setValidation((prev) => ({
                ...prev,
                emailFields: [emailCol],
                requiredFields: [headers[0], emailCol]
              }));
              setDeduplication((prev) => ({ ...prev, columns: [emailCol] }));
            }
            if (salaryCol) {
              setSorting((prev) => ({ ...prev, column: salaryCol }));
              setFiltering((prev) => ({
                ...prev,
                conditions: [{ column: salaryCol, operator: 'gte', value: '50000', secondValue: '' }]
              }));
            }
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

  const headers = selectedFile?.columnHeaders || [];

  const handleAddFilterCondition = () => {
    setFiltering((prev) => ({
      ...prev,
      conditions: [...prev.conditions, { column: headers[0] || '', operator: 'eq', value: '', secondValue: '' }]
    }));
  };

  const handleRemoveFilterCondition = (idx) => {
    setFiltering((prev) => ({
      ...prev,
      conditions: prev.conditions.filter((_, i) => i !== idx)
    }));
  };

  const handleFilterChange = (idx, field, val) => {
    setFiltering((prev) => {
      const next = [...prev.conditions];
      next[idx] = { ...next[idx], [field]: val };
      return { ...prev, conditions: next };
    });
  };

  const toggleOutputFormat = (fmt) => {
    setOutputFormats((prev) =>
      prev.includes(fmt) ? prev.filter((f) => f !== fmt) : [...prev, fmt]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFileId) {
      alert('Please select a file to process');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    // Build operational payload
    const textNorm = {};
    const dateNorm = {};
    const emptyHandling = {};

    if (cleaning.normalizeEmail) {
      headers.filter((h) => h.toLowerCase().includes('email')).forEach((h) => {
        textNorm[h] = 'lowercase';
      });
    }

    if (cleaning.normalizeDates) {
      headers.filter((h) => h.toLowerCase().includes('date')).forEach((h) => {
        dateNorm[h] = { targetFormat: 'YYYY-MM-DD' };
      });
    }

    if (cleaning.fillEmptyPhone) {
      headers.filter((h) => h.toLowerCase().includes('phone')).forEach((h) => {
        emptyHandling[h] = { action: 'fill_default', defaultValue: 'N/A' };
      });
    }

    const payload = {
      fileId: selectedFileId,
      outputFormats: outputFormats.length > 0 ? outputFormats : ['csv'],
      operations: {
        cleaning: {
          enabled: cleaning.enabled,
          trimWhitespace: cleaning.trimWhitespace,
          textNormalization: textNorm,
          dateNormalization: dateNorm,
          emptyValueHandling: emptyHandling
        },
        validation: {
          enabled: validation.enabled,
          requiredFields: validation.requiredFields,
          emailFields: validation.emailFields,
          phoneFields: validation.phoneFields,
          numericFields: validation.numericFields,
          dateFields: validation.dateFields
        },
        deduplication: {
          enabled: deduplication.enabled,
          columns: deduplication.columns,
          caseSensitive: deduplication.caseSensitive,
          keep: deduplication.keep
        },
        filtering: {
          enabled: filtering.enabled,
          logic: filtering.logic,
          conditions: filtering.conditions.filter((c) => c.column && c.operator)
        },
        sorting: {
          enabled: sorting.enabled && Boolean(sorting.column),
          column: sorting.column,
          direction: sorting.direction,
          type: sorting.type
        },
        summary: {
          enabled: summary.enabled
        }
      }
    };

    try {
      const res = await createProcessingJob(payload);
      if (res.success) {
        navigate(`/jobs/${res.data.id}`);
      }
    } catch (err) {
      console.error('Job submission failed:', err);
      setSubmitError(err.response?.data?.error || err.message || 'Job submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <div>
        <h1 className="text-2xl font-bold text-white tracking-tight">Processing Pipeline Configuration</h1>
        <p className="text-sm text-slate-400 mt-1">
          Select and customize any combination of the 6 core operations in a deterministic, streaming execution pipeline.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* File Selector */}
        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-5 space-y-3">
          <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider">
            1. Select Dataset for Processing
          </label>
          <select
            value={selectedFileId}
            onChange={(e) => setSelectedFileId(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
          >
            {files.map((f) => (
              <option key={f.id} value={f.id}>
                {f.originalName} ({f.fileExtension.toUpperCase()}, {(f.fileSize / 1024).toFixed(1)} KB)
              </option>
            ))}
          </select>
          {loadingFile && <p className="text-xs text-sky-400">Loading column metadata...</p>}
        </div>

        {/* OPERATION 1: Data Cleaning */}
        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Operation 1: Data Cleaning</h3>
                <p className="text-xs text-slate-400">Trims strings, normalizes email & date formats, handles empty values.</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={cleaning.enabled}
              onChange={(e) => setCleaning({ ...cleaning, enabled: e.target.checked })}
              className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 bg-slate-900 border-slate-700"
            />
          </div>

          {cleaning.enabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-700/60 text-xs">
              <label className="flex items-center space-x-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={cleaning.trimWhitespace}
                  onChange={(e) => setCleaning({ ...cleaning, trimWhitespace: e.target.checked })}
                  className="rounded text-sky-600 focus:ring-sky-500 bg-slate-900 border-slate-700"
                />
                <span>Trim leading and trailing whitespace</span>
              </label>

              <label className="flex items-center space-x-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={cleaning.normalizeEmail}
                  onChange={(e) => setCleaning({ ...cleaning, normalizeEmail: e.target.checked })}
                  className="rounded text-sky-600 focus:ring-sky-500 bg-slate-900 border-slate-700"
                />
                <span>Normalize email addresses to lowercase</span>
              </label>

              <label className="flex items-center space-x-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={cleaning.normalizeDates}
                  onChange={(e) => setCleaning({ ...cleaning, normalizeDates: e.target.checked })}
                  className="rounded text-sky-600 focus:ring-sky-500 bg-slate-900 border-slate-700"
                />
                <span>Normalize date columns to ISO format (YYYY-MM-DD)</span>
              </label>

              <label className="flex items-center space-x-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={cleaning.fillEmptyPhone}
                  onChange={(e) => setCleaning({ ...cleaning, fillEmptyPhone: e.target.checked })}
                  className="rounded text-sky-600 focus:ring-sky-500 bg-slate-900 border-slate-700"
                />
                <span>Fill empty phone fields with "N/A"</span>
              </label>
            </div>
          )}
        </div>

        {/* OPERATION 2: Data Validation */}
        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Operation 2: Data Validation</h3>
                <p className="text-xs text-slate-400">Routes invalid records to invalid_records.csv with an error_reason column.</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={validation.enabled}
              onChange={(e) => setValidation({ ...validation, enabled: e.target.checked })}
              className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 bg-slate-900 border-slate-700"
            />
          </div>

          {validation.enabled && (
            <div className="space-y-3 pt-3 border-t border-slate-700/60 text-xs">
              <div>
                <label className="block text-slate-400 font-medium mb-1">Required Columns (Cannot be empty)</label>
                <div className="flex flex-wrap gap-2">
                  {headers.map((h) => (
                    <label key={h} className="flex items-center space-x-1.5 px-2.5 py-1 rounded bg-slate-900 border border-slate-700">
                      <input
                        type="checkbox"
                        checked={validation.requiredFields.includes(h)}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...validation.requiredFields, h]
                            : validation.requiredFields.filter((f) => f !== h);
                          setValidation({ ...validation, requiredFields: next });
                        }}
                        className="rounded text-sky-600"
                      />
                      <span className="text-slate-300 font-mono">{h}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-slate-400 font-medium mb-1">Email Validation Columns</label>
                <div className="flex flex-wrap gap-2">
                  {headers.map((h) => (
                    <label key={h} className="flex items-center space-x-1.5 px-2.5 py-1 rounded bg-slate-900 border border-slate-700">
                      <input
                        type="checkbox"
                        checked={validation.emailFields.includes(h)}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...validation.emailFields, h]
                            : validation.emailFields.filter((f) => f !== h);
                          setValidation({ ...validation, emailFields: next });
                        }}
                        className="rounded text-sky-600"
                      />
                      <span className="text-slate-300 font-mono">{h}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* OPERATION 3: Duplicate Removal */}
        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
                <CopyX className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Operation 3: Duplicate Removal</h3>
                <p className="text-xs text-slate-400">Stores removed duplicates separately in duplicate_records.csv.</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={deduplication.enabled}
              onChange={(e) => setDeduplication({ ...deduplication, enabled: e.target.checked })}
              className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 bg-slate-900 border-slate-700"
            />
          </div>

          {deduplication.enabled && (
            <div className="space-y-3 pt-3 border-t border-slate-700/60 text-xs">
              <div>
                <label className="block text-slate-400 font-medium mb-1">Duplicate Detection Columns (Default: All)</label>
                <div className="flex flex-wrap gap-2">
                  {headers.map((h) => (
                    <label key={h} className="flex items-center space-x-1.5 px-2.5 py-1 rounded bg-slate-900 border border-slate-700">
                      <input
                        type="checkbox"
                        checked={deduplication.columns.includes(h)}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...deduplication.columns, h]
                            : deduplication.columns.filter((c) => c !== h);
                          setDeduplication({ ...deduplication, columns: next });
                        }}
                        className="rounded text-sky-600"
                      />
                      <span className="text-slate-300 font-mono">{h}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-6 items-center">
                <label className="flex items-center space-x-2 text-slate-300">
                  <input
                    type="checkbox"
                    checked={deduplication.caseSensitive}
                    onChange={(e) => setDeduplication({ ...deduplication, caseSensitive: e.target.checked })}
                    className="rounded text-sky-600"
                  />
                  <span>Case-sensitive comparison</span>
                </label>

                <div className="flex items-center space-x-3">
                  <span className="text-slate-400 font-medium">Keep Occurrence:</span>
                  <label className="flex items-center space-x-1.5 text-slate-300">
                    <input
                      type="radio"
                      name="keepOccur"
                      value="first"
                      checked={deduplication.keep === 'first'}
                      onChange={() => setDeduplication({ ...deduplication, keep: 'first' })}
                      className="text-sky-600"
                    />
                    <span>First occurrence</span>
                  </label>
                  <label className="flex items-center space-x-1.5 text-slate-300">
                    <input
                      type="radio"
                      name="keepOccur"
                      value="last"
                      checked={deduplication.keep === 'last'}
                      onChange={() => setDeduplication({ ...deduplication, keep: 'last' })}
                      className="text-sky-600"
                    />
                    <span>Last occurrence</span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* OPERATION 4: Filtering */}
        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                <Filter className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Operation 4: Data Filtering</h3>
                <p className="text-xs text-slate-400">Filter dataset with conditions (equal, greater, contains, between) and AND/OR logic.</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={filtering.enabled}
              onChange={(e) => setFiltering({ ...filtering, enabled: e.target.checked })}
              className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 bg-slate-900 border-slate-700"
            />
          </div>

          {filtering.enabled && (
            <div className="space-y-3 pt-3 border-t border-slate-700/60 text-xs">
              <div className="flex items-center space-x-3">
                <span className="text-slate-400 font-medium">Logical Combination:</span>
                <button
                  type="button"
                  onClick={() => setFiltering({ ...filtering, logic: filtering.logic === 'AND' ? 'OR' : 'AND' })}
                  className="px-3 py-1 rounded bg-slate-900 border border-slate-700 font-mono font-bold text-sky-400"
                >
                  {filtering.logic}
                </button>
              </div>

              {filtering.conditions.map((cond, idx) => (
                <div key={idx} className="flex flex-wrap items-center gap-2 bg-slate-900/60 p-2.5 rounded-lg border border-slate-800">
                  <select
                    value={cond.column}
                    onChange={(e) => handleFilterChange(idx, 'column', e.target.value)}
                    className="bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-slate-200"
                  >
                    <option value="">Select column</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>

                  <select
                    value={cond.operator}
                    onChange={(e) => handleFilterChange(idx, 'operator', e.target.value)}
                    className="bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-slate-200"
                  >
                    <option value="eq">Equal to (=)</option>
                    <option value="neq">Not equal (!=)</option>
                    <option value="gt">Greater than (&gt;)</option>
                    <option value="gte">Greater or equal (&gt;=)</option>
                    <option value="lt">Less than (&lt;)</option>
                    <option value="lte">Less or equal (&lt;=)</option>
                    <option value="contains">Contains text</option>
                    <option value="between">Between values</option>
                    <option value="is_not_empty">Is not empty</option>
                  </select>

                  {cond.operator !== 'is_not_empty' && (
                    <input
                      type="text"
                      placeholder="Value"
                      value={cond.value}
                      onChange={(e) => handleFilterChange(idx, 'value', e.target.value)}
                      className="bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-slate-200 w-36"
                    />
                  )}

                  {cond.operator === 'between' && (
                    <input
                      type="text"
                      placeholder="Max value"
                      value={cond.secondValue}
                      onChange={(e) => handleFilterChange(idx, 'secondValue', e.target.value)}
                      className="bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-slate-200 w-36"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => handleRemoveFilterCondition(idx)}
                    className="p-1.5 rounded hover:bg-rose-500/20 text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={handleAddFilterCondition}
                className="flex items-center gap-1.5 text-sky-400 hover:text-sky-300 font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Add Condition
              </button>
            </div>
          )}
        </div>

        {/* OPERATION 5: Sorting */}
        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400 border border-purple-500/20">
                <ArrowUpDown className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Operation 5: External Sorting</h3>
                <p className="text-xs text-slate-400">Sorts the entire dataset across multiple chunk files on disk via K-way merge.</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={sorting.enabled}
              onChange={(e) => setSorting({ ...sorting, enabled: e.target.checked })}
              className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 bg-slate-900 border-slate-700"
            />
          </div>

          {sorting.enabled && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-700/60 text-xs">
              <div>
                <label className="block text-slate-400 font-medium mb-1">Sort Column</label>
                <select
                  value={sorting.column}
                  onChange={(e) => setSorting({ ...sorting, column: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-slate-200"
                >
                  <option value="">Select column</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-400 font-medium mb-1">Direction</label>
                <select
                  value={sorting.direction}
                  onChange={(e) => setSorting({ ...sorting, direction: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-slate-200"
                >
                  <option value="asc">Ascending (A-Z, 0-9)</option>
                  <option value="desc">Descending (Z-A, 9-0)</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400 font-medium mb-1">Data Type</label>
                <select
                  value={sorting.type}
                  onChange={(e) => setSorting({ ...sorting, type: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-slate-200"
                >
                  <option value="auto">Auto-detect</option>
                  <option value="number">Numeric</option>
                  <option value="text">Text (Alphabetical)</option>
                  <option value="date">Date</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* OPERATION 6: Data Summary & Export Formats */}
        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-5 space-y-4">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-teal-500/10 text-teal-400 border border-teal-500/20">
              <FileCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Operation 6: Summary & Output Formats</h3>
              <p className="text-xs text-slate-400">Generates executive PDF report, summary.json, and packaged ZIP archive.</p>
            </div>
          </div>

          <div className="space-y-3 pt-3 border-t border-slate-700/60 text-xs">
            <label className="block text-slate-400 font-medium">Select Output Data Formats to Generate:</label>
            <div className="flex flex-wrap gap-3">
              {[
                { id: 'csv', label: 'CSV (.csv)' },
                { id: 'excel', label: 'Excel (.xlsx)' },
                { id: 'json', label: 'JSON Array (.json)' },
                { id: 'jsonl', label: 'JSON Lines (.jsonl)' }
              ].map((fmt) => (
                <label
                  key={fmt.id}
                  className={`flex items-center space-x-2 px-3 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                    outputFormats.includes(fmt.id)
                      ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={outputFormats.includes(fmt.id)}
                    onChange={() => toggleOutputFormat(fmt.id)}
                    className="rounded text-sky-600"
                  />
                  <span>{fmt.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Error Alert */}
        {submitError && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
            <p className="font-semibold">Pipeline Submission Failed</p>
            <p className="mt-0.5">{submitError}</p>
          </div>
        )}

        {/* Submit Button */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={submitting || !selectedFileId}
            className="w-full flex items-center justify-center space-x-2 py-3.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white font-bold text-sm transition-all shadow-xl shadow-sky-600/25 disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Submitting to BullMQ Queue...</span>
              </>
            ) : (
              <>
                <Play className="w-5 h-5" />
                <span>Launch Processing Pipeline</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

export default ConfigPage;
