import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { parse } from 'csv-parse';
import { stringify } from 'csv-stringify';
import config from '../../../../shared/config/index.js';
import { createLogger } from '../../../../shared/utils/logger.js';

const log = createLogger('ExternalSorter');

/**
 * Binary Min-Heap Priority Queue for O(log K) multi-way merge
 */
class MinHeap {
  constructor(comparator) {
    this.heap = [];
    this.compare = comparator;
  }
  push(node) {
    this.heap.push(node);
    this._up(this.heap.length - 1);
  }
  pop() {
    if (this.heap.length === 0) return null;
    const top = this.heap[0];
    const bottom = this.heap.pop();
    if (this.heap.length > 0) {
      this.heap[0] = bottom;
      this._down(0);
    }
    return top;
  }
  size() {
    return this.heap.length;
  }
  _up(i) {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.compare(this.heap[i], this.heap[p]) < 0) {
        [this.heap[i], this.heap[p]] = [this.heap[p], this.heap[i]];
        i = p;
      } else break;
    }
  }
  _down(i) {
    const len = this.heap.length;
    while ((i << 1) + 1 < len) {
      let left = (i << 1) + 1;
      let right = left + 1;
      let smallest = i;
      if (this.compare(this.heap[left], this.heap[smallest]) < 0) smallest = left;
      if (right < len && this.compare(this.heap[right], this.heap[smallest]) < 0) smallest = right;
      if (smallest !== i) {
        [this.heap[i], this.heap[smallest]] = [this.heap[smallest], this.heap[i]];
        i = smallest;
      } else break;
    }
  }
}

export class ExternalSorter {
  /**
   * @param {Object} config
   * @param {string} config.column - Column to sort on
   * @param {'asc'|'desc'} [config.direction='asc']
   * @param {'auto'|'number'|'text'|'date'} [config.type='auto']
   * @param {number} [config.chunkSize=50000] - Rows per sorted chunk on disk
   * @param {string} [config.tempDir]
   * @param {string} [config.jobId]
   */
  constructor(options = {}) {
    this.column = options.column;
    this.direction = (options.direction || 'asc').toLowerCase() === 'desc' ? 'desc' : 'asc';
    this.type = options.type || 'auto';
    this.chunkSize = options.chunkSize || 50000;
    this.tempDir = options.tempDir || config.storage.tempDir;
    this.jobId = options.jobId || `sort_${Date.now()}`;

    this.chunkFiles = [];
    this.currentChunk = [];
    this.headers = null;
  }

  /**
   * Compare two values based on configured type and direction
   */
  compare(rowA, rowB) {
    if (!this.column) return 0;
    const a = rowA[this.column];
    const b = rowB[this.column];

    let result = 0;

    // Handle null / undefined / empty
    const aEmpty = a === null || a === undefined || a === '';
    const bEmpty = b === null || b === undefined || b === '';

    if (aEmpty && bEmpty) return 0;
    if (aEmpty) return 1; // Empty values sort to the end
    if (bEmpty) return -1;

    let sortType = this.type;
    if (sortType === 'auto') {
      const numA = Number(a);
      const numB = Number(b);
      if (!isNaN(numA) && !isNaN(numB)) {
        sortType = 'number';
      } else {
        const dateA = new Date(a).getTime();
        const dateB = new Date(b).getTime();
        if (!isNaN(dateA) && !isNaN(dateB) && (String(a).includes('-') || String(a).includes('/'))) {
          sortType = 'date';
        } else {
          sortType = 'text';
        }
      }
    }

    if (sortType === 'number') {
      const numA = Number(a);
      const numB = Number(b);
      result = numA - numB;
    } else if (sortType === 'date') {
      const dateA = new Date(a).getTime();
      const dateB = new Date(b).getTime();
      result = dateA - dateB;
    } else {
      result = String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
    }

    return this.direction === 'desc' ? -result : result;
  }

  /**
   * Add a row to the sorter
   * @param {Object} row
   */
  async addRow(row) {
    if (!this.headers) {
      this.headers = Object.keys(row);
    }

    this.currentChunk.push(row);

    if (this.currentChunk.length >= this.chunkSize) {
      await this.flushChunk();
    }
  }

  /**
   * Sort current chunk and write to temporary file
   */
  async flushChunk() {
    if (this.currentChunk.length === 0) return;

    this.currentChunk.sort((a, b) => this.compare(a, b));

    const chunkPath = path.join(
      this.tempDir,
      `${this.jobId}_chunk_${this.chunkFiles.length}.csv`
    );

    await new Promise((resolve, reject) => {
      const ws = fs.createWriteStream(chunkPath);
      const stringifier = stringify({ header: true, columns: this.headers });

      stringifier.pipe(ws);

      for (const row of this.currentChunk) {
        stringifier.write(row);
      }

      stringifier.end();
      ws.on('finish', resolve);
      ws.on('error', reject);
    });

    this.chunkFiles.push(chunkPath);
    this.currentChunk = [];
  }

  /**
   * Finish adding rows and perform K-Way merge to destination file
   * @param {string} destinationPath
   * @returns {Promise<number>} total rows written
   */
  async finalize(destinationPath) {
    // Flush any remaining rows
    await this.flushChunk();

    let totalRowsWritten = 0;

    // Case 0: No rows added
    if (this.chunkFiles.length === 0) {
      fs.writeFileSync(destinationPath, '');
      return 0;
    }

    // Case 1: Only 1 chunk, directly copy or write it
    if (this.chunkFiles.length === 1) {
      await fs.promises.copyFile(this.chunkFiles[0], destinationPath);
      await this.cleanup();
      return this.countRowsInFile(destinationPath);
    }

    // Case 2: Multi-way K-Merge
    log.info(`Performing ${this.chunkFiles.length}-way external merge sort to ${destinationPath}`);
    totalRowsWritten = await this.kWayMerge(destinationPath);
    await this.cleanup();
    return totalRowsWritten;
  }

  /**
   * K-Way merge of sorted chunk files using buffered iterators
   */
  async kWayMerge(destinationPath) {
    const chunkReaders = [];
    const outStream = fs.createWriteStream(destinationPath);
    const stringifier = stringify({ header: true, columns: this.headers });
    stringifier.pipe(outStream);

    let rowsCount = 0;

    try {
      // Initialize reader for each chunk
      for (const file of this.chunkFiles) {
        const fileStream = fs.createReadStream(file);
        const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
        const iterator = rl[Symbol.asyncIterator]();

        // Skip header line in each chunk
        await iterator.next();

        chunkReaders.push({
          file,
          fileStream,
          rl,
          iterator,
          currentLine: null,
          currentRow: null,
          done: false
        });
      }

      // Helper to parse line into row object
      const parseLine = (line) => {
        if (!line) return null;
        const values = line.split(','); // Standard fast CSV parse
        const obj = {};
        for (let i = 0; i < this.headers.length; i++) {
          let val = values[i] !== undefined ? values[i] : '';
          // Strip quotes if wrapped
          if (val.startsWith('"') && val.endsWith('"')) {
            val = val.substring(1, val.length - 1).replace(/""/g, '"');
          }
          obj[this.headers[i]] = val;
        }
        return obj;
      };

      // Binary Min-Heap Priority Queue for O(log K) optimal extraction
      const minHeap = new MinHeap((nodeA, nodeB) => {
        return this.compare(nodeA.row, nodeB.row);
      });

      // Prime heap with first record from each chunk
      for (let i = 0; i < chunkReaders.length; i++) {
        const reader = chunkReaders[i];
        const next = await reader.iterator.next();
        if (!next.done && next.value) {
          reader.currentLine = next.value;
          reader.currentRow = parseLine(next.value);
          minHeap.push({ readerIndex: i, row: reader.currentRow });
        } else {
          reader.done = true;
        }
      }

      // Merge loop: O(log K) extraction using MinHeap
      while (minHeap.size() > 0) {
        const topNode = minHeap.pop();
        const rowToWrite = topNode.row;
        const reader = chunkReaders[topNode.readerIndex];

        // Write with backpressure handling
        if (!stringifier.write(rowToWrite)) {
          await new Promise((resolve) => outStream.once('drain', resolve));
        }
        rowsCount++;

        // Advance reader for popped chunk and reinsert next row into MinHeap
        const next = await reader.iterator.next();
        if (!next.done && next.value) {
          reader.currentLine = next.value;
          reader.currentRow = parseLine(next.value);
          minHeap.push({ readerIndex: topNode.readerIndex, row: reader.currentRow });
        } else {
          reader.done = true;
          reader.currentRow = null;
        }
      }

      await new Promise((resolve, reject) => {
        stringifier.end();
        outStream.on('finish', resolve);
        outStream.on('error', reject);
      });

      return rowsCount;
    } finally {
      // Ensure all readline interfaces and file streams are closed
      for (const r of chunkReaders) {
        try {
          r.rl.close();
          r.fileStream.destroy();
        } catch {
          // ignore
        }
      }
    }
  }

  async countRowsInFile(filePath) {
    let count = 0;
    const rl = readline.createInterface({
      input: fs.createReadStream(filePath),
      crlfDelay: Infinity
    });
    for await (const line of rl) {
      if (line.trim().length > 0) count++;
    }
    return Math.max(0, count - 1); // exclude header
  }

  /**
   * Delete temporary chunk files
   */
  async cleanup() {
    for (const file of this.chunkFiles) {
      try {
        if (fs.existsSync(file)) {
          await fs.promises.unlink(file);
        }
      } catch (err) {
        log.warn(`Failed to delete temp chunk file ${file}: ${err.message}`);
      }
    }
    this.chunkFiles = [];
  }
}

export default ExternalSorter;
