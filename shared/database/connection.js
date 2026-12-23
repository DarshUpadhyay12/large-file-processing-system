import { Sequelize } from 'sequelize';
import config from '../config/index.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('Database');

const options = {
  dialect: 'postgres',
  logging: config.db.logging ? (msg) => log.debug(msg) : false,
  pool: config.db.pool,
  define: { timestamps: true, underscored: true },
  ...(config.db.url ? { dialectOptions: { ssl: { require: true, rejectUnauthorized: false } } } : {})
};

export const sequelize = config.db.url
  ? new Sequelize(config.db.url, options)
  : new Sequelize(config.db.name, config.db.user, config.db.password, {
      ...options,
      host: config.db.host,
      port: config.db.port
    });

export const testConnection = async (retries = 5, delayMs = 2000) => {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await sequelize.authenticate();
      log.info('PostgreSQL connected successfully.');
      return true;
    } catch (err) {
      log.warn(`Database connection attempt ${attempt}/${retries} failed: ${err.message}`);
      if (attempt < retries) await new Promise((resolve) => setTimeout(resolve, delayMs));
      else throw err;
    }
  }
  return false;
};

export default sequelize;
