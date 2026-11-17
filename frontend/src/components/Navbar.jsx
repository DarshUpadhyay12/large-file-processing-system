import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Layers, Activity, FileText, ExternalLink, RefreshCw, CheckCircle, AlertTriangle } from 'lucide-react';
import { getSystemHealth } from '../api/client';

export const Navbar = () => {
  const [health, setHealth] = useState({ status: 'checking' });
  const [lastChecked, setLastChecked] = useState(null);
  const location = useLocation();

  const checkHealth = async () => {
    try {
      const res = await getSystemHealth();
      setHealth(res);
      setLastChecked(new Date().toLocaleTimeString());
    } catch {
      setHealth({ status: 'unreachable' });
    }
  };

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 15000);
    return () => clearInterval(interval);
  }, []);

  const isHealthy = health.status === 'healthy';

  const getBreadcrumb = () => {
    const path = location.pathname;
    if (path === '/') return 'Overview';
    if (path === '/upload') return 'File Uploads';
    if (path === '/config') return 'Create Job';
    if (path === '/active') return 'Active Jobs';
    if (path === '/history') return 'Processing History';
    if (path.startsWith('/jobs/')) return 'Job Details';
    if (path === '/downloads') return 'Results & Reports';
    if (path === '/settings') return 'System Infrastructure';
    return 'Dashboard';
  };

  return (
    <header className="h-13 bg-white border-b border-[#D8DEE4] px-4 md:px-6 flex items-center justify-between z-20 shrink-0">
      {/* Brand & Breadcrumb */}
      <div className="flex items-center space-x-3 text-sm">
        <Link to="/" className="flex items-center space-x-2 font-semibold text-app-text tracking-tight hover:opacity-80">
          <span className="w-6 h-6 bg-app-text text-white flex items-center justify-center rounded-xs font-mono text-xs font-bold">
            FS
          </span>
          <span className="text-sm font-semibold text-app-text">FileStreamer</span>
        </Link>
        <span className="text-app-muted">/</span>
        <span className="text-xs px-1.5 py-0.5 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs text-app-muted font-medium">
          Enterprise
        </span>
        <span className="text-app-muted hidden sm:inline">/</span>
        <span className="text-sm font-medium text-app-text hidden sm:inline">{getBreadcrumb()}</span>
      </div>

      {/* Right Actions */}
      <div className="flex items-center space-x-3 text-xs">
        {/* Health status indicator */}
        <div className="flex items-center space-x-2 px-2.5 py-1 bg-white border border-[#D8DEE4] rounded-xs text-app-muted select-none">
          <span className={`w-2 h-2 rounded-none ${isHealthy ? 'bg-[#16835D]' : 'bg-[#C47A19]'}`} />
          <span className="font-medium text-app-text">
            {isHealthy ? 'Cluster Healthy' : 'Degraded'}
          </span>
          {lastChecked && (
            <span className="text-[#8C959F] font-mono tabular-nums text-[11px] hidden lg:inline">
              ({lastChecked})
            </span>
          )}
        </div>

        {/* API Docs Link */}
        <a
          href="/api/docs"
          target="_blank"
          rel="noreferrer"
          className="hidden sm:flex items-center space-x-1.5 px-2.5 py-1 bg-white hover:bg-app-hover border border-[#D8DEE4] text-app-text font-medium rounded-xs transition-colors"
          title="Open API Gateway Swagger Documentation"
        >
          <FileText className="w-3.5 h-3.5 text-app-muted" />
          <span>API Docs</span>
          <ExternalLink className="w-3 h-3 text-[#8C959F]" />
        </a>

        {/* Create Job Primary CTA */}
        <Link
          to="/upload"
          className="flex items-center space-x-1.5 px-3 py-1 bg-primary hover:bg-primary-hover text-white font-medium rounded-xs transition-colors"
        >
          <span>New Job</span>
        </Link>
      </div>
    </header>
  );
};

export default Navbar;
