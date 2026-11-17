import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import config from '../config/index.js';

export const ensureDirectories = () => {
  const dirs = [config.storage.uploadDir, config.storage.outputDir, config.storage.tempDir];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
};

/**
 * Sanitizes a filename to prevent path traversal or unsafe characters.
 */
export const sanitizeFileName = (fileName) => {
  if (!fileName) return 'unnamed_file';
  // Strip null bytes and directory separators
  const base = path.basename(fileName).replace(/[\0\r\n]/g, '');
  // Replace potentially hazardous characters with an underscore
  return base.replace(/[^a-zA-Z0-9._-]/g, '_');
};

/**
 * Generates a collision-free stored file name keeping the safe extension.
 */
export const generateStoredFileName = (originalName) => {
  const ext = path.extname(originalName).toLowerCase();
  const safeId = uuidv4();
  return `${safeId}${ext}`;
};

/**
 * Resolves a safe file path inside a target base directory.
 * Throws an error if the path attempts path traversal.
 */
export const resolveSafePath = (baseDir, relativeOrFileName) => {
  const resolved = path.resolve(baseDir, relativeOrFileName);
  const normalizedBase = path.resolve(baseDir);
  if (!resolved.startsWith(normalizedBase)) {
    throw new Error('Access denied: Path traversal detected');
  }
  return resolved;
};
