import { describe, it } from 'node:test';
import assert from 'node:assert';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const fixturesDir = path.resolve(__dirname, '../fixtures');

describe('Background Job Microservices API Integration', () => {
  it('should verify Swagger OpenAPI specification contains required endpoints', async () => {
    const { swaggerSpec } = await import('../../services/api-gateway/src/swagger.js');
    assert.strictEqual(swaggerSpec.openapi, '3.0.0');

    // Verify key paths exist
    assert.ok(swaggerSpec.paths['/health'], 'Gateway /health must be documented');
    assert.ok(swaggerSpec.paths['/api/v1/jobs'], '/api/v1/jobs must be documented');
    assert.ok(swaggerSpec.paths['/api/v1/jobs/{id}'], '/api/v1/jobs/{id} must be documented');
    assert.ok(swaggerSpec.paths['/api/v1/jobs/{id}/status'], '/api/v1/jobs/{id}/status must be documented');
    assert.ok(swaggerSpec.paths['/api/v1/jobs/{id}/progress'], '/api/v1/jobs/{id}/progress must be documented');
    assert.ok(swaggerSpec.paths['/api/v1/files/upload'], '/api/v1/files/upload must be documented');
    assert.ok(swaggerSpec.paths['/api/v1/reports/download/{jobId}/{fileName}'], 'Download path must be documented');
  });

  it('should verify Postman collection format and request count', () => {
    const collectionPath = path.resolve(__dirname, '../../Large File Processing System.postman_collection.json');
    assert.strictEqual(fs.existsSync(collectionPath), true, 'Postman collection must exist in root');

    const content = JSON.parse(fs.readFileSync(collectionPath, 'utf-8'));
    assert.strictEqual(content.info.name, 'Large File Processing System');
    assert.strictEqual(content.item.length, 15, 'Must have all 15 required requests');

    // Verify key requests are in the collection
    const requestNames = content.item.map((item) => item.name);
    assert.ok(requestNames.some((n) => n.includes('Gateway Health Check')));
    assert.ok(requestNames.some((n) => n.includes('Upload File')));
    assert.ok(requestNames.some((n) => n.includes('Create Processing Job')));
    assert.ok(requestNames.some((n) => n.includes('Get Job Status')));
    assert.ok(requestNames.some((n) => n.includes('Get Job Progress')));
    assert.ok(requestNames.some((n) => n.includes('Retry Failed Job')));
    assert.ok(requestNames.some((n) => n.includes('Cancel Job')));
    assert.ok(requestNames.some((n) => n.includes('Invalid File Upload')));
    assert.ok(requestNames.some((n) => n.includes('Invalid Job Request')));
  });

  it('should verify Postman environment contains baseUrl and variables', () => {
    const envPath = path.resolve(__dirname, '../../Large File Processing System.postman_environment.json');
    assert.strictEqual(fs.existsSync(envPath), true, 'Postman environment must exist in root');

    const content = JSON.parse(fs.readFileSync(envPath, 'utf-8'));
    const keys = content.values.map((v) => v.key);
    assert.ok(keys.includes('baseUrl'));
    assert.ok(keys.includes('fileId'));
    assert.ok(keys.includes('jobId'));
    assert.ok(keys.includes('invalidFileId'));
  });
});
