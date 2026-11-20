/**
 * Data Cleaning Operation
 * Trims whitespace, normalizes text, handles empty values, normalizes date formats, removes unwanted characters.
 */

export class DataCleaner {
  /**
   * @param {Object} config - Cleaning configuration
   * @param {boolean} [config.trimWhitespace=true]
   * @param {Object} [config.textNormalization] - e.g. { [column]: 'lowercase' | 'uppercase' | 'capitalize' | 'trim' }
   * @param {Object} [config.emptyValueHandling] - e.g. { [column]: { action: 'fill_default' | 'preserve', defaultValue: 'N/A' } }
   * @param {Object} [config.dateNormalization] - e.g. { [column]: { targetFormat: 'YYYY-MM-DD' } }
   * @param {Object} [config.removeCharacters] - e.g. { [column]: { pattern: '[^a-zA-Z0-9 ]', replacement: '' } }
   */
  constructor(config = {}) {
    this.config = {
      trimWhitespace: config.trimWhitespace !== false,
      textNormalization: config.textNormalization || {},
      emptyValueHandling: config.emptyValueHandling || {},
      dateNormalization: config.dateNormalization || {},
      removeCharacters: config.removeCharacters || {},
      ...config
    };

    // Pre-compile regexes once to avoid compiling per row
    this.compiledRemoveRegexes = {};
    for (const [col, rule] of Object.entries(this.config.removeCharacters)) {
      if (rule && rule.pattern) {
        try {
          this.compiledRemoveRegexes[col] = {
            regex: new RegExp(rule.pattern, rule.flags || 'g'),
            replacement: rule.replacement || ''
          };
        } catch {
          // Ignore invalid regex
        }
      }
    }
  }

  /**
   * Clean a single row
   * @param {Object} row - Key-value pair of row data
   * @returns {Object} cleaned row
   */
  cleanRow(row) {
    if (!row || typeof row !== 'object') return row;

    const cleaned = { ...row };

    for (const [col, rawVal] of Object.entries(cleaned)) {
      let val = rawVal;

      // 1. Trim whitespace if string
      if (typeof val === 'string' && this.config.trimWhitespace) {
        val = val.trim();
      }

      // 2. Handle empty / null values
      const isEmpty = val === null || val === undefined || (typeof val === 'string' && val.trim() === '');
      if (isEmpty && this.config.emptyValueHandling[col]) {
        const rule = this.config.emptyValueHandling[col];
        if (rule.action === 'fill_default') {
          val = rule.defaultValue !== undefined ? rule.defaultValue : '';
        }
      }

      // If value is not empty, perform text transformations
      if (val !== null && val !== undefined && typeof val === 'string' && val.length > 0) {
        // 3. Remove unwanted characters using pre-compiled regex
        if (this.compiledRemoveRegexes[col]) {
          const comp = this.compiledRemoveRegexes[col];
          val = val.replace(comp.regex, comp.replacement);
        }

        // 4. Text normalization (lowercase, uppercase, capitalize)
        if (this.config.textNormalization[col]) {
          const normType = this.config.textNormalization[col];
          if (normType === 'lowercase') {
            val = val.toLowerCase();
          } else if (normType === 'uppercase') {
            val = val.toUpperCase();
          } else if (normType === 'capitalize') {
            val = val.charAt(0).toUpperCase() + val.slice(1).toLowerCase();
          }
        }

        // 5. Date normalization to YYYY-MM-DD
        if (this.config.dateNormalization[col]) {
          val = this.normalizeDate(val);
        }
      }

      cleaned[col] = val;
    }

    return cleaned;
  }

  /**
   * Normalize common date formats to ISO YYYY-MM-DD
   */
  normalizeDate(val) {
    if (!val) return val;
    const str = String(val).trim();

    // Check if standard YYYY-MM-DD already
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      return str;
    }

    // Check DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
    if (dmyMatch) {
      const day = dmyMatch[1].padStart(2, '0');
      const month = dmyMatch[2].padStart(2, '0');
      const year = dmyMatch[3];
      return `${year}-${month}-${day}`;
    }

    // Check MM/DD/YYYY (if requested or standard parsing)
    const parsed = new Date(str);
    if (!isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, '0');
      const d = String(parsed.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }

    return str;
  }
}

export default DataCleaner;
