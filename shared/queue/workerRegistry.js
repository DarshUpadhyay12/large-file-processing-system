import os from 'os';
import { createRedisConnection, fileProcessingQueue } from './bullmq.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('WorkerRegistry');
const redis = createRedisConnection();

const WORKER_KEY_PREFIX = 'bfp:worker:';
const WORKER_TTL_SECONDS = 15;

/**
 * Distributed Worker Registry
 * Enables horizontal scaling, health checks, heartbeat telemetry, and cluster monitoring.
 */
export class WorkerRegistry {
  /**
   * Registers a worker instance in Redis and starts periodic heartbeat
   * @param {string} workerId
   * @param {Object} metadata
   * @returns {Object} registration handle with update and stop methods
   */
  static startHeartbeat(workerId, metadata = {}) {
    let currentJobId = null;
    let completedCount = 0;
    let failedCount = 0;
    let prevCpu = process.cpuUsage();
    let prevTime = Date.now();

    const publishHeartbeat = async () => {
      try {
        const mem = process.memoryUsage();
        const now = Date.now();
        const timeDiff = (now - prevTime) / 1000;
        const currentCpu = process.cpuUsage(prevCpu);
        prevCpu = process.cpuUsage();
        prevTime = now;

        // Approximate process CPU % (user + system time / elapsed wall-clock time)
        const totalCpuMicros = currentCpu.user + currentCpu.system;
        const cpuPercent = timeDiff > 0 ? Number(((totalCpuMicros / (timeDiff * 1000000)) * 100).toFixed(1)) : 0;

        const workerPayload = {
          workerId,
          hostname: os.hostname(),
          pid: process.pid,
          concurrency: metadata.concurrency || 1,
          status: currentJobId ? 'busy' : 'idle',
          currentJobId: currentJobId || null,
          startedAt: metadata.startedAt || new Date().toISOString(),
          lastHeartbeat: new Date().toISOString(),
          uptimeSeconds: Math.floor(process.uptime()),
          memory: {
            rssMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
            heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
            heapTotalMb: Number((mem.heapTotal / (1024 * 1024)).toFixed(1))
          },
          cpu: {
            percent: cpuPercent,
            cores: os.cpus().length
          },
          stats: {
            completedJobs: completedCount,
            failedJobs: failedCount
          }
        };

        const key = `${WORKER_KEY_PREFIX}${workerId}`;
        await redis.set(key, JSON.stringify(workerPayload), 'EX', WORKER_TTL_SECONDS);
      } catch (err) {
        log.warn(`[WorkerRegistry] Failed to publish heartbeat for ${workerId}: ${err.message}`);
      }
    };

    // Initial heartbeat
    publishHeartbeat();
    const heartbeatInterval = parseInt(process.env.HEARTBEAT_INTERVAL_MS || '5000', 10);
    const intervalId = setInterval(publishHeartbeat, heartbeatInterval);

    return {
      setJob: (jobId) => {
        currentJobId = jobId;
        publishHeartbeat();
      },
      recordCompletion: () => {
        completedCount++;
        currentJobId = null;
        publishHeartbeat();
      },
      recordFailure: () => {
        failedCount++;
        currentJobId = null;
        publishHeartbeat();
      },
      stop: async () => {
        clearInterval(intervalId);
        try {
          await redis.del(`${WORKER_KEY_PREFIX}${workerId}`);
          log.info(`[WorkerRegistry] Unregistered worker ${workerId} from cluster`);
        } catch {
          // ignore on shutdown
        }
      }
    };
  }

  /**
   * Retrieves all currently active worker nodes in the cluster
   * @returns {Promise<Array<Object>>}
   */
  static async getActiveWorkers() {
    try {
      const keys = await redis.keys(`${WORKER_KEY_PREFIX}*`);
      if (!keys || keys.length === 0) return [];

      const pipeline = redis.pipeline();
      for (const key of keys) {
        pipeline.get(key);
      }
      const results = await pipeline.exec();

      const workers = [];
      for (const [err, raw] of results) {
        if (!err && raw) {
          try {
            workers.push(JSON.parse(raw));
          } catch {
            // ignore invalid json
          }
        }
      }

      // Sort by workerId
      return workers.sort((a, b) => a.workerId.localeCompare(b.workerId));
    } catch (err) {
      log.error('[WorkerRegistry] Error fetching active workers:', err);
      return [];
    }
  }

  /**
   * Retrieves comprehensive cluster metrics combining queue state and worker fleet
   * @returns {Promise<Object>}
   */
  static async getClusterMetrics() {
    try {
      const [queueCounts, workers] = await Promise.all([
        fileProcessingQueue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed', 'paused'),
        this.getActiveWorkers()
      ]);

      const busyWorkers = workers.filter((w) => w.status === 'busy');
      const idleWorkers = workers.filter((w) => w.status === 'idle');

      let totalRssMb = 0;
      let totalHeapUsedMb = 0;
      let totalCpuPercent = 0;

      for (const w of workers) {
        totalRssMb += w.memory?.rssMb || 0;
        totalHeapUsedMb += w.memory?.heapUsedMb || 0;
        totalCpuPercent += w.cpu?.percent || 0;
      }

      return {
        timestamp: new Date().toISOString(),
        cluster: {
          totalWorkers: workers.length,
          busyWorkers: busyWorkers.length,
          idleWorkers: idleWorkers.length,
          aggregateMemoryRssMb: Number(totalRssMb.toFixed(1)),
          aggregateHeapUsedMb: Number(totalHeapUsedMb.toFixed(1)),
          aggregateCpuPercent: Number(totalCpuPercent.toFixed(1))
        },
        queue: {
          waiting: queueCounts.waiting || 0,
          active: queueCounts.active || 0,
          completed: queueCounts.completed || 0,
          failed: queueCounts.failed || 0,
          delayed: queueCounts.delayed || 0,
          paused: queueCounts.paused || 0
        },
        workers
      };
    } catch (err) {
      log.error('[WorkerRegistry] Error generating cluster metrics:', err);
      return {
        timestamp: new Date().toISOString(),
        cluster: { totalWorkers: 0, busyWorkers: 0, idleWorkers: 0 },
        queue: {},
        workers: [],
        error: err.message
      };
    }
  }
}

export default WorkerRegistry;
