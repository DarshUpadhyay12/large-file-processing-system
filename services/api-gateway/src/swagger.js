import swaggerJsdoc from 'swagger-jsdoc';
import config from '../../../shared/config/index.js';

const swaggerDefinition = {
  openapi: '3.0.0',
  info: {
    title: 'Background Job Processing System API',
    version: '1.0.0',
    description: `
## Background Job Processing System — Microservice Architecture
A scalable platform for handling any long-running asynchronous processes without keeping the user waiting.

### Microservice Topology:
- **API Gateway**: Port 5000 (Routing, Security, Rate Limiting, OpenAPI Docs)
- **Job Management Service**: Port 5001 (Job Creation, ID Generation, Status & Progress, History, Cancellation)
- **File Service**: Port 5002 (Chunked Ingestion, Header Inspection, Safe Storage & Downloads)
- **Processing Service**: Port 5003 (Queue Distribution, Processor Module Registry, Telemetry)
- **Report Service**: Port 5004 (JSON Summaries, PDF Reports, ZIP Archives, Binary Downloads)
- **Background Worker**: Independent BullMQ consumer running with configurable concurrency.
    `,
    contact: {
      name: 'Software Architecture Team'
    }
  },
  servers: [
    {
      url: `http://localhost:${config.ports.gateway}`,
      description: 'API Gateway (Local Development)'
    }
  ],
  tags: [
    { name: 'System', description: 'System health checks and telemetry' },
    { name: 'Job Management', description: 'Create and monitor long-running background jobs' },
    { name: 'File Service', description: 'Upload and inspect dataset files' },
    { name: 'Reports & Downloads', description: 'Download output files, summaries, and reports' }
  ],
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Aggregated health check across all microservices',
        responses: {
          200: { description: 'All services healthy' },
          503: { description: 'One or more services degraded' }
        }
      }
    },
    '/api/v1/jobs': {
      post: {
        tags: ['Job Management'],
        summary: 'Submit a new long-running background job (Returns immediate Job ID)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  jobType: {
                    type: 'string',
                    enum: ['csv_excel_processing', 'pdf_processing', 'image_processing', 'video_processing', 'general_compute'],
                    default: 'csv_excel_processing'
                  },
                  fileId: { type: 'string', format: 'uuid', description: 'Optional uploaded file ID' },
                  priority: { type: 'integer', default: 0 },
                  outputFormats: { type: 'array', items: { type: 'string' }, default: ['csv'] },
                  operations: {
                    type: 'object',
                    properties: {
                      cleaning: { type: 'object' },
                      validation: { type: 'object' },
                      deduplication: { type: 'object' },
                      filtering: { type: 'object' },
                      sorting: { type: 'object' },
                      summary: { type: 'object' }
                    }
                  }
                }
              },
              example: {
                jobType: 'csv_excel_processing',
                fileId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
                outputFormats: ['csv', 'excel', 'json'],
                operations: {
                  cleaning: { enabled: true, trimWhitespace: true },
                  validation: { enabled: true, requiredFields: ['email'] },
                  deduplication: { enabled: true, columns: ['email'], keep: 'first' },
                  summary: { enabled: true }
                }
              }
            }
          }
        },
        responses: {
          202: {
            description: 'Job accepted and enqueued. Returns Job ID immediately.',
            content: {
              'application/json': {
                example: {
                  success: true,
                  data: {
                    jobId: 'JOB-1001',
                    id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
                    status: 'PENDING',
                    jobType: 'csv_excel_processing',
                    createdAt: '2026-11-17T09:00:00.000Z'
                  }
                }
              }
            }
          },
          400: { description: 'Validation error' },
          404: { description: 'Associated file not found' }
        }
      },
      get: {
        tags: ['Job Management'],
        summary: 'List jobs with pagination and status filters',
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } }
        ],
        responses: {
          200: { description: 'Paginated job records' }
        }
      }
    },
    '/api/v1/jobs/{id}': {
      get: {
        tags: ['Job Management'],
        summary: 'Get detailed job metadata, execution stages, and output artifacts',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' }, description: 'Job ID (UUID or JOB-xxxx)' }
        ],
        responses: {
          200: { description: 'Detailed job record' },
          404: { description: 'Job not found' }
        }
      }
    },
    '/api/v1/jobs/{id}/status': {
      get: {
        tags: ['Job Management'],
        summary: 'Lightweight status check for polling',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } }
        ],
        responses: {
          200: {
            description: 'Current status',
            content: {
              'application/json': {
                example: {
                  success: true,
                  data: {
                    jobId: 'JOB-1001',
                    status: 'PROCESSING'
                  }
                }
              }
            }
          }
        }
      }
    },
    '/api/v1/jobs/{id}/progress': {
      get: {
        tags: ['Job Management'],
        summary: 'Get real-time job progress and processing stage',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } }
        ],
        responses: {
          200: {
            description: 'Live progress',
            content: {
              'application/json': {
                example: {
                  success: true,
                  data: {
                    jobId: 'JOB-1001',
                    status: 'PROCESSING',
                    progress: 65.5,
                    currentStage: 'deduplicating',
                    processedRecords: 13100,
                    totalRecords: 20000
                  }
                }
              }
            }
          }
        }
      }
    },
    '/api/v1/jobs/{id}/retry': {
      post: {
        tags: ['Job Management'],
        summary: 'Retry a failed job',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } }
        ],
        responses: {
          200: { description: 'Job re-enqueued for retry' },
          409: { description: 'Job is not in FAILED state' }
        }
      }
    },
    '/api/v1/jobs/{id}/cancel': {
      post: {
        tags: ['Job Management'],
        summary: 'Cancel an active or pending job',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } }
        ],
        responses: {
          200: { description: 'Job cancelled successfully' }
        }
      }
    },
    '/api/v1/jobs/{id}/results': {
      get: {
        tags: ['Job Management'],
        summary: 'Get list of generated result artifacts for a job',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } }
        ],
        responses: {
          200: { description: 'List of output artifacts with download URLs' }
        }
      }
    },
    '/api/v1/files/upload': {
      post: {
        tags: ['File Service'],
        summary: 'Upload a CSV or Excel file (up to 500MB)',
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: {
                  file: { type: 'string', format: 'binary' }
                },
                required: ['file']
              }
            }
          }
        },
        responses: {
          201: { description: 'File uploaded and inspected' },
          400: { description: 'Invalid format or empty file' },
          413: { description: 'File exceeds 500MB limit' }
        }
      }
    },
    '/api/v1/files': {
      get: {
        tags: ['File Service'],
        summary: 'List uploaded files',
        responses: { 200: { description: 'Paginated file list' } }
      }
    },
    '/api/v1/reports/download/{jobId}/{fileName}': {
      get: {
        tags: ['Reports & Downloads'],
        summary: 'Download generated artifact (CSV, XLSX, JSON, PDF, ZIP)',
        parameters: [
          { name: 'jobId', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'fileName', in: 'path', required: true, schema: { type: 'string' } }
        ],
        responses: {
          200: { description: 'Binary stream download' },
          404: { description: 'File not found' }
        }
      }
    }
  }
};

export const swaggerSpec = swaggerJsdoc({
  swaggerDefinition,
  apis: []
});

export default swaggerSpec;
