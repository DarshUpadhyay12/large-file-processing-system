import { DataTypes, Model } from 'sequelize';
import sequelize from '../connection.js';

export class JobOperation extends Model {}

JobOperation.init(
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
    operationName: {
      type: DataTypes.STRING(100),
      allowNull: false,
      field: 'operation_name'
    },
    operationOrder: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
      field: 'operation_order'
    },
    status: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'pending' // pending, processing, completed, failed, skipped
    },
    parameters: {
      type: DataTypes.JSONB,
      allowNull: true,
      defaultValue: {}
    },
    recordsIn: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 0,
      field: 'records_in'
    },
    recordsOut: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 0,
      field: 'records_out'
    },
    durationMs: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 0,
      field: 'duration_ms'
    }
  },
  {
    sequelize,
    modelName: 'JobOperation',
    tableName: 'job_operations',
    indexes: [
      { fields: ['job_id'] },
      { fields: ['operation_name'] },
      { fields: ['status'] }
    ]
  }
);

export default JobOperation;
