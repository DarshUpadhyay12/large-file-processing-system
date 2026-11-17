import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Layers, Activity, FileCode, UploadCloud, CheckCircle2, AlertTriangle } from 'lucide-react';
import { getSystemHealth } from '../api/client';

export const Navbar = () => {
  const [health, setHealth] = useState({ status: 'checking' });

  useEffect(() => {
    const checkHealth = async () => {
      try {
        const res = await getSystemHealth();
        setHealth(res);
      } catch (err) {
        setHealth({ status: 'unreachable' });
      }
    };
    checkHealth();
    const interval = setInterval(checkHealth, 10000);
    return () => clearInterval(interval);
  }, []);

  const isHealthy = health.status === 'healthy';

  return (
    <header className="h-16 border-b border-slate-800 bg-slate-900/90 backdrop-blur sticky top-0 z-30 flex items-center justify-between px-6">
      <div className="flex items-center space-x-3">
        <div className="p-2 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-400">
          <Layers className="w-6 h-6" />
        </div>
        <div>
          <span className="text-base font-bold text-white tracking-tight flex items-center gap-2">
            FileStreamer
            <span className="text-xs px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono font-medium border border-sky-500/30">
              v1.0 Microservices
            </span>
          </span>
          <p className="text-xs text-slate-400">Large File Processing System</p>
        </div>
      </div>

      <div className="flex items-center space-x-4">
        {/* System Health Pill */}
        <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full bg-slate-800/80 border border-slate-700 text-xs">
          {isHealthy ? (
            <>
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="text-emerald-400 font-medium">Microservices Online</span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-amber-400 font-medium">System Degraded</span>
            </>
          )}
        </div>

        {/* Swagger Docs Link */}
        <a
          href="http://localhost:5000/api/docs"
          target="_blank"
          rel="noreferrer"
          className="flex items-center space-x-1.5 text-xs text-slate-300 hover:text-white px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 transition-colors"
        >
          <FileCode className="w-4 h-4 text-sky-400" />
          <span>Swagger API</span>
        </a>

        {/* Quick Upload Button */}
        <Link
          to="/upload"
          className="flex items-center space-x-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 px-3.5 py-1.5 rounded-lg transition-colors shadow-sm"
        >
          <UploadCloud className="w-4 h-4" />
          <span>Upload File</span>
        </Link>
      </div>
    </header>
  );
};

export default Navbar;
