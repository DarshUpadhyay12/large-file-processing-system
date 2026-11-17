/**
 * Data Summary Operation
 * Computes streaming summary metrics: total, valid, invalid, duplicate, missing values, unique values, numeric min/max/avg, and duration.
 */

export class DataSummarizer {
  constructor(initialMetadata = {}) {
    this.totalRows = 0;
    this.validRows = 0;
    this.invalidRows = 0;
    this.duplicateRows = 0;
    this.filteredRows = 0;

    this.startTime = Date.now();
    this.endTime = null;
    this.fileSize = initialMetadata.fileSize || 0;
    this.fileName = initialMetadata.fileName || 'unknown';
    this.status = 'processing';

    // Per column stats
    this.columns = [];
    this.missingCounts = {}; // col -> count
    this.uniqueSets = {}; // col -> Set of sample/hashed unique values (capped to prevent RAM exhaustion)
    this.uniqueCounts = {}; // col -> estimate count
    this.numericStats = {}; // col -> { min, max, sum, count, avg }

    this.maxUniqueTrackLimit = 100000; // Cap to protect RAM
  }

  /**
   * Initialize headers / columns
   * @param {string[]} headers
   */
  initHeaders(headers) {
    if (this.columns.length === 0 && Array.isArray(headers)) {
      this.columns = [...headers];
      for (const col of this.columns) {
        this.missingCounts[col] = 0;
        this.uniqueSets[col] = new Set();
        this.numericStats[col] = { min: Infinity, max: -Infinity, sum: 0, count: 0, avg: 0 };
      }
    }
  }

  /**
   * Process a single row into summary metrics
   * @param {Object} row
   * @param {boolean} isValid
   * @param {boolean} isDuplicate
   */
  processRow(row, isValid = true, isDuplicate = false) {
    this.totalRows++;
    if (isDuplicate) {
      this.duplicateRows++;
    }
    if (isValid) {
      this.validRows++;
    } else {
      this.invalidRows++;
    }

    if (!row) return;

    if (this.columns.length === 0) {
      this.initHeaders(Object.keys(row));
    }

    for (const col of this.columns) {
      const val = row[col];
      const isEmpty = val === null || val === undefined || (typeof val === 'string' && val.trim() === '');

      if (isEmpty) {
        this.missingCounts[col] = (this.missingCounts[col] || 0) + 1;
      } else {
        // Track unique values (up to cap)
        if (this.uniqueSets[col] && this.uniqueSets[col].size < this.maxUniqueTrackLimit) {
          this.uniqueSets[col].add(String(val));
        }

        // Track numeric values
        const num = Number(val);
        if (!isNaN(num) && typeof val !== 'boolean') {
          const stat = this.numericStats[col];
          if (stat) {
            stat.count++;
            stat.sum += num;
            if (num < stat.min) stat.min = num;
            if (num > stat.max) stat.max = num;
          }
        }
      }
    }
  }

  recordFilteredRow() {
    this.filteredRows++;
  }

  /**
   * Complete summary calculation
   * @param {string} [finalStatus='completed']
   */
  finalize(finalStatus = 'completed') {
    this.endTime = Date.now();
    this.status = finalStatus;

    const columnSummaries = {};

    for (const col of this.columns) {
      const numStat = this.numericStats[col];
      const hasNumbers = numStat && numStat.count > 0;

      const uniqueSet = this.uniqueSets[col];
      const uniqueCount = uniqueSet ? uniqueSet.size : 0;
      const isUniqueCapped = uniqueSet && uniqueSet.size >= this.maxUniqueTrackLimit;

      columnSummaries[col] = {
        totalEvaluated: this.totalRows,
        missingValues: this.missingCounts[col] || 0,
        missingPercentage: this.totalRows > 0 ? Number(((this.missingCounts[col] / this.totalRows) * 100).toFixed(2)) : 0,
        uniqueValues: uniqueCount,
        uniqueValuesCapped: isUniqueCapped,
        isNumeric: hasNumbers && numStat.count > (this.totalRows - (this.missingCounts[col] || 0)) * 0.8,
        numericMetrics: hasNumbers
          ? {
              count: numStat.count,
              min: numStat.min === Infinity ? null : numStat.min,
              max: numStat.max === -Infinity ? null : numStat.max,
              sum: Number(numStat.sum.toFixed(4)),
              avg: Number((numStat.sum / numStat.count).toFixed(4))
            }
          : null
      };
    }

    const durationMs = this.endTime - this.startTime;

    return {
      fileName: this.fileName,
      fileSize: this.fileSize,
      fileSizeBytesFormatted: this.formatBytes(this.fileSize),
      status: this.status,
      executionTimes: {
        startTime: new Date(this.startTime).toISOString(),
        endTime: new Date(this.endTime).toISOString(),
        durationMs: durationMs,
        durationFormatted: `${(durationMs / 1000).toFixed(2)}s`
      },
      metrics: {
        totalRows: this.totalRows,
        validRows: this.validRows,
        invalidRows: this.invalidRows,
        duplicateRows: this.duplicateRows,
        filteredRows: this.filteredRows,
        cleanRowsRemaining: Math.max(0, this.validRows - this.duplicateRows)
      },
      columns: this.columns,
      columnSummaries
    };
  }

  formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  }
}

export default DataSummarizer;
