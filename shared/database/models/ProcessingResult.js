import { DataTypes, Model } from 'sequelize';
import sequelize from '../connection.js';

export class ProcessingResult extends Model {}

ProcessingResult.init(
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
    fileType: {
      type: DataTypes.STRING(100),
      allowNull: false,
      field: 'file_type'
    },
    fileName: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'file_name'
    },
    filePath: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'file_path'
    },
    storageProvider: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'local', field: 'storage_provider' },
    storageObjectId: { type: DataTypes.STRING(255), allowNull: true, field: 'storage_object_id' },
    fileSize: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
      field: 'file_size'
    },
    mimeType: {
      type: DataTypes.STRING,
      allowNull: false,
      defaultValue: 'application/octet-stream',
      field: 'mime_type'
    },
    downloadUrl: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'download_url'
    },
    recordCount: {
      type: DataTypes.INTEGER,
      allowNull: true,
      defaultValue: 0,
      field: 'record_count'
    }
  },
  {
    sequelize,
    modelName: 'ProcessingResult',
    tableName: 'processing_results',
    indexes: [
      { fields: ['job_id'] },
      { fields: ['file_type'] }
    ]
  }
);

export default ProcessingResult;
