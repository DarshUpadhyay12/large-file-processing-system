import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import config from '../../../shared/config/index.js';
import { createLogger } from '../../../shared/utils/logger.js';
import {
  sequelize,
  File
} from '../../../shared/database/models/index.js';
import {
  ensureDirectories,
  sanitizeFileName,
  generateStoredFileName,
  resolveSafePath
} from '../../../shared/storage/paths.js';
import { inspectFileHeaders, inspectFilePreview } from '../../worker/src/operations/readers.js';
import { isRemoteStorageEnabled, uploadFile as uploadToDrive, downloadFile as downloadFromDrive, deleteFile as deleteFromDrive } from '../../../shared/storage/googleDrive.js';
import {
  ValidationError,
  NotFoundError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError
} from '../../../shared/utils/errors.js';

const log = createLogger('FileService');

const localPathFor = (file) => resolveSafePath(config.storage.uploadDir, file.storedName);
const ensureLocalCopy = async (file) => {
  const target = localPathFor(file);
  if (file.storageProvider === 'google_drive' && file.storageObjectId) {
    await downloadFromDrive(file.storageObjectId, target);
  } else if (!fs.existsSync(target)) {
    throw new NotFoundError('File not found in persistent storage');
  }
  return target;
};
const app = express();

ensureDirectories();

app.use(helmet());
app.use(cors({ origin: config.corsOrigins }));
app.use(express.json());
app.use(morgan('dev'));

// Multer Storage Configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, config.storage.uploadDir);
  },
  filename: (req, file, cb) => {
    const storedName = generateStoredFileName(file.originalname);
    cb(null, storedName);
  }
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const allowedExts = config.processing.allowedExtensions;
  if (!allowedExts.includes(ext)) {
    return cb(
      new UnsupportedMediaTypeError(
        `Unsupported file extension '${ext}'. Allowed extensions: ${allowedExts.join(', ')}`
      ),
      false
    );
  }
  cb(null, true);
};

const upload = multer({
  storage,
  limits: { fileSize: config.processing.maxFileSizeBytes },
  fileFilter
});

// Health Check
app.get('/health', async (req, res) => {
  try {
    await sequelize.authenticate();
    res.json({ service: 'file-service', status: 'healthy', database: 'connected' });
  } catch (err) {
    res.status(503).json({ service: 'file-service', status: 'unhealthy', error: err.message });
  }
});

/**
 * Upload Handler (supports /api/v1/files/upload & /api/files/upload)
 */
const uploadHandler = async (req, res, next) => {
  let tempFilePath = null;
  let uploadedDriveObjectId = null;
  try {
    if (!req.file) {
      throw new ValidationError('No file uploaded. Please provide a file under the field name "file".');
    }

    const { originalname, filename, path: uploadedPath, size, mimetype } = req.file;
    tempFilePath = uploadedPath;
    const sanitizedOriginalName = sanitizeFileName(originalname);
    const ext = path.extname(sanitizedOriginalName).toLowerCase();

    log.info(`File uploaded: ${sanitizedOriginalName} (${size} bytes) -> stored as ${filename}`);

    let headers = [];
    if (['.csv', '.xlsx', '.json', '.jsonl'].includes(ext)) {
      try {
        const inspectResult = await inspectFileHeaders(tempFilePath);
        headers = inspectResult.headers;
      } catch (err) {
        log.warn(`Could not inspect headers for ${filename}: ${err.message}`);
      }
    }

    const storageObjectId = isRemoteStorageEnabled()
      ? await uploadToDrive(tempFilePath, sanitizedOriginalName, mimetype || 'application/octet-stream')
      : null;
    uploadedDriveObjectId = storageObjectId;
    if (storageObjectId) {
      await fs.promises.unlink(tempFilePath).catch(() => {});
      tempFilePath = null;
    }

    const fileRecord = await File.create({
      id: uuidv4(),
      originalName: sanitizedOriginalName,
      storedName: filename,
      filePath: storageObjectId ? `google-drive://${storageObjectId}` : tempFilePath,
      storageProvider: storageObjectId ? 'google_drive' : 'local',
      storageObjectId,
      fileSize: size,
      mimeType: mimetype || 'application/octet-stream',
      fileExtension: ext,
      columnHeaders: headers,
      status: 'uploaded'
    });

    uploadedDriveObjectId = null; // The persisted file row now owns this Drive object.
    res.status(201).json({
      success: true,
      message: 'File uploaded successfully',
      data: fileRecord
    });
  } catch (error) {
    if (tempFilePath) await fs.promises.unlink(tempFilePath).catch(() => {});
    if (uploadedDriveObjectId) await deleteFromDrive(uploadedDriveObjectId).catch((cleanupError) => {
      log.warn(`Could not clean up orphaned Google Drive upload: ${cleanupError.message}`);
    });
    next(error);
  }
};

app.post(['/upload', '/api/v1/files/upload', '/api/files/upload'], upload.single('file'), uploadHandler);

/**
 * List files
 */
const listFilesHandler = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '20', 10)));
    const offset = (page - 1) * limit;

    const { count, rows } = await File.findAndCountAll({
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

app.get(['/api/v1/files', '/api/files'], listFilesHandler);

/**
 * Get file details
 */
app.get(['/api/v1/files/:id', '/api/files/:id'], async (req, res, next) => {
  try {
    const file = await File.findByPk(req.params.id);
    if (!file) {
      throw new NotFoundError(`File with ID ${req.params.id} not found`);
    }
    res.json({ success: true, data: file });
  } catch (error) {
    next(error);
  }
});

/**
 * Fast streaming data preview (first 50 rows) for UI table inspection
 */
app.get(['/api/v1/files/:id/preview', '/api/files/:id/preview'], async (req, res, next) => {
  try {
    const file = await File.findByPk(req.params.id);
    if (!file) {
      throw new NotFoundError(`File with ID ${req.params.id} not found`);
    }

    const safePath = await ensureLocalCopy(file);

    const maxRows = Math.min(200, Math.max(1, parseInt(req.query.limit || '50', 10)));
    const previewData = await inspectFilePreview(safePath, maxRows);
    if (file.storageProvider === 'google_drive') await fs.promises.unlink(safePath).catch(() => {});

    res.json({
      success: true,
      data: {
        fileId: file.id,
        fileName: file.originalName,
        fileSize: file.fileSize,
        headers: previewData.headers,
        rows: previewData.rows,
        totalPreviewRows: previewData.totalPreviewRows
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Update file metadata (Rename originalName / tags)
 */
app.patch(['/api/v1/files/:id', '/api/files/:id'], async (req, res, next) => {
  try {
    const file = await File.findByPk(req.params.id);
    if (!file) {
      throw new NotFoundError(`File with ID ${req.params.id} not found`);
    }

    const { originalName } = req.body;
    if (originalName && typeof originalName === 'string') {
      const sanitized = sanitizeFileName(originalName.trim());
      if (sanitized) {
        file.originalName = sanitized;
      }
    }

    await file.save();

    res.json({
      success: true,
      message: 'File metadata updated successfully',
      data: file
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Replace file content with new upload
 */
app.post(['/api/v1/files/:id/replace', '/api/files/:id/replace'], upload.single('file'), async (req, res, next) => {
  try {
    const file = await File.findByPk(req.params.id);
    if (!file) {
      throw new NotFoundError(`File with ID ${req.params.id} not found`);
    }

    if (!req.file) {
      throw new ValidationError('No replacement file uploaded.');
    }

    // Remove old file from persistent storage.
    try {
      if (file.storageProvider === 'google_drive' && file.storageObjectId) await deleteFromDrive(file.storageObjectId);
      const oldSafePath = resolveSafePath(config.storage.uploadDir, file.storedName);
      if (fs.existsSync(oldSafePath)) {
        fs.unlinkSync(oldSafePath);
      }
    } catch (err) {
      log.warn(`Could not remove old file during replacement: ${err.message}`);
    }

    const { originalname, filename, path: tempFilePath, size, mimetype } = req.file;
    const sanitizedOriginalName = sanitizeFileName(originalname);
    const ext = path.extname(sanitizedOriginalName).toLowerCase();

    let headers = [];
    if (['.csv', '.xlsx', '.json', '.jsonl'].includes(ext)) {
      try {
        const inspectResult = await inspectFileHeaders(tempFilePath);
        headers = inspectResult.headers;
      } catch (err) {
        log.warn(`Could not inspect headers for replaced file ${filename}: ${err.message}`);
      }
    }

    const storageObjectId = isRemoteStorageEnabled()
      ? await uploadToDrive(tempFilePath, sanitizedOriginalName, mimetype || 'application/octet-stream')
      : null;
    if (storageObjectId) await fs.promises.unlink(tempFilePath).catch(() => {});

    await file.update({
      originalName: sanitizedOriginalName,
      storedName: filename,
      filePath: storageObjectId ? `google-drive://${storageObjectId}` : tempFilePath,
      storageProvider: storageObjectId ? 'google_drive' : 'local',
      storageObjectId,
      fileSize: size,
      mimeType: mimetype || 'application/octet-stream',
      fileExtension: ext,
      columnHeaders: headers,
      status: 'uploaded'
    });

    res.json({
      success: true,
      message: 'File replaced successfully',
      data: file
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Download original file safely
 */
app.get(['/api/v1/files/:id/download', '/api/files/:id/download'], async (req, res, next) => {
  try {
    const file = await File.findByPk(req.params.id);
    if (!file) {
      throw new NotFoundError(`File with ID ${req.params.id} not found`);
    }

    const safePath = await ensureLocalCopy(file);
    res.download(safePath, file.originalName, (error) => {
      if (file.storageProvider === 'google_drive') fs.promises.unlink(safePath).catch(() => {});
      if (error) log.error(`Download failed: ${error.message}`);
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Delete file
 */
app.delete(['/api/v1/files/:id', '/api/files/:id'], async (req, res, next) => {
  try {
    const file = await File.findByPk(req.params.id);
    if (!file) {
      throw new NotFoundError(`File with ID ${req.params.id} not found`);
    }

    try {
      if (file.storageProvider === 'google_drive' && file.storageObjectId) await deleteFromDrive(file.storageObjectId);
      const safePath = resolveSafePath(config.storage.uploadDir, file.storedName);
      if (fs.existsSync(safePath)) await fs.promises.unlink(safePath);
    } catch (err) {
      log.warn(`Could not delete file from disk: ${err.message}`);
    }

    await file.destroy();
    res.json({ success: true, message: 'File deleted successfully' });
  } catch (error) {
    next(error);
  }
});

// Central Error Handler
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        success: false,
        error: `File size exceeds the allowed limit of ${config.processing.maxFileSizeBytes / (1024 * 1024)}MB`
      });
    }
    return res.status(400).json({ success: false, error: err.message });
  }

  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';
  log.error(`FileService Error [${statusCode}]: ${message}`, err);

  res.status(statusCode).json({
    success: false,
    error: message,
    details: err.details || null
  });
});

const PORT = config.ports.fileService; // Port 5002
app.listen(PORT, () => {
  log.info(`File Service listening on port ${PORT}`);
});

export default app;
