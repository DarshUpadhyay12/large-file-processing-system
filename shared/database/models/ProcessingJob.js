import { DataTypes, Model } from 'sequelize';
import sequelize from '../connection.js';

export class ProcessingJob extends Model {}

ProcessingJob.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    customJobId: {
      type: DataTypes.STRING(50),
      allowNull: true,
      field: 'custom_job_id',
      unique: true
    },
    jobType: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'csv_excel_processing',
      field: 'job_type'
    },
    fileId: {
      type: DataTypes.UUID,
      allowNull: true, // Nullable to allow general background compute or batch jobs
      field: 'file_id',
      references: {
        model: 'files',
        key: 'id'
      },
      onDelete: 'CASCADE'
    },
    status: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'PENDING' // PENDING, PROCESSING, COMPLETED, FAILED, CANCELLED
    },
    priority: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0
    },
    progress: {
      type: DataTypes.FLOAT,
      allowNull: false,
      defaultValue: 0.0
    },
    currentStage: {
      type: DataTypes.STRING(100),
      allowNull: true,
      defaultValue: 'PENDING',
      field: 'current_stage'
    },
    totalRecords: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 0,
      field: 'total_records'
    },
    processedRecords: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 0,
      field: 'processed_records'
    },
    successfulRecords: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 0,
      field: 'successful_records'
    },
    failedRecords: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 0,
      field: 'failed_records'
    },
    duplicateRecords: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 0,
      field: 'duplicate_records'
    },
    config: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {}
    },
    errorMessage: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'error_message'
    },
    workerId: {
      type: DataTypes.STRING(100),
      allowNull: true,
      field: 'worker_id'
    },
    startedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'started_at'
    },
    completedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'completed_at'
    },
    durationMs: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'duration_ms'
    }
  },
  {
    sequelize,
    modelName: 'ProcessingJob',
    tableName: 'processing_jobs',
    indexes: [
      { fields: ['custom_job_id'] },
      { fields: ['job_type'] },
      { fields: ['file_id'] },
      { fields: ['status'] },
      { fields: ['worker_id'] },
      { fields: ['created_at'] }
    ]
  }
);

export default ProcessingJob;
