import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  FileSpreadsheet,
  FileText,
  CheckCircle,
  AlertCircle,
  Trash2,
  Sliders,
  Download,
  Loader2
} from 'lucide-react';
import { uploadFile, getFiles, deleteFile } from '../api/client';
import { ProgressBar } from '../components/ProgressBar';

export const UploadPage = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedFileData, setUploadedFileData] = useState(null);
  const [error, setError] = useState(null);

  const [fileList, setFileList] = useState([]);
  const [loadingFiles, setLoadingFiles] = useState(true);

  const fetchFileList = async () => {
    try {
      setLoadingFiles(true);
      const res = await getFiles(1, 10);
      if (res.success) setFileList(res.data);
    } catch (err) {
      console.error('Failed to fetch files:', err);
    } finally {
      setLoadingFiles(false);
    }
  };

  useEffect(() => {
    fetchFileList();
  }, []);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const validateFile = (file) => {
    const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    if (!['.csv', '.xlsx'].includes(ext)) {
      setError(`Invalid file format: ${ext}. Please upload a CSV (.csv) or Excel (.xlsx) file.`);
      return false;
    }
    if (file.size > 500 * 1024 * 1024) {
      setError('File size exceeds the 500MB system limit.');
      return false;
    }
    setError(null);
    return true;
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (validateFile(file)) {
        setSelectedFile(file);
        handleUpload(file);
      }
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (validateFile(file)) {
        setSelectedFile(file);
        handleUpload(file);
      }
    }
  };

  const handleUpload = async (fileToUpload) => {
    setUploading(true);
    setUploadProgress(0);
    setError(null);
    setUploadedFileData(null);

    try {
      const res = await uploadFile(fileToUpload, (progressEvent) => {
        const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
        setUploadProgress(percent);
      });

      if (res.success) {
        setUploadedFileData(res.data);
        fetchFileList();
      }
    } catch (err) {
      console.error('Upload error:', err);
      setError(err.response?.data?.error || err.message || 'File upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (fileId) => {
    if (!window.confirm('Are you sure you want to delete this file?')) return;
    try {
      await deleteFile(fileId);
      fetchFileList();
      if (uploadedFileData?.id === fileId) {
        setUploadedFileData(null);
        setSelectedFile(null);
      }
    } catch (err) {
      alert(`Delete failed: ${err.message}`);
    }
  };

  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white tracking-tight">Upload Dataset</h1>
        <p className="text-sm text-slate-400 mt-1">
          Upload large CSV or Excel (.xlsx) files up to 500MB. Files are inspected with zero whole-file RAM buffering.
        </p>
      </div>

      {/* Drag & Drop Zone */}
      <div
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`relative border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-all duration-200 ${
          dragActive
            ? 'border-sky-400 bg-sky-500/10'
            : 'border-slate-700 bg-slate-800/40 hover:bg-slate-800/70 hover:border-slate-600'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.xlsx"
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="max-w-md mx-auto space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-sky-500/10 border border-sky-500/20 text-sky-400 flex items-center justify-center mx-auto shadow-inner">
            <UploadCloud className="w-7 h-7" />
          </div>
          <div>
            <p className="text-base font-semibold text-white">
              Click to upload or drag & drop file
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Supports CSV (.csv) and Excel (.xlsx) up to 500 MB
            </p>
          </div>
        </div>
      </div>

      {/* Upload Status / Progress Bar */}
      {uploading && (
        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
              Streaming file to server: {selectedFile?.name}
            </span>
            <span>{uploadProgress}%</span>
          </div>
          <ProgressBar progress={uploadProgress} showLabel={false} />
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div className="flex items-start space-x-3 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <div>
            <p className="font-semibold">Upload Failed</p>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {/* Uploaded File Confirmation & Direct Configuration Link */}
      {uploadedFileData && (
        <div className="bg-slate-800/80 border border-emerald-500/40 rounded-xl p-6 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2.5 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                <CheckCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">{uploadedFileData.originalName}</h3>
                <p className="text-xs text-slate-400">
                  {formatBytes(uploadedFileData.fileSize)} • Stored safely as UUID {uploadedFileData.id.substring(0, 8)}...
                </p>
              </div>
            </div>
            <button
              onClick={() => navigate('/config', { state: { fileId: uploadedFileData.id } })}
              className="flex items-center space-x-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors shadow-lg shadow-emerald-600/20"
            >
              <Sliders className="w-4 h-4" />
              <span>Configure Pipeline Now</span>
            </button>
          </div>

          {/* Detected Column Headers Preview */}
          {uploadedFileData.columnHeaders && uploadedFileData.columnHeaders.length > 0 && (
            <div className="pt-3 border-t border-slate-700/80">
              <p className="text-xs font-semibold text-slate-300 mb-2">
                Detected Columns ({uploadedFileData.columnHeaders.length}):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {uploadedFileData.columnHeaders.map((col, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 font-mono text-[11px]"
                  >
                    {col}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Uploaded Files Library */}
      <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-6">
        <h2 className="text-base font-semibold text-white mb-4">Uploaded Files Library</h2>

        {loadingFiles ? (
          <div className="text-center py-8 text-xs text-slate-400">Loading files...</div>
        ) : fileList.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-500">No files in storage yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-700/80 text-slate-400">
                  <th className="pb-3 font-semibold">File Name</th>
                  <th className="pb-3 font-semibold">Format</th>
                  <th className="pb-3 font-semibold">Size</th>
                  <th className="pb-3 font-semibold">Uploaded At</th>
                  <th className="pb-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {fileList.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 font-medium text-slate-200 flex items-center gap-2">
                      {f.fileExtension === '.xlsx' ? (
                        <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <FileText className="w-4 h-4 text-sky-400 shrink-0" />
                      )}
                      <span>{f.originalName}</span>
                    </td>
                    <td className="py-3 font-mono text-slate-400 uppercase">{f.fileExtension?.replace('.', '')}</td>
                    <td className="py-3 font-mono text-slate-300">{formatBytes(f.fileSize)}</td>
                    <td className="py-3 text-slate-400">{new Date(f.createdAt).toLocaleDateString()}</td>
                    <td className="py-3 text-right space-x-2">
                      <button
                        onClick={() => navigate('/config', { state: { fileId: f.id } })}
                        className="px-2.5 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-400 text-xs font-medium border border-sky-500/30 transition-colors"
                      >
                        Process
                      </button>
                      <a
                        href={`http://localhost:5000/api/files/${f.id}/download`}
                        className="inline-flex items-center px-2 py-1 rounded bg-slate-700/60 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                      <button
                        onClick={() => handleDelete(f.id)}
                        className="px-2 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-medium border border-rose-500/20 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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

export default UploadPage;
