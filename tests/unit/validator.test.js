import { describe, it } from 'node:test';
import assert from 'node:assert';
import { DataValidator } from '../../services/worker/src/operations/validator.js';

describe('DataValidator Operation', () => {
  it('should flag missing required fields', () => {
    const validator = new DataValidator({
      requiredFields: ['name', 'email']
    });

    const validRow = { name: 'Alice', email: 'alice@example.com' };
    const invalidRow = { name: '', email: 'alice@example.com' };

    assert.strictEqual(validator.validateRow(validRow).isValid, true);
    const res = validator.validateRow(invalidRow);
    assert.strictEqual(res.isValid, false);
    assert.strictEqual(res.errors[0].code, 'REQUIRED_FIELD_MISSING');
  });

  it('should validate email format accurately', () => {
    const validator = new DataValidator({
      emailFields: ['email']
    });

    assert.strictEqual(validator.validateRow({ email: 'valid.user@test.org' }).isValid, true);
    assert.strictEqual(validator.validateRow({ email: 'bad-email@' }).isValid, false);
    assert.strictEqual(validator.validateRow({ email: 'no-at-sign.com' }).isValid, false);
  });

  it('should validate numeric bounds and integer constraints', () => {
    const validator = new DataValidator({
      numericFields: {
        salary: { min: 30000, max: 200000 },
        age: { min: 18, integerOnly: true }
      }
    });

    assert.strictEqual(validator.validateRow({ salary: '50000', age: '25' }).isValid, true);
    assert.strictEqual(validator.validateRow({ salary: '25000', age: '25' }).isValid, false);
    assert.strictEqual(validator.validateRow({ salary: '70000', age: '17' }).isValid, false);
    assert.strictEqual(validator.validateRow({ salary: '70000', age: '25.5' }).isValid, false);
  });

  it('should validate date formats', () => {
    const validator = new DataValidator({
      dateFields: ['hire_date']
    });

    assert.strictEqual(validator.validateRow({ hire_date: '2023-05-12' }).isValid, true);
    assert.strictEqual(validator.validateRow({ hire_date: 'not-a-date' }).isValid, false);
  });

  it('should enforce user-defined custom rules (enums and regex)', () => {
    const validator = new DataValidator({
      customRules: {
        department: { enumValues: ['Engineering', 'Marketing', 'Sales'] },
        zip_code: { pattern: '^\\d{5}$' }
      }
    });

    assert.strictEqual(validator.validateRow({ department: 'Engineering', zip_code: '90210' }).isValid, true);
    assert.strictEqual(validator.validateRow({ department: 'Astronomy', zip_code: '90210' }).isValid, false);
    assert.strictEqual(validator.validateRow({ department: 'Sales', zip_code: 'ABCDE' }).isValid, false);
  });
});
