import { BaseProcessor } from './BaseProcessor.js';
import { PipelineCoordinator } from '../pipeline/pipelineCoordinator.js';
import { createLogger } from '../../../../shared/utils/logger.js';

const log = createLogger('CsvExcelProcessor');

export class CsvExcelProcessor extends BaseProcessor {
  constructor() {
    super(
      'csv_excel_processing',
      'Module 1: Full-featured large CSV & Excel streaming pipeline with all six core operations'
    );
  }

  validateConfig(config) {
    if (!config) return { valid: false, error: 'Config object required' };
    return { valid: true };
  }

  async process(job, onProgress) {
    log.info(`[CsvExcelProcessor] Starting job: ${job.id}`);
    const coordinator = new PipelineCoordinator(job, onProgress);
    return await coordinator.run();
  }
}

export default CsvExcelProcessor;
