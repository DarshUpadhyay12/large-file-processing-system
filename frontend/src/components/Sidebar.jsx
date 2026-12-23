import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Sliders,
  PlayCircle,
  HardDrive,
  Cpu,
  Server,
  Layers,
  Film
} from 'lucide-react';
import { SystemDrawer } from './SystemDrawer';

export const Sidebar = () => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <>
      <aside className="w-56 bg-app-sidebar border-r border-[#D8DEE4] flex flex-col justify-between shrink-0 select-none">
        <div className="py-3">
          <div className="px-3 pb-2 text-[11px] font-semibold tracking-wider uppercase text-app-muted">
            Platform
          </div>
          <nav className="space-y-0.5 px-2">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `flex items-center space-x-2.5 px-2.5 py-2 text-xs font-medium rounded-xs transition-colors ${
                  isActive
                    ? 'bg-[#EAECEF] text-app-text font-semibold border-l-2 border-primary -ml-[2px] pl-[12px]'
                    : 'text-app-muted hover:text-app-text hover:bg-app-hover'
                }`
              }
            >
              <Sliders className="w-4 h-4 shrink-0 text-app-muted" />
              <span>Processing Studio</span>
            </NavLink>

            <NavLink
              to="/media"
              className={({ isActive }) =>
                `flex items-center space-x-2.5 px-2.5 py-2 text-xs font-medium rounded-xs transition-colors ${
                  isActive
                    ? 'bg-[#EAECEF] text-app-text font-semibold border-l-2 border-primary -ml-[2px] pl-[12px]'
                    : 'text-app-muted hover:text-app-text hover:bg-app-hover'
                }`
              }
            >
              <Film className="w-4 h-4 shrink-0 text-app-muted" />
              <span>Media Studio</span>
            </NavLink>

            <NavLink
              to="/jobs"
              className={({ isActive }) =>
                `flex items-center space-x-2.5 px-2.5 py-2 text-xs font-medium rounded-xs transition-colors ${
                  isActive
                    ? 'bg-[#EAECEF] text-app-text font-semibold border-l-2 border-primary -ml-[2px] pl-[12px]'
                    : 'text-app-muted hover:text-app-text hover:bg-app-hover'
                }`
              }
            >
              <PlayCircle className="w-4 h-4 shrink-0 text-app-muted" />
              <span>Jobs & Downloads</span>
            </NavLink>
          </nav>
        </div>

        {/* System Settings & Infrastructure Action */}
        <div className="p-3 border-t border-[#D8DEE4] bg-white text-xs text-app-muted space-y-2">
          <button
            onClick={() => setDrawerOpen(true)}
            className="w-full flex items-center justify-between p-2 bg-[#F5F6F7] hover:bg-[#EAECEF] border border-[#D8DEE4] rounded-xs text-[11px] font-medium text-app-text transition-colors"
          >
            <div className="flex items-center space-x-1.5">
              <Server className="w-3.5 h-3.5 text-app-muted" />
              <span>Cluster Specs</span>
            </div>
            <span className="font-mono text-[10px] text-app-muted">Ports & Queue</span>
          </button>

          <div className="space-y-1 text-[11px] text-app-muted">
            <div className="flex justify-between">
              <span>Engine:</span>
              <span className="font-mono text-app-text">BullMQ + Node</span>
            </div>
            <div className="flex justify-between">
              <span>Limit:</span>
              <span className="font-mono text-app-text">500 MB / Stream</span>
            </div>
          </div>
        </div>
      </aside>

      <SystemDrawer isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
};

export default Sidebar;
