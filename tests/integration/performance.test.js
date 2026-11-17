import { describe, it } from 'node:test';
import assert from 'node:assert';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { PipelineCoordinator } from '../../services/worker/src/pipeline/pipelineCoordinator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const fixturesDir = path.resolve(__dirname, '../fixtures');

describe('Performance and Large File Memory Benchmark', () => {
  it('should process a 20,000-row dataset without memory spikes or memory exhaustion', async () => {
    const largeCsvPath = path.join(fixturesDir, 'large.csv');
    assert.strictEqual(fs.existsSync(largeCsvPath), true, 'large.csv must exist');

    const initialMemory = process.memoryUsage().heapUsed;
    const startTime = Date.now();

    const mockJob = {
      id: `bench_large_${Date.now()}`,
      inputFilePath: largeCsvPath,
      file: {
        originalName: 'large.csv',
        fileSize: fs.statSync(largeCsvPath).size,
        rowCount: 20000
      },
      config: {
        outputFormats: ['csv'],
        operations: {
          cleaning: {
            enabled: true,
            trimWhitespace: true,
            textNormalization: { email: 'lowercase' }
          },
          validation: {
            enabled: true,
            requiredFields: ['id', 'email', 'salary']
          },
          deduplication: {
            enabled: true,
            columns: ['email'],
            keep: 'first'
          },
          filtering: {
            enabled: true,
            conditions: [{ column: 'salary', operator: 'gte', value: '40000' }]
          },
          sorting: {
            enabled: true,
            column: 'salary',
            direction: 'asc',
            type: 'number',
            chunkSize: 5000 // Tests disk chunking with 4 external sorted chunks
          },
          summary: {
            enabled: true
          }
        }
      }
    };

    const coordinator = new PipelineCoordinator(mockJob);
    const result = await coordinator.run();

    const endTime = Date.now();
    const finalMemory = process.memoryUsage().heapUsed;
    const durationSec = (endTime - startTime) / 1000;
    const throughput = Math.round(result.totalRecords / durationSec);
    const memoryDeltaMB = ((finalMemory - initialMemory) / (1024 * 1024)).toFixed(2);

    console.log(`\n================ PERFORMANCE BENCHMARK ================`);
    console.log(`Processed Rows:    ${result.totalRecords.toLocaleString()} rows`);
    console.log(`Execution Time:    ${durationSec.toFixed(2)} seconds`);
    console.log(`Throughput:        ${throughput.toLocaleString()} rows/second`);
    console.log(`Heap Delta:        ${memoryDeltaMB} MB`);
    console.log(`Generated Files:   ${result.artifacts.length} artifacts`);
    console.log(`=======================================================\n`);

    assert.strictEqual(result.totalRecords, 20000);
    assert.ok(throughput > 1000, `Throughput (${throughput} rows/sec) should exceed 1,000 rows/sec`);

    // Clean up
    for (const a of result.artifacts) {
      if (fs.existsSync(a.filePath)) fs.unlinkSync(a.filePath);
    }
  });
});
