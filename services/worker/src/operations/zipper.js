import fs from 'fs';
import archiver from 'archiver';
import { createLogger } from '../../../../shared/utils/logger.js';

const log = createLogger('Zipper');

/**
 * Packages multiple generated files into a ZIP archive
 * @param {string} destinationZipPath
 * @param {Array<{ filePath: string, name: string }>} filesToInclude
 * @returns {Promise<{ zipPath: string, totalBytes: number }>}
 */
export async function createZipPackage(destinationZipPath, filesToInclude) {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(destinationZipPath);
    // Use level 1 (fastest compression) to prevent blocking CPU on large multi-hundred-megabyte archives
    const archive = archiver('zip', {
      zlib: { level: 1 }
    });

    output.on('close', () => {
      const bytes = archive.pointer();
      log.info(`ZIP package created: ${destinationZipPath} (${bytes} bytes)`);
      resolve({ zipPath: destinationZipPath, totalBytes: bytes });
    });

    archive.on('warning', (err) => {
      if (err.code === 'ENOENT') {
        log.warn('Archiver warning:', err);
      } else {
        reject(err);
      }
    });

    archive.on('error', (err) => {
      log.error('Archiver error:', err);
      reject(err);
    });

    archive.pipe(output);

    for (const item of filesToInclude) {
      if (fs.existsSync(item.filePath)) {
        archive.file(item.filePath, { name: item.name });
      } else {
        log.warn(`File not found for zip packaging: ${item.filePath}`);
      }
    }

    archive.finalize();
  });
}

export default createZipPackage;
