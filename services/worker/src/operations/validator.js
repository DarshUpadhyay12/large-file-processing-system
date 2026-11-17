/**
 * Data Validation Operation
 * Validates required fields, missing values, email, phone, numeric bounds, dates, and custom rules.
 */

export class DataValidator {
  /**
   * @param {Object} config - Validation configuration
   * @param {string[]} [config.requiredFields] - Array of required column names
   * @param {string[]} [config.emailFields] - Array of columns that must be valid emails
   * @param {string[]} [config.phoneFields] - Array of columns that must be valid phone numbers
   * @param {Object} [config.numericFields] - e.g. { [col]: { min?: number, max?: number, integerOnly?: boolean } }
   * @param {string[]} [config.dateFields] - Array of columns that must be valid dates
   * @param {Object} [config.customRules] - e.g. { [col]: { pattern?: string, enumValues?: string[], minLength?: number, maxLength?: number } }
   */
  constructor(config = {}) {
    this.requiredFields = new Set(config.requiredFields || []);
    this.emailFields = new Set(config.emailFields || []);
    this.phoneFields = new Set(config.phoneFields || []);
    this.numericFields = config.numericFields || {};
    this.dateFields = new Set(config.dateFields || []);
    this.customRules = config.customRules || {};

    // Standard RFC-compliant email regex
    this.emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
    // Phone regex allowing optional +, brackets, dashes, spaces, 7 to 15 digits
    this.phoneRegex = /^\+?(\d[\d-. ]{6,14}\d)$/;
  }

  /**
   * Validate a single row
   * @param {Object} row - The row object
   * @param {number} rowNumber - 1-based row index
   * @returns {{ isValid: boolean, errors: Array<{ column: string, code: string, message: string }> }}
   */
  validateRow(row, rowNumber = 0) {
    const errors = [];
    if (!row || typeof row !== 'object') {
      return {
        isValid: false,
        errors: [{ column: 'ALL', code: 'INVALID_ROW', message: 'Row data is null or invalid object' }]
      };
    }

    // 1. Required fields & missing values
    for (const field of this.requiredFields) {
      const val = row[field];
      if (val === null || val === undefined || (typeof val === 'string' && val.trim() === '')) {
        errors.push({
          column: field,
          code: 'REQUIRED_FIELD_MISSING',
          message: `Field '${field}' is required and cannot be empty.`
        });
      }
    }

    // 2. Email format validation
    for (const field of this.emailFields) {
      const val = row[field];
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        const strVal = String(val).trim();
        if (!this.emailRegex.test(strVal)) {
          errors.push({
            column: field,
            code: 'INVALID_EMAIL_FORMAT',
            message: `Field '${field}' with value '${strVal}' is not a valid email address.`
          });
        }
      }
    }

    // 3. Phone format validation
    for (const field of this.phoneFields) {
      const val = row[field];
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        const strVal = String(val).trim();
        const cleanDigits = strVal.replace(/[^\d+]/g, '');
        if (!this.phoneRegex.test(strVal) || cleanDigits.length < 7 || cleanDigits.length > 16) {
          errors.push({
            column: field,
            code: 'INVALID_PHONE_FORMAT',
            message: `Field '${field}' with value '${strVal}' is not a valid phone number.`
          });
        }
      }
    }

    // 4. Numeric fields validation
    for (const [field, rules] of Object.entries(this.numericFields)) {
      const val = row[field];
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        const num = Number(val);
        if (isNaN(num)) {
          errors.push({
            column: field,
            code: 'INVALID_NUMERIC_VALUE',
            message: `Field '${field}' with value '${val}' is not a valid number.`
          });
        } else {
          if (rules.integerOnly && !Number.isInteger(num)) {
            errors.push({
              column: field,
              code: 'NOT_AN_INTEGER',
              message: `Field '${field}' must be an integer.`
            });
          }
          if (rules.min !== undefined && num < rules.min) {
            errors.push({
              column: field,
              code: 'NUMERIC_BELOW_MIN',
              message: `Field '${field}' value ${num} is less than minimum allowed ${rules.min}.`
            });
          }
          if (rules.max !== undefined && num > rules.max) {
            errors.push({
              column: field,
              code: 'NUMERIC_ABOVE_MAX',
              message: `Field '${field}' value ${num} is greater than maximum allowed ${rules.max}.`
            });
          }
        }
      }
    }

    // 5. Date fields validation
    for (const field of this.dateFields) {
      const val = row[field];
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        const d = new Date(val);
        if (isNaN(d.getTime())) {
          errors.push({
            column: field,
            code: 'INVALID_DATE_FORMAT',
            message: `Field '${field}' with value '${val}' is not a valid date.`
          });
        }
      }
    }

    // 6. User-defined custom rules
    for (const [field, rule] of Object.entries(this.customRules)) {
      const val = row[field];
      if (val !== null && val !== undefined && String(val).trim() !== '') {
        const strVal = String(val);

        if (rule.pattern) {
          try {
            const regex = new RegExp(rule.pattern);
            if (!regex.test(strVal)) {
              errors.push({
                column: field,
                code: 'PATTERN_MISMATCH',
                message: `Field '${field}' does not match pattern '${rule.pattern}'.`
              });
            }
          } catch {
            // invalid regex pattern
          }
        }

        if (Array.isArray(rule.enumValues) && rule.enumValues.length > 0) {
          if (!rule.enumValues.includes(strVal)) {
            errors.push({
              column: field,
              code: 'INVALID_ENUM_VALUE',
              message: `Field '${field}' must be one of: [${rule.enumValues.join(', ')}].`
            });
          }
        }

        if (rule.minLength !== undefined && strVal.length < rule.minLength) {
          errors.push({
            column: field,
            code: 'LENGTH_BELOW_MIN',
            message: `Field '${field}' length ${strVal.length} is shorter than minimum ${rule.minLength}.`
          });
        }

        if (rule.maxLength !== undefined && strVal.length > rule.maxLength) {
          errors.push({
            column: field,
            code: 'LENGTH_ABOVE_MAX',
            message: `Field '${field}' length ${strVal.length} exceeds maximum ${rule.maxLength}.`
          });
        }
      }
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }
}

export default DataValidator;
