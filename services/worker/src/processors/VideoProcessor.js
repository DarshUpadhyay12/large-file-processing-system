import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { BaseProcessor } from './BaseProcessor.js';
import config from '../../../../shared/config/index.js';
import { createLogger } from '../../../../shared/utils/logger.js';

const log = createLogger('VideoProcessor');
const activeProcesses = new Map();
const VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v']);
const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.aac', '.m4a', '.flac', '.ogg']);
const OUTPUT_FORMATS = new Set(['mp4', 'webm', 'mkv', 'mov', 'mp3', 'wav', 'aac', 'm4a']);
const MAX_PROCESS_MS = Number(process.env.FFMPEG_MAX_PROCESS_MS || 3600000);

function runBinary(binary, args, { jobId, timeoutMs = MAX_PROCESS_MS, onLine } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    if (jobId) activeProcesses.set(jobId, child);
    let stderr = '';
    let stdout = '';
    let progressBuffer = '';
    let settled = false;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (jobId) activeProcesses.delete(jobId);
      error ? reject(error) : resolve(result);
    };
    const timeout = setTimeout(() => {
      child.kill('SIGKILL');
      finish(new Error(`${binary} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    const emitProgressLine = (line) => {
      if (!onLine || settled || !line) return;
      try {
        const pending = onLine(line);
        if (pending && typeof pending.then === 'function') {
          pending.catch((error) => {
            if (settled) return;
            child.kill('SIGTERM');
            finish(error);
          });
        }
      } catch (error) {
        if (settled) return;
        child.kill('SIGTERM');
        finish(error);
      }
    };

    child.stdout.on('data', chunk => {
      const value = chunk.toString();
      stdout += value;
      if (onLine) {
        progressBuffer += value;
        const lines = progressBuffer.split(/\r?\n/);
        progressBuffer = lines.pop() || '';
        lines.forEach(emitProgressLine);
      }
    });
    child.stderr.on('data', chunk => { stderr = (stderr + chunk.toString()).slice(-12000); });
    child.once('error', error => finish(
      error.code === 'ENOENT'
        ? new Error(`${binary} is not installed or not available on PATH`)
        : error
    ));
    child.once('close', code => {
      if (progressBuffer) emitProgressLine(progressBuffer);
      if (code === 0) finish(null, { stdout, stderr });
      else finish(new Error(`${binary} exited with code ${code}: ${stderr.slice(-3000)}`));
    });
  });
}

async function inspectMedia(inputPath, jobId) {
  const { stdout } = await runBinary(process.env.FFPROBE_PATH || 'ffprobe', [
    '-v', 'error', '-show_format', '-show_streams', '-of', 'json', inputPath
  ], { jobId });
  try { return JSON.parse(stdout); }
  catch { throw new Error('FFprobe returned invalid metadata'); }
}

export class VideoProcessor extends BaseProcessor {
  constructor() {
    super('video_processing', 'FFmpeg-powered video/audio inspection, compression, conversion, thumbnails, resizing, trimming and audio extraction');
  }

  validateConfig(options = {}) {
    const action = options.action || 'metadata';
    const allowed = ['compress', 'convert', 'thumbnail', 'metadata', 'extract_audio', 'resize', 'trim'];
    if (!allowed.includes(action)) return { valid: false, error: `Invalid action. Supported: ${allowed.join(', ')}` };
    if (action === 'convert' && !OUTPUT_FORMATS.has(String(options.format || '').toLowerCase())) {
      return { valid: false, error: `Unsupported output format. Supported: ${[...OUTPUT_FORMATS].join(', ')}` };
    }
    if (['compress', 'resize', 'trim'].includes(action) && options.format &&
      !['mp4', 'webm', 'mkv', 'mov'].includes(String(options.format).toLowerCase())) {
      return { valid: false, error: 'Video output format must be mp4, webm, mkv or mov.' };
    }
    if (action === 'resize') {
      const w = Number(options.width), h = Number(options.height);
      if (!Number.isInteger(w) || !Number.isInteger(h) || w < 16 || h < 16 || w > 7680 || h > 4320) {
        return { valid: false, error: 'Resize width and height must be integers within 16–7680 and 16–4320.' };
      }
    }
    if (action === 'trim' && (!Number.isFinite(Number(options.startSeconds)) || Number(options.startSeconds) < 0 ||
      !Number.isFinite(Number(options.durationSeconds)) || Number(options.durationSeconds) <= 0)) {
      return { valid: false, error: 'Trim requires startSeconds >= 0 and durationSeconds > 0.' };
    }
    if (action === 'thumbnail' && options.timestampSeconds !== undefined &&
      (!Number.isFinite(Number(options.timestampSeconds)) || Number(options.timestampSeconds) < 0)) {
      return { valid: false, error: 'timestampSeconds must be a non-negative number.' };
    }
    if (action === 'extract_audio' && options.format &&
      !['mp3', 'wav', 'aac', 'm4a'].includes(String(options.format).toLowerCase())) {
      return { valid: false, error: 'Audio output format must be mp3, wav, aac or m4a.' };
    }
    return { valid: true };
  }

  async process(job, onProgress) {
    const jobId = job.id;
    const inputPath = job.file?.filePath;
    if (!inputPath) throw new Error('Video processing requires an uploaded file attached to the job.');
    const safeInput = path.resolve(inputPath);
    const uploadRoot = path.resolve(config.storage.uploadDir);
    if (safeInput !== uploadRoot && !safeInput.startsWith(uploadRoot + path.sep)) {
      throw new Error('Input file is outside the configured upload directory.');
    }
    const stat = await fs.stat(safeInput).catch(() => null);
    if (!stat?.isFile()) throw new Error('Uploaded media file was not found on disk.');

    const ext = path.extname(job.file.originalName || safeInput).toLowerCase();
    if (!VIDEO_EXTENSIONS.has(ext) && !AUDIO_EXTENSIONS.has(ext)) {
      throw new Error('Unsupported input. Supported video: MP4, MOV, MKV, WebM, AVI, M4V; audio: MP3, WAV, AAC, M4A, FLAC, OGG.');
    }
    const options = job.config || {};
    const validation = this.validateConfig(options);
    if (!validation.valid) throw new Error(validation.error);
    const action = options.action || 'metadata';

    await onProgress?.({ stage: 'inspecting_media', percent: 5, processed: 0, total: 1 });
    const metadata = await inspectMedia(safeInput, jobId);
    const duration = Number(metadata?.format?.duration) || 0;
    const video = (metadata.streams || []).find(s => s.codec_type === 'video');
    const audio = (metadata.streams || []).find(s => s.codec_type === 'audio');
    const sourceFormat = metadata?.format?.format_name || ext.slice(1);

    await fs.mkdir(config.storage.outputDir, { recursive: true });
    if (action === 'metadata') {
      const name = `media-metadata-${jobId}.json`;
      const output = path.join(config.storage.outputDir, name);
      await fs.writeFile(output, JSON.stringify(metadata, null, 2), { flag: 'w' });
      const outputStat = await fs.stat(output);
      await onProgress?.({ stage: 'completed', percent: 100, processed: 1, total: 1 });
      return {
        totalRecords: 1, processedRecords: 1, successfulRecords: 1, failedRecords: 0,
        stageMetrics: { media_metadata: { action, durationSeconds: duration, sourceFormat } },
        artifacts: [{ fileType: 'json', fileName: name, filePath: output, fileSize: outputStat.size, mimeType: 'application/json', recordCount: 1 }]
      };
    }

    const format = action === 'thumbnail' ? 'jpg'
      : action === 'extract_audio' ? (options.format || 'mp3')
      : action === 'convert' ? String(options.format).toLowerCase()
      : (options.format || 'mp4');
    const outputName = `media-${jobId}-${randomUUID().slice(0, 8)}.${format}`;
    const outputPath = path.join(config.storage.outputDir, outputName);
    const args = ['-hide_banner', '-y'];

    if (action === 'thumbnail') {
      if (!video) throw new Error('Thumbnail generation requires a video stream.');
      const timestamp = Math.min(Number(options.timestampSeconds || 0), duration || Number(options.timestampSeconds || 0));
      args.push('-ss', String(timestamp), '-i', safeInput, '-frames:v', '1', '-q:v', '2', outputPath);
    } else {
      if (action === 'trim') args.push('-ss', String(Number(options.startSeconds)));
      args.push('-i', safeInput);
      if (action === 'trim') args.push('-t', String(Number(options.durationSeconds)));
      if (action === 'extract_audio') {
        if (!audio) throw new Error('The uploaded file does not contain an audio stream.');
        args.push('-vn');
        if (format === 'mp3') args.push('-c:a', 'libmp3lame', '-q:a', '2');
        else if (format === 'wav') args.push('-c:a', 'pcm_s16le');
        else args.push('-c:a', 'aac');
      } else if (action === 'resize') {
        if (!video) throw new Error('Resize requires a video stream.');
        args.push('-vf', `scale=${Number(options.width)}:${Number(options.height)}:force_original_aspect_ratio=decrease,pad=${Number(options.width)}:${Number(options.height)}:(ow-iw)/2:(oh-ih)/2`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-c:a', 'aac');
      } else if (action === 'compress') {
        if (!video && !audio) throw new Error('No audio or video stream was found.');
        if (video) args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', String(Math.min(35, Math.max(18, Number(options.crf || 28)))));
        if (audio) args.push('-c:a', 'aac', '-b:a', '128k');
      }
      if (action === 'convert') {
        if (['mp4', 'mov', 'mkv'].includes(format)) args.push('-c:v', 'libx264', '-c:a', 'aac');
        else if (format === 'webm') args.push('-c:v', 'libvpx-vp9', '-c:a', 'libopus');
        else if (format === 'mp3') args.push('-vn', '-c:a', 'libmp3lame', '-q:a', '2');
        else if (format === 'wav') args.push('-vn', '-c:a', 'pcm_s16le');
        else args.push('-vn', '-c:a', 'aac');
      }
      args.push('-progress', 'pipe:1', '-nostats', outputPath);
    }

    await onProgress?.({ stage: 'processing_media', percent: 10, processed: 0, total: 1 });
    let lastPercent = 10;
    await runBinary(process.env.FFMPEG_PATH || 'ffmpeg', args, {
      jobId,
      onLine: line => {
        if (!line.startsWith('out_time_ms=') || !duration) return;
        const elapsed = Number(line.slice(12)) / 1000000;
        const percent = Math.min(95, Math.max(10, Math.round((elapsed / duration) * 85 + 10)));
        if (percent > lastPercent) lastPercent = percent;
        // Call the worker for every FFmpeg progress event. The worker throttles
        // database writes but can still check cancellation at sub-second intervals.
        return onProgress?.({ stage: 'processing_media', percent, processed: 0, total: 1 });
      }
    });

    const outputStat = await fs.stat(outputPath);
    await onProgress?.({ stage: 'completed', percent: 100, processed: 1, total: 1 });
    const mimeType = format === 'jpg' ? 'image/jpeg' : format === 'mp3' ? 'audio/mpeg'
      : format === 'wav' ? 'audio/wav' : format === 'webm' ? 'video/webm'
      : format === 'mp4' ? 'video/mp4' : 'application/octet-stream';
    return {
      totalRecords: 1, processedRecords: 1, successfulRecords: 1, failedRecords: 0,
      stageMetrics: { media_operation: {
        action, sourceFormat, outputFormat: format, inputBytes: stat.size, outputBytes: outputStat.size,
        durationSeconds: duration,
        compressionRatio: outputStat.size < stat.size ? Number((1 - outputStat.size / stat.size).toFixed(4)) : 0
      } },
      artifacts: [{ fileType: format, fileName: outputName, filePath: outputPath, fileSize: outputStat.size, mimeType, recordCount: 1 }]
    };
  }

  async cancel(job) {
    const child = activeProcesses.get(job.id);
    if (child && !child.killed) child.kill('SIGTERM');
    activeProcesses.delete(job.id);
    return { cancelled: true };
  }
}

export default VideoProcessor;
