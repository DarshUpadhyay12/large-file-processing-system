import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse';
import ExcelJS from 'exceljs';
import { createLogger } from '../../../../shared/utils/logger.js';

const log = createLogger('FileReader');

/**
 * Async generator for streaming CSV files row by row
 * @param {string} filePath
 * @returns {AsyncGenerator<{ row: Object, rowNumber: number }>}
 */
export async function* createCsvRowStream(filePath) {
  const fileStream = fs.createReadStream(filePath);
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
  for await (const record of parser) {
    yield { row: record, rowNumber: rowNumber++ };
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

      yield { row, rowNumber: rowNumber++ };
    }

    // Only process the first worksheet
    break;
  }
}

/**
 * Universal streaming row reader supporting both .csv and .xlsx
 * @param {string} filePath
 * @returns {AsyncGenerator<{ row: Object, rowNumber: number }>}
 */
export async function* createRowStream(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.xlsx') {
    yield* createExcelRowStream(filePath);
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

export default {
  createCsvRowStream,
  createExcelRowStream,
  createRowStream,
  inspectFileHeaders
};
