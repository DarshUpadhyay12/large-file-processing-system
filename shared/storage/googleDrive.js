import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';

const required = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN'];
const enabled = () => String(process.env.STORAGE_PROVIDER || 'local').trim().toLowerCase() === 'google_drive';

// Expose configuration state without ever returning credential values.
export function getStorageStatus() {
  const provider = String(process.env.STORAGE_PROVIDER || 'local').trim().toLowerCase();
  const missingVariables = provider === 'google_drive'
    ? required.filter((key) => !String(process.env[key] || '').trim())
    : [];
  return {
    provider,
    persistent: provider === 'google_drive',
    configured: provider === 'local' || (provider === 'google_drive' && missingVariables.length === 0),
    missingVariables
  };
}

function storageConfigurationError() {
  const status = getStorageStatus();
  const error = new Error(
    `Google Drive storage is enabled but required environment variables are missing: ${status.missingVariables.join(', ')}. Configure them in Render Dashboard > Environment.`
  );
  error.code = 'GOOGLE_DRIVE_NOT_CONFIGURED';
  error.statusCode = 503;
  return error;
}

let cachedToken = null;
let tokenExpiry = 0;

async function accessToken() {
  if (!enabled()) return null;
  if (cachedToken && Date.now() < tokenExpiry - 60_000) return cachedToken;
  const status = getStorageStatus();
  if (!status.configured) throw storageConfigurationError();
  const body = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    client_secret: process.env.GOOGLE_CLIENT_SECRET,
    refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
    grant_type: 'refresh_token'
  });
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error(`Google OAuth refresh failed: ${data.error_description || data.error || response.statusText}`);
  cachedToken = data.access_token;
  tokenExpiry = Date.now() + (Number(data.expires_in || 3600) * 1000);
  return cachedToken;
}

async function driveRequest(url, options = {}) {
  const token = await accessToken();
  const response = await fetch(url, {
    ...options,
    headers: { authorization: `Bearer ${token}`, ...(options.headers || {}) }
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Google Drive API ${response.status}: ${detail.slice(0, 500)}`);
  }
  return response;
}

export const isRemoteStorageEnabled = enabled;

export async function uploadFile(localPath, fileName, mimeType = 'application/octet-stream') {
  if (!enabled()) return null;
  const metadata = { name: fileName };
  if (process.env.GOOGLE_DRIVE_FOLDER_ID) metadata.parents = [process.env.GOOGLE_DRIVE_FOLDER_ID];
  const init = await driveRequest(`${DRIVE_UPLOAD_API}/files?uploadType=resumable&fields=id,name,size,mimeType`, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': mimeType },
    body: JSON.stringify(metadata)
  });
  const sessionUrl = init.headers.get('location');
  if (!sessionUrl) throw new Error('Google Drive did not return a resumable upload URL');
  const stat = await fs.promises.stat(localPath);
  const stream = fs.createReadStream(localPath);
  const uploaded = await driveRequest(sessionUrl, {
    method: 'PUT',
    headers: { 'content-type': mimeType, 'content-length': String(stat.size) },
    body: stream,
    duplex: 'half'
  });
  const result = await uploaded.json();
  if (!result.id) throw new Error('Google Drive upload completed without a file ID');
  return result.id;
}

export async function downloadFile(fileId, destinationPath) {
  if (!enabled()) throw new Error('Google Drive storage is not enabled');
  await fs.promises.mkdir(path.dirname(destinationPath), { recursive: true });
  const response = await driveRequest(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`);
  await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(destinationPath));
  return destinationPath;
}

export async function deleteFile(fileId) {
  if (!enabled() || !fileId) return;
  await driveRequest(`${DRIVE_API}/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' });
}

export async function getLocalCopy(fileId, destinationPath) {
  if (!fileId) return destinationPath;
  if (fs.existsSync(destinationPath)) return destinationPath;
  return downloadFile(fileId, destinationPath);
}
