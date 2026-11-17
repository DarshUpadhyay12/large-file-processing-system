import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { createProxyMiddleware } from 'http-proxy-middleware';
import swaggerUi from 'swagger-ui-express';
import config from '../../../shared/config/index.js';
import { createLogger } from '../../../shared/utils/logger.js';
import { swaggerSpec } from './swagger.js';

const log = createLogger('ApiGateway');
const app = express();

app.use(helmet({
  contentSecurityPolicy: false
}));
app.use(cors({ origin: config.corsOrigins }));
app.use(morgan('dev'));

// Rate Limiting
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many requests from this IP, please try again later.'
  }
});
app.use('/api', limiter);

// Swagger Documentation UI
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customSiteTitle: 'Background Job Processing System - API Documentation'
}));

// Microservice Health Aggregator
app.get(['/health', '/api/health'], async (req, res) => {
  const services = [
    { name: 'job-management-service', url: `${config.serviceUrls.jobService}/health` },
    { name: 'file-service', url: `${config.serviceUrls.fileService}/health` },
    { name: 'processing-service', url: `${config.serviceUrls.processingService}/health` },
    { name: 'report-service', url: `${config.serviceUrls.reportService}/health` }
  ];

  const results = {};
  let overallHealthy = true;

  for (const s of services) {
    try {
      const response = await fetch(s.url, { signal: AbortSignal.timeout(3000) });
      const data = await response.json();
      results[s.name] = { status: response.ok ? 'healthy' : 'unhealthy', ...data };
      if (!response.ok) overallHealthy = false;
    } catch (err) {
      results[s.name] = { status: 'unreachable', error: err.message };
      overallHealthy = false;
    }
  }

  res.status(overallHealthy ? 200 : 503).json({
    status: overallHealthy ? 'healthy' : 'degraded',
    gateway: 'healthy',
    timestamp: new Date().toISOString(),
    services: results
  });
});

// Proxy Routes to Microservices (preserve full path prefix)
// 1. Job Management Service (Port 5001)
app.use(
  createProxyMiddleware({
    target: config.serviceUrls.jobService,
    changeOrigin: true,
    pathFilter: (path) => path.startsWith('/api/v1/jobs') || path.startsWith('/api/jobs')
  })
);

// 2. File Service (Port 5002) - handles large multipart streams
app.use(
  createProxyMiddleware({
    target: config.serviceUrls.fileService,
    changeOrigin: true,
    pathFilter: (path) => path.startsWith('/api/v1/files') || path.startsWith('/api/files')
  })
);

// 3. Processing Service (Port 5003)
app.use(
  createProxyMiddleware({
    target: config.serviceUrls.processingService,
    changeOrigin: true,
    pathFilter: (path) => path.startsWith('/api/v1/processing') || path.startsWith('/api/processing')
  })
);

// 4. Report Service (Port 5004)
app.use(
  createProxyMiddleware({
    target: config.serviceUrls.reportService,
    changeOrigin: true,
    pathFilter: (path) => path.startsWith('/api/v1/reports') || path.startsWith('/api/reports')
  })
);

// Default fallback 404
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: `Route ${req.method} ${req.originalUrl} not found`
  });
});

// Central Error Handler
app.use((err, req, res, next) => {
  log.error(`API Gateway Error: ${err.message}`, err);
  res.status(500).json({
    success: false,
    error: 'Internal Gateway Error',
    message: err.message
  });
});

const PORT = config.ports.gateway; // Port 5000
app.listen(PORT, () => {
  log.info(`API Gateway listening on port ${PORT}`);
  log.info(`Swagger UI documentation available at: http://localhost:${PORT}/api/docs`);
});

export default app;
