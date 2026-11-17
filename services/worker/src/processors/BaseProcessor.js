/**
 * Abstract Base Processor
 * Contract for any background job processing module.
 */
export class BaseProcessor {
  constructor(jobType, description) {
    if (new.target === BaseProcessor) {
      throw new TypeError('Cannot construct BaseProcessor instances directly');
    }
    this.jobType = jobType;
    this.description = description;
  }

  /**
   * Validate job configuration before execution
   * @param {Object} config
   */
  validateConfig(config) {
    return { valid: true };
  }

  /**
   * Execute the long-running background process
   * @param {Object} job - ProcessingJob model instance or payload
   * @param {Function} onProgress - Progress reporting callback ({ stage, percent, processed, total })
   * @returns {Promise<Object>} Execution summary and generated artifacts
   */
  async process(job, onProgress) {
    throw new Error('Method process() must be implemented by subclass');
  }

  /**
   * Safe cancellation handler
   * @param {Object} job
   */
  async cancel(job) {
    return { cancelled: true };
  }
}

export default BaseProcessor;
