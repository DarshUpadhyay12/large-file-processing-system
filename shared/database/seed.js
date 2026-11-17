import { File, ProcessingJob } from './models/index.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('Seeder');

export const seed = async () => {
  log.info('Seeding initial verification check...');
  const count = await File.count();
  log.info(`Current file records in database: ${count}`);
  return count;
};

if (process.argv[1]?.endsWith('seed.js')) {
  seed()
    .then(() => process.exit(0))
    .catch((err) => {
      log.error('Seed error:', err);
      process.exit(1);
    });
}

export default seed;
