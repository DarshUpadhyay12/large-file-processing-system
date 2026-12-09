import { Queue, Worker, QueueEvents } from 'bullmq';
import IORedis from 'ioredis';
import config from '../config/index.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('BullMQ');

export const redisConnectionOptions = {
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password,
  db: config.redis.db,
  maxRetriesPerRequest: null,
  enableReadyCheck: false
};

// Shared Redis connection for Queue
export const createRedisConnection = () => {
  const connection = new IORedis(redisConnectionOptions);
  connection.on('error', (err) => {
    log.error('Redis connection error:', err);
  });
  return connection;
};

export const fileProcessingQueue = new Queue(config.processing.queueName, {
  connection: createRedisConnection(),
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 3000
    },
    removeOnComplete: {
      age: 24 * 3600, // keep completed jobs for 24 hours
      count: 1000
    },
    removeOnFail: {
      age: 7 * 24 * 3600 // keep failed jobs for 7 days
    }
  }
});

export const addFileProcessingJob = async (jobId, payload) => {
  try {
    const job = await fileProcessingQueue.add(
      'process-large-file',
      payload,
      {
        jobId: jobId // Use deterministic jobId to prevent duplicate queue submissions
      }
    );
    log.info(`Job ${jobId} successfully enqueued to BullMQ.`);
    return job;
  } catch (error) {
    log.error(`Failed to add job ${jobId} to BullMQ queue:`, error);
    throw error;
  }
};

export const createProcessingWorker = (processorFunction, concurrency = config.processing.workerConcurrency, options = {}) => {
  const worker = new Worker(
    config.processing.queueName,
    processorFunction,
    {
      connection: createRedisConnection(),
      concurrency: concurrency,
      lockDuration: 60000, // 60s distributed lock for long-running stream batches
      stalledInterval: 15000, // Check for stalled jobs every 15s for fast multi-worker failover
      maxStalledCount: 3, // Safely re-queue stalled jobs up to 3 times before failing
      drainDelay: 5,
      ...options
    }
  );

  worker.on('completed', (job) => {
    log.info(`[Worker] Completed job ${job.id}`);
  });

  worker.on('failed', (job, err) => {
    log.error(`[Worker] Failed job ${job?.id}: ${err?.message}`);
  });

  worker.on('stalled', (jobId, prev) => {
    log.warn(`[Worker] Stalled job detected and reclaimed: ${jobId} (previous state: ${prev})`);
  });

  worker.on('error', (err) => {
    log.error('[Worker] Runtime error:', err);
  });

  return worker;
};

export default {
  fileProcessingQueue,
  addFileProcessingJob,
  createProcessingWorker,
  createRedisConnection
};
