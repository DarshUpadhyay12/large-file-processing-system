import { describe, it } from 'node:test';
import assert from 'node:assert';
import { DataDeduplicator } from '../../services/worker/src/operations/deduplicator.js';

describe('DataDeduplicator Operation', () => {
  it('should identify duplicate rows based on selected columns', () => {
    const dedup = new DataDeduplicator({
      columns: ['email'],
      caseSensitive: false
    });

    const row1 = { id: '1', email: 'user@test.com', name: 'User 1' };
    const row2 = { id: '2', email: 'USER@test.com', name: 'User 2' };
    const row3 = { id: '3', email: 'other@test.com', name: 'User 3' };

    assert.strictEqual(dedup.isDuplicate(row1), false); // first occurrence is unique
    assert.strictEqual(dedup.isDuplicate(row2), true);  // second occurrence is duplicate
    assert.strictEqual(dedup.isDuplicate(row3), false); // different email is unique
  });

  it('should support case-sensitive comparison when configured', () => {
    const dedup = new DataDeduplicator({
      columns: ['sku'],
      caseSensitive: true
    });

    const row1 = { sku: 'ABC' };
    const row2 = { sku: 'abc' };

    assert.strictEqual(dedup.isDuplicate(row1), false);
    assert.strictEqual(dedup.isDuplicate(row2), false); // distinct in case-sensitive mode
  });

  it('should handle all columns when no column subset is given', () => {
    const dedup = new DataDeduplicator();

    const rowA = { a: '1', b: '2' };
    const rowB = { a: '1', b: '2' };
    const rowC = { a: '1', b: '3' };

    assert.strictEqual(dedup.isDuplicate(rowA), false);
    assert.strictEqual(dedup.isDuplicate(rowB), true);
    assert.strictEqual(dedup.isDuplicate(rowC), false);
  });
});
