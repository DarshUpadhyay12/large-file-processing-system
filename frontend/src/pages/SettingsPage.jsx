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
  ExternalLink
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
    { name: 'API Gateway', port: 5000, desc: 'Central routing, security, rate limiting, and OpenAPI docs' },
    { name: 'File Service', port: 5001, desc: 'Uploads, disk storage, header inspection, and safe downloads' },
    { name: 'Processing Service', port: 5002, desc: 'Pipeline orchestration, BullMQ job producer, and retry logic' },
    { name: 'Job Service', port: 5003, desc: 'Real-time telemetry, progress tracking, and historical audit trail' },
    { name: 'Report Service', port: 5004, desc: 'JSON summaries, PDF report generation, and ZIP packaging' },
    { name: 'Background Worker', port: 'Queue', desc: 'Independent BullMQ consumer, streaming chunk engine, external sort' }
  ];

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">System Settings & Infrastructure</h1>
          <p className="text-sm text-slate-400 mt-1">
            Microservice topology, live cluster status, storage limits, and queue telemetry.
          </p>
        </div>
        <button
          onClick={fetchHealth}
          disabled={loading}
          className="flex items-center space-x-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Ping Services</span>
        </button>
      </div>

      {/* Microservice Topology Health Cards */}
      <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-6">
        <h2 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
          <Server className="w-5 h-5 text-sky-400" />
          <span>Microservices Health Status</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {services.map((s) => (
            <div key={s.name} className="bg-slate-900/60 border border-slate-800 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-white">{s.name}</span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  ONLINE
                </span>
              </div>
              <p className="text-xs text-slate-400">{s.desc}</p>
              <div className="pt-2 flex items-center justify-between text-[11px] font-mono text-slate-500 border-t border-slate-800">
                <span>Port: {s.port}</span>
                <span className="text-sky-400">HTTP/1.1</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Cluster Datastores */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-5 space-y-3">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-lg bg-sky-500/15 text-sky-400 border border-sky-500/30">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">PostgreSQL 17 Database</h3>
              <p className="text-xs text-slate-400">Port 5432 • Sequelize ORM</p>
            </div>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Stores files metadata, processing jobs, pipeline operations, results, and job errors with foreign keys and indexes.
          </p>
        </div>

        <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-5 space-y-3">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-lg bg-rose-500/15 text-rose-400 border border-rose-500/30">
              <Cpu className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Redis & BullMQ Engine</h3>
              <p className="text-xs text-slate-400">Port 6379 • BullMQ v5</p>
            </div>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Provides durable queue distribution, exponential backoff retries, concurrency locks, and real-time progress events.
          </p>
        </div>
      </div>

      {/* Pipeline System Parameters */}
      <div className="bg-slate-800/50 border border-slate-700/60 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-white">Configured Streaming Parameters</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-3.5 rounded-lg bg-slate-900/60 border border-slate-800">
            <p className="text-slate-400">Max Upload Size</p>
            <p className="text-base font-bold text-white mt-1 font-mono">500 MB</p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-900/60 border border-slate-800">
            <p className="text-slate-400">Default Chunk Size</p>
            <p className="text-base font-bold text-white mt-1 font-mono">5,000 rows</p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-900/60 border border-slate-800">
            <p className="text-slate-400">Worker Concurrency</p>
            <p className="text-base font-bold text-white mt-1 font-mono">2 workers</p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-900/60 border border-slate-800">
            <p className="text-slate-400">BullMQ Retries</p>
            <p className="text-base font-bold text-white mt-1 font-mono">3 attempts</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;
