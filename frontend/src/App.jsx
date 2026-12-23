import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import StudioPage from './pages/StudioPage';
import JobsPage from './pages/JobsPage';
import MediaStudioPage from './pages/MediaStudioPage';

export function App() {
  return (
    <BrowserRouter>
      <div className="flex flex-col min-h-screen bg-[#F5F6F7] text-[#24292F] font-sans antialiased">
        <Navbar />
        <div className="flex flex-1 overflow-hidden">
          <Sidebar />
          <main className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-7xl mx-auto">
              <Routes>
                {/* 2 Primary Unified Views */}
                <Route path="/" element={<StudioPage />} />
                <Route path="/jobs" element={<JobsPage />} />
                <Route path="/media" element={<MediaStudioPage />} />
                <Route path="/jobs/:id" element={<JobsPage />} />

                {/* Seamless Redirects for older fragmented paths */}
                <Route path="/upload" element={<Navigate to="/" replace />} />
                <Route path="/config" element={<Navigate to="/" replace />} />
                <Route path="/active" element={<Navigate to="/jobs?status=processing" replace />} />
                <Route path="/history" element={<Navigate to="/jobs" replace />} />
                <Route path="/downloads" element={<Navigate to="/jobs" replace />} />
                <Route path="/settings" element={<Navigate to="/jobs" replace />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </div>
          </main>
        </div>
      </div>
    </BrowserRouter>
  );
}

export default App;
