import crypto from 'crypto';

/**
 * Duplicate Removal Operation
 * Supports column selection, case sensitivity, keep first/last, and memory-conscious hashing.
 */
export class DataDeduplicator {
  /**
   * @param {Object} config - Deduplication configuration
   * @param {string[]} [config.columns] - Columns to evaluate. If empty, all columns are used.
   * @param {boolean} [config.caseSensitive=false] - Whether string comparisons are case-sensitive.
   * @param {'first'|'last'} [config.keep='first'] - Keep first or keep last occurrence.
   */
  constructor(config = {}) {
    this.columns = Array.isArray(config.columns) ? config.columns : [];
    this.caseSensitive = config.caseSensitive === true;
    this.keep = config.keep === 'last' ? 'last' : 'first';

    // Set of 64-bit truncated hashes for seen keys
    this.seenHashes = new Set();
    // For 'keep last', map hash -> lastSeenRowIndex
    this.lastOccurrenceMap = new Map();
  }

  /**
   * Generate a normalized hash key for a row
   * @param {Object} row
   * @returns {string} 16-char hex hash
   */
  generateKey(row) {
    const cols = this.columns.length > 0 ? this.columns : Object.keys(row).sort();
    const parts = [];

    for (const col of cols) {
      let val = row[col];
      if (val === null || val === undefined) {
        parts.push('\0null\0');
      } else {
        let str = String(val);
        if (!this.caseSensitive) {
          str = str.toLowerCase();
        }
        parts.push(str);
      }
    }

    const rawKey = parts.join('|#|');
    // Use 16 bytes of md5 for fast, compact 32-char hex string with negligible collision risk
    return crypto.createHash('md5').update(rawKey).digest('hex');
  }

  /**
   * Check if a row is duplicate in single-pass ('keep: first') mode
   * @param {Object} row
   * @returns {boolean} true if row is duplicate (should be removed), false if unique (should be kept)
   */
  isDuplicate(row) {
    const key = this.generateKey(row);
    if (this.seenHashes.has(key)) {
      return true;
    }
    this.seenHashes.add(key);
    return false;
  }

  /**
   * Record occurrence for two-pass 'keep: last' mode
   * @param {Object} row
   * @param {number} rowIndex
   */
  recordOccurrence(row, rowIndex) {
    const key = this.generateKey(row);
    this.lastOccurrenceMap.set(key, rowIndex);
  }

  /**
   * For two-pass 'keep: last' mode: check if this row index is the last occurrence
   * @param {Object} row
   * @param {number} rowIndex
   * @returns {boolean} true if this row is the last occurrence (keep), false if duplicate (remove)
   */
  isLastOccurrence(row, rowIndex) {
    const key = this.generateKey(row);
    return this.lastOccurrenceMap.get(key) === rowIndex;
  }

  /**
   * Clear in-memory hash cache
   */
  clear() {
    this.seenHashes.clear();
    this.lastOccurrenceMap.clear();
  }
}

export default DataDeduplicator;
