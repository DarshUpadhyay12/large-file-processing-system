import React, { useState, useEffect } from 'react';
import {
  DownloadCloud,
  FileText,
  Archive,
  FileSpreadsheet,
  FileJson,
  Download,
  Filter
} from 'lucide-react';
import { getJobs } from '../api/client';

export const DownloadsPage = () => {
  const [completedJobs, setCompletedJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('all');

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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white tracking-tight">Downloads Hub</h1>
        <p className="text-sm text-slate-400 mt-1">
          Directly download all generated outputs, intermediate error/duplicate sets, PDF reports, and bundled ZIPs.
        </p>
      </div>

      {loading ? (
        <div className="text-center py-16 text-xs text-slate-400">Loading downloadable artifacts...</div>
      ) : completedJobs.length === 0 ? (
        <div className="text-center py-16 text-slate-500 text-xs border border-dashed border-slate-700 rounded-xl">
          No completed jobs found. Once jobs complete, their download packages will appear here.
        </div>
      ) : (
        <div className="space-y-6">
          {completedJobs.map((job) => (
            <div
              key={job.id}
              className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-5 space-y-4 shadow-lg"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-700/80">
                <div>
                  <h3 className="text-base font-bold text-white">
                    {job.file?.originalName || 'Dataset'}
                  </h3>
                  <p className="text-xs text-slate-400 font-mono">
                    Job ID: {job.id} • Completed {new Date(job.completedAt || job.updatedAt).toLocaleString()}
                  </p>
                </div>
                <a
                  href={`http://localhost:5000/api/reports/download/${job.id}/results_package.zip`}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Download Full ZIP</span>
                </a>
              </div>

              {/* Artifacts Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <a
                  href={`http://localhost:5000/api/reports/download/${job.id}/cleaned_data.csv`}
                  className="flex items-center justify-between p-3 rounded-lg bg-slate-900/60 border border-slate-700 hover:border-slate-500 text-xs text-slate-300 transition-colors"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <FileText className="w-4 h-4 text-sky-400" />
                    <span>Cleaned CSV</span>
                  </span>
                  <Download className="w-3.5 h-3.5 text-slate-400" />
                </a>

                <a
                  href={`http://localhost:5000/api/reports/download/${job.id}/cleaned_data.xlsx`}
                  className="flex items-center justify-between p-3 rounded-lg bg-slate-900/60 border border-slate-700 hover:border-slate-500 text-xs text-slate-300 transition-colors"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                    <span>Excel (.xlsx)</span>
                  </span>
                  <Download className="w-3.5 h-3.5 text-slate-400" />
                </a>

                <a
                  href={`http://localhost:5000/api/reports/download/${job.id}/processing_report.pdf`}
                  className="flex items-center justify-between p-3 rounded-lg bg-slate-900/60 border border-slate-700 hover:border-slate-500 text-xs text-slate-300 transition-colors"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <FileText className="w-4 h-4 text-rose-400" />
                    <span>PDF Report</span>
                  </span>
                  <Download className="w-3.5 h-3.5 text-slate-400" />
                </a>

                <a
                  href={`http://localhost:5000/api/reports/download/${job.id}/summary.json`}
                  className="flex items-center justify-between p-3 rounded-lg bg-slate-900/60 border border-slate-700 hover:border-slate-500 text-xs text-slate-300 transition-colors"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <FileJson className="w-4 h-4 text-amber-400" />
                    <span>Summary JSON</span>
                  </span>
                  <Download className="w-3.5 h-3.5 text-slate-400" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default DownloadsPage;
