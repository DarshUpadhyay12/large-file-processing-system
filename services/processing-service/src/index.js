import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import config from '../../../shared/config/index.js';
import { createLogger } from '../../../shared/utils/logger.js';
import { sequelize } from '../../../shared/database/models/index.js';
import { fileProcessingQueue } from '../../../shared/queue/bullmq.js';
import { defaultRegistry } from '../../worker/src/processors/ProcessorRegistry.js';

const log = createLogger('ProcessingService');
const app = express();

app.use(helmet());
app.use(cors({ origin: config.corsOrigins }));
app.use(express.json());
app.use(morgan('dev'));

// Health check
app.get('/health', async (req, res) => {
  try {
    await sequelize.authenticate();
    const queueCounts = await fileProcessingQueue.getJobCounts();
    res.json({
      service: 'processing-service',
      status: 'healthy',
      database: 'connected',
      queue: queueCounts,
      availableProcessors: defaultRegistry.listRegistered().map((p) => p.jobType)
    });
  } catch (err) {
    res.status(503).json({ service: 'processing-service', status: 'unhealthy', error: err.message });
  }
});

/**
 * GET /api/v1/processing/queue
 * BullMQ queue status and telemetry
 */
app.get(['/api/v1/processing/queue', '/api/processing/queue'], async (req, res, next) => {
  try {
    const counts = await fileProcessingQueue.getJobCounts();
    res.json({
      success: true,
      data: {
        queueName: config.processing.queueName,
        workerConcurrency: config.processing.workerConcurrency,
        metrics: counts
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/processing/modules
 * List all extensible background job processing modules
 */
app.get(['/api/v1/processing/modules', '/api/processing/modules'], (req, res) => {
  res.json({
    success: true,
    data: defaultRegistry.listRegistered()
  });
});

// Central Error Handler
app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';
  log.error(`ProcessingService Error [${statusCode}]: ${message}`, err);

  res.status(statusCode).json({
    success: false,
    error: message,
    details: err.details || null
  });
});

const PORT = config.ports.processingService; // Port 5003
app.listen(PORT, () => {
  log.info(`Processing Service listening on port ${PORT}`);
});

export default app;
