import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PipelineCoordinator } from '../../services/worker/src/pipeline/pipelineCoordinator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const fixturesDir = path.resolve(__dirname, '../fixtures');

describe('Full Pipeline Integration', () => {
  it('should execute all six operations concurrently in one pipeline on medium.csv', async () => {
    const inputCsv = path.join(fixturesDir, 'medium.csv');
    assert.strictEqual(fs.existsSync(inputCsv), true);

    const mockJob = {
      id: `pipe_test_${Date.now()}`,
      inputFilePath: inputCsv,
      file: {
        originalName: 'medium.csv',
        fileSize: fs.statSync(inputCsv).size,
        rowCount: 1000
      },
      config: {
        outputFormats: ['csv', 'excel', 'json', 'jsonl'],
        operations: {
          cleaning: {
            enabled: true,
            trimWhitespace: true,
            textNormalization: { email: 'lowercase' },
            emptyValueHandling: { phone: { action: 'fill_default', defaultValue: 'N/A' } }
          },
          validation: {
            enabled: true,
            requiredFields: ['first_name', 'last_name', 'email'],
            emailFields: ['email'],
            numericFields: { salary: { min: 20000, max: 250000 } }
          },
          deduplication: {
            enabled: true,
            columns: ['email'],
            keep: 'first'
          },
          filtering: {
            enabled: true,
            logic: 'AND',
            conditions: [
              { column: 'salary', operator: 'gte', value: '50000' }
            ]
          },
          sorting: {
            enabled: true,
            column: 'salary',
            direction: 'desc',
            type: 'number',
            chunkSize: 200
          },
          summary: {
            enabled: true
          }
        }
      }
    };

    let progressEvents = 0;
    const coordinator = new PipelineCoordinator(mockJob, async (p) => {
      progressEvents++;
    });

    const result = await coordinator.run();

    assert.strictEqual(result.totalRecords, 1000);
    assert.strictEqual(result.processedRecords, 1000);
    assert.ok(result.successfulRecords > 0, 'Clean passed records should be > 0');
    assert.ok(result.artifacts.length >= 6, 'Should generate multiple artifacts including CSV, XLSX, JSON, JSONL, PDF and ZIP');

    // Verify generated artifact files exist on disk
    for (const artifact of result.artifacts) {
      assert.strictEqual(fs.existsSync(artifact.filePath), true, `Artifact file ${artifact.fileName} should exist`);
      assert.ok(artifact.fileSize > 0, `Artifact file ${artifact.fileName} should be non-empty`);
    }

    // Cleanup generated test files
    for (const artifact of result.artifacts) {
      if (fs.existsSync(artifact.filePath)) {
        fs.unlinkSync(artifact.filePath);
      }
    }
  });

  it('should stream and process Excel (.xlsx) file input correctly', async () => {
    const inputXlsx = path.join(fixturesDir, 'sample_excel.xlsx');
    assert.strictEqual(fs.existsSync(inputXlsx), true);

    const mockJob = {
      id: `xlsx_test_${Date.now()}`,
      inputFilePath: inputXlsx,
      file: {
        originalName: 'sample_excel.xlsx',
        fileSize: fs.statSync(inputXlsx).size,
        rowCount: 300
      },
      config: {
        outputFormats: ['csv'],
        operations: {
          summary: { enabled: true },
          filtering: {
            enabled: true,
            conditions: [
              { column: 'department', operator: 'is_not_empty' }
            ]
          }
        }
      }
    };

    const coordinator = new PipelineCoordinator(mockJob);
    const result = await coordinator.run();

    assert.strictEqual(result.totalRecords, 300);
    assert.ok(result.artifacts.length >= 3, 'Should generate cleaned data, summary, PDF report, and zip');

    for (const artifact of result.artifacts) {
      if (fs.existsSync(artifact.filePath)) {
        fs.unlinkSync(artifact.filePath);
      }
    }
  });
});
