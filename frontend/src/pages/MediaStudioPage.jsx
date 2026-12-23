import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Film,
  UploadCloud,
  FileVideo,
  FileAudio,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Download,
  Clock3,
  Gauge,
  Scissors,
  Image as ImageIcon,
  FileJson,
  RefreshCw,
  ArrowUpRight,
  Sparkles
} from 'lucide-react';
import { uploadFile, createProcessingJob, getJobDetails, getProcessingModules, getProcessingStorageStatus } from '../api/client';

const MEDIA_ACCEPT = '.mp4,.mov,.mkv,.webm,.avi,.m4v,.mp3,.wav,.aac,.m4a,.flac,.ogg';
const VIDEO_EXTENSIONS = new Set(['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v']);
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'aac', 'm4a', 'flac', 'ogg']);
const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

const ACTIONS = [
  { id: 'compress', title: 'Compress', description: 'Reduce file size while re-encoding media.', icon: Gauge, group: 'Video & audio' },
  { id: 'convert', title: 'Convert format', description: 'Convert to a different video or audio format.', icon: RefreshCw, group: 'Video & audio' },
  { id: 'thumbnail', title: 'Thumbnail', description: 'Export a still image from a video timestamp.', icon: ImageIcon, group: 'Video only' },
  { id: 'metadata', title: 'Inspect metadata', description: 'Read codecs, duration, dimensions and stream details.', icon: FileJson, group: 'Video & audio' },
  { id: 'extract_audio', title: 'Extract audio', description: 'Save the audio track as a separate file.', icon: FileAudio, group: 'Video & audio' },
  { id: 'resize', title: 'Resize video', description: 'Fit video into a target frame without stretching.', icon: Film, group: 'Video only' },
  { id: 'trim', title: 'Trim clip', description: 'Create a shorter clip from a start time and duration.', icon: Scissors, group: 'Video & audio' }
];

const TERMINAL_STATUSES = new Set(['COMPLETED', 'FAILED', 'CANCELLED']);
const toStatus = (value) => String(value || '').toUpperCase();

function formatBytes(bytes) {
  const value = Number(bytes || 0);
  if (!value) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  return (value / Math.pow(1024, index)).toFixed(index === 0 ? 0 : 2) + ' ' + units[index];
}

function getExtension(fileName = '') {
  return fileName.split('.').pop().toLowerCase();
}

function buildJobConfig(action, options) {
  switch (action) {
    case 'compress':
      return { action: action, crf: Number(options.crf) };
    case 'convert':
      return { action: action, format: options.format };
    case 'thumbnail':
      return { action: action, timestampSeconds: Number(options.timestampSeconds) };
    case 'extract_audio':
      return { action: action, format: options.audioFormat };
    case 'resize':
      return { action: action, width: Number(options.width), height: Number(options.height) };
    case 'trim':
      return { action: action, startSeconds: Number(options.startSeconds), durationSeconds: Number(options.durationSeconds) };
    default:
      return { action: 'metadata' };
  }
}

export default function MediaStudioPage() {
  const [file, setFile] = useState(null);
  const [action, setAction] = useState('compress');
  const [options, setOptions] = useState({
    crf: 28,
    format: 'mp4',
    audioFormat: 'mp3',
    timestampSeconds: 0,
    width: 1280,
    height: 720,
    startSeconds: 0,
    durationSeconds: 10
  });
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [moduleReady, setModuleReady] = useState(null);
  const [storageStatus, setStorageStatus] = useState(null);
  const [jobId, setJobId] = useState('');
  const [job, setJob] = useState(null);
  const [pollError, setPollError] = useState('');

  const extension = file ? getExtension(file.name) : '';
  const isAudioFile = AUDIO_EXTENSIONS.has(extension);
  const isVideoFile = VIDEO_EXTENSIONS.has(extension);
  const availableActions = useMemo(
    () => ACTIONS.filter((item) => item.group !== 'Video only' || !file || isVideoFile),
    [file, isVideoFile]
  );

  useEffect(() => {
    let alive = true;
    Promise.all([getProcessingModules(), getProcessingStorageStatus()])
      .then(([modulesRes, storageRes]) => {
        if (!alive) return;
        const modules = modulesRes?.data || [];
        setModuleReady(modules.some((item) => item.jobType === 'video_processing'));
        setStorageStatus(storageRes?.data || null);
      })
      .catch(() => {
        if (alive) setModuleReady(false);
      });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!jobId) return undefined;
    let timer;
    let stopped = false;
    const refresh = async () => {
      try {
        const res = await getJobDetails(jobId);
        if (stopped || !res?.success) return;
        setJob(res.data);
        setPollError('');
        if (TERMINAL_STATUSES.has(toStatus(res.data?.status))) {
          clearInterval(timer);
        }
      } catch (err) {
        if (!stopped) setPollError(err.response?.data?.error || 'Could not refresh this job yet.');
      }
    };
    refresh();
    timer = setInterval(refresh, 2500);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [jobId]);

  const setOption = (key, value) => setOptions((current) => ({ ...current, [key]: value }));

  const handleFile = (nextFile) => {
    if (!nextFile) return;
    const ext = getExtension(nextFile.name);
    if (!VIDEO_EXTENSIONS.has(ext) && !AUDIO_EXTENSIONS.has(ext)) {
      setError('Choose a supported video or audio file.');
      return;
    }
    setFile(nextFile);
    setError('');
    setJob(null);
    setJobId('');
    setPollError('');
    if (AUDIO_EXTENSIONS.has(ext) && ['thumbnail', 'resize'].includes(action)) setAction('metadata');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!file) {
      setError('Choose a media file first.');
      return;
    }
    if (moduleReady === false) {
      setError('The video processing module is not currently available on the API.');
      return;
    }
    if (storageStatus?.configured === false) {
      setError(
        'Google Drive storage is enabled but not configured. Add these variables in Render Dashboard > Environment: ' +
        (storageStatus.missingVariables || []).join(', ')
      );
      return;
    }

    setSubmitting(true);
    setError('');
    setJob(null);
    setJobId('');
    setUploadProgress(0);

    try {
      setUploading(true);
      const uploaded = await uploadFile(file, (event) => {
        if (event.total) setUploadProgress(Math.round((event.loaded / event.total) * 100));
      });
      setUploading(false);

      const uploadedFileId = uploaded?.data?.id;
      if (!uploaded?.success || !uploadedFileId) {
        throw new Error(uploaded?.error || 'The media upload did not return a file ID.');
      }

      const created = await createProcessingJob({
        fileId: uploadedFileId,
        jobType: 'video_processing',
        config: buildJobConfig(action, options)
      });

      if (!created?.success || !created?.data?.id) {
        throw new Error(created?.error || 'Could not create the media-processing job.');
      }

      setJobId(created.data.id);
      setJob({
        id: created.data.id,
        jobId: created.data.jobId,
        status: created.data.status || 'PENDING',
        progress: 0,
        currentStage: 'PENDING',
        results: []
      });
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Media processing could not be started.');
    } finally {
      setUploading(false);
      setSubmitting(false);
    }
  };

  const status = toStatus(job?.status);
  const progress = Math.max(0, Math.min(100, Number(job?.progress || 0)));
  const results = Array.isArray(job?.results) ? job.results : [];
  const isBusy = submitting || uploading || (jobId && !TERMINAL_STATUSES.has(status));

  const downloadHref = (result) => {
    const path = result.downloadUrl || ('/api/v1/reports/download/' + jobId + '/' + encodeURIComponent(result.fileName || 'output'));
    return /^https?:\/\//i.test(path) ? path : API_ORIGIN + path;
  };

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-col gap-3 border-b border-[#D8DEE4] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-sm border border-[#D8DEE4] bg-white px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-app-muted">
            <Film className="h-3.5 w-3.5 text-primary" /> Media processing workspace
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-app-text">Media Studio</h1>
          <p className="mt-1 max-w-2xl text-sm text-app-muted">
            Process video and audio files with the server-side FFmpeg engine. Upload once, choose an operation, then download the generated result.
          </p>
        </div>
        <Link to="/jobs" className="inline-flex items-center gap-2 self-start rounded-sm border border-[#D8DEE4] bg-white px-3 py-2 text-xs font-medium text-app-text transition hover:bg-app-hover sm:self-auto">
          View all jobs <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {storageStatus?.configured === false && storageStatus.provider === 'google_drive' && (
        <div role="alert" className="flex items-start gap-3 border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Google Drive storage needs configuration</div>
            <p className="mt-1">Uploads and generated results cannot be stored until these Render environment variables are populated: {(storageStatus.missingVariables || []).join(', ')}. Add their values in Render Dashboard; never commit credentials to GitHub.</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 border border-[#D8DEE4] bg-white p-3">
          <div className="rounded-sm bg-[#EEF2FF] p-2 text-primary"><Film className="h-5 w-5" /></div>
          <div><div className="text-xs text-app-muted">Processing engine</div><div className="text-sm font-semibold text-app-text">FFmpeg + FFprobe</div></div>
        </div>
        <div className="flex items-center gap-3 border border-[#D8DEE4] bg-white p-3">
          <div className="rounded-sm bg-[#ECFDF5] p-2 text-[#16835D]"><CheckCircle2 className="h-5 w-5" /></div>
          <div><div className="text-xs text-app-muted">Backend module</div><div className="text-sm font-semibold text-app-text">{moduleReady === null ? 'Checking…' : moduleReady ? 'Available' : 'Unavailable'}</div></div>
        </div>
        <div className="flex items-center gap-3 border border-[#D8DEE4] bg-white p-3">
          <div className="rounded-sm bg-[#FFF7ED] p-2 text-[#C47A19]"><Sparkles className="h-5 w-5" /></div>
          <div><div className="text-xs text-app-muted">Operations</div><div className="text-sm font-semibold text-app-text">7 media actions</div></div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.7fr)]">
        <form onSubmit={handleSubmit} className="space-y-4 border border-[#D8DEE4] bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <div><h2 className="text-sm font-semibold text-app-text">1. Choose a media file</h2><p className="mt-0.5 text-xs text-app-muted">Video: MP4, MOV, MKV, WebM, AVI, M4V · Audio: MP3, WAV, AAC, M4A, FLAC, OGG</p></div>
            <span className="text-[10px] font-medium uppercase tracking-wider text-app-muted">Source</span>
          </div>

          <label
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => { event.preventDefault(); setDragging(false); handleFile(event.dataTransfer.files?.[0]); }}
            className={'flex cursor-pointer flex-col items-center justify-center border border-dashed px-4 py-8 text-center transition ' + (dragging ? 'border-primary bg-primary-subtle' : 'border-[#B8C2CC] bg-[#FAFBFC] hover:border-primary hover:bg-[#F7F9FF]')}
          >
            <input type="file" accept={MEDIA_ACCEPT} className="hidden" onChange={(event) => handleFile(event.target.files?.[0])} />
            <UploadCloud className="mb-2 h-7 w-7 text-primary" />
            <span className="text-sm font-semibold text-app-text">{file ? 'Replace selected media' : 'Drop a file here or click to browse'}</span>
            <span className="mt-1 text-xs text-app-muted">The server enforces the configured upload-size limit.</span>
          </label>

          {file && (
            <div className="flex items-center justify-between gap-3 border border-[#D8DEE4] bg-[#FAFBFC] p-3">
              <div className="flex min-w-0 items-center gap-2.5">
                {isAudioFile ? <FileAudio className="h-5 w-5 shrink-0 text-primary" /> : <FileVideo className="h-5 w-5 shrink-0 text-primary" />}
                <div className="min-w-0"><div className="truncate text-sm font-medium text-app-text">{file.name}</div><div className="text-[11px] text-app-muted">{formatBytes(file.size)} · {extension.toUpperCase()}</div></div>
              </div>
              <button type="button" onClick={() => setFile(null)} className="shrink-0 px-2 py-1 text-xs font-medium text-app-muted hover:text-app-text">Remove</button>
            </div>
          )}

          <div className="border-t border-[#EAECEF] pt-4">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-app-text">2. Select an operation</h2><span className="text-[10px] uppercase tracking-wider text-app-muted">One operation per job</span></div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {availableActions.map((item) => {
                const Icon = item.icon;
                const selected = action === item.id;
                return (
                  <button key={item.id} type="button" onClick={() => setAction(item.id)} className={'flex items-start gap-3 border p-3 text-left transition ' + (selected ? 'border-primary bg-primary-subtle ring-1 ring-primary' : 'border-[#D8DEE4] hover:border-[#9AA6B2] hover:bg-[#FAFBFC]')}>
                    <Icon className={'mt-0.5 h-4 w-4 shrink-0 ' + (selected ? 'text-primary' : 'text-app-muted')} />
                    <span><span className="block text-xs font-semibold text-app-text">{item.title}</span><span className="mt-1 block text-[11px] leading-relaxed text-app-muted">{item.description}</span></span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-[#EAECEF] pt-4">
            <h2 className="mb-3 text-sm font-semibold text-app-text">3. Operation settings</h2>
            {action === 'compress' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs"><label htmlFor="crf" className="font-medium text-app-text">Quality (CRF)</label><span className="font-mono text-app-muted">{options.crf}</span></div>
                <input id="crf" type="range" min="18" max="35" value={options.crf} onChange={(event) => setOption('crf', event.target.value)} className="w-full accent-blue-600" />
                <p className="text-[11px] text-app-muted">Lower values preserve more quality and usually produce larger files. The backend clamps CRF to 18–35.</p>
              </div>
            )}
            {action === 'convert' && (
              <div><label htmlFor="format" className="mb-1 block text-xs font-medium text-app-text">Output format</label><select id="format" value={options.format} onChange={(event) => setOption('format', event.target.value)} className="w-full border border-[#D8DEE4] bg-white px-3 py-2 text-xs text-app-text"><option value="mp4">MP4</option><option value="webm">WebM</option><option value="mkv">MKV</option><option value="mov">MOV</option><option value="mp3">MP3 (audio)</option><option value="wav">WAV (audio)</option><option value="aac">AAC (audio)</option><option value="m4a">M4A (audio)</option></select><p className="mt-1 text-[11px] text-app-muted">Audio-only output needs an audio stream in the source file.</p></div>
            )}
            {action === 'thumbnail' && (
              <div><label htmlFor="timestamp" className="mb-1 block text-xs font-medium text-app-text">Timestamp in seconds</label><input id="timestamp" type="number" min="0" step="0.1" value={options.timestampSeconds} onChange={(event) => setOption('timestampSeconds', event.target.value)} className="w-full border border-[#D8DEE4] px-3 py-2 text-xs" /></div>
            )}
            {action === 'extract_audio' && (
              <div><label htmlFor="audioFormat" className="mb-1 block text-xs font-medium text-app-text">Audio output format</label><select id="audioFormat" value={options.audioFormat} onChange={(event) => setOption('audioFormat', event.target.value)} className="w-full border border-[#D8DEE4] bg-white px-3 py-2 text-xs"><option value="mp3">MP3</option><option value="wav">WAV</option><option value="aac">AAC</option><option value="m4a">M4A</option></select></div>
            )}
            {action === 'resize' && (
              <div className="grid grid-cols-2 gap-3">
                <div><label htmlFor="width" className="mb-1 block text-xs font-medium text-app-text">Width (px)</label><input id="width" type="number" min="16" max="7680" value={options.width} onChange={(event) => setOption('width', event.target.value)} className="w-full border border-[#D8DEE4] px-3 py-2 text-xs" /></div>
                <div><label htmlFor="height" className="mb-1 block text-xs font-medium text-app-text">Height (px)</label><input id="height" type="number" min="16" max="4320" value={options.height} onChange={(event) => setOption('height', event.target.value)} className="w-full border border-[#D8DEE4] px-3 py-2 text-xs" /></div>
                <p className="col-span-2 text-[11px] text-app-muted">The original aspect ratio is preserved and the remaining area is padded.</p>
              </div>
            )}
            {action === 'trim' && (
              <div className="grid grid-cols-2 gap-3">
                <div><label htmlFor="startSeconds" className="mb-1 block text-xs font-medium text-app-text">Start (seconds)</label><input id="startSeconds" type="number" min="0" step="0.1" value={options.startSeconds} onChange={(event) => setOption('startSeconds', event.target.value)} className="w-full border border-[#D8DEE4] px-3 py-2 text-xs" /></div>
                <div><label htmlFor="durationSeconds" className="mb-1 block text-xs font-medium text-app-text">Duration (seconds)</label><input id="durationSeconds" type="number" min="0.1" step="0.1" value={options.durationSeconds} onChange={(event) => setOption('durationSeconds', event.target.value)} className="w-full border border-[#D8DEE4] px-3 py-2 text-xs" /></div>
              </div>
            )}
            {action === 'metadata' && <p className="text-xs text-app-muted">No additional settings are required. FFprobe will collect media-container and stream metadata into a JSON file.</p>}
          </div>

          {error && <div role="alert" className="flex items-start gap-2 border border-red-200 bg-red-50 p-3 text-xs text-red-700"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}

          <button type="submit" disabled={!file || isBusy || moduleReady === false} className="flex w-full items-center justify-center gap-2 bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50">
            {isBusy ? <><Loader2 className="h-4 w-4 animate-spin" />{uploading ? 'Uploading media…' : 'Submitting job…'}</> : <><Film className="h-4 w-4" />Start media processing</>}
          </button>
          {uploading && <div className="h-1.5 overflow-hidden bg-[#EAECEF]"><div className="h-full bg-primary transition-all" style={{ width: uploadProgress + '%' }} /></div>}
          <p className="text-center text-[10px] text-app-muted">Processing runs on the backend worker. Keep the job ID to return to the result later.</p>
        </form>

        <div className="space-y-4">
          <section className="border border-[#D8DEE4] bg-white p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-semibold text-app-text">Processing status</h2>
            {!job ? (
              <div className="py-8 text-center"><Clock3 className="mx-auto mb-2 h-6 w-6 text-app-muted" /><p className="text-xs font-medium text-app-text">No media job started</p><p className="mt-1 text-[11px] text-app-muted">Your job progress and generated files will appear here.</p></div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2"><span className="font-mono text-xs font-semibold text-app-text">{job.jobId || job.id}</span><span className={'border px-2 py-1 text-[10px] font-semibold ' + (status === 'COMPLETED' ? 'border-green-200 bg-green-50 text-green-700' : status === 'FAILED' ? 'border-red-200 bg-red-50 text-red-700' : 'border-[#D8DEE4] bg-[#F5F6F7] text-app-muted')}>{status || 'PENDING'}</span></div>
                <div><div className="mb-1 flex justify-between text-[11px] text-app-muted"><span>{job.currentStage || 'Waiting for worker'}</span><span className="font-mono">{progress}%</span></div><div className="h-2 overflow-hidden bg-[#EAECEF]"><div className="h-full bg-primary transition-all" style={{ width: progress + '%' }} /></div></div>
                {job.errorMessage && <div className="border border-red-200 bg-red-50 p-3 text-xs text-red-700">{job.errorMessage}</div>}
                {pollError && <p className="text-[11px] text-app-muted">{pollError}</p>}
                <Link to={'/jobs/' + job.id} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">Open job details <ArrowUpRight className="h-3 w-3" /></Link>
              </div>
            )}
          </section>

          <section className="border border-[#D8DEE4] bg-white p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-app-text">Generated files</h2><span className="text-[10px] uppercase tracking-wider text-app-muted">{results.length} files</span></div>
            {results.length === 0 ? (
              <div className="py-7 text-center"><Download className="mx-auto mb-2 h-6 w-6 text-app-muted" /><p className="text-xs text-app-muted">{status === 'FAILED' ? 'No output was generated.' : 'Files will be listed when the job completes.'}</p></div>
            ) : (
              <div className="space-y-2">
                {results.map((result) => (
                  <div key={result.id || result.fileName} className="flex items-center justify-between gap-3 border border-[#EAECEF] p-3">
                    <div className="flex min-w-0 items-center gap-2"><FileJson className="h-4 w-4 shrink-0 text-app-muted" /><div className="min-w-0"><div className="truncate text-xs font-medium text-app-text">{result.fileName}</div><div className="text-[10px] text-app-muted">{String(result.fileType || 'file').toUpperCase()} · {formatBytes(result.fileSize)}</div></div></div>
                    <a href={downloadHref(result)} className="inline-flex shrink-0 items-center gap-1 border border-[#D8DEE4] px-2.5 py-1.5 text-[11px] font-semibold text-app-text hover:bg-app-hover" rel="noreferrer"><Download className="h-3 w-3" />Download</a>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
