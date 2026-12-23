import os from 'os';
import crypto from 'crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Op } from 'sequelize';
import { createProcessingWorker, addFileProcessingJob } from '../../../shared/queue/bullmq.js';
import { downloadFile as downloadFromDrive, uploadFile as uploadToDrive } from '../../../shared/storage/googleDrive.js';
import { WorkerRegistry } from '../../../shared/queue/workerRegistry.js';
import {
  sequelize,
  ProcessingJob,
  File,
  JobOperation,
  ProcessingResult,
  JobError
} from '../../../shared/database/models/index.js';
import config from '../../../shared/config/index.js';
import { createLogger } from '../../../shared/utils/logger.js';
import { defaultRegistry } from './processors/ProcessorRegistry.js';

// Unique Worker Identity for Cluster Scaling
const workerId = process.env.WORKER_ID || `worker-${os.hostname()}-${process.pid}-${crypto.randomBytes(2).toString('hex')}`;
const concurrency = parseInt(process.env.WORKER_CONCURRENCY || '1', 10);

const log = createLogger(`Worker:${workerId}`);

// Verify DB connection on startup
await sequelize.authenticate();
log.info(`Worker [${workerId}] connected to PostgreSQL successfully.`);

// Register Heartbeat & Cluster Telemetry in Redis
const heartbeat = WorkerRegistry.startHeartbeat(workerId, {
  concurrency,
  startedAt: new Date().toISOString()
});

// IPC Handler for Cluster Managers and Resource Samplers
if (process.send) {
  let prevSampleCpu = process.cpuUsage();
  let prevSampleTime = Date.now();
  process.on('message', (msg) => {
    if (msg && msg.type === 'sample_resources') {
      const now = Date.now();
      const timeDiffSec = (now - prevSampleTime) / 1000;
      const cpuDelta = process.cpuUsage(prevSampleCpu);
      prevSampleCpu = process.cpuUsage();
      prevSampleTime = now;
      const mem = process.memoryUsage();
      const cpuPercent = timeDiffSec > 0 ? Number((((cpuDelta.user + cpuDelta.system) / (timeDiffSec * 1000000)) * 100).toFixed(1)) : 0;

      process.send({
        type: 'sample_resources_reply',
        workerId,
        pid: process.pid,
        rssMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
        heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
        cpuPercent
      });
    }
  });
}

const processJob = async (bullmqJob) => {
  const jobId = bullmqJob.data.jobId || bullmqJob.id;
  const startTime = Date.now();
  heartbeat.setJob(jobId);
  log.info(`[${workerId}] Consuming job ${jobId} (BullMQ ID: ${bullmqJob.id})`);

  // 1. Fetch Job and File from DB
  const job = await ProcessingJob.findByPk(jobId, {
    include: [{ model: File, as: 'file' }]
  });

  if (!job) {
    log.error(`Job ${jobId} not found in database. Aborting.`);
    heartbeat.recordFailure();
    throw new Error(`Job ${jobId} not found`);
  }

  // Idempotency: Skip if already finished
  if (job.status === 'COMPLETED') {
    log.info(`Job ${jobId} is already marked as COMPLETED. Skipping.`);
    heartbeat.recordCompletion();
    return { status: 'ALREADY_COMPLETED' };
  }

  // Idempotency cleanup: Remove any previous partial attempts if retrying
  await Promise.all([
    JobOperation.destroy({ where: { jobId: job.id } }).catch(() => {}),
    JobError.destroy({ where: { jobId: job.id } }).catch(() => {}),
    ProcessingResult.destroy({ where: { jobId: job.id } }).catch(() => {})
  ]);

  // Update status to PROCESSING and track workerId
  await job.update({
    status: 'PROCESSING',
    currentStage: 'INITIALIZING',
    startedAt: new Date(),
    progress: 1.0,
    workerId: workerId
  });

  try {
    // 2. Setup Progress Callback
    let lastProgressUpdate = 0;
    let lastCancellationCheck = 0;
    let activeProcessor = null;
    const handleProgress = async ({ stage, percent, processed, total }) => {
      const now = Date.now();

      // The job API writes cancellation state to PostgreSQL. Poll that state
      // while long-running FFmpeg work reports progress, then terminate FFmpeg.
      if (now - lastCancellationCheck > 500 || percent >= 100) {
        lastCancellationCheck = now;
        const latest = await ProcessingJob.findByPk(jobId, { attributes: ['status'] });
        if (String(latest?.status || '').toUpperCase() === 'CANCELLED') {
          await activeProcessor?.cancel(job);
          const cancellationError = new Error('Job was cancelled by the user.');
          cancellationError.code = 'JOB_CANCELLED';
          throw cancellationError;
        }
      }

      // Throttle DB updates to at most once per 500ms to avoid database strain
      if (now - lastProgressUpdate > 500 || percent >= 100) {
        lastProgressUpdate = now;
        await bullmqJob.updateProgress({ stage, percent, processed, total });
        await job.update({
          progress: percent,
          currentStage: stage,
          processedRecords: processed,
          totalRecords: total || job.totalRecords,
          workerId: workerId
        });
      }
    };

    // Restore the original upload from persistent storage before processing.
    if (job.file?.storageProvider === 'google_drive' && job.file.storageObjectId) {
      const localInput = path.join(config.storage.uploadDir, job.file.storedName);
      await downloadFromDrive(job.file.storageObjectId, localInput);
      job.file.filePath = localInput;
    }

    // 3. Resolve Processor from Extensible Registry
    const processor = defaultRegistry.get(job.jobType || 'csv_excel_processing');
    activeProcessor = processor;
    log.info(`Executing job ${jobId} with processor: ${processor.constructor.name}`);

    const result = await processor.process(job, handleProgress);
    const durationMs = Date.now() - startTime;

    // 4. Save Job Operations to DB
    const stageOrderMap = {
      cleaning: 1,
      validation: 2,
      deduplication: 3,
      filtering: 4,
      sorting: 5,
      summary: 6
    };

    if (result.stageMetrics) {
      const operationsToCreate = [];
      for (const [stageName, metrics] of Object.entries(result.stageMetrics)) {
        if (metrics.enabled !== false) {
          operationsToCreate.push({
            jobId: job.id,
            operationName: stageName,
            operationOrder: stageOrderMap[stageName] || 1,
            status: 'completed',
            parameters: job.config?.operations?.[stageName] || metrics,
            recordsIn: metrics.in || 0,
            recordsOut: metrics.out || metrics.valid || metrics.unique || metrics.matched || metrics.sorted || 0,
            durationMs: 0
          });
        }
      }
      if (operationsToCreate.length > 0) {
        await JobOperation.bulkCreate(operationsToCreate);
      }
    }

    // 5. Save Sampled Job Errors to DB
    if (result.errors && result.errors.length > 0) {
      await JobError.bulkCreate(result.errors);
    }

    // 6. Save Processing Results (artifacts) to DB
    if (result.artifacts && result.artifacts.length > 0) {
      const resultsToCreate = [];
      for (const artifact of result.artifacts) {
        const storageObjectId = await uploadToDrive(artifact.filePath, artifact.fileName, artifact.mimeType || 'application/octet-stream');
        resultsToCreate.push({
          jobId: job.id,
          fileType: artifact.fileType,
          fileName: artifact.fileName,
          filePath: storageObjectId ? `google-drive://${storageObjectId}` : artifact.filePath,
          storageProvider: storageObjectId ? 'google_drive' : 'local',
          storageObjectId,
          fileSize: artifact.fileSize,
          mimeType: artifact.mimeType,
          recordCount: artifact.recordCount,
          downloadUrl: `/api/v1/reports/download/${job.id}/${artifact.fileName}`
        });
      }
      await ProcessingResult.bulkCreate(resultsToCreate);
    }

    // 7. Update Job Status to COMPLETED
    await job.update({
      status: 'COMPLETED',
      progress: 100.0,
      currentStage: 'COMPLETED',
      totalRecords: result.totalRecords,
      processedRecords: result.processedRecords,
      successfulRecords: result.successfulRecords,
      failedRecords: result.failedRecords,
      duplicateRecords: result.duplicateRecords,
      completedAt: new Date(),
      durationMs: durationMs,
      workerId: workerId
    });

    log.info(`[${workerId}] Successfully completed job ${jobId} in ${durationMs}ms`);
    heartbeat.recordCompletion();

    return {
      jobId,
      status: 'COMPLETED',
      totalRecords: result.totalRecords,
      durationMs,
      workerId
    };
  } catch (err) {
    const durationMs = Date.now() - startTime;
    log.error(`[${workerId}] Error processing job ${jobId}: ${err.message}`, err);

    const latest = await ProcessingJob.findByPk(jobId, { attributes: ['status'] }).catch(() => null);
    if (String(latest?.status || '').toUpperCase() === 'CANCELLED' || err.code === 'JOB_CANCELLED') {
      await job.update({
        status: 'CANCELLED',
        currentStage: 'CANCELLED',
        errorMessage: null,
        completedAt: new Date(),
        durationMs,
        workerId
      });
      heartbeat.recordFailure();
      throw err;
    }

    await job.update({
      status: 'FAILED',
      currentStage: 'FAILED',
      errorMessage: err.message,
      completedAt: new Date(),
      durationMs: durationMs,
      workerId: workerId
    });

    heartbeat.recordFailure();
    throw err;
  }
};

// Start Worker with configured concurrency (default 1 for horizontal scaling)
export const worker = createProcessingWorker(processJob, concurrency);
log.info(`[${workerId}] Background Worker online and polling queue. Concurrency: ${concurrency}`);

// Redis/Key Value is an ephemeral free-tier queue. Re-enqueue database jobs that
// remain PENDING after a service restart so queue loss does not lose work.
const recoverPendingJobs = async () => {
  const pending = await ProcessingJob.findAll({
    where: { status: { [Op.in]: ['PENDING', 'PROCESSING'] } },
    order: [['created_at', 'ASC']],
    limit: 100
  });
  for (const job of pending) {
    if (job.status === 'PROCESSING') {
      await job.update({ status: 'PENDING', progress: 0, currentStage: 'RECOVERED_AFTER_RESTART', workerId: null });
    }
    await addFileProcessingJob(job.id, {
      jobId: job.id,
      customJobId: job.customJobId,
      jobType: job.jobType,
      fileId: job.fileId
    });
  }
  if (pending.length) log.info(`Recovered ${pending.length} queued/in-progress job(s) from PostgreSQL after restart.`);
};
recoverPendingJobs().catch((err) => log.error(`Pending-job recovery failed: ${err.message}`));

// Graceful Shutdown
let isShuttingDown = false;
const shutdown = async (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  log.info(`[${workerId}] Received ${signal}. Gracefully stopping worker...`);

  // Allow up to 30s for active jobs to finish
  const forceExitTimeout = setTimeout(() => {
    log.warn(`[${workerId}] Shutdown timed out. Forcing process exit.`);
    process.exit(1);
  }, 30000);

  try {
    await heartbeat.stop();
    await worker.close();
    await sequelize.close();
    clearTimeout(forceExitTimeout);
    log.info(`[${workerId}] Worker closed gracefully. Exiting.`);
    process.exit(0);
  } catch (err) {
    clearTimeout(forceExitTimeout);
    log.error(`[${workerId}] Error during worker shutdown:`, err);
    process.exit(1);
  }
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

export default worker;
