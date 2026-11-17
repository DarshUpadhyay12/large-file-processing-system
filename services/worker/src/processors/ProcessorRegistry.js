import { CsvExcelProcessor } from './CsvExcelProcessor.js';
import { PdfProcessor } from './PdfProcessor.js';
import { ImageProcessor } from './ImageProcessor.js';
import { VideoProcessor } from './VideoProcessor.js';
import { GeneralComputeProcessor } from './GeneralComputeProcessor.js';
import { createLogger } from '../../../../shared/utils/logger.js';

const log = createLogger('ProcessorRegistry');

export class ProcessorRegistry {
  constructor() {
    this.processors = new Map();

    // Register built-in processors
    this.register(new CsvExcelProcessor());
    this.register(new PdfProcessor());
    this.register(new ImageProcessor());
    this.register(new VideoProcessor());
    this.register(new GeneralComputeProcessor());
  }

  register(processor) {
    if (!processor || !processor.jobType) {
      throw new Error('Processor must have a valid jobType property');
    }
    this.processors.set(processor.jobType, processor);
    log.info(`Registered background job processor for jobType: "${processor.jobType}"`);
  }

  get(jobType) {
    const processor = this.processors.get(jobType);
    if (!processor) {
      // Default to csv_excel_processing if job has a file attached
      if (this.processors.has('csv_excel_processing')) {
        return this.processors.get('csv_excel_processing');
      }
      throw new Error(`No background job processor registered for jobType: "${jobType}"`);
    }
    return processor;
  }

  listRegistered() {
    return Array.from(this.processors.values()).map((p) => ({
      jobType: p.jobType,
      description: p.description
    }));
  }
}

export const defaultRegistry = new ProcessorRegistry();
export default defaultRegistry;
