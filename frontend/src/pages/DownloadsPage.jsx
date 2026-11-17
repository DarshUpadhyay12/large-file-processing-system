import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  DownloadCloud,
  FileText,
  Archive,
  FileSpreadsheet,
  FileCode,
  Download,
  Filter,
  RefreshCw,
  Search
} from 'lucide-react';
import { getJobs } from '../api/client';

export const DownloadsPage = () => {
  const [completedJobs, setCompletedJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formatFilter, setFormatFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchCompletedJobs = async () => {
    try {
      setLoading(true);
      const res = await getJobs({ status: 'completed', limit: 30 });
      if (res.success) {
        setCompletedJobs(res.data);
      }
    } catch (err) {
      console.error('Failed to fetch downloads:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCompletedJobs();
  }, []);

  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  // Flatten all results across completed jobs
  const allArtifacts = completedJobs.flatMap((job) =>
    (job.results || []).map((r) => ({
      ...r,
      parentJobId: job.jobId || job.id,
      parentJobDbId: job.id,
      sourceFileName: job.file?.originalName || 'In-memory source'
    }))
  );

  const filteredArtifacts = allArtifacts.filter((art) => {
    // Format filter
    if (formatFilter !== 'all') {
      const ext = (art.fileName || '').split('.').pop()?.toLowerCase();
      if (formatFilter === 'excel' && !['xlsx', 'xls'].includes(ext)) return false;
      if (formatFilter !== 'excel' && ext !== formatFilter) return false;
    }
    // Search query
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        art.fileName?.toLowerCase().includes(q) ||
        art.parentJobId?.toLowerCase().includes(q) ||
        art.sourceFileName?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#D8DEE4] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-app-text tracking-tight">Results & Downloads Hub</h1>
          <p className="text-xs text-app-muted mt-0.5">
            Directly download all generated outputs, intermediate quarantined sets, PDF reports, and bundled ZIP packages.
          </p>
        </div>
        <button
          onClick={fetchCompletedJobs}
          disabled={loading}
          className="flex items-center space-x-1.5 px-3 py-1.5 bg-white hover:bg-app-hover border border-[#D8DEE4] text-app-text text-xs font-medium rounded-xs transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-app-muted ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="bg-white border border-[#D8DEE4] rounded-xs p-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        {/* Search */}
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 text-app-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search artifacts, Job ID, or source file..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#FAFAFA] border border-[#D8DEE4] rounded-xs pl-8 pr-3 py-1.5 text-xs text-app-text focus:outline-none focus:bg-white focus:border-primary"
          />
        </div>

        {/* Format Selector Pills */}
        <div className="flex items-center space-x-1 overflow-x-auto w-full sm:w-auto">
          {[
            { id: 'all', label: 'All Artifacts' },
            { id: 'csv', label: 'CSV' },
            { id: 'excel', label: 'Excel (.xlsx)' },
            { id: 'json', label: 'JSON' },
            { id: 'pdf', label: 'PDF Reports' },
            { id: 'zip', label: 'ZIP Packages' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFormatFilter(tab.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-xs transition-colors ${
                formatFilter === tab.id
                  ? 'bg-app-text text-white'
                  : 'bg-white hover:bg-app-hover border border-[#D8DEE4] text-app-muted'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Artifacts Table */}
      <div className="bg-white border border-[#D8DEE4] rounded-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-[#D8DEE4] bg-[#FAFAFA] text-xs font-semibold uppercase tracking-wider text-app-muted flex items-center justify-between">
          <span>Generated Artifacts ({filteredArtifacts.length})</span>
          <span className="font-mono text-[11px] text-app-muted">
            Across {completedJobs.length} completed pipelines
          </span>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-app-muted">Loading generated artifacts...</div>
        ) : filteredArtifacts.length === 0 ? (
          <div className="py-12 text-center text-xs text-app-muted">
            {allArtifacts.length === 0
              ? 'No completed jobs or generated outputs yet.'
              : 'No artifacts match the selected filters.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#D8DEE4] bg-[#FAFAFA] text-app-muted font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-2.5 px-4">Artifact Name</th>
                  <th className="py-2.5 px-4">Originating Job</th>
                  <th className="py-2.5 px-4">Source Dataset</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4">File Size</th>
                  <th className="py-2.5 px-4">Generated At</th>
                  <th className="py-2.5 px-4 text-right">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAECEF]">
                {filteredArtifacts.map((art) => (
                  <tr key={art.id} className="hover:bg-app-hover transition-colors">
                    <td className="py-2.5 px-4 font-mono font-medium text-app-text">
                      {art.fileName}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-primary hover:underline">
                      <Link to={`/jobs/${art.parentJobDbId}`}>
                        {art.parentJobId}
                      </Link>
                    </td>
                    <td className="py-2.5 px-4 text-app-muted max-w-xs truncate" title={art.sourceFileName}>
                      {art.sourceFileName}
                    </td>
                    <td className="py-2.5 px-4 font-mono uppercase text-[11px] text-app-muted">
                      {art.fileType ? art.fileType.replace(/_/g, ' ') : '-'}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-app-muted">
                      {formatBytes(art.fileSize)}
                    </td>
                    <td className="py-2.5 px-4 text-app-muted font-mono tabular-nums text-[11px]">
                      {art.createdAt ? new Date(art.createdAt).toLocaleString() : '-'}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <a
                        href={art.downloadUrl}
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
    </div>
  );
};

export default DownloadsPage;
