import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  FileText,
  CheckCircle,
  AlertCircle,
  Trash2,
  Sliders,
  RefreshCw,
  Plus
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
      const res = await getFiles(1, 20);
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
      setError(`Unsupported file format '${ext}'. Only .csv and .xlsx files are accepted.`);
      return false;
    }
    if (file.size > 500 * 1024 * 1024) {
      setError('File size exceeds the 500 MB system threshold.');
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
      const result = await uploadFile(fileToUpload, (progressEvent) => {
        if (progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setUploadProgress(percent);
        }
      });

      if (result.success) {
        setUploadedFileData(result.data);
        fetchFileList();
      } else {
        setError(result.error || 'Upload failed.');
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'File upload encountered an error.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (fileId) => {
    if (!window.confirm('Delete this stored file record?')) return;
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
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#D8DEE4] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-app-text tracking-tight">File Ingestion</h1>
          <p className="text-xs text-app-muted mt-0.5">
            Upload large CSV and Excel datasets directly to disk storage for background stream processing.
          </p>
        </div>
        <div className="text-xs text-app-muted">
          Supported: <span className="font-mono text-app-text font-medium">.csv, .xlsx</span> | Max: <span className="font-mono text-app-text font-medium">500 MB</span>
        </div>
      </div>

      {/* Upload Zone */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border border-dashed rounded-xs p-8 text-center cursor-pointer transition-colors bg-white ${
              dragActive
                ? 'border-primary bg-primary-subtle'
                : 'border-[#D8DEE4] hover:border-[#8C959F]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx"
              className="hidden"
              onChange={handleFileChange}
            />
            <div className="flex flex-col items-center justify-center space-y-2">
              <div className="p-2.5 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs text-app-muted">
                <UploadCloud className="w-6 h-6 text-app-muted" />
              </div>
              <div className="text-xs">
                <span className="font-semibold text-primary hover:underline">Click to browse</span> or drag and drop dataset file here
              </div>
              <p className="text-[11px] text-app-muted">
                Streams directly to disk with path sanitation and MIME verification
              </p>
            </div>
          </div>

          {/* Progress & Status */}
          {uploading && (
            <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-app-text truncate">
                  Uploading: {selectedFile?.name}
                </span>
                <span className="font-mono text-app-muted">{uploadProgress}%</span>
              </div>
              <ProgressBar progress={uploadProgress} showLabel={false} />
            </div>
          )}

          {error && (
            <div className="bg-[#FDF2F2] border border-[#FAC7C7] rounded-xs p-3 text-xs text-[#CF3A3A] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Upload Success Card */}
          {uploadedFileData && (
            <div className="bg-white border border-[#BDE4D2] rounded-xs p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2 text-xs font-semibold text-[#16835D]">
                  <CheckCircle className="w-4 h-4" />
                  <span>File Ingested Successfully</span>
                </div>
                <button
                  onClick={() => navigate('/config', { state: { fileId: uploadedFileData.id } })}
                  className="px-3 py-1 bg-primary hover:bg-primary-hover text-white text-xs font-medium rounded-xs flex items-center gap-1.5"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Configure Pipeline</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-1">
                <div>
                  <span className="text-app-muted block text-[11px]">Filename</span>
                  <span className="font-medium text-app-text truncate block">{uploadedFileData.originalName}</span>
                </div>
                <div>
                  <span className="text-app-muted block text-[11px]">Size</span>
                  <span className="font-mono text-app-text block">{formatBytes(uploadedFileData.fileSize)}</span>
                </div>
                <div>
                  <span className="text-app-muted block text-[11px]">Format</span>
                  <span className="font-mono uppercase text-app-text block">{uploadedFileData.fileExtension}</span>
                </div>
                <div>
                  <span className="text-app-muted block text-[11px]">Columns</span>
                  <span className="font-mono text-app-text block">{uploadedFileData.columnHeaders?.length || 0} columns</span>
                </div>
              </div>

              {uploadedFileData.columnHeaders && uploadedFileData.columnHeaders.length > 0 && (
                <div className="pt-2 border-t border-[#EAECEF]">
                  <span className="text-[11px] font-semibold text-app-muted uppercase tracking-wider block mb-1">
                    Detected Headers
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {uploadedFileData.columnHeaders.map((h, i) => (
                      <span key={i} className="px-1.5 py-0.5 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs font-mono text-[11px] text-app-text">
                        {h}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Upload Guidelines */}
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-3 text-xs self-start">
          <h3 className="font-semibold text-app-text border-b border-[#D8DEE4] pb-2">
            Ingestion Specifications
          </h3>
          <ul className="space-y-2 text-app-muted leading-relaxed">
            <li className="flex items-start gap-1.5">
              <span className="text-app-text font-semibold">•</span>
              <span><strong>Zero RAM Buffering:</strong> Uploads are written to disk chunks via Node streams and Multer.</span>
            </li>
            <li className="flex items-start gap-1.5">
              <span className="text-app-text font-semibold">•</span>
              <span><strong>Inspection:</strong> CSV first row and Excel worksheets are parsed to extract column headers.</span>
            </li>
            <li className="flex items-start gap-1.5">
              <span className="text-app-text font-semibold">•</span>
              <span><strong>Safety:</strong> Strict filename sanitization and directory traversal protections enabled.</span>
            </li>
          </ul>
        </div>
      </div>

      {/* Stored Datasets Table */}
      <div className="bg-white border border-[#D8DEE4] rounded-xs">
        <div className="px-4 py-3 border-b border-[#D8DEE4] flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-app-muted">
            Stored Datasets ({fileList.length})
          </h2>
          <button
            onClick={fetchFileList}
            disabled={loadingFiles}
            className="flex items-center space-x-1 text-xs text-app-muted hover:text-app-text"
          >
            <RefreshCw className={`w-3 h-3 ${loadingFiles ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {loadingFiles && fileList.length === 0 ? (
          <div className="py-8 text-center text-xs text-app-muted">Loading stored datasets...</div>
        ) : fileList.length === 0 ? (
          <div className="py-8 text-center text-xs text-app-muted">No files stored yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#D8DEE4] bg-[#FAFAFA] text-app-muted font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-2.5 px-4">Filename</th>
                  <th className="py-2.5 px-4">Size</th>
                  <th className="py-2.5 px-4">Format</th>
                  <th className="py-2.5 px-4">Headers Detected</th>
                  <th className="py-2.5 px-4">Uploaded At</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECEF]">
                {fileList.map((file) => (
                  <tr key={file.id} className="hover:bg-app-hover transition-colors">
                    <td className="py-2.5 px-4 font-medium text-app-text">
                      {file.originalName}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-app-muted">
                      {formatBytes(file.fileSize)}
                    </td>
                    <td className="py-2.5 px-4 font-mono uppercase text-app-muted">
                      {file.fileExtension}
                    </td>
                    <td className="py-2.5 px-4 text-app-muted">
                      {file.columnHeaders && file.columnHeaders.length > 0 ? (
                        <span className="font-mono tabular-nums">{file.columnHeaders.length} columns</span>
                      ) : (
                        <span className="text-[#8C959F]">None</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-app-muted font-mono tabular-nums text-[11px]">
                      {file.createdAt ? new Date(file.createdAt).toLocaleString() : '-'}
                    </td>
                    <td className="py-2.5 px-4 text-right space-x-1.5">
                      <button
                        onClick={() => navigate('/config', { state: { fileId: file.id } })}
                        className="px-2 py-1 bg-white hover:bg-app-hover border border-[#D8DEE4] text-primary text-[11px] font-medium rounded-xs"
                      >
                        Create Job
                      </button>
                      <button
                        onClick={() => handleDelete(file.id)}
                        className="px-2 py-1 bg-white hover:bg-[#FDF2F2] border border-[#D8DEE4] text-[#CF3A3A] text-[11px] font-medium rounded-xs"
                        title="Delete file"
                      >
                        <Trash2 className="w-3 h-3 inline" />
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
