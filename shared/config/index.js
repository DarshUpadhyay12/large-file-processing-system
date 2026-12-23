import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');

dotenv.config({ path: path.join(projectRoot, '.env') });

export const config = {
  env: process.env.NODE_ENV || 'development',
  isDev: (process.env.NODE_ENV || 'development') === 'development',
  isTest: (process.env.NODE_ENV || 'development') === 'test',
  isProd: (process.env.NODE_ENV || 'development') === 'production',

  ports: {
    gateway: parseInt(process.env.API_GATEWAY_PORT || process.env.PORT || '5000', 10),
    jobService: parseInt(process.env.JOB_SERVICE_PORT || '5001', 10),
    fileService: parseInt(process.env.FILE_SERVICE_PORT || '5002', 10),
    processingService: parseInt(process.env.PROCESSING_SERVICE_PORT || '5003', 10),
    reportService: parseInt(process.env.REPORT_SERVICE_PORT || '5004', 10),
    frontend: parseInt(process.env.FRONTEND_PORT || '5173', 10)
  },

  serviceUrls: {
    gateway: process.env.API_GATEWAY_URL || 'http://localhost:5000',
    jobService: process.env.JOB_SERVICE_URL || 'http://localhost:5001',
    fileService: process.env.FILE_SERVICE_URL || 'http://localhost:5002',
    processingService: process.env.PROCESSING_SERVICE_URL || 'http://localhost:5003',
    reportService: process.env.REPORT_SERVICE_URL || 'http://localhost:5004'
  },

  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173')
    .split(',')
    .map((origin) => origin.trim()),

  db: {
    url: process.env.DATABASE_URL || '',
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    name: process.env.DB_NAME || 'large_file_db',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'root',
    dialect: process.env.DB_DIALECT || 'postgres',
    logging: process.env.DB_LOGGING === 'true',
    pool: {
      max: parseInt(process.env.DB_POOL_MAX || '5', 10),
      min: parseInt(process.env.DB_POOL_MIN || '0', 10),
      acquire: parseInt(process.env.DB_POOL_ACQUIRE || '30000', 10),
      idle: parseInt(process.env.DB_POOL_IDLE || '10000', 10)
    }
  },

  redis: {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB || '0', 10),
    maxRetriesPerRequest: null
  },

  storage: {
    provider: process.env.STORAGE_PROVIDER || 'local',
    root: projectRoot,
    uploadDir: path.resolve(projectRoot, process.env.UPLOAD_DIR || 'uploads'),
    outputDir: path.resolve(projectRoot, process.env.OUTPUT_DIR || 'outputs'),
    tempDir: path.resolve(projectRoot, process.env.TEMP_DIR || 'temp')
  },

  processing: {
    maxFileSizeBytes: parseInt(process.env.MAX_FILE_SIZE_BYTES || '5368709120', 10), // 5 GB
    defaultChunkSize: parseInt(process.env.DEFAULT_CHUNK_SIZE || '50000', 10),
    workerConcurrency: parseInt(process.env.WORKER_CONCURRENCY || '2', 10),
    queueName: process.env.QUEUE_NAME || 'background-job-queue',
    allowedExtensions: ['.csv', '.xlsx', '.json', '.jsonl', '.pdf', '.png', '.jpg', '.jpeg', '.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v', '.mp3', '.wav', '.aac', '.m4a', '.flac', '.ogg'],
    allowedMimeTypes: [
      'text/csv',
      'application/json',
      'application/x-jsonlines',
      'text/json',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/pdf',
      'image/png',
      'image/jpeg',
      'video/mp4',
      'video/quicktime',
      'video/x-matroska',
      'video/webm',
      'video/x-msvideo',
      'audio/mpeg',
      'audio/wav',
      'audio/x-wav',
      'audio/aac',
      'audio/mp4',
      'audio/flac',
      'audio/ogg',
      'text/plain'
    ]
  },

  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '1000', 10)
  }
};

export default config;
