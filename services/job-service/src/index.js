import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { v4 as uuidv4 } from 'uuid';
import { Op } from 'sequelize';
import config from '../../../shared/config/index.js';
import { createLogger } from '../../../shared/utils/logger.js';
import {
  sequelize,
  ProcessingJob,
  File,
  JobOperation,
  ProcessingResult,
  JobError
} from '../../../shared/database/models/index.js';
import { addFileProcessingJob, fileProcessingQueue } from '../../../shared/queue/bullmq.js';
import { NotFoundError, ValidationError, ConflictError } from '../../../shared/utils/errors.js';

const log = createLogger('JobManagementService');
const app = express();

app.use(helmet());
app.use(cors({ origin: config.corsOrigins }));
app.use(express.json());
app.use(morgan('dev'));

// Helper to find job by UUID or customJobId
const findJob = async (idOrCustomId, options = {}) => {
  return await ProcessingJob.findOne({
    where: {
      [Op.or]: [{ id: idOrCustomId }, { customJobId: idOrCustomId }]
    },
    ...options
  });
};

// Health check
app.get('/health', async (req, res) => {
  try {
    await sequelize.authenticate();
    res.json({ service: 'job-management-service', status: 'healthy', database: 'connected' });
  } catch (err) {
    res.status(503).json({ service: 'job-management-service', status: 'unhealthy', error: err.message });
  }
});

/**
 * POST /api/v1/jobs & /api/jobs
 * Immediately returns { jobId, status: "PENDING" } and enqueues task to BullMQ
 */
const createJobHandler = async (req, res, next) => {
  try {
    const { fileId, jobType = 'csv_excel_processing', config: jobConfig = {}, operations, outputFormats, priority = 0 } = req.body;

    // Check file if supplied
    let file = null;
    if (fileId) {
      file = await File.findByPk(fileId);
      if (!file) {
        throw new NotFoundError(`File with ID ${fileId} not found`);
      }
    }

    // Merge operations if provided in body
    const finalConfig = {
      ...jobConfig,
      operations: operations || jobConfig.operations || { summary: { enabled: true } },
      outputFormats: outputFormats || jobConfig.outputFormats || ['csv']
    };

    const jobId = uuidv4();
    const customJobId = `JOB-${Math.floor(1000 + Math.random() * 9000)}`;

    const newJob = await ProcessingJob.create({
      id: jobId,
      customJobId: customJobId,
      jobType,
      fileId: file ? file.id : null,
      status: 'PENDING',
      progress: 0.0,
      priority: parseInt(priority, 10) || 0,
      currentStage: 'PENDING',
      config: finalConfig
    });

    // Enqueue to BullMQ
    await addFileProcessingJob(jobId, {
      jobId,
      customJobId,
      jobType,
      fileId: file ? file.id : null
    });

    log.info(`Created job ${customJobId} (${jobId}) for type ${jobType}`);

    res.status(202).json({
      success: true,
      data: {
        jobId: customJobId,
        id: jobId,
        status: 'PENDING',
        jobType: newJob.jobType,
        createdAt: newJob.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
};

app.post('/api/v1/jobs', createJobHandler);
app.post('/api/jobs', createJobHandler);

/**
 * GET /api/v1/jobs/metrics
 * System KPI metrics for Dashboard
 */
app.get(['/api/v1/jobs/metrics', '/api/jobs/metrics'], async (req, res, next) => {
  try {
    const totalFiles = await File.count();
    const totalJobs = await ProcessingJob.count();
    const completedJobs = await ProcessingJob.count({ where: { status: { [Op.in]: ['COMPLETED', 'completed'] } } });
    const failedJobs = await ProcessingJob.count({ where: { status: { [Op.in]: ['FAILED', 'failed'] } } });
    const activeJobs = await ProcessingJob.count({ where: { status: { [Op.in]: ['PROCESSING', 'processing'] } } });
    const pendingJobs = await ProcessingJob.count({ where: { status: { [Op.in]: ['PENDING', 'pending', 'queued'] } } });

    res.json({
      success: true,
      data: {
        totalFiles,
        totalJobs,
        completedJobs,
        failedJobs,
        activeJobs,
        pendingJobs,
        queuedJobs: pendingJobs,
        successRate: totalJobs > 0 ? Number(((completedJobs / totalJobs) * 100).toFixed(1)) : 0
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/jobs & /api/jobs
 * List jobs with pagination and filtering
 */
const listJobsHandler = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '20', 10)));
    const offset = (page - 1) * limit;
    const { status, fileId, jobType } = req.query;

    const where = {};
    if (status) {
      where.status = { [Op.in]: [status.toUpperCase(), status.toLowerCase()] };
    }
    if (fileId) where.fileId = fileId;
    if (jobType) where.jobType = jobType;

    const { count, rows } = await ProcessingJob.findAndCountAll({
      where,
      include: [{ model: File, as: 'file', attributes: ['id', 'originalName', 'fileSize', 'fileExtension'] }],
      order: [['created_at', 'DESC']],
      limit,
      offset
    });

    res.json({
      success: true,
      data: rows,
      pagination: {
        total: count,
        page,
        limit,
        totalPages: Math.ceil(count / limit)
      }
    });
  } catch (error) {
    next(error);
  }
};

app.get('/api/v1/jobs', listJobsHandler);
app.get('/api/jobs', listJobsHandler);

/**
 * GET /api/v1/jobs/:id/status
 * Lightweight status check
 */
app.get(['/api/v1/jobs/:id/status', '/api/jobs/:id/status'], async (req, res, next) => {
  try {
    const job = await findJob(req.params.id);
    if (!job) throw new NotFoundError(`Job with ID ${req.params.id} not found`);

    res.json({
      success: true,
      data: {
        jobId: job.customJobId || job.id,
        id: job.id,
        status: job.status
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/jobs/:id/progress
 * Progress check
 */
app.get(['/api/v1/jobs/:id/progress', '/api/jobs/:id/progress'], async (req, res, next) => {
  try {
    const job = await findJob(req.params.id);
    if (!job) throw new NotFoundError(`Job with ID ${req.params.id} not found`);

    res.json({
      success: true,
      data: {
        jobId: job.customJobId || job.id,
        id: job.id,
        status: job.status,
        progress: job.progress,
        currentStage: job.currentStage,
        processedRecords: job.processedRecords,
        totalRecords: job.totalRecords
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/jobs/:id/results
 * Get generated results/artifacts for job
 */
app.get(['/api/v1/jobs/:id/results', '/api/jobs/:id/results'], async (req, res, next) => {
  try {
    const job = await findJob(req.params.id);
    if (!job) throw new NotFoundError(`Job with ID ${req.params.id} not found`);

    const results = await ProcessingResult.findAll({ where: { jobId: job.id } });
    res.json({
      success: true,
      data: {
        jobId: job.customJobId || job.id,
        status: job.status,
        results
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/jobs/:id/history
 * Alias for operations breakdown
 */
app.get(['/api/v1/jobs/:id/history', '/api/jobs/:id/history'], async (req, res, next) => {
  try {
    const job = await findJob(req.params.id);
    if (!job) throw new NotFoundError(`Job with ID ${req.params.id} not found`);

    const operations = await JobOperation.findAll({
      where: { jobId: job.id },
      order: [['operation_order', 'ASC']]
    });

    res.json({
      success: true,
      data: {
        jobId: job.customJobId || job.id,
        status: job.status,
        startedAt: job.startedAt,
        completedAt: job.completedAt,
        durationMs: job.durationMs,
        operations
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/jobs/:id
 * Retrieve deep job details
 */
app.get(['/api/v1/jobs/:id', '/api/jobs/:id'], async (req, res, next) => {
  try {
    const job = await findJob(req.params.id, {
      include: [
        { model: File, as: 'file' },
        { model: JobOperation, as: 'operations', order: [['operation_order', 'ASC']] },
        { model: ProcessingResult, as: 'results' }
      ]
    });

    if (!job) throw new NotFoundError(`Job with ID ${req.params.id} not found`);

    const errorCount = await JobError.count({ where: { jobId: job.id } });

    res.json({
      success: true,
      data: {
        ...job.toJSON(),
        errorCount
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/jobs/:id/retry
 * Retry a failed job
 */
app.post(['/api/v1/jobs/:id/retry', '/api/jobs/:id/retry'], async (req, res, next) => {
  try {
    const job = await findJob(req.params.id);
    if (!job) throw new NotFoundError(`Job with ID ${req.params.id} not found`);

    if (job.status !== 'FAILED' && job.status !== 'failed') {
      throw new ConflictError(`Only FAILED jobs can be retried. Current status: ${job.status}`);
    }

    await job.update({
      status: 'PENDING',
      progress: 0,
      currentStage: 'PENDING',
      errorMessage: null,
      startedAt: null,
      completedAt: null
    });

    await addFileProcessingJob(job.id, {
      jobId: job.id,
      customJobId: job.customJobId,
      jobType: job.jobType,
      fileId: job.fileId
    });

    res.json({
      success: true,
      message: 'Job re-enqueued for retry',
      data: { jobId: job.customJobId || job.id, status: 'PENDING' }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/jobs/:id/cancel
 * Cancel a job
 */
app.post(['/api/v1/jobs/:id/cancel', '/api/jobs/:id/cancel'], async (req, res, next) => {
  try {
    const job = await findJob(req.params.id);
    if (!job) throw new NotFoundError(`Job with ID ${req.params.id} not found`);

    if (['COMPLETED', 'completed', 'CANCELLED', 'cancelled'].includes(job.status)) {
      throw new ConflictError(`Cannot cancel job with status "${job.status}"`);
    }

    try {
      const bullJob = await fileProcessingQueue.getJob(job.id);
      if (bullJob) await bullJob.remove();
    } catch (err) {
      log.warn(`Could not remove job from BullMQ: ${err.message}`);
    }

    await job.update({
      status: 'CANCELLED',
      currentStage: 'CANCELLED',
      completedAt: new Date()
    });

    res.json({
      success: true,
      message: 'Job cancelled successfully',
      data: { jobId: job.customJobId || job.id, status: 'CANCELLED' }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/jobs/:id/errors
 * Paginated error logs
 */
app.get(['/api/v1/jobs/:id/errors', '/api/jobs/:id/errors'], async (req, res, next) => {
  try {
    const job = await findJob(req.params.id);
    if (!job) throw new NotFoundError(`Job with ID ${req.params.id} not found`);

    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '50', 10)));
    const offset = (page - 1) * limit;

    const { count, rows } = await JobError.findAndCountAll({
      where: { jobId: job.id },
      order: [['row_number', 'ASC']],
      limit,
      offset
    });

    res.json({
      success: true,
      data: rows,
      pagination: {
        total: count,
        page,
        limit,
        totalPages: Math.ceil(count / limit)
      }
    });
  } catch (error) {
    next(error);
  }
});

// Central Error Handler
app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';
  log.error(`JobService Error [${statusCode}]: ${message}`, err);

  res.status(statusCode).json({
    success: false,
    error: message,
    details: err.details || null
  });
});

const PORT = config.ports.jobService; // Port 5001
app.listen(PORT, () => {
  log.info(`Job Management Service listening on port ${PORT}`);
});

export default app;
