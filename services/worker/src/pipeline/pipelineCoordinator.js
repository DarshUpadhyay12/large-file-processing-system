import fs from 'fs';
import path from 'path';
import config from '../../../../shared/config/index.js';
import { createLogger } from '../../../../shared/utils/logger.js';
import { createRowStream } from '../operations/readers.js';
import { CsvStreamWriter, createStreamWriter } from '../operations/writers.js';
import { DataCleaner } from '../operations/cleaner.js';
import { DataValidator } from '../operations/validator.js';
import { DataDeduplicator } from '../operations/deduplicator.js';
import { DataFilterer } from '../operations/filterer.js';
import { ExternalSorter } from '../operations/sorter.js';
import { DataSummarizer } from '../operations/summarizer.js';
import { generatePdfReport } from '../operations/pdfReport.js';
import { createZipPackage } from '../operations/zipper.js';

const log = createLogger('PipelineCoordinator');

export class PipelineCoordinator {
  constructor(job, onProgress = null) {
    this.job = job;
    this.onProgress = onProgress;
    this.jobId = job.id;
    this.fileInfo = job.file || {};
    this.inputFilePath = this.fileInfo.filePath || job.inputFilePath;
    this.config = job.config || {};
    this.outputDir = config.storage.outputDir;
    this.tempDir = config.storage.tempDir;

    // Track operation metrics
    this.stageMetrics = {
      cleaning: { enabled: false, in: 0, out: 0 },
      validation: { enabled: false, in: 0, valid: 0, invalid: 0 },
      deduplication: { enabled: false, in: 0, unique: 0, duplicates: 0 },
      filtering: { enabled: false, in: 0, matched: 0, excluded: 0 },
      sorting: { enabled: false, in: 0, sorted: 0 },
      summary: { enabled: true }
    };

    // Track errors to record
    this.errorLogs = [];
    this.maxErrorLogs = 500; // Cap recorded errors in database to avoid bloating

    // Result artifacts
    this.artifacts = [];
  }

  async run() {
    log.info(`Starting processing pipeline for Job ID: ${this.jobId}`);

    // Ensure output and temp directories exist
    if (!fs.existsSync(this.outputDir)) fs.mkdirSync(this.outputDir, { recursive: true });
    if (!fs.existsSync(this.tempDir)) fs.mkdirSync(this.tempDir, { recursive: true });

    const opsConfig = this.config.operations || {};
    const exportFormats = Array.isArray(this.config.outputFormats) && this.config.outputFormats.length > 0
      ? this.config.outputFormats
      : ['csv'];

    // 1. Initialize Operations
    const cleaner = opsConfig.cleaning?.enabled
      ? new DataCleaner(opsConfig.cleaning)
      : null;
    if (cleaner) this.stageMetrics.cleaning.enabled = true;

    const validator = opsConfig.validation?.enabled
      ? new DataValidator(opsConfig.validation)
      : null;
    if (validator) this.stageMetrics.validation.enabled = true;

    const deduplicator = opsConfig.deduplication?.enabled
      ? new DataDeduplicator(opsConfig.deduplication)
      : null;
    if (deduplicator) this.stageMetrics.deduplication.enabled = true;

    const filterer = opsConfig.filtering?.enabled
      ? new DataFilterer(opsConfig.filtering)
      : null;
    if (filterer) this.stageMetrics.filtering.enabled = true;

    const sorter = opsConfig.sorting?.enabled
      ? new ExternalSorter({
          ...opsConfig.sorting,
          tempDir: this.tempDir,
          jobId: this.jobId
        })
      : null;
    if (sorter) this.stageMetrics.sorting.enabled = true;

    const summarizer = new DataSummarizer({
      fileName: this.fileInfo.originalName || path.basename(this.inputFilePath),
      fileSize: this.fileInfo.fileSize || 0
    });

    // 2. Prepare Dedicated Intermediate Writers
    let invalidWriter = null;
    const invalidPath = path.join(this.outputDir, `${this.jobId}_invalid_records.csv`);
    if (validator) {
      invalidWriter = new CsvStreamWriter(invalidPath);
    }

    let duplicateWriter = null;
    const duplicatePath = path.join(this.outputDir, `${this.jobId}_duplicate_records.csv`);
    if (deduplicator) {
      duplicateWriter = new CsvStreamWriter(duplicatePath);
    }

    let filteredWriter = null;
    const filteredPath = path.join(this.outputDir, `${this.jobId}_filtered_data.csv`);
    if (filterer && !sorter) {
      filteredWriter = new CsvStreamWriter(filteredPath);
    }

    // Prepare Final Export Writers
    const finalWriters = [];
    for (const fmt of exportFormats) {
      const ext = fmt === 'excel' ? 'xlsx' : fmt;
      const finalPath = path.join(this.outputDir, `${this.jobId}_cleaned_data.${ext}`);
      const writer = createStreamWriter(finalPath, ext);
      finalWriters.push({ format: ext, path: finalPath, writer });
    }

    // Total file size for accurate byte-progress calculation
    const totalFileSize = this.fileInfo.fileSize || (fs.existsSync(this.inputFilePath) ? fs.statSync(this.inputFilePath).size : 0);

    // 3. Streaming Processing Loop
    let rowCount = 0;
    let processedCount = 0;
    let validCount = 0;
    let invalidCount = 0;
    let duplicateCount = 0;
    let cleanPassCount = 0;

    await this.updateProgress('reading_file', 5, 0);

    const stream = createRowStream(this.inputFilePath);

    for await (const item of stream) {
      rowCount++;
      processedCount++;
      let row = item.row;
      const rowNum = item.rowNumber;

      // STEP 1: Cleaning
      if (cleaner) {
        this.stageMetrics.cleaning.in++;
        row = cleaner.cleanRow(row);
        this.stageMetrics.cleaning.out++;
      }

      // STEP 2: Validation
      let isValid = true;
      let validationErrors = [];
      if (validator) {
        this.stageMetrics.validation.in++;
        const res = validator.validateRow(row, rowNum);
        isValid = res.isValid;
        validationErrors = res.errors;

        if (!isValid) {
          invalidCount++;
          this.stageMetrics.validation.invalid++;
          summarizer.processRow(row, false, false);

          const errorReason = validationErrors.map((e) => `[${e.column}] ${e.message}`).join('; ');
          const invalidRow = { ...row, error_reason: errorReason };
          await invalidWriter.writeRow(invalidRow);

          // Log sample of errors for database
          if (this.errorLogs.length < this.maxErrorLogs) {
            for (const err of validationErrors) {
              this.errorLogs.push({
                jobId: this.jobId,
                rowNumber: rowNum,
                columnName: err.column,
                errorCode: err.code,
                errorMessage: err.message,
                rawData: row
              });
            }
          }

          // Discard invalid record from downstream pipeline
          continue;
        } else {
          validCount++;
          this.stageMetrics.validation.valid++;
        }
      } else {
        validCount++;
      }

      // STEP 3: Duplicate Removal
      if (deduplicator) {
        this.stageMetrics.deduplication.in++;
        const isDup = deduplicator.isDuplicate(row);

        if (isDup) {
          duplicateCount++;
          this.stageMetrics.deduplication.duplicates++;
          summarizer.processRow(row, true, true);
          await duplicateWriter.writeRow(row);
          // Discard duplicate record from downstream pipeline
          continue;
        } else {
          this.stageMetrics.deduplication.unique++;
        }
      }

      // Record valid, non-duplicate row in summarizer
      summarizer.processRow(row, true, false);

      // STEP 4: Filtering
      if (filterer) {
        this.stageMetrics.filtering.in++;
        const matches = filterer.matches(row);

        if (!matches) {
          this.stageMetrics.filtering.excluded++;
          summarizer.recordFilteredRow();
          // Excluded by filter
          continue;
        } else {
          this.stageMetrics.filtering.matched++;
          if (filteredWriter) {
            await filteredWriter.writeRow(row);
          }
        }
      }

      cleanPassCount++;

      // STEP 5: Sorting or direct writing
      if (sorter) {
        this.stageMetrics.sorting.in++;
        await sorter.addRow(row);
      } else {
        for (const fw of finalWriters) {
          await fw.writer.writeRow(row);
        }
      }

      // Periodic progress update every 2000 rows with real byte-level progress
      if (processedCount % 2000 === 0) {
        let percent = 5;
        if (totalFileSize > 0 && item.bytesRead > 0) {
          const ratio = Math.min(1.0, item.bytesRead / totalFileSize);
          percent = Math.min(85, Math.max(5, Math.round(5 + ratio * 80)));
        } else if (this.fileInfo.rowCount > 0) {
          const ratio = Math.min(1.0, processedCount / this.fileInfo.rowCount);
          percent = Math.min(85, Math.max(5, Math.round(5 + ratio * 80)));
        } else {
          percent = Math.min(80, 5 + Math.floor(Math.log10(processedCount + 1) * 15));
        }
        await this.updateProgress('processing_records', percent, processedCount);
      }
    }

    // 4. Close Intermediate Writers
    if (invalidWriter) {
      await invalidWriter.end();
      if (invalidCount > 0) {
        const stat = fs.statSync(invalidPath);
        this.artifacts.push({
          fileType: 'invalid_records',
          fileName: 'invalid_records.csv',
          filePath: invalidPath,
          fileSize: stat.size,
          mimeType: 'text/csv',
          recordCount: invalidCount
        });
      }
    }

    if (duplicateWriter) {
      await duplicateWriter.end();
      if (duplicateCount > 0) {
        const stat = fs.statSync(duplicatePath);
        this.artifacts.push({
          fileType: 'duplicate_records',
          fileName: 'duplicate_records.csv',
          filePath: duplicatePath,
          fileSize: stat.size,
          mimeType: 'text/csv',
          recordCount: duplicateCount
        });
      }
    }

    if (filteredWriter) {
      await filteredWriter.end();
      const stat = fs.statSync(filteredPath);
      this.artifacts.push({
        fileType: 'filtered_data',
        fileName: 'filtered_data.csv',
        filePath: filteredPath,
        fileSize: stat.size,
        mimeType: 'text/csv',
        recordCount: this.stageMetrics.filtering.matched
      });
    }

    // 5. Finalize Sorting if enabled
    if (sorter) {
      await this.updateProgress('external_sorting', 85, processedCount);
      const sortedCsvPath = path.join(this.outputDir, `${this.jobId}_sorted_data.csv`);
      const totalSorted = await sorter.finalize(sortedCsvPath);
      this.stageMetrics.sorting.sorted = totalSorted;

      const stat = fs.statSync(sortedCsvPath);
      this.artifacts.push({
        fileType: 'sorted_data',
        fileName: 'sorted_data.csv',
        filePath: sortedCsvPath,
        fileSize: stat.size,
        mimeType: 'text/csv',
        recordCount: totalSorted
      });

      // Stream sorted CSV into the final requested writers (XLSX, JSON, JSONL, CSV)
      await this.updateProgress('exporting_final_formats', 90, processedCount);
      const sortedStream = createRowStream(sortedCsvPath);
      for await (const sItem of sortedStream) {
        for (const fw of finalWriters) {
          await fw.writer.writeRow(sItem.row);
        }
      }
    }

    // 6. Close Final Export Writers
    for (const fw of finalWriters) {
      await fw.writer.end();
      const stat = fs.statSync(fw.path);
      this.artifacts.push({
        fileType: 'cleaned_data',
        fileName: path.basename(fw.path),
        filePath: fw.path,
        fileSize: stat.size,
        mimeType: this.getMimeTypeForExt(fw.format),
        recordCount: cleanPassCount
      });
    }

    // 7. Generate Summary JSON & PDF Report
    await this.updateProgress('generating_reports', 94, processedCount);
    const summaryData = summarizer.finalize('completed');
    const summaryJsonPath = path.join(this.outputDir, `${this.jobId}_summary.json`);
    fs.writeFileSync(summaryJsonPath, JSON.stringify(summaryData, null, 2), 'utf-8');
    const summaryStat = fs.statSync(summaryJsonPath);
    this.artifacts.push({
      fileType: 'summary_json',
      fileName: 'summary.json',
      filePath: summaryJsonPath,
      fileSize: summaryStat.size,
      mimeType: 'application/json',
      recordCount: 1
    });

    // PDF Report
    const pdfReportPath = path.join(this.outputDir, `${this.jobId}_processing_report.pdf`);
    await generatePdfReport(pdfReportPath, summaryData, {
      id: this.jobId,
      originalName: this.fileInfo.originalName,
      status: 'completed'
    });
    const pdfStat = fs.statSync(pdfReportPath);
    this.artifacts.push({
      fileType: 'report_pdf',
      fileName: 'processing_report.pdf',
      filePath: pdfReportPath,
      fileSize: pdfStat.size,
      mimeType: 'application/pdf',
      recordCount: 1
    });

    // 8. Generate ZIP Package if requested
    if (exportFormats.includes('zip') || this.config.generateZip === true) {
      await this.updateProgress('creating_zip_archive', 97, processedCount);
      const zipPackagePath = path.join(this.outputDir, `${this.jobId}_results_package.zip`);
      const filesToZip = this.artifacts.map((a) => ({
        filePath: a.filePath,
        name: a.fileName
      }));

      await createZipPackage(zipPackagePath, filesToZip);
      const zipStat = fs.statSync(zipPackagePath);
      this.artifacts.push({
        fileType: 'bundle_zip',
        fileName: 'results_package.zip',
        filePath: zipPackagePath,
        fileSize: zipStat.size,
        mimeType: 'application/zip',
        recordCount: this.artifacts.length
      });
    }

    await this.updateProgress('completed', 100, processedCount);

    log.info(`Pipeline completed successfully for Job ID: ${this.jobId}. Total rows: ${rowCount}, Artifacts: ${this.artifacts.length}`);

    return {
      totalRecords: rowCount,
      processedRecords: processedCount,
      successfulRecords: cleanPassCount,
      failedRecords: invalidCount,
      duplicateRecords: duplicateCount,
      stageMetrics: this.stageMetrics,
      summaryData,
      artifacts: this.artifacts,
      errors: this.errorLogs
    };
  }

  async updateProgress(stage, percent, processed) {
    if (typeof this.onProgress === 'function') {
      try {
        await this.onProgress({
          stage,
          percent,
          processed,
          total: this.fileInfo.rowCount || processed
        });
      } catch (err) {
        log.warn(`Progress update callback error: ${err.message}`);
      }
    }
  }

  getMimeTypeForExt(ext) {
    switch (ext.toLowerCase()) {
      case 'xlsx':
        return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      case 'json':
        return 'application/json';
      case 'jsonl':
        return 'application/x-jsonlines';
      case 'pdf':
        return 'application/pdf';
      case 'zip':
        return 'application/zip';
      case 'csv':
      default:
        return 'text/csv';
    }
  }
}

export default PipelineCoordinator;
