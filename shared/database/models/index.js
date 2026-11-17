import sequelize from '../connection.js';
import File from './File.js';
import ProcessingJob from './ProcessingJob.js';
import JobOperation from './JobOperation.js';
import ProcessingResult from './ProcessingResult.js';
import JobError from './JobError.js';

// Define Associations
File.hasMany(ProcessingJob, { foreignKey: 'fileId', as: 'jobs', onDelete: 'CASCADE' });
ProcessingJob.belongsTo(File, { foreignKey: 'fileId', as: 'file' });

ProcessingJob.hasMany(JobOperation, { foreignKey: 'jobId', as: 'operations', onDelete: 'CASCADE' });
JobOperation.belongsTo(ProcessingJob, { foreignKey: 'jobId', as: 'job' });

ProcessingJob.hasMany(ProcessingResult, { foreignKey: 'jobId', as: 'results', onDelete: 'CASCADE' });
ProcessingResult.belongsTo(ProcessingJob, { foreignKey: 'jobId', as: 'job' });

ProcessingJob.hasMany(JobError, { foreignKey: 'jobId', as: 'errors', onDelete: 'CASCADE' });
JobError.belongsTo(ProcessingJob, { foreignKey: 'jobId', as: 'job' });

export {
  sequelize,
  File,
  ProcessingJob,
  JobOperation,
  ProcessingResult,
  JobError
};

export default {
  sequelize,
  File,
  ProcessingJob,
  JobOperation,
  ProcessingResult,
  JobError
};
