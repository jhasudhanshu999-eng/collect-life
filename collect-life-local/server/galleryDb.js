import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Persistent SQLite Database for Users & My Gallery metadata.
 * Uses Node's built-in `node:sqlite` (zero external npm packages) so uploaded
 * pictures and user records survive page refreshes, logouts, and server restarts.
 */
export function createGalleryDb({ dbPath }) {
  const resolvedPath = path.resolve(dbPath);
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });

  const db = new DatabaseSync(resolvedPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      email TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'student',
      is_guest INTEGER NOT NULL DEFAULT 0,
      record_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gallery_images (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      file_name TEXT NOT NULL,
      original_name TEXT NOT NULL,
      storage_key TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      uploaded_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_gallery_user_date
      ON gallery_images (user_id, uploaded_at DESC);
  `);

  const stmtUpsertUser = db.prepare(`
    INSERT INTO users (user_id, email, role, is_guest, record_json, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      email = CASE WHEN excluded.email != '' THEN excluded.email ELSE users.email END,
      role = excluded.role,
      is_guest = excluded.is_guest,
      record_json = CASE WHEN excluded.record_json != '{}' THEN excluded.record_json ELSE users.record_json END,
      updated_at = excluded.updated_at
  `);

  const stmtGetUser = db.prepare(`
    SELECT user_id, email, role, is_guest, record_json, updated_at
    FROM users
    WHERE user_id = ?
  `);

  const stmtListByUser = db.prepare(`
    SELECT id, user_id, file_name, original_name, storage_key, mime_type, size_bytes, uploaded_at
    FROM gallery_images
    WHERE user_id = ?
    ORDER BY uploaded_at DESC, id DESC
  `);

  const stmtCountByUser = db.prepare(`
    SELECT COUNT(*) AS cnt
    FROM gallery_images
    WHERE user_id = ?
  `);

  const stmtGetById = db.prepare(`
    SELECT id, user_id, file_name, original_name, storage_key, mime_type, size_bytes, uploaded_at
    FROM gallery_images
    WHERE id = ?
  `);

  const stmtInsertImage = db.prepare(`
    INSERT INTO gallery_images (id, user_id, file_name, original_name, storage_key, mime_type, size_bytes, uploaded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const stmtDeleteOwned = db.prepare(`
    DELETE FROM gallery_images
    WHERE id = ? AND user_id = ?
  `);

  function mapRow(row) {
    if (!row) return null;
    return {
      id: row.id,
      userId: row.user_id,
      fileName: row.file_name,
      originalName: row.original_name,
      storageKey: row.storage_key,
      mimeType: row.mime_type,
      sizeBytes: Number(row.size_bytes),
      uploadedAt: row.uploaded_at,
    };
  }

  return {
    upsertUser({ userId, email = '', role = 'student', isGuest = false, record = null }) {
      const now = new Date().toISOString();
      const jsonText = record && typeof record === 'object' ? JSON.stringify(record) : '{}';
      stmtUpsertUser.run(
        String(userId),
        String(email || '').trim().toLowerCase(),
        String(role || 'student'),
        isGuest ? 1 : 0,
        jsonText,
        now
      );
    },

    getUser(userId) {
      const row = stmtGetUser.get(String(userId || ''));
      if (!row) return null;
      let parsedRecord = {};
      try {
        parsedRecord = JSON.parse(row.record_json || '{}');
      } catch {
        parsedRecord = {};
      }
      return {
        userId: row.user_id,
        email: row.email,
        role: row.role,
        isGuest: Boolean(row.is_guest),
        record: parsedRecord,
        updatedAt: row.updated_at,
      };
    },

    listUserImages(userId) {
      return stmtListByUser.all(String(userId || '')).map(mapRow);
    },

    countUserImages(userId) {
      const row = stmtCountByUser.get(String(userId || ''));
      return Number(row?.cnt || 0);
    },

    getImageById(id) {
      return mapRow(stmtGetById.get(String(id || '')));
    },

    insertImage(item) {
      stmtInsertImage.run(
        item.id,
        item.userId,
        item.fileName,
        item.originalName,
        item.storageKey,
        item.mimeType,
        Number(item.sizeBytes),
        item.uploadedAt
      );
      return this.getImageById(item.id);
    },

    deleteImageOwned({ id, userId }) {
      const existing = this.getImageById(id);
      if (!existing || existing.userId !== String(userId)) {
        return null;
      }
      stmtDeleteOwned.run(String(id), String(userId));
      return existing;
    },

    close() {
      db.close();
    },
  };
}
