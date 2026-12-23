import { DataTypes, Model } from 'sequelize';
import sequelize from '../connection.js';

export class File extends Model {}

File.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    originalName: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'original_name'
    },
    storedName: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'stored_name'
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
      field: 'file_size'
    },
    mimeType: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'mime_type'
    },
    fileExtension: {
      type: DataTypes.STRING(20),
      allowNull: false,
      field: 'file_extension'
    },
    rowCount: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'row_count'
    },
    columnHeaders: {
      type: DataTypes.JSONB,
      allowNull: true,
      defaultValue: [],
      field: 'column_headers'
    },
    status: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: 'uploaded'
    }
  },
  {
    sequelize,
    modelName: 'File',
    tableName: 'files',
    indexes: [
      { fields: ['status'] },
      { fields: ['created_at'] }
    ]
  }
);

export default File;
