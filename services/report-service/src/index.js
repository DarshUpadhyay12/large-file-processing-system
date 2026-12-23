import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import fs from 'fs';
import path from 'path';
import config from '../../../shared/config/index.js';
import { createLogger } from '../../../shared/utils/logger.js';
import {
  sequelize,
  ProcessingJob,
  ProcessingResult
} from '../../../shared/database/models/index.js';
import { resolveSafePath } from '../../../shared/storage/paths.js';
import { downloadFile as downloadFromDrive } from '../../../shared/storage/googleDrive.js';
import { NotFoundError, ValidationError } from '../../../shared/utils/errors.js';

const log = createLogger('ReportService');

const materializeResult = async (result) => {
  if (result.storageProvider === 'google_drive' && result.storageObjectId) {
    const localPath = path.join(config.storage.tempDir, `download-${result.id}-${path.basename(result.fileName)}`);
    await downloadFromDrive(result.storageObjectId, localPath);
    return { localPath, temporary: true };
  }
  if (fs.existsSync(result.filePath)) return { localPath: result.filePath, temporary: false };
  throw new NotFoundError('Result file is not available in persistent storage');
};
const app = express();

app.use(helmet());
app.use(cors({ origin: config.corsOrigins }));
app.use(express.json());
app.use(morgan('dev'));

// Health check
app.get('/health', async (req, res) => {
  try {
    await sequelize.authenticate();
    res.json({ service: 'report-service', status: 'healthy', database: 'connected' });
  } catch (err) {
    res.status(503).json({ service: 'report-service', status: 'unhealthy', error: err.message });
  }
});

/**
 * Summary JSON for job
 */
app.get(['/api/v1/reports/jobs/:jobId/summary', '/api/reports/jobs/:jobId/summary'], async (req, res, next) => {
  try {
    const { jobId } = req.params;
    const result = await ProcessingResult.findOne({ where: { jobId, fileType: 'summary_json' } });
    if (result) {
      const materialized = await materializeResult(result);
      const content = await fs.promises.readFile(materialized.localPath, 'utf-8');
      if (materialized.temporary) await fs.promises.unlink(materialized.localPath).catch(() => {});
      return res.json({ success: true, data: JSON.parse(content) });
    }
    const summaryFile = path.join(config.storage.outputDir, `${jobId}_summary.json`);
    if (!fs.existsSync(summaryFile)) throw new NotFoundError(`Summary report for job ${jobId} not found`);
    const content = await fs.promises.readFile(summaryFile, 'utf-8');
    res.json({ success: true, data: JSON.parse(content) });
  } catch (error) {
    next(error);
  }
});

/**
 * Stream download of artifact
 */
app.get(['/api/v1/reports/download/:jobId/:fileName', '/api/reports/download/:jobId/:fileName'], async (req, res, next) => {
  try {
    const { jobId, fileName } = req.params;

    if (!jobId || !fileName || fileName.includes('..') || fileName.includes('/') || fileName.includes('\\')) {
      throw new ValidationError('Invalid file name parameter');
    }

    const resultRecord = await ProcessingResult.findOne({
      where: { jobId, fileName }
    });

    if (resultRecord) {
      const materialized = await materializeResult(resultRecord);
      return res.download(materialized.localPath, fileName, (error) => {
        if (materialized.temporary) fs.promises.unlink(materialized.localPath).catch(() => {});
        if (error) log.error(`Artifact download failed: ${error.message}`);
      });
    }
    const directPath = path.join(config.storage.outputDir, `${jobId}_${fileName}`);
    const altPath = path.join(config.storage.outputDir, fileName);
    const targetFilePath = fs.existsSync(directPath) ? directPath : altPath;
    if (!fs.existsSync(targetFilePath)) throw new NotFoundError(`Requested artifact '${fileName}' for job ${jobId} not found`);
    const safePath = resolveSafePath(config.storage.outputDir, path.basename(targetFilePath));
    res.download(safePath, fileName);
  } catch (error) {
    next(error);
  }
});

/**
 * Download by resultId
 */
app.get(['/api/v1/reports/results/:resultId/download', '/api/reports/results/:resultId/download'], async (req, res, next) => {
  try {
    const result = await ProcessingResult.findByPk(req.params.resultId);
    if (!result) {
      throw new NotFoundError(`Result with ID ${req.params.resultId} not found`);
    }

    const materialized = await materializeResult(result);
    res.download(materialized.localPath, result.fileName, (error) => {
      if (materialized.temporary) fs.promises.unlink(materialized.localPath).catch(() => {});
      if (error) log.error(`Result download failed: ${error.message}`);
    });
  } catch (error) {
    next(error);
  }
});

// Central Error Handler
app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';
  log.error(`ReportService Error [${statusCode}]: ${message}`, err);

  res.status(statusCode).json({
    success: false,
    error: message,
    details: err.details || null
  });
});

const PORT = config.ports.reportService; // Port 5004
app.listen(PORT, () => {
  log.info(`Report Service listening on port ${PORT}`);
});

export default app;
