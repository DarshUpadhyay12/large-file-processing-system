import { BaseProcessor } from './BaseProcessor.js';
import { createLogger } from '../../../../shared/utils/logger.js';

const log = createLogger('GeneralComputeProcessor');

export class GeneralComputeProcessor extends BaseProcessor {
  constructor() {
    super(
      'general_compute',
      'Generic long-running background computation, simulations, batch calculations and asynchronous workflows'
    );
  }

  async process(job, onProgress) {
    const totalSteps = job.config?.steps || 10;
    const stepDurationMs = job.config?.stepDurationMs || 300;

    log.info(`[GeneralComputeProcessor] Running compute job ${job.id} with ${totalSteps} steps`);

    for (let i = 1; i <= totalSteps; i++) {
      await new Promise((resolve) => setTimeout(resolve, stepDurationMs));
      const percent = Math.round((i / totalSteps) * 100);
      if (onProgress) {
        await onProgress({
          stage: `step_${i}_of_${totalSteps}`,
          percent,
          processed: i,
          total: totalSteps
        });
      }
    }

    return {
      totalRecords: totalSteps,
      processedRecords: totalSteps,
      successfulRecords: totalSteps,
      failedRecords: 0,
      stageMetrics: { computation: { stepsCompleted: totalSteps, status: 'completed' } },
      artifacts: []
    };
  }
}

export default GeneralComputeProcessor;
