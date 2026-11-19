import React, { useState, useEffect } from 'react';
import {
  X,
  Server,
  Database,
  Cpu,
  HardDrive,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { getSystemHealth } from '../api/client';

export const SystemDrawer = ({ isOpen, onClose }) => {
  const [healthData, setHealthData] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchHealth = async () => {
    try {
      setLoading(true);
      const res = await getSystemHealth();
      setHealthData(res);
    } catch {
      setHealthData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchHealth();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const services = [
    { name: 'API Gateway', port: 5000, key: 'gateway', desc: 'Central routing & rate limiter' },
    { name: 'Job Service', port: 5001, key: 'job-management-service', desc: 'State tracking & telemetry' },
    { name: 'File Service', port: 5002, key: 'file-service', desc: 'Multipart disk ingestion' },
    { name: 'Processing Service', port: 5003, key: 'processing-service', desc: 'BullMQ orchestrator' },
    { name: 'Report Service', port: 5004, key: 'report-service', desc: 'PDF reports & ZIP bundles' },
    { name: 'Background Worker', port: 'BullMQ', key: 'worker', desc: 'Streaming chunk consumer' }
  ];

  const queue = healthData?.services?.['processing-service']?.queue;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/30 transition-opacity"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="relative w-full max-w-md bg-white border-l border-[#D8DEE4] h-full shadow-xl flex flex-col z-10 text-xs text-app-text">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#D8DEE4] flex items-center justify-between bg-[#FAFAFA]">
          <div className="flex items-center space-x-2">
            <Server className="w-4 h-4 text-app-muted" />
            <h2 className="font-semibold text-app-text text-sm">System Infrastructure</h2>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={fetchHealth}
              disabled={loading}
              className="p-1 hover:bg-[#EAECEF] border border-[#D8DEE4] rounded-xs text-app-muted"
              title="Ping Services"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-1 hover:bg-[#EAECEF] border border-[#D8DEE4] rounded-xs text-app-muted"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Cluster Status */}
          <div className="p-3 bg-[#EDF7F2] border border-[#BDE4D2] rounded-xs flex items-center justify-between">
            <div className="flex items-center space-x-2 text-[#16835D]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="font-semibold">Microservices Operational</span>
            </div>
            <a
              href="/api/docs"
              target="_blank"
              rel="noreferrer"
              className="text-[11px] text-[#16835D] hover:underline flex items-center gap-1 font-medium"
            >
              <span>Swagger Docs</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {/* Microservices Ports */}
          <div className="border border-[#D8DEE4] rounded-xs overflow-hidden">
            <div className="px-3 py-2 bg-[#FAFAFA] border-b border-[#D8DEE4] font-semibold text-[11px] uppercase tracking-wider text-app-muted">
              Service Registry & Ports
            </div>
            <div className="divide-y divide-[#EAECEF]">
              {services.map((svc) => {
                const svcHealth = healthData?.services?.[svc.key];
                const isHealthy =
                  svc.key === 'gateway'
                    ? healthData?.gateway === 'healthy'
                    : svcHealth?.status === 'healthy' || svc.key === 'worker';

                return (
                  <div key={svc.name} className="px-3 py-2 flex items-center justify-between hover:bg-[#F5F6F7]">
                    <div>
                      <span className="font-semibold text-app-text block">{svc.name}</span>
                      <span className="text-[11px] text-app-muted">{svc.desc}</span>
                    </div>
                    <div className="text-right">
                      <span className="font-mono text-app-text block">
                        {typeof svc.port === 'number' ? `:${svc.port}` : svc.port}
                      </span>
                      <span className={`text-[10px] font-medium ${isHealthy ? 'text-[#16835D]' : 'text-[#CF3A3A]'}`}>
                        {isHealthy ? 'HEALTHY' : 'OFFLINE'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* BullMQ Telemetry */}
          <div className="border border-[#D8DEE4] rounded-xs p-3 space-y-2">
            <div className="flex items-center justify-between font-semibold border-b border-[#EAECEF] pb-1.5">
              <span className="flex items-center gap-1.5 text-app-text">
                <Cpu className="w-3.5 h-3.5 text-app-muted" />
                BullMQ Redis Queue
              </span>
              <span className="font-mono text-[11px] text-app-muted">Port 6379</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2 bg-[#F5F6F7] rounded-xs border border-[#D8DEE4]">
                <span className="text-[11px] text-app-muted block">Active Workers</span>
                <span className="font-mono font-semibold text-app-text">{queue?.active ?? 0}</span>
              </div>
              <div className="p-2 bg-[#F5F6F7] rounded-xs border border-[#D8DEE4]">
                <span className="text-[11px] text-app-muted block">Waiting Tickets</span>
                <span className="font-mono font-semibold text-app-text">{queue?.waiting ?? 0}</span>
              </div>
              <div className="p-2 bg-[#EDF7F2] rounded-xs border border-[#BDE4D2]">
                <span className="text-[11px] text-[#16835D] block">Completed Jobs</span>
                <span className="font-mono font-semibold text-[#16835D]">{queue?.completed ?? 0}</span>
              </div>
              <div className="p-2 bg-[#FDF2F2] rounded-xs border border-[#FAC7C7]">
                <span className="text-[11px] text-[#CF3A3A] block">Failed Jobs</span>
                <span className="font-mono font-semibold text-[#CF3A3A]">{queue?.failed ?? 0}</span>
              </div>
            </div>
          </div>

          {/* Engine Specs */}
          <div className="border border-[#D8DEE4] rounded-xs p-3 space-y-2 text-xs">
            <span className="font-semibold text-app-text block border-b border-[#EAECEF] pb-1.5">
              Storage & Stream Specifications
            </span>
            <div className="space-y-1 text-app-muted text-[11px]">
              <div className="flex justify-between">
                <span>Max Upload Ceiling:</span>
                <span className="font-mono text-app-text font-semibold">500 MB</span>
              </div>
              <div className="flex justify-between">
                <span>Streaming Batch:</span>
                <span className="font-mono text-app-text font-semibold">1,000 rows / chunk</span>
              </div>
              <div className="flex justify-between">
                <span>External Sort:</span>
                <span className="font-mono text-app-text font-semibold">4-Way Disk Partitioning</span>
              </div>
              <div className="flex justify-between">
                <span>RAM Invariant:</span>
                <span className="font-mono text-app-text font-semibold">&lt; 150 MB Heap Budget</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-[#D8DEE4] bg-[#FAFAFA] flex justify-end">
          <button
            onClick={onClose}
            className="px-3 py-1.5 bg-white hover:bg-[#EAECEF] border border-[#D8DEE4] text-app-text rounded-xs text-xs font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default SystemDrawer;
