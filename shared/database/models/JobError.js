import { DataTypes, Model } from 'sequelize';
import sequelize from '../connection.js';

export class JobError extends Model {}

JobError.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    jobId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'job_id',
      references: {
        model: 'processing_jobs',
        key: 'id'
      },
      onDelete: 'CASCADE'
    },
    rowNumber: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'row_number'
    },
    columnName: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'column_name'
    },
    errorCode: {
      type: DataTypes.STRING(50),
      allowNull: true,
      field: 'error_code'
    },
    errorMessage: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'error_message'
    },
    rawData: {
      type: DataTypes.JSONB,
      allowNull: true,
      field: 'raw_data'
    }
  },
  {
    sequelize,
    modelName: 'JobError',
    tableName: 'job_errors',
    updatedAt: false,
    indexes: [
      { fields: ['job_id'] },
      { fields: ['row_number'] }
    ]
  }
);

export default JobError;
