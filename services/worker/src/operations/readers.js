import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse';
import ExcelJS from 'exceljs';
import { createLogger } from '../../../../shared/utils/logger.js';

const log = createLogger('FileReader');

/**
 * Async generator for streaming CSV files row by row with high-throughput 1MB buffer
 * @param {string} filePath
 * @returns {AsyncGenerator<{ row: Object, rowNumber: number, bytesRead: number }>}
 */
export async function* createCsvRowStream(filePath) {
  const fileStream = fs.createReadStream(filePath, { highWaterMark: 1024 * 1024 });
  const parser = fileStream.pipe(
    parse({
      columns: true,
      skip_empty_lines: true,
      relax_quotes: true,
      relax_column_count: true,
      trim: false
    })
  );

  let rowNumber = 1;
  try {
    for await (const record of parser) {
      yield {
        row: record,
        rowNumber: rowNumber++,
        bytesRead: fileStream.bytesRead || 0
      };
    }
  } finally {
    fileStream.destroy();
  }
}

/**
 * Async generator for streaming Excel (.xlsx) files row by row without loading workbook into RAM
 * @param {string} filePath
 * @returns {AsyncGenerator<{ row: Object, rowNumber: number }>}
 */
export async function* createExcelRowStream(filePath) {
  const workbookReader = new ExcelJS.stream.xlsx.WorkbookReader(filePath, {
    entries: 'emit',
    worksheets: 'emit',
    sharedStrings: 'cache',
    hyperlinks: 'ignore',
    styles: 'ignore'
  });

  let headers = null;
  let rowNumber = 1;

  try {
    for await (const worksheetReader of workbookReader) {
      for await (const excelRow of worksheetReader) {
        const rawValues = excelRow.values;
        if (!rawValues || rawValues.length === 0) continue;

        // ExcelJS 1-based indexing for values: values[0] is often undefined
        const cleanValues = Array.isArray(rawValues)
          ? rawValues.slice(1).map((v) => {
              if (v === null || v === undefined) return '';
              if (typeof v === 'object' && v.text) return v.text;
              if (typeof v === 'object' && v.result !== undefined) return String(v.result);
              if (v instanceof Date) return v.toISOString().split('T')[0];
              return String(v);
            })
          : [];

        if (!headers) {
          // First row becomes headers
          headers = cleanValues.map((h, i) => (h ? String(h).trim() : `column_${i + 1}`));
          continue;
        }

        // Map subsequent rows to headers
        const row = {};
        for (let i = 0; i < headers.length; i++) {
          row[headers[i]] = cleanValues[i] !== undefined ? cleanValues[i] : '';
        }

        yield { row, rowNumber: rowNumber++, bytesRead: 0 };
      }

      // Only process the first worksheet
      break;
    }
  } finally {
    // Ensure workbook stream completes
  }
}

/**
 * High-speed streaming JSON reader supporting both JSON Arrays and JSON Lines (.json, .jsonl)
 * Uses depth-tracking parser to stream rows one-by-one with zero full-file RAM buffering.
 * @param {string} filePath
 * @returns {AsyncGenerator<{ row: Object, rowNumber: number, bytesRead: number }>}
 */
export async function* createJsonRowStream(filePath) {
  const fileStream = fs.createReadStream(filePath, { highWaterMark: 1024 * 1024 });
  let depth = 0;
  let inString = false;
  let isEscaped = false;
  let buffer = '';
  let rowNumber = 1;

  try {
    for await (const chunk of fileStream) {
      const str = typeof chunk === 'string' ? chunk : chunk.toString('utf-8');
      for (let i = 0; i < str.length; i++) {
        const char = str[i];

        if (depth > 0) {
          buffer += char;
        }

        if (inString) {
          if (isEscaped) {
            isEscaped = false;
          } else if (char === '\\') {
            isEscaped = true;
          } else if (char === '"') {
            inString = false;
          }
          continue;
        }

        if (char === '"') {
          inString = true;
          continue;
        }

        if (char === '{') {
          if (depth === 0) {
            buffer = '{';
          }
          depth++;
        } else if (char === '}') {
          depth--;
          if (depth === 0 && buffer.length > 0) {
            try {
              const obj = JSON.parse(buffer);
              if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
                yield {
                  row: obj,
                  rowNumber: rowNumber++,
                  bytesRead: fileStream.bytesRead || 0
                };
              }
            } catch {
              // Ignore malformed individual object chunk
            }
            buffer = '';
          }
        }
      }
    }
  } finally {
    fileStream.destroy();
  }
}

/**
 * Universal streaming row reader supporting CSV, Excel (.xlsx), and JSON (.json, .jsonl)
 * @param {string} filePath
 * @returns {AsyncGenerator<{ row: Object, rowNumber: number, bytesRead: number }>}
 */
export async function* createRowStream(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.xlsx') {
    yield* createExcelRowStream(filePath);
  } else if (ext === '.json' || ext === '.jsonl') {
    yield* createJsonRowStream(filePath);
  } else {
    yield* createCsvRowStream(filePath);
  }
}

/**
 * Quickly inspects headers and approximate row count of a file without buffering
 * @param {string} filePath
 * @returns {Promise<{ headers: string[], rowCountEstimate: number }>}
 */
export async function inspectFileHeaders(filePath) {
  const stream = createRowStream(filePath);
  let headers = [];
  let count = 0;

  for await (const item of stream) {
    if (count === 0 && item.row) {
      headers = Object.keys(item.row);
    }
    count++;
    if (count >= 1000) {
      // For quick preview, sample first 1000 rows
      break;
    }
  }

  return { headers, sampleCount: count };
}

/**
 * Returns the first N sample rows and detected headers for instant UI table preview
 * Stops stream immediately after maxRows to ensure 0-lag response even on 10 GB files.
 * @param {string} filePath
 * @param {number} [maxRows=50]
 * @returns {Promise<{ headers: string[], rows: Object[], totalPreviewRows: number }>}
 */
export async function inspectFilePreview(filePath, maxRows = 50) {
  const stream = createRowStream(filePath);
  let headers = [];
  const rows = [];

  for await (const item of stream) {
    if (headers.length === 0 && item.row) {
      headers = Object.keys(item.row);
    }
    if (item.row) {
      rows.push(item.row);
    }
    if (rows.length >= maxRows) {
      break;
    }
  }

  return { headers, rows, totalPreviewRows: rows.length };
}

export default {
  createCsvRowStream,
  createExcelRowStream,
  createJsonRowStream,
  createRowStream,
  inspectFileHeaders,
  inspectFilePreview
};
