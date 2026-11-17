import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import path from 'path';
import { ExternalSorter } from '../../services/worker/src/operations/sorter.js';
import { createCsvRowStream } from '../../services/worker/src/operations/readers.js';
import config from '../../shared/config/index.js';

describe('ExternalSorter Operation', () => {
  const testOutputDir = path.join(config.storage.tempDir, 'test_sort');
  const destPath = path.join(testOutputDir, 'sorted_out.csv');

  before(() => {
    if (!fs.existsSync(testOutputDir)) fs.mkdirSync(testOutputDir, { recursive: true });
  });

  after(() => {
    if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
    if (fs.existsSync(testOutputDir)) fs.rmSync(testOutputDir, { recursive: true, force: true });
  });

  it('should sort rows numerically across multiple chunks using external merge', async () => {
    // Set small chunkSize to force disk spilling and multi-way merge
    const sorter = new ExternalSorter({
      column: 'salary',
      direction: 'asc',
      type: 'number',
      chunkSize: 5, // Split into 4 chunk files on disk
      tempDir: testOutputDir,
      jobId: 'test_sort_job'
    });

    const salaries = [95000, 30000, 120000, 45000, 80000, 25000, 110000, 60000, 50000, 70000, 150000, 35000];
    for (let i = 0; i < salaries.length; i++) {
      await sorter.addRow({ id: String(i + 1), name: `User ${i + 1}`, salary: String(salaries[i]) });
    }

    const written = await sorter.finalize(destPath);
    assert.strictEqual(written, salaries.length);

    // Read back sorted file and verify ascending order
    const resultSalaries = [];
    for await (const item of createCsvRowStream(destPath)) {
      resultSalaries.push(Number(item.row.salary));
    }

    const expected = [...salaries].sort((a, b) => a - b);
    assert.deepStrictEqual(resultSalaries, expected);
  });

  it('should sort text descending correctly', async () => {
    const textDest = path.join(testOutputDir, 'sorted_text.csv');
    const sorter = new ExternalSorter({
      column: 'name',
      direction: 'desc',
      type: 'text',
      chunkSize: 3,
      tempDir: testOutputDir,
      jobId: 'test_text_sort'
    });

    const names = ['Charlie', 'Alice', 'David', 'Bob', 'Edward', 'Frank'];
    for (let i = 0; i < names.length; i++) {
      await sorter.addRow({ id: String(i + 1), name: names[i] });
    }

    await sorter.finalize(textDest);

    const resultNames = [];
    for await (const item of createCsvRowStream(textDest)) {
      resultNames.push(item.row.name);
    }

    assert.deepStrictEqual(resultNames, ['Frank', 'Edward', 'David', 'Charlie', 'Bob', 'Alice']);
    if (fs.existsSync(textDest)) fs.unlinkSync(textDest);
  });
});
