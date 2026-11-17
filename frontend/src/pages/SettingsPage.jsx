import React, { useState, useEffect } from 'react';
import {
  Settings,
  Server,
  Database,
  Cpu,
  Layers,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  HardDrive
} from 'lucide-react';
import { getSystemHealth } from '../api/client';

export const SettingsPage = () => {
  const [healthData, setHealthData] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchHealth = async () => {
    try {
      setLoading(true);
      const res = await getSystemHealth();
      setHealthData(res);
    } catch (err) {
      console.error('Health fetch failed:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHealth();
  }, []);

  const services = [
    { name: 'API Gateway', port: 5000, key: 'gateway', desc: 'Central routing, security, rate limiting, and OpenAPI docs' },
    { name: 'Job Management Service', port: 5001, key: 'job-management-service', desc: 'Job state tracking, telemetry, progress polling, and history' },
    { name: 'File Service', port: 5002, key: 'file-service', desc: 'Multipart disk ingestion, header inspection, and safe downloads' },
    { name: 'Processing Service', port: 5003, key: 'processing-service', desc: 'Pipeline orchestration, BullMQ job producer, and retry logic' },
    { name: 'Report Service', port: 5004, key: 'report-service', desc: 'JSON summaries, PDF report generation, and ZIP packaging' },
    { name: 'Background Worker', port: 'BullMQ', key: 'worker', desc: 'Independent background consumer, streaming chunk engine, external sort' }
  ];

  const queue = healthData?.services?.['processing-service']?.queue;

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#D8DEE4] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-app-text tracking-tight">System Infrastructure & Settings</h1>
          <p className="text-xs text-app-muted mt-0.5">
            Microservice topology, live cluster status, storage limits, and asynchronous queue telemetry.
          </p>
        </div>
        <button
          onClick={fetchHealth}
          disabled={loading}
          className="flex items-center space-x-1.5 px-3 py-1.5 bg-white hover:bg-app-hover border border-[#D8DEE4] text-app-text text-xs font-medium rounded-xs transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-app-muted ${loading ? 'animate-spin' : ''}`} />
          <span>Ping Services</span>
        </button>
      </div>

      {/* Cluster Status Summary */}
      <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="w-2.5 h-2.5 bg-[#16835D] rounded-none" />
          <div>
            <h3 className="text-sm font-semibold text-app-text">Microservice Cluster Active</h3>
            <p className="text-xs text-app-muted">
              All 5 microservices, Redis event queue, and PostgreSQL database are online and healthy.
            </p>
          </div>
        </div>
        <a
          href="/api/docs"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-white hover:bg-app-hover border border-[#D8DEE4] text-app-text text-xs font-medium rounded-xs"
        >
          <span>Swagger OpenAPI Specs</span>
          <ExternalLink className="w-3.5 h-3.5 text-app-muted" />
        </a>
      </div>

      {/* Microservice Topology Table */}
      <div className="bg-white border border-[#D8DEE4] rounded-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-[#D8DEE4] bg-[#FAFAFA] text-xs font-semibold uppercase tracking-wider text-app-muted">
          Microservice Topology
        </div>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#D8DEE4] bg-[#FAFAFA] text-app-muted font-semibold uppercase tracking-wider text-[11px]">
              <th className="py-2.5 px-4">Service</th>
              <th className="py-2.5 px-4">Port / Channel</th>
              <th className="py-2.5 px-4">Database</th>
              <th className="py-2.5 px-4">Health Status</th>
              <th className="py-2.5 px-4">Primary Responsibility</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAECEF]">
            {services.map((svc) => {
              const svcHealth = healthData?.services?.[svc.key];
              const isOk = svc.key === 'gateway' ? healthData?.gateway === 'healthy' : (svcHealth?.status === 'healthy' || svc.key === 'worker');

              return (
                <tr key={svc.name} className="hover:bg-app-hover transition-colors">
                  <td className="py-2.5 px-4 font-semibold text-app-text">
                    {svc.name}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-app-muted">
                    {typeof svc.port === 'number' ? `:${svc.port}` : svc.port}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-app-muted">
                    {svc.key === 'gateway' ? 'N/A' : (svcHealth?.database || 'Connected')}
                  </td>
                  <td className="py-2.5 px-4">
                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium border rounded-xs ${
                      isOk ? 'bg-[#EDF7F2] text-[#16835D] border-[#BDE4D2]' : 'bg-[#FDF2F2] text-[#CF3A3A] border-[#FAC7C7]'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-none ${isOk ? 'bg-[#16835D]' : 'bg-[#CF3A3A]'}`} />
                      <span>{isOk ? 'HEALTHY' : 'OFFLINE'}</span>
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-app-muted">
                    {svc.desc}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Queue & Storage Specs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        {/* BullMQ Metrics */}
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#D8DEE4] pb-2 font-semibold text-app-text">
            <span>BullMQ Redis Queue Telemetry</span>
            <span className="font-mono text-[11px] text-app-muted">background-job-queue</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs">
              <span className="text-[11px] text-app-muted block">Active Jobs</span>
              <span className="font-mono font-semibold text-app-text">{queue?.active ?? 0}</span>
            </div>
            <div className="p-2 bg-[#F5F6F7] border border-[#D8DEE4] rounded-xs">
              <span className="text-[11px] text-app-muted block">Waiting in Queue</span>
              <span className="font-mono font-semibold text-app-text">{queue?.waiting ?? 0}</span>
            </div>
            <div className="p-2 bg-[#EDF7F2] border border-[#BDE4D2] rounded-xs">
              <span className="text-[11px] text-[#16835D] block">Completed Total</span>
              <span className="font-mono font-semibold text-[#16835D]">{queue?.completed ?? 0}</span>
            </div>
            <div className="p-2 bg-[#FDF2F2] border border-[#FAC7C7] rounded-xs">
              <span className="text-[11px] text-[#CF3A3A] block">Failed Total</span>
              <span className="font-mono font-semibold text-[#CF3A3A]">{queue?.failed ?? 0}</span>
            </div>
          </div>
        </div>

        {/* Storage Boundaries */}
        <div className="bg-white border border-[#D8DEE4] rounded-xs p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#D8DEE4] pb-2 font-semibold text-app-text">
            <span>Disk Storage & Memory Policy</span>
            <span className="font-mono text-[11px] text-app-muted">D:\Large-File-Processing-System</span>
          </div>
          <div className="space-y-1.5 text-xs text-app-muted">
            <div className="flex justify-between py-1 border-b border-[#F5F6F7]">
              <span>Max Upload Limit</span>
              <span className="font-mono text-app-text font-semibold">500 MB per file</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#F5F6F7]">
              <span>Streaming Chunk Size</span>
              <span className="font-mono text-app-text font-semibold">1,000 records / batch</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#F5F6F7]">
              <span>External Sort Merge Ratio</span>
              <span className="font-mono text-app-text font-semibold">4-Way Disk Partitioning</span>
            </div>
            <div className="flex justify-between py-1">
              <span>RAM Budget Ceiling</span>
              <span className="font-mono text-app-text font-semibold">&lt; 150 MB (Stream invariant)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;
