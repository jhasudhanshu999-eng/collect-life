import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Isolated Binary Storage Module for "My Gallery".
 *
 * Currently stores uploaded picture files on local disk inside `uploadsDir`.
 * To migrate to AWS S3 later, replace only the three exported adapter methods
 * (`saveFile`, `readFile`, `deleteFile`) with `@aws-sdk/client-s3`
 * (`PutObjectCommand`, `GetObjectCommand`, `DeleteObjectCommand`) without
 * changing any database, HTTP route, or React component code.
 */
export function createLocalGalleryStorage({ uploadsDir }) {
  const rootDir = path.resolve(uploadsDir);
  fs.mkdirSync(rootDir, { recursive: true });

  function resolveSafePath(storageKey) {
    const cleanKey = String(storageKey || '').replace(/^\/+/, '');
    if (!cleanKey || cleanKey.includes('\0')) {
      throw new Error('Invalid storage key');
    }
    const targetPath = path.resolve(rootDir, cleanKey);
    const relative = path.relative(rootDir, targetPath);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new Error('Path traversal rejected');
    }
    return targetPath;
  }

  function sanitizeUserSegment(userId) {
    return String(userId || 'user').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'user';
  }

  return {
    /**
     * Generates a unique file name and persists the image bytes on disk.
     */
    async saveFile({ userId, buffer, ext }) {
      const cleanExt = String(ext || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const userFolder = sanitizeUserSegment(userId);
      const uniqueFileName = `${Date.now()}-${crypto.randomUUID()}.${cleanExt}`;
      const storageKey = `${userFolder}/${uniqueFileName}`;
      const fullPath = resolveSafePath(storageKey);

      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      await fs.promises.writeFile(fullPath, buffer);

      return {
        storageKey,
        fileName: uniqueFileName,
      };
    },

    /**
     * Reads an uploaded image file by storageKey.
     */
    async readFile({ storageKey }) {
      const fullPath = resolveSafePath(storageKey);
      try {
        const buffer = await fs.promises.readFile(fullPath);
        return { buffer, exists: true };
      } catch (err) {
        if (err?.code === 'ENOENT') {
          return { buffer: null, exists: false };
        }
        throw err;
      }
    },

    /**
     * Deletes an uploaded image file by storageKey.
     */
    async deleteFile({ storageKey }) {
      const fullPath = resolveSafePath(storageKey);
      try {
        await fs.promises.unlink(fullPath);
        return true;
      } catch (err) {
        if (err?.code === 'ENOENT') {
          return false;
        }
        throw err;
      }
    },
  };
}
