import fs from 'fs';
import PDFDocument from 'pdfkit-table';
import { createLogger } from '../../../../shared/utils/logger.js';

const log = createLogger('PdfReport');

/**
 * Generates an executive PDF Processing Report
 * @param {string} outputPath - Target PDF path
 * @param {Object} summaryData - Computed summary metrics
 * @param {Object} jobInfo - Job information (jobId, fileName, etc.)
 * @returns {Promise<string>}
 */
export async function generatePdfReport(outputPath, summaryData, jobInfo = {}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        margin: 40,
        size: 'A4'
      });

      const writeStream = fs.createWriteStream(outputPath);
      doc.pipe(writeStream);

      // Colors
      const primaryColor = '#1e3a8a'; // Dark blue
      const secondaryColor = '#0284c7'; // Sky blue
      const successColor = '#16a34a';
      const dangerColor = '#dc2626';
      const neutralDark = '#1e293b';

      // Title & Header Banner
      doc.rect(40, 40, 515, 60).fill(primaryColor);
      doc.fillColor('#ffffff').fontSize(20).text('LARGE FILE PROCESSING REPORT', 55, 52);
      doc.fontSize(10).fillColor('#93c5fd').text(`Job ID: ${jobInfo.id || 'N/A'}  |  Generated: ${new Date().toLocaleString()}`, 55, 78);

      doc.moveDown(3);
      doc.fillColor(neutralDark);

      // Job Metadata Section
      doc.fontSize(13).fillColor(primaryColor).text('Job Information', 40, 115);
      doc.strokeColor('#cbd5e1').lineWidth(1).moveTo(40, 132).lineTo(555, 132).stroke();

      const metaTop = 140;
      doc.fontSize(9).fillColor(neutralDark);
      doc.text(`File Name: ${jobInfo.originalName || summaryData.fileName || 'N/A'}`, 45, metaTop);
      doc.text(`File Size: ${summaryData.fileSizeBytesFormatted || 'N/A'}`, 45, metaTop + 15);
      doc.text(`Processing Status: ${String(jobInfo.status || summaryData.status || 'COMPLETED').toUpperCase()}`, 45, metaTop + 30);

      doc.text(`Duration: ${summaryData.executionTimes?.durationFormatted || 'N/A'}`, 320, metaTop);
      doc.text(`Start Time: ${summaryData.executionTimes?.startTime || 'N/A'}`, 320, metaTop + 15);
      doc.text(`Completion Time: ${summaryData.executionTimes?.endTime || 'N/A'}`, 320, metaTop + 30);

      // KPI Metric Cards
      const cardY = 200;
      const cardW = 100;
      const cardH = 50;

      const metrics = [
        { label: 'TOTAL ROWS', val: summaryData.metrics?.totalRows || 0, color: '#3b82f6' },
        { label: 'VALID ROWS', val: summaryData.metrics?.validRows || 0, color: successColor },
        { label: 'INVALID ROWS', val: summaryData.metrics?.invalidRows || 0, color: dangerColor },
        { label: 'DUPLICATES', val: summaryData.metrics?.duplicateRows || 0, color: '#f59e0b' },
        { label: 'CLEAN ROWS', val: summaryData.metrics?.cleanRowsRemaining || 0, color: '#6366f1' }
      ];

      metrics.forEach((m, idx) => {
        const x = 40 + idx * 105;
        doc.rect(x, cardY, cardW, cardH).fillAndStroke('#f8fafc', '#e2e8f0');
        doc.rect(x, cardY, cardW, 4).fill(m.color);
        doc.fillColor('#64748b').fontSize(7.5).text(m.label, x + 5, cardY + 12, { width: cardW - 10, align: 'center' });
        doc.fillColor('#0f172a').fontSize(14).font('Helvetica-Bold').text(String(m.val.toLocaleString()), x + 5, cardY + 28, { width: cardW - 10, align: 'center' });
      });

      doc.font('Helvetica'); // Reset font

      // Column Summary Table
      doc.moveDown(8);
      const colTableTop = 270;
      doc.fontSize(13).fillColor(primaryColor).text('Column-Level Analysis', 40, colTableTop);
      doc.strokeColor('#cbd5e1').lineWidth(1).moveTo(40, colTableTop + 17).lineTo(555, colTableTop + 17).stroke();

      const tableRows = [];
      const colSummaries = summaryData.columnSummaries || {};

      for (const [colName, stats] of Object.entries(colSummaries)) {
        const numMetrics = stats.numericMetrics;
        const numDesc = numMetrics
          ? `Min: ${numMetrics.min}, Max: ${numMetrics.max}, Avg: ${numMetrics.avg}`
          : 'N/A (Categorical/Text)';

        tableRows.push([
          colName,
          stats.isNumeric ? 'Numeric' : 'Text',
          `${stats.missingValues} (${stats.missingPercentage}%)`,
          String(stats.uniqueValues),
          numDesc
        ]);
      }

      const table = {
        title: '',
        headers: ['Column Name', 'Type', 'Missing (Count / %)', 'Unique Values', 'Numeric Stats (Min / Max / Avg)'],
        rows: tableRows.length > 0 ? tableRows : [['-', '-', '-', '-', '-']]
      };

      doc.table(table, {
        y: colTableTop + 25,
        prepareHeader: () => doc.font('Helvetica-Bold').fontSize(8).fillColor(primaryColor),
        prepareRow: (row, indexColumn, indexRow, rectRow) => {
          doc.font('Helvetica').fontSize(7.5).fillColor(neutralDark);
        },
        padding: 4,
        columnsSize: [110, 55, 90, 70, 190]
      });

      // Footer
      const totalPages = doc.bufferedPageRange().count;
      for (let i = 0; i < totalPages; i++) {
        doc.switchToPage(i);
        doc.fontSize(8).fillColor('#94a3b8').text(
          `Large File Processing System  •  Page ${i + 1} of ${totalPages}`,
          40,
          doc.page.height - 30,
          { align: 'center', width: doc.page.width - 80 }
        );
      }

      doc.end();
      writeStream.on('finish', () => resolve(outputPath));
      writeStream.on('error', reject);
    } catch (err) {
      log.error('Failed to generate PDF report:', err);
      reject(err);
    }
  });
}

export default generatePdfReport;
