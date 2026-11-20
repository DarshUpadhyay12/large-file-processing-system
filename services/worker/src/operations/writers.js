import fs from 'fs';
import path from 'path';
import { stringify } from 'csv-stringify';
import ExcelJS from 'exceljs';
import { createLogger } from '../../../../shared/utils/logger.js';

const log = createLogger('FileWriter');

/**
 * Streaming CSV Writer with backpressure handling
 */
export class CsvStreamWriter {
  constructor(filePath, headers = null) {
    this.filePath = filePath;
    this.headers = headers;
    this.outStream = fs.createWriteStream(filePath, { highWaterMark: 1024 * 1024 });
    this.stringifier = stringify({
      header: true,
      columns: headers || undefined
    });
    this.stringifier.pipe(this.outStream);
    this.rowsWritten = 0;
  }

  async writeRow(row) {
    this.rowsWritten++;
    if (!this.stringifier.write(row)) {
      await new Promise((resolve) => this.outStream.once('drain', resolve));
    }
  }

  async end() {
    return new Promise((resolve, reject) => {
      this.stringifier.end();
      this.outStream.on('finish', () => resolve(this.rowsWritten));
      this.outStream.on('error', reject);
    });
  }
}

/**
 * Streaming JSON Array Writer
 * Writes `[\n` then `{...},\n` then `\n]`
 */
export class JsonStreamWriter {
  constructor(filePath) {
    this.filePath = filePath;
    this.outStream = fs.createWriteStream(filePath, { highWaterMark: 1024 * 1024 });
    this.rowsWritten = 0;
    this.outStream.write('[\n');
  }

  async writeRow(row) {
    const prefix = this.rowsWritten === 0 ? '  ' : ',\n  ';
    const jsonStr = prefix + JSON.stringify(row);
    this.rowsWritten++;
    if (!this.outStream.write(jsonStr)) {
      await new Promise((resolve) => this.outStream.once('drain', resolve));
    }
  }

  async end() {
    return new Promise((resolve, reject) => {
      this.outStream.write('\n]\n');
      this.outStream.end();
      this.outStream.on('finish', () => resolve(this.rowsWritten));
      this.outStream.on('error', reject);
    });
  }
}

/**
 * Streaming JSON Lines (.jsonl) Writer
 * Writes `{...}\n` for every record
 */
export class JsonlStreamWriter {
  constructor(filePath) {
    this.filePath = filePath;
    this.outStream = fs.createWriteStream(filePath, { highWaterMark: 1024 * 1024 });
    this.rowsWritten = 0;
  }

  async writeRow(row) {
    this.rowsWritten++;
    const line = JSON.stringify(row) + '\n';
    if (!this.outStream.write(line)) {
      await new Promise((resolve) => this.outStream.once('drain', resolve));
    }
  }

  async end() {
    return new Promise((resolve, reject) => {
      this.outStream.end();
      this.outStream.on('finish', () => resolve(this.rowsWritten));
      this.outStream.on('error', reject);
    });
  }
}

/**
 * Streaming Excel (.xlsx) Writer using ExcelJS streaming WorkbookWriter
 */
export class ExcelStreamWriter {
  constructor(filePath, headers = []) {
    this.filePath = filePath;
    this.headers = headers;
    this.rowsWritten = 0;

    // Fast streaming without storing millions of shared strings in RAM
    this.workbookWriter = new ExcelJS.stream.xlsx.WorkbookWriter({
      filename: filePath,
      useStyles: false,
      useSharedStrings: false
    });

    this.worksheet = this.workbookWriter.addWorksheet('Data');

    if (this.headers && this.headers.length > 0) {
      this.worksheet.columns = this.headers.map((h) => ({
        header: h,
        key: h,
        width: Math.max(15, h.length + 5)
      }));
    }
  }

  async writeRow(row) {
    // Excel worksheet hard limit safeguard (1,048,576 rows)
    if (this.rowsWritten >= 1048500) {
      if (this.rowsWritten === 1048500) {
        log.warn(`Excel row limit reached (1,048,500 rows). Remaining rows omitted from XLSX output to prevent corruption.`);
      }
      return;
    }

    // If headers weren't defined initially, initialize from first row
    if ((!this.headers || this.headers.length === 0) && row) {
      this.headers = Object.keys(row);
      this.worksheet.columns = this.headers.map((h) => ({
        header: h,
        key: h,
        width: Math.max(15, h.length + 5)
      }));
    }

    this.rowsWritten++;
    const excelRow = this.worksheet.addRow(row);
    excelRow.commit();
  }

  async end() {
    this.worksheet.commit();
    await this.workbookWriter.commit();
    return this.rowsWritten;
  }
}

/**
 * Writer Factory for standard formats
 */
export const createStreamWriter = (filePath, format = 'csv', headers = null) => {
  const ext = (format || path.extname(filePath).replace('.', '')).toLowerCase();
  switch (ext) {
    case 'xlsx':
    case 'excel':
      return new ExcelStreamWriter(filePath, headers);
    case 'json':
      return new JsonStreamWriter(filePath);
    case 'jsonl':
      return new JsonlStreamWriter(filePath);
    case 'csv':
    default:
      return new CsvStreamWriter(filePath, headers);
  }
};

export default {
  CsvStreamWriter,
  JsonStreamWriter,
  JsonlStreamWriter,
  ExcelStreamWriter,
  createStreamWriter
};
