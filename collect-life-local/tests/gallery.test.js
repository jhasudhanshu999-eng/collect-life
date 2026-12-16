import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

import {
  GUEST_MAX_GALLERY_ITEMS,
  MAX_GALLERY_FILE_BYTES,
  REGISTERED_MAX_GALLERY_ITEMS,
  detectImageFormatFromBytes,
  getUploadLimitForUser,
  isGuestUser,
  validateGalleryBinary,
  validateGalleryFileMeta,
} from '../src/utils/galleryValidation.js';
import { createLocalGalleryStorage } from '../server/galleryStorage.js';
import { createGalleryDb } from '../server/galleryDb.js';
import { createGalleryHttpHandler } from '../server/galleryHttp.js';

function makePngBytes(extra = [1, 2, 3, 4]) {
  return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, ...extra]);
}

function makeJpgBytes(extra = [1, 2, 3, 4]) {
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, ...extra]);
}

function makeWebpBytes(extra = [1, 2, 3, 4]) {
  return new Uint8Array([
    0x52, 0x49, 0x46, 0x46, // RIFF
    0x24, 0x00, 0x00, 0x00,
    0x57, 0x45, 0x42, 0x50, // WEBP
    0x56, 0x50, 0x38, 0x20,
    ...extra,
  ]);
}

/**
 * Opens an in-process instance of the SQLite DB, local disk storage, and HTTP handler
 * without binding TCP sockets, so tests run cleanly inside sandboxed environments too.
 */
function openGalleryBackend(tmpDir) {
  const db = createGalleryDb({ dbPath: path.join(tmpDir, 'collect_life.db') });
  const storage = createLocalGalleryStorage({ uploadsDir: path.join(tmpDir, 'uploads') });
  const handler = createGalleryHttpHandler({
    db,
    storage,
    secretPath: path.join(tmpDir, 'gallery-secret.txt'),
  });

  async function request(method, url, { headers = {}, body = null } = {}) {
    const normalizedHeaders = {};
    for (const [k, v] of Object.entries(headers)) {
      normalizedHeaders[k.toLowerCase()] = v;
    }

    let bodyBuf = Buffer.alloc(0);
    if (body instanceof FormData) {
      const synthetic = new Request(`http://localhost${url}`, { method, body });
      normalizedHeaders['content-type'] = synthetic.headers.get('content-type');
      bodyBuf = Buffer.from(await synthetic.arrayBuffer());
    } else if (body instanceof Uint8Array || Buffer.isBuffer(body)) {
      bodyBuf = Buffer.from(body);
    } else if (typeof body === 'string') {
      bodyBuf = Buffer.from(body, 'utf8');
    } else if (body && typeof body === 'object') {
      bodyBuf = Buffer.from(JSON.stringify(body), 'utf8');
      if (!normalizedHeaders['content-type']) {
        normalizedHeaders['content-type'] = 'application/json';
      }
    }

    const req = Readable.from(bodyBuf.length > 0 ? [bodyBuf] : []);
    req.method = method;
    req.url = url;
    req.headers = normalizedHeaders;

    return new Promise((resolve, reject) => {
      const resHeaders = {};
      const chunks = [];
      let settled = false;

      const res = {
        statusCode: 200,
        setHeader(name, value) {
          resHeaders[String(name).toLowerCase()] = value;
        },
        getHeader(name) {
          return resHeaders[String(name).toLowerCase()];
        },
        end(chunk = '') {
          if (settled) return;
          settled = true;
          if (chunk !== undefined && chunk !== null && chunk.length !== 0) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8'));
          }
          const rawBuffer = Buffer.concat(chunks);
          resolve({
            status: res.statusCode,
            headers: resHeaders,
            body: rawBuffer,
            json() {
              return JSON.parse(rawBuffer.toString('utf8'));
            },
          });
        },
      };

      Promise.resolve(
        handler(req, res, () => {
          res.statusCode = 404;
          res.end(JSON.stringify({ error: 'Not found' }));
        })
      ).catch(reject);
    });
  }

  return {
    request,
    close() {
      db.close();
    },
  };
}

test('galleryValidation enforces JPG/PNG/WEBP magic bytes, 5 MB cap, and guest limits', () => {
  assert.equal(detectImageFormatFromBytes(makePngBytes())?.ext, 'png');
  assert.equal(detectImageFormatFromBytes(makeJpgBytes())?.ext, 'jpg');
  assert.equal(detectImageFormatFromBytes(makeWebpBytes())?.ext, 'webp');

  const spoofed = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  const spoofCheck = validateGalleryBinary({
    name: 'avatar.jpg',
    type: 'image/jpeg',
    bytes: spoofed,
  });
  assert.equal(spoofCheck.ok, false);
  assert.match(spoofCheck.error, /genuine JPG, PNG, and WEBP/i);

  const gifMeta = validateGalleryFileMeta({ name: 'anim.gif', type: 'image/gif', size: 1024 });
  assert.equal(gifMeta.ok, false);

  const tooBigMeta = validateGalleryFileMeta({
    name: 'huge.png',
    type: 'image/png',
    size: MAX_GALLERY_FILE_BYTES + 1,
  });
  assert.equal(tooBigMeta.ok, false);
  assert.match(tooBigMeta.error, /5 MB/i);

  assert.equal(isGuestUser({ userId: 'local-demo-student', mode: 'local-demo' }), true);
  assert.equal(isGuestUser({ userId: 'user-registered-1', mode: 'local-account' }), false);
  assert.equal(getUploadLimitForUser(true), GUEST_MAX_GALLERY_ITEMS);
  assert.equal(getUploadLimitForUser(false), REGISTERED_MAX_GALLERY_ITEMS);
  assert.ok(GUEST_MAX_GALLERY_ITEMS < REGISTERED_MAX_GALLERY_ITEMS);
});

test('galleryStorage creates unique file names, isolates by user, and blocks path traversal', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'collect-life-storage-'));
  try {
    const storage = createLocalGalleryStorage({ uploadsDir: tmpDir });
    const bytesA = Buffer.from(makePngBytes([7, 8, 9]));

    const first = await storage.saveFile({ userId: 'user-1', buffer: bytesA, ext: 'png' });
    const second = await storage.saveFile({ userId: 'user-1', buffer: bytesA, ext: 'png' });

    assert.notEqual(first.fileName, second.fileName);
    assert.ok(first.storageKey.startsWith('user-1/'));

    const loaded = await storage.readFile({ storageKey: first.storageKey });
    assert.equal(loaded.exists, true);
    assert.deepEqual(loaded.buffer, bytesA);

    await assert.rejects(() => storage.readFile({ storageKey: '../outside.png' }), /Path traversal|Invalid/);
    await assert.rejects(() => storage.deleteFile({ storageKey: '../../etc/passwd' }), /Path traversal|Invalid/);

    const deleted = await storage.deleteFile({ storageKey: first.storageKey });
    assert.equal(deleted, true);
    const afterDelete = await storage.readFile({ storageKey: first.storageKey });
    assert.equal(afterDelete.exists, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Gallery HTTP + SQLite API persists across restart, enforces ownership, and applies guest quota', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'collect-life-http-'));
  let srv = openGalleryBackend(tmpDir);

  try {
    // 1. Unauthenticated requests rejected
    const unauthList = await srv.request('GET', '/api/gallery');
    assert.equal(unauthList.status, 401);

    // 2. Registered User A signs in
    const authARes = await srv.request('POST', '/api/auth/session', {
      body: {
        userId: 'student-a-101',
        email: 'a@iitb.ac.in',
        role: 'student',
        mode: 'local-account',
      },
    });
    assert.equal(authARes.status, 200);
    const cookieA = String(authARes.headers['set-cookie']).split(';')[0];
    const authABody = authARes.json();
    assert.equal(authABody.isGuest, false);
    assert.equal(authABody.maxUploads, REGISTERED_MAX_GALLERY_ITEMS);

    // 3. User A uploads PNG (binary upload) & WEBP (multipart upload)
    const pngBytes = makePngBytes([11, 22, 33, 44]);
    const uploadPngRes = await srv.request('POST', '/api/gallery/upload', {
      headers: {
        Cookie: cookieA,
        'Content-Type': 'application/octet-stream',
        'X-File-Name': encodeURIComponent('degree-cert.png'),
        'X-File-Mime': 'image/png',
      },
      body: pngBytes,
    });
    assert.equal(uploadPngRes.status, 201);
    const uploadedPng = uploadPngRes.json();
    assert.equal(uploadedPng.item.originalName, 'degree-cert.png');
    assert.notEqual(uploadedPng.item.fileName, 'degree-cert.png');

    const webpBytes = makeWebpBytes([55, 66, 77]);
    const form = new FormData();
    form.append('file', new Blob([webpBytes], { type: 'image/webp' }), 'campus-photo.webp');
    const uploadWebpRes = await srv.request('POST', '/api/gallery/upload', {
      headers: { Authorization: `Bearer ${authABody.token}` },
      body: form,
    });
    assert.equal(uploadWebpRes.status, 201);
    const uploadedWebp = uploadWebpRes.json();
    assert.equal(uploadedWebp.item.mimeType, 'image/webp');

    // Spoofed file rejected on server
    const spoofRes = await srv.request('POST', '/api/gallery/upload', {
      headers: {
        Cookie: cookieA,
        'Content-Type': 'application/octet-stream',
        'X-File-Name': 'fake.jpg',
        'X-File-Mime': 'image/jpeg',
      },
      body: Buffer.from('not really a jpeg'),
    });
    assert.equal(spoofRes.status, 400);

    // 4. Simulate server restart (close DB & reopen fresh DB + storage + handler on same directory)
    srv.close();
    srv = openGalleryBackend(tmpDir);

    // Cookie & SQLite DB rows & uploaded files survive restart
    const afterRestartList = await srv.request('GET', '/api/gallery', {
      headers: { Cookie: cookieA },
    });
    assert.equal(afterRestartList.status, 200);
    const listData = afterRestartList.json();
    assert.equal(listData.items.length, 2);

    const fetchedPng = await srv.request('GET', uploadedPng.item.url, {
      headers: { Cookie: cookieA },
    });
    assert.equal(fetchedPng.status, 200);
    assert.deepEqual(new Uint8Array(fetchedPng.body), pngBytes);

    // 5. Cross-user ownership enforcement (User B cannot view list, fetch, or delete User A's picture)
    const authBRes = await srv.request('POST', '/api/auth/session', {
      body: {
        userId: 'student-b-202',
        email: 'b@iitb.ac.in',
        role: 'student',
        mode: 'local-account',
      },
    });
    const authBBody = authBRes.json();

    const listB = await srv.request('GET', '/api/gallery', {
      headers: { Authorization: `Bearer ${authBBody.token}` },
    });
    assert.equal(listB.json().items.length, 0);

    const hijackFetch = await srv.request('GET', uploadedPng.item.url, {
      headers: { Authorization: `Bearer ${authBBody.token}` },
    });
    assert.equal(hijackFetch.status, 403);

    const hijackDelete = await srv.request('DELETE', `/api/gallery/${uploadedPng.item.id}`, {
      headers: { Authorization: `Bearer ${authBBody.token}` },
    });
    assert.equal(hijackDelete.status, 403);

    // 6. Guest account upload limit enforcement (smaller limit = 3)
    const guestRes = await srv.request('POST', '/api/auth/session', {
      body: {
        userId: 'local-demo-student',
        email: 'demo.student@collectlife.local',
        role: 'student',
        mode: 'local-demo',
      },
    });
    const guestBody = guestRes.json();
    assert.equal(guestBody.isGuest, true);
    assert.equal(guestBody.maxUploads, GUEST_MAX_GALLERY_ITEMS);

    for (let i = 0; i < GUEST_MAX_GALLERY_ITEMS; i += 1) {
      const okGuestUpload = await srv.request('POST', '/api/gallery/upload', {
        headers: {
          Authorization: `Bearer ${guestBody.token}`,
          'Content-Type': 'application/octet-stream',
          'X-File-Name': `guest-${i}.jpg`,
          'X-File-Mime': 'image/jpeg',
        },
        body: makeJpgBytes([i + 1, 9]),
      });
      assert.equal(okGuestUpload.status, 201);
    }

    const blockedGuestUpload = await srv.request('POST', '/api/gallery/upload', {
      headers: {
        Authorization: `Bearer ${guestBody.token}`,
        'Content-Type': 'application/octet-stream',
        'X-File-Name': 'guest-over-limit.jpg',
        'X-File-Mime': 'image/jpeg',
      },
      body: makeJpgBytes([99]),
    });
    assert.equal(blockedGuestUpload.status, 403);
    assert.match(blockedGuestUpload.json().error, /Guest accounts can save up to 3 pictures/i);

    // 7. Owner delete removes DB row + binary file
    const deleteARes = await srv.request('DELETE', `/api/gallery/${uploadedPng.item.id}`, {
      headers: { Cookie: cookieA },
    });
    assert.equal(deleteARes.status, 200);
    const fetchDeletedRes = await srv.request('GET', uploadedPng.item.url, {
      headers: { Cookie: cookieA },
    });
    assert.equal(fetchDeletedRes.status, 404);
  } finally {
    srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
