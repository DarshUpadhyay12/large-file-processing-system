import { describe, it } from 'node:test';
import assert from 'node:assert';
import { DataSummarizer } from '../../services/worker/src/operations/summarizer.js';

describe('DataSummarizer Operation', () => {
  it('should compute comprehensive row and column metrics', () => {
    const summarizer = new DataSummarizer({ fileName: 'test.csv', fileSize: 1024 });

    const rows = [
      { id: '1', name: 'Alice', salary: '50000', dept: 'Eng' },
      { id: '2', name: 'Bob', salary: '70000', dept: 'Eng' },
      { id: '3', name: 'Charlie', salary: '90000', dept: 'Sales' },
      { id: '4', name: 'David', salary: '', dept: '' } // missing values
    ];

    for (const r of rows) {
      summarizer.processRow(r, true, false);
    }

    const summary = summarizer.finalize('completed');

    assert.strictEqual(summary.metrics.totalRows, 4);
    assert.strictEqual(summary.metrics.validRows, 4);
    assert.strictEqual(summary.metrics.invalidRows, 0);

    // Column metrics
    const salarySummary = summary.columnSummaries.salary;
    assert.strictEqual(salarySummary.missingValues, 1);
    assert.strictEqual(salarySummary.numericMetrics.min, 50000);
    assert.strictEqual(salarySummary.numericMetrics.max, 90000);
    assert.strictEqual(salarySummary.numericMetrics.avg, 70000);

    const deptSummary = summary.columnSummaries.dept;
    assert.strictEqual(deptSummary.uniqueValues, 2); // 'Eng' and 'Sales'
    assert.strictEqual(deptSummary.missingValues, 1);
  });
});
