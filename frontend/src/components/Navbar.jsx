import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Layers, Server, FileText, ExternalLink, Activity, AlertTriangle } from 'lucide-react';
import { getSystemHealth } from '../api/client';
import { SystemDrawer } from './SystemDrawer';

export const Navbar = () => {
  const [health, setHealth] = useState({ status: 'checking' });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();

  const checkHealth = async () => {
    try {
      const res = await getSystemHealth();
      setHealth(res);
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
  const storageStatus = health.services?.['processing-service']?.storage;
  const storageNeedsSetup = storageStatus?.provider === 'google_drive' && storageStatus?.configured === false;

  const getBreadcrumb = () => {
    const path = location.pathname;
    if (path === '/') return 'Processing Studio';
    if (path.startsWith('/media')) return 'Media Studio';
    if (path.startsWith('/jobs')) return 'Jobs & Downloads Hub';
    return 'Studio';
  };

  return (
    <>
      <header className="h-13 bg-white border-b border-[#D8DEE4] px-4 md:px-6 flex items-center justify-between z-20 shrink-0">
        {/* Brand & Breadcrumb */}
        <div className="flex items-center space-x-3 text-sm">
          <Link to="/" className="font-semibold text-app-text tracking-tight hover:opacity-80">
            <span className="text-sm font-semibold text-app-text">Large File Processing System</span>
          </Link>
          <span className="text-app-muted">/</span>
          <span className="text-xs px-1.5 py-0.5 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs text-app-muted font-medium">
            Enterprise
          </span>
          <span className="text-app-muted hidden sm:inline">/</span>
          <span className="text-sm font-medium text-app-text hidden sm:inline">{getBreadcrumb()}</span>
        </div>

        {/* Right Actions */}
        <div className="flex items-center space-x-2.5 text-xs">
          {storageNeedsSetup && (
            <span
              className="hidden lg:inline-flex items-center gap-1.5 px-2 py-1 border border-amber-200 bg-amber-50 text-amber-800"
              title={`Missing Render variables: ${(storageStatus.missingVariables || []).join(', ')}`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Google Drive setup required
            </span>
          )}
          {/* Health indicator button (Opens System Drawer) */}
          <button
            onClick={() => setDrawerOpen(true)}
            className="flex items-center space-x-2 px-2.5 py-1 bg-white hover:bg-app-hover border border-[#D8DEE4] rounded-xs text-app-muted transition-colors cursor-pointer"
            title="Inspect System Topology and BullMQ Queue"
          >
            <span className={`w-2 h-2 rounded-none ${isHealthy ? 'bg-[#16835D]' : 'bg-[#C47A19]'}`} />
            <span className="font-medium text-app-text">
              {isHealthy ? 'Cluster Healthy' : 'Degraded'}
            </span>
            <Server className="w-3 h-3 text-[#8C959F]" />
          </button>

          {/* Swagger API Docs */}
          <a
            href="/api/docs"
            target="_blank"
            rel="noreferrer"
            className="hidden sm:flex items-center space-x-1.5 px-2.5 py-1 bg-white hover:bg-app-hover border border-[#D8DEE4] text-app-text font-medium rounded-xs transition-colors"
            title="Open Swagger OpenAPI Documentation"
          >
            <FileText className="w-3.5 h-3.5 text-app-muted" />
            <span>API Docs</span>
            <ExternalLink className="w-3 h-3 text-[#8C959F]" />
          </a>

          {/* New Job CTA */}
          <Link
            to="/"
            className="flex items-center space-x-1.5 px-3 py-1 bg-primary hover:bg-primary-hover text-white font-medium rounded-xs transition-colors"
          >
            <span>+ New Job</span>
          </Link>
        </div>
      </header>

      {/* Slide-over System Drawer */}
      <SystemDrawer isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
};

export default Navbar;
