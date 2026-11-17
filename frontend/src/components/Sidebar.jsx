import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  UploadCloud,
  Sliders,
  PlayCircle,
  History,
  FileCheck2,
  DownloadCloud,
  Settings
} from 'lucide-react';

const navItems = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/upload', label: 'Upload Files', icon: UploadCloud },
  { path: '/config', label: 'Processing Pipeline', icon: Sliders },
  { path: '/active', label: 'Active Jobs', icon: PlayCircle },
  { path: '/history', label: 'Processing History', icon: History },
  { path: '/downloads', label: 'Download Results', icon: DownloadCloud },
  { path: '/settings', label: 'System Settings', icon: Settings },
];

export const Sidebar = () => {
  return (
    <aside className="w-64 border-r border-slate-800 bg-slate-900/60 p-4 flex flex-col justify-between shrink-0">
      <div className="space-y-1">
        <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">Navigation</p>
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center space-x-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-sky-500/10 text-sky-400 border border-sky-500/20'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </div>

      <div className="p-3 bg-slate-800/40 rounded-xl border border-slate-800 text-xs text-slate-400">
        <div className="flex items-center space-x-2 text-sky-400 mb-1 font-semibold">
          <FileCheck2 className="w-4 h-4" />
          <span>Production Ready</span>
        </div>
        <p className="text-[11px] leading-relaxed text-slate-400">
          Streams CSV & Excel without loading entire files into memory. 6 operations in 1 job.
        </p>
      </div>
    </aside>
  );
};

export default Sidebar;
