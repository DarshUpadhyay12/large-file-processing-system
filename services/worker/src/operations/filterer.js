/**
 * Data Filtering Operation
 * Evaluates complex conditions with eq, neq, gt, lt, gte, lte, contains, starts_with, ends_with, between, and AND/OR logic.
 */

export class DataFilterer {
  /**
   * @param {Object} config - Filter configuration
   * @param {'AND'|'OR'} [config.logic='AND'] - Logic combination across conditions
   * @param {Array<{ column: string, operator: string, value: any, secondValue?: any, caseSensitive?: boolean }>} [config.conditions=[]]
   */
  constructor(config = {}) {
    this.logic = (config.logic || 'AND').toUpperCase();
    this.conditions = Array.isArray(config.conditions) ? config.conditions : [];
  }

  /**
   * Determine if a row matches the filter configuration
   * @param {Object} row
   * @returns {boolean}
   */
  matches(row) {
    if (!this.conditions || this.conditions.length === 0) {
      return true; // No filter configured -> accept all
    }

    if (this.logic === 'OR') {
      return this.conditions.some((cond) => this.evalCondition(row, cond));
    }

    // Default AND logic
    return this.conditions.every((cond) => this.evalCondition(row, cond));
  }

  /**
   * Evaluate a single filter condition against a row
   * @param {Object} row
   * @param {Object} condition
   * @returns {boolean}
   */
  evalCondition(row, condition) {
    const { column, operator, value, secondValue, caseSensitive = false } = condition;
    if (!column) return true;

    const rowVal = row[column];
    const isValEmpty = rowVal === null || rowVal === undefined || (typeof rowVal === 'string' && rowVal.trim() === '');

    switch (operator) {
      case 'is_empty':
        return isValEmpty;

      case 'is_not_empty':
        return !isValEmpty;

      case 'eq': {
        if (isValEmpty && (value === null || value === undefined || value === '')) return true;
        if (isValEmpty) return false;
        if (!caseSensitive) {
          return String(rowVal).trim().toLowerCase() === String(value).trim().toLowerCase();
        }
        return String(rowVal).trim() === String(value).trim();
      }

      case 'neq': {
        if (isValEmpty && (value === null || value === undefined || value === '')) return false;
        if (isValEmpty) return true;
        if (!caseSensitive) {
          return String(rowVal).trim().toLowerCase() !== String(value).trim().toLowerCase();
        }
        return String(rowVal).trim() !== String(value).trim();
      }

      case 'contains': {
        if (isValEmpty) return false;
        const target = caseSensitive ? String(rowVal) : String(rowVal).toLowerCase();
        const search = caseSensitive ? String(value) : String(value).toLowerCase();
        return target.includes(search);
      }

      case 'not_contains': {
        if (isValEmpty) return true;
        const target = caseSensitive ? String(rowVal) : String(rowVal).toLowerCase();
        const search = caseSensitive ? String(value) : String(value).toLowerCase();
        return !target.includes(search);
      }

      case 'starts_with': {
        if (isValEmpty) return false;
        const target = caseSensitive ? String(rowVal) : String(rowVal).toLowerCase();
        const search = caseSensitive ? String(value) : String(value).toLowerCase();
        return target.startsWith(search);
      }

      case 'ends_with': {
        if (isValEmpty) return false;
        const target = caseSensitive ? String(rowVal) : String(rowVal).toLowerCase();
        const search = caseSensitive ? String(value) : String(value).toLowerCase();
        return target.endsWith(search);
      }

      case 'gt': {
        const numA = Number(rowVal);
        const numB = Number(value);
        if (!isNaN(numA) && !isNaN(numB)) {
          return numA > numB;
        }
        // Fallback to date comparison
        const dateA = new Date(rowVal).getTime();
        const dateB = new Date(value).getTime();
        if (!isNaN(dateA) && !isNaN(dateB)) {
          return dateA > dateB;
        }
        return String(rowVal) > String(value);
      }

      case 'gte': {
        const numA = Number(rowVal);
        const numB = Number(value);
        if (!isNaN(numA) && !isNaN(numB)) {
          return numA >= numB;
        }
        const dateA = new Date(rowVal).getTime();
        const dateB = new Date(value).getTime();
        if (!isNaN(dateA) && !isNaN(dateB)) {
          return dateA >= dateB;
        }
        return String(rowVal) >= String(value);
      }

      case 'lt': {
        const numA = Number(rowVal);
        const numB = Number(value);
        if (!isNaN(numA) && !isNaN(numB)) {
          return numA < numB;
        }
        const dateA = new Date(rowVal).getTime();
        const dateB = new Date(value).getTime();
        if (!isNaN(dateA) && !isNaN(dateB)) {
          return dateA < dateB;
        }
        return String(rowVal) < String(value);
      }

      case 'lte': {
        const numA = Number(rowVal);
        const numB = Number(value);
        if (!isNaN(numA) && !isNaN(numB)) {
          return numA <= numB;
        }
        const dateA = new Date(rowVal).getTime();
        const dateB = new Date(value).getTime();
        if (!isNaN(dateA) && !isNaN(dateB)) {
          return dateA <= dateB;
        }
        return String(rowVal) <= String(value);
      }

      case 'between': {
        const numVal = Number(rowVal);
        const minNum = Number(value);
        const maxNum = Number(secondValue);
        if (!isNaN(numVal) && !isNaN(minNum) && !isNaN(maxNum)) {
          return numVal >= minNum && numVal <= maxNum;
        }
        const dateVal = new Date(rowVal).getTime();
        const minDate = new Date(value).getTime();
        const maxDate = new Date(secondValue).getTime();
        if (!isNaN(dateVal) && !isNaN(minDate) && !isNaN(maxDate)) {
          return dateVal >= minDate && dateVal <= maxDate;
        }
        return String(rowVal) >= String(value) && String(rowVal) <= String(secondValue);
      }

      default:
        return true;
    }
  }
}

export default DataFilterer;
