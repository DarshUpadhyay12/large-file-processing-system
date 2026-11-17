import { Sequelize } from 'sequelize';
import config from '../config/index.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('Database');

export const sequelize = new Sequelize(
  config.db.name,
  config.db.user,
  config.db.password,
  {
    host: config.db.host,
    port: config.db.port,
    dialect: config.db.dialect,
    logging: config.db.logging ? (msg) => log.debug(msg) : false,
    pool: config.db.pool,
    define: {
      timestamps: true,
      underscored: true
    }
  }
);

export const testConnection = async (retries = 5, delayMs = 2000) => {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await sequelize.authenticate();
      log.info(`PostgreSQL connected successfully to database "${config.db.name}" on ${config.db.host}:${config.db.port}`);
      return true;
    } catch (err) {
      log.warn(`Database connection attempt ${attempt}/${retries} failed: ${err.message}`);
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      } else {
        log.error(`All ${retries} attempts to connect to database failed`);
        throw err;
      }
    }
  }
  return false;
};

export default sequelize;
