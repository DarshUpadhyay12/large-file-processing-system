import { describe, it } from 'node:test';
import assert from 'node:assert';
import { DataCleaner } from '../../services/worker/src/operations/cleaner.js';

describe('DataCleaner Operation', () => {
  it('should trim whitespace from all string fields', () => {
    const cleaner = new DataCleaner({ trimWhitespace: true });
    const row = { name: '  Alice Smith  ', city: '  New York ' };
    const cleaned = cleaner.cleanRow(row);
    assert.strictEqual(cleaned.name, 'Alice Smith');
    assert.strictEqual(cleaned.city, 'New York');
  });

  it('should normalize text case (lowercase, uppercase, capitalize)', () => {
    const cleaner = new DataCleaner({
      textNormalization: {
        email: 'lowercase',
        state: 'uppercase',
        city: 'capitalize'
      }
    });
    const row = {
      email: 'John.Doe@EXAMPLE.COM',
      state: 'ny',
      city: 'san francisco'
    };
    const cleaned = cleaner.cleanRow(row);
    assert.strictEqual(cleaned.email, 'john.doe@example.com');
    assert.strictEqual(cleaned.state, 'NY');
    assert.strictEqual(cleaned.city, 'San francisco');
  });

  it('should fill empty values with user-specified default values', () => {
    const cleaner = new DataCleaner({
      emptyValueHandling: {
        phone: { action: 'fill_default', defaultValue: 'N/A' },
        department: { action: 'fill_default', defaultValue: 'General' }
      }
    });
    const row = { name: 'Bob', phone: '', department: null };
    const cleaned = cleaner.cleanRow(row);
    assert.strictEqual(cleaned.phone, 'N/A');
    assert.strictEqual(cleaned.department, 'General');
  });

  it('should normalize date formats to YYYY-MM-DD', () => {
    const cleaner = new DataCleaner({
      dateNormalization: {
        join_date: { targetFormat: 'YYYY-MM-DD' }
      }
    });
    const row1 = { join_date: '15/08/2023' };
    const row2 = { join_date: '2024-05-10' };
    assert.strictEqual(cleaner.cleanRow(row1).join_date, '2023-08-15');
    assert.strictEqual(cleaner.cleanRow(row2).join_date, '2024-05-10');
  });

  it('should remove unwanted characters using regex', () => {
    const cleaner = new DataCleaner({
      removeCharacters: {
        code: { pattern: '[^a-zA-Z0-9]', replacement: '' }
      }
    });
    const row = { code: 'A#B$C%1^2&3' };
    assert.strictEqual(cleaner.cleanRow(row).code, 'ABC123');
  });
});
