import { createProcessingWorker } from '../../../shared/queue/bullmq.js';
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

const log = createLogger('WorkerService');

// Verify DB connection on startup
await sequelize.authenticate();
log.info('Worker connected to PostgreSQL successfully.');

const processJob = async (bullmqJob) => {
  const jobId = bullmqJob.data.jobId || bullmqJob.id;
  const startTime = Date.now();
  log.info(`[Worker] Consuming job ${jobId} (BullMQ ID: ${bullmqJob.id})`);

  // 1. Fetch Job and File from DB
  const job = await ProcessingJob.findByPk(jobId, {
    include: [{ model: File, as: 'file' }]
  });

  if (!job) {
    log.error(`Job ${jobId} not found in database. Aborting.`);
    throw new Error(`Job ${jobId} not found`);
  }

  // Idempotency: Skip if already finished
  if (job.status === 'COMPLETED') {
    log.info(`Job ${jobId} is already marked as COMPLETED. Skipping.`);
    return { status: 'ALREADY_COMPLETED' };
  }

  // Update status to PROCESSING
  await job.update({
    status: 'PROCESSING',
    currentStage: 'INITIALIZING',
    startedAt: new Date(),
    progress: 1.0
  });

  try {
    // 2. Setup Progress Callback
    let lastProgressUpdate = 0;
    const handleProgress = async ({ stage, percent, processed, total }) => {
      const now = Date.now();
      // Throttle DB updates to at most once per 500ms to avoid database strain
      if (now - lastProgressUpdate > 500 || percent >= 100) {
        lastProgressUpdate = now;
        await bullmqJob.updateProgress({ stage, percent, processed, total });
        await job.update({
          progress: percent,
          currentStage: stage,
          processedRecords: processed,
          totalRecords: total || job.totalRecords
        });
      }
    };

    // 3. Resolve Processor from Extensible Registry
    const processor = defaultRegistry.get(job.jobType || 'csv_excel_processing');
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
      const resultsToCreate = result.artifacts.map((artifact) => ({
        jobId: job.id,
        fileType: artifact.fileType,
        fileName: artifact.fileName,
        filePath: artifact.filePath,
        fileSize: artifact.fileSize,
        mimeType: artifact.mimeType,
        recordCount: artifact.recordCount,
        downloadUrl: `/api/v1/reports/download/${job.id}/${artifact.fileName}`
      }));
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
      durationMs: durationMs
    });

    log.info(`[Worker] Successfully completed job ${jobId} in ${durationMs}ms`);

    return {
      jobId,
      status: 'COMPLETED',
      totalRecords: result.totalRecords,
      durationMs
    };
  } catch (err) {
    const durationMs = Date.now() - startTime;
    log.error(`[Worker] Error processing job ${jobId}: ${err.message}`, err);

    await job.update({
      status: 'FAILED',
      currentStage: 'FAILED',
      errorMessage: err.message,
      completedAt: new Date(),
      durationMs: durationMs
    });

    throw err;
  }
};

// Start Worker with configured concurrency
export const worker = createProcessingWorker(processJob, config.processing.workerConcurrency);
log.info(`Background Worker running with concurrency: ${config.processing.workerConcurrency}`);

// Graceful Shutdown
const shutdown = async (signal) => {
  log.info(`Received ${signal}. Gracefully stopping worker...`);
  try {
    await worker.close();
    await sequelize.close();
    log.info('Worker closed gracefully. Exiting.');
    process.exit(0);
  } catch (err) {
    log.error('Error during worker shutdown:', err);
    process.exit(1);
  }
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

export default worker;
