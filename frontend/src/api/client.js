import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '', // Empty uses the local Vite proxy; production uses the Render API URL
  timeout: 60000
});

// Files API
export const uploadFile = async (file, onUploadProgress) => {
  const formData = new FormData();
  formData.append('file', file);
  const response = await api.post('/api/v1/files/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress
  });
  return response.data;
};

export const getFiles = async (page = 1, limit = 20) => {
  const response = await api.get('/api/v1/files', { params: { page, limit } });
  return response.data;
};

export const getFileDetails = async (id) => {
  const response = await api.get(`/api/v1/files/${id}`);
  return response.data;
};

export const getFilePreview = async (id, limit = 50) => {
  const response = await api.get(`/api/v1/files/${id}/preview`, { params: { limit } });
  return response.data;
};

export const updateFile = async (id, payload) => {
  const response = await api.patch(`/api/v1/files/${id}`, payload);
  return response.data;
};

export const replaceFile = async (id, file, onUploadProgress) => {
  const formData = new FormData();
  formData.append('file', file);
  const response = await api.post(`/api/v1/files/${id}/replace`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress
  });
  return response.data;
};

export const deleteFile = async (id) => {
  const response = await api.delete(`/api/v1/files/${id}`);
  return response.data;
};

// Job Management API
export const createProcessingJob = async (payload) => {
  const response = await api.post('/api/v1/jobs', payload);
  return response.data;
};

export const retryJob = async (id) => {
  const response = await api.post(`/api/v1/jobs/${id}/retry`);
  return response.data;
};

export const cancelJob = async (id) => {
  const response = await api.post(`/api/v1/jobs/${id}/cancel`);
  return response.data;
};

export const getJobMetrics = async () => {
  const response = await api.get('/api/v1/jobs/metrics');
  return response.data;
};

export const getJobs = async (params = {}) => {
  const response = await api.get('/api/v1/jobs', { params });
  return response.data;
};

export const getJobDetails = async (id) => {
  const response = await api.get(`/api/v1/jobs/${id}`);
  return response.data;
};

export const getJobStatus = async (id) => {
  const response = await api.get(`/api/v1/jobs/${id}/status`);
  return response.data;
};

export const getJobProgress = async (id) => {
  const response = await api.get(`/api/v1/jobs/${id}/progress`);
  return response.data;
};

export const getJobErrors = async (id, page = 1, limit = 50) => {
  const response = await api.get(`/api/v1/jobs/${id}/errors`, { params: { page, limit } });
  return response.data;
};

// Reports API
export const getJobSummary = async (jobId) => {
  const response = await api.get(`/api/v1/reports/jobs/${jobId}/summary`);
  return response.data;
};

// Cluster & Worker Monitoring API
export const getClusterMetrics = async () => {
  const response = await api.get('/api/v1/processing/cluster');
  return response.data;
};

export const getWorkerFleet = async () => {
  const response = await api.get('/api/v1/processing/workers');
  return response.data;
};

// Processing modules and storage configuration diagnostics.
export const getProcessingStorageStatus = async () => {
  const response = await api.get('/api/v1/processing/storage');
  return response.data;
};

export const getProcessingModules = async () => {
  const response = await api.get('/api/v1/processing/modules');
  return response.data;
};

// Health API
export const getSystemHealth = async () => {
  const response = await api.get('/health');
  return response.data;
};

export default api;
