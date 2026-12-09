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
  AlertCircle,
  Activity,
  Layers
} from 'lucide-react';
import { getSystemHealth, getClusterMetrics } from '../api/client';

export const SystemDrawer = ({ isOpen, onClose }) => {
  const [healthData, setHealthData] = useState(null);
  const [clusterData, setClusterData] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchHealth = async () => {
    try {
      setLoading(true);
      const [hRes, cRes] = await Promise.all([
        getSystemHealth().catch(() => null),
        getClusterMetrics().catch(() => null)
      ]);
      setHealthData(hRes);
      if (cRes?.success) {
        setClusterData(cRes.data);
      }
    } catch {
      setHealthData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchHealth();
      const interval = setInterval(fetchHealth, 3000);
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const services = [
    { name: 'API Gateway', port: 5000, key: 'gateway', desc: 'Central routing & rate limiter' },
    { name: 'Job Service', port: 5001, key: 'job-management-service', desc: 'State tracking & telemetry' },
    { name: 'File Service', port: 5002, key: 'file-service', desc: 'Multipart disk ingestion' },
    { name: 'Processing Service', port: 5003, key: 'processing-service', desc: 'BullMQ orchestrator' },
    { name: 'Report Service', port: 5004, key: 'report-service', desc: 'PDF reports & ZIP bundles' }
  ];

  const queue = clusterData?.queue || healthData?.services?.['processing-service']?.queue;
  const cluster = clusterData?.cluster || { totalWorkers: 0, busyWorkers: 0, idleWorkers: 0 };
  const workers = clusterData?.workers || [];

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/30 transition-opacity"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="relative w-full max-w-lg bg-white border-l border-[#D8DEE4] h-full shadow-xl flex flex-col z-10 text-xs text-app-text">
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#D8DEE4] flex items-center justify-between bg-[#FAFAFA]">
          <div className="flex items-center space-x-2">
            <Server className="w-4 h-4 text-app-muted" />
            <h2 className="font-semibold text-app-text text-sm">Cluster & Worker Fleet</h2>
            <span className="text-[11px] bg-primary text-white px-1.5 py-0.2 rounded-xs font-mono font-bold">
              {cluster.totalWorkers} Worker{cluster.totalWorkers === 1 ? '' : 's'}
            </span>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={fetchHealth}
              disabled={loading}
              className="p-1 hover:bg-[#EAECEF] border border-[#D8DEE4] rounded-xs text-app-muted cursor-pointer"
              title="Refresh Cluster State"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="p-1 hover:bg-[#EAECEF] border border-[#D8DEE4] rounded-xs text-app-muted cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Horizontal Worker Scaling Overview */}
          <div className="border border-[#D8DEE4] rounded-xs p-3 space-y-2 bg-[#FAFAFA]">
            <div className="flex items-center justify-between border-b border-[#EAECEF] pb-1.5">
              <span className="flex items-center gap-1.5 font-semibold text-app-text">
                <Layers className="w-4 h-4 text-primary" />
                Horizontal Worker Fleet
              </span>
              <span className="text-[11px] text-app-muted">
                {cluster.busyWorkers} busy / {cluster.idleWorkers} idle
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2 bg-white rounded-xs border border-[#D8DEE4]">
                <span className="text-[10px] text-app-muted block uppercase">Total Workers</span>
                <span className="font-mono text-sm font-bold text-primary">{cluster.totalWorkers}</span>
              </div>
              <div className="p-2 bg-white rounded-xs border border-[#D8DEE4]">
                <span className="text-[10px] text-app-muted block uppercase">Aggregate RAM</span>
                <span className="font-mono text-sm font-bold text-app-text">
                  {cluster.aggregateMemoryRssMb || 0} MB
                </span>
              </div>
              <div className="p-2 bg-white rounded-xs border border-[#D8DEE4]">
                <span className="text-[10px] text-app-muted block uppercase">Total CPU %</span>
                <span className="font-mono text-sm font-bold text-app-text">
                  {cluster.aggregateCpuPercent || 0}%
                </span>
              </div>
            </div>

            {/* Worker Instances List */}
            {workers.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[10px] font-semibold text-app-muted uppercase tracking-wider block">
                  Active Worker Instances:
                </span>
                <div className="space-y-1">
                  {workers.map((w) => (
                    <div
                      key={w.workerId}
                      className="p-2 bg-white border border-[#D8DEE4] rounded-xs flex items-center justify-between font-mono text-[11px]"
                    >
                      <div className="flex items-center space-x-2">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            w.status === 'busy' ? 'bg-[#2563EB] animate-pulse' : 'bg-[#16835D]'
                          }`}
                        />
                        <span className="font-semibold text-app-text">{w.workerId}</span>
                        <span className="text-[10px] text-app-muted font-normal">(PID: {w.pid})</span>
                      </div>
                      <div className="flex items-center space-x-3 text-[10px]">
                        <span className="text-app-muted">{w.memory?.rssMb || 0} MB RAM</span>
                        <span className="text-app-muted">{w.cpu?.percent || 0}% CPU</span>
                        <span
                          className={`px-1.5 py-0.2 rounded-xs font-semibold ${
                            w.status === 'busy'
                              ? 'bg-[#EFF6FF] text-primary border border-[#BFDBFE]'
                              : 'bg-[#EDF7F2] text-[#16835D] border border-[#BDE4D2]'
                          }`}
                        >
                          {w.status.toUpperCase()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* BullMQ Telemetry */}
          <div className="border border-[#D8DEE4] rounded-xs p-3 space-y-2">
            <div className="flex items-center justify-between font-semibold border-b border-[#EAECEF] pb-1.5">
              <span className="flex items-center gap-1.5 text-app-text">
                <Cpu className="w-3.5 h-3.5 text-app-muted" />
                BullMQ Queue State
              </span>
              <span className="font-mono text-[11px] text-app-muted">Redis 6379</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 text-xs text-center">
              <div className="p-2 bg-[#F5F6F7] rounded-xs border border-[#D8DEE4]">
                <span className="text-[10px] text-app-muted block uppercase">Waiting</span>
                <span className="font-mono font-bold text-app-text">{queue?.waiting ?? 0}</span>
              </div>
              <div className="p-2 bg-[#EFF6FF] rounded-xs border border-[#BFDBFE]">
                <span className="text-[10px] text-primary block uppercase">Active</span>
                <span className="font-mono font-bold text-primary">{queue?.active ?? 0}</span>
              </div>
              <div className="p-2 bg-[#EDF7F2] rounded-xs border border-[#BDE4D2]">
                <span className="text-[10px] text-[#16835D] block uppercase">Done</span>
                <span className="font-mono font-bold text-[#16835D]">{queue?.completed ?? 0}</span>
              </div>
              <div className="p-2 bg-[#FDF2F2] rounded-xs border border-[#FAC7C7]">
                <span className="text-[10px] text-[#CF3A3A] block uppercase">Failed</span>
                <span className="font-mono font-bold text-[#CF3A3A]">{queue?.failed ?? 0}</span>
              </div>
            </div>
          </div>

          {/* Microservices Ports */}
          <div className="border border-[#D8DEE4] rounded-xs overflow-hidden">
            <div className="px-3 py-2 bg-[#FAFAFA] border-b border-[#D8DEE4] font-semibold text-[11px] uppercase tracking-wider text-app-muted">
              Microservice Registry & Ports
            </div>
            <div className="divide-y divide-[#EAECEF]">
              {services.map((svc) => {
                const svcHealth = healthData?.services?.[svc.key];
                const isHealthy =
                  svc.key === 'gateway'
                    ? healthData?.gateway === 'healthy'
                    : svcHealth?.status === 'healthy';

                return (
                  <div key={svc.name} className="px-3 py-2 flex items-center justify-between hover:bg-[#F5F6F7]">
                    <div>
                      <span className="font-semibold text-app-text block">{svc.name}</span>
                      <span className="text-[11px] text-app-muted">{svc.desc}</span>
                    </div>
                    <div className="text-right">
                      <span className="font-mono text-app-text block">
                        :{svc.port}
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

          {/* Engine Specs */}
          <div className="border border-[#D8DEE4] rounded-xs p-3 space-y-2 text-xs">
            <span className="font-semibold text-app-text block border-b border-[#EAECEF] pb-1.5">
              Distributed Streaming Engine Specs
            </span>
            <div className="space-y-1 text-app-muted text-[11px]">
              <div className="flex justify-between">
                <span>Max Dataset Ceiling:</span>
                <span className="font-mono text-app-text font-semibold">5 GB (Streaming)</span>
              </div>
              <div className="flex justify-between">
                <span>I/O HighWaterMark:</span>
                <span className="font-mono text-app-text font-semibold">1 MB Read/Write Buffers</span>
              </div>
              <div className="flex justify-between">
                <span>External Sorter:</span>
                <span className="font-mono text-app-text font-semibold">Binary Min-Heap Priority Queue</span>
              </div>
              <div className="flex justify-between">
                <span>Worker Scaling:</span>
                <span className="font-mono text-primary font-semibold">Horizontal N Replicas (BullMQ)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-[#D8DEE4] bg-[#FAFAFA] flex justify-end">
          <button
            onClick={onClose}
            className="px-3 py-1.5 bg-white hover:bg-[#EAECEF] border border-[#D8DEE4] text-app-text rounded-xs text-xs font-medium cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default SystemDrawer;
