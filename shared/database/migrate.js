import { sequelize } from './models/index.js';
import { createLogger } from '../utils/logger.js';
import { ensureDirectories } from '../storage/paths.js';

const log = createLogger('Migration');

export const migrate = async (alter = true) => {
  try {
    log.info('Starting database migration...');
    ensureDirectories();
    await sequelize.authenticate();
    log.info('Connected to PostgreSQL successfully.');

    // sync tables (creates tables if they do not exist or alters schema)
    await sequelize.sync({ alter });
    log.info('Database schema synchronized successfully!');
    return true;
  } catch (error) {
    log.error('Migration failed:', error);
    throw error;
  }
};

// If run directly from CLI
if (process.argv[1]?.endsWith('migrate.js')) {
  migrate()
    .then(() => {
      log.info('Migration complete. Exiting.');
      process.exit(0);
    })
    .catch((err) => {
      log.error('Migration failed with error:', err);
      process.exit(1);
    });
}

export default migrate;
