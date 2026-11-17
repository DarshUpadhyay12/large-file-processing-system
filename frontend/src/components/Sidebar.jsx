import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  PlusCircle,
  UploadCloud,
  Play,
  Clock,
  Download,
  FileBarChart2,
  Settings,
  HardDrive
} from 'lucide-react';

const navItems = [
  { path: '/', label: 'Overview', icon: LayoutDashboard },
  { path: '/config', label: 'Create Job', icon: PlusCircle },
  { path: '/upload', label: 'File Uploads', icon: UploadCloud },
  { path: '/active', label: 'Active Jobs', icon: Play },
  { path: '/history', label: 'Processing History', icon: Clock },
  { path: '/downloads', label: 'Results & Reports', icon: Download },
  { path: '/settings', label: 'Settings', icon: Settings },
];

export const Sidebar = () => {
  return (
    <aside className="w-56 bg-app-sidebar border-r border-[#D8DEE4] flex flex-col justify-between shrink-0 select-none">
      <div className="py-3">
        <div className="px-3 pb-2 text-[11px] font-semibold tracking-wider uppercase text-app-muted">
          Platform
        </div>
        <nav className="space-y-0.5 px-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center space-x-2.5 px-2.5 py-1.5 text-xs font-medium rounded-xs transition-colors ${
                    isActive
                      ? 'bg-[#EAECEF] text-app-text font-semibold border-l-2 border-primary -ml-[2px] pl-[12px]'
                      : 'text-app-muted hover:text-app-text hover:bg-app-hover'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0 text-app-muted" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Infrastructure Telemetry Footer */}
      <div className="p-3 border-t border-[#D8DEE4] bg-white text-xs text-app-muted space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-app-text">Storage Mode</span>
          <span className="font-mono text-app-text">Stream / Disk</span>
        </div>
        <div className="flex items-center justify-between text-[11px]">
          <span>Max File Size</span>
          <span className="font-mono text-app-text">500 MB</span>
        </div>
        <div className="flex items-center justify-between text-[11px]">
          <span>Engine</span>
          <span className="font-mono text-app-text">BullMQ + Node</span>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
