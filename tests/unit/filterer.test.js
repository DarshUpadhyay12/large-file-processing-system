import { describe, it } from 'node:test';
import assert from 'node:assert';
import { DataFilterer } from '../../services/worker/src/operations/filterer.js';

describe('DataFilterer Operation', () => {
  it('should filter with numeric comparisons (gt, lt, between)', () => {
    const filterer = new DataFilterer({
      logic: 'AND',
      conditions: [
        { column: 'salary', operator: 'gte', value: '50000' },
        { column: 'salary', operator: 'lte', value: '100000' }
      ]
    });

    assert.strictEqual(filterer.matches({ salary: '75000' }), true);
    assert.strictEqual(filterer.matches({ salary: '45000' }), false);
    assert.strictEqual(filterer.matches({ salary: '120000' }), false);
  });

  it('should filter with text operators (contains, starts_with, eq)', () => {
    const filterer = new DataFilterer({
      logic: 'AND',
      conditions: [
        { column: 'email', operator: 'contains', value: '@example.com' },
        { column: 'department', operator: 'starts_with', value: 'Eng' }
      ]
    });

    assert.strictEqual(filterer.matches({ email: 'john@example.com', department: 'Engineering' }), true);
    assert.strictEqual(filterer.matches({ email: 'john@other.org', department: 'Engineering' }), false);
    assert.strictEqual(filterer.matches({ email: 'john@example.com', department: 'Sales' }), false);
  });

  it('should support OR logic between conditions', () => {
    const filterer = new DataFilterer({
      logic: 'OR',
      conditions: [
        { column: 'role', operator: 'eq', value: 'Admin' },
        { column: 'role', operator: 'eq', value: 'Manager' }
      ]
    });

    assert.strictEqual(filterer.matches({ role: 'Admin' }), true);
    assert.strictEqual(filterer.matches({ role: 'Manager' }), true);
    assert.strictEqual(filterer.matches({ role: 'Viewer' }), false);
  });

  it('should evaluate between condition', () => {
    const filterer = new DataFilterer({
      conditions: [
        { column: 'age', operator: 'between', value: '20', secondValue: '30' }
      ]
    });

    assert.strictEqual(filterer.matches({ age: '25' }), true);
    assert.strictEqual(filterer.matches({ age: '19' }), false);
    assert.strictEqual(filterer.matches({ age: '35' }), false);
  });
});
