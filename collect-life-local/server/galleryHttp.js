import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  MAX_GALLERY_FILE_BYTES,
  getUploadLimitForUser,
  isGuestUser,
  sanitizeDisplayFilename,
  validateGalleryBinary,
} from '../src/utils/galleryValidation.js';

const SESSION_COOKIE_NAME = 'collect_life_gallery_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const MAX_REQUEST_BYTES = MAX_GALLERY_FILE_BYTES + 64 * 1024; // 5 MB file + header/multipart overhead

function loadOrCreateSessionSecret(secretPath) {
  const resolved = path.resolve(secretPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  try {
    const existing = fs.readFileSync(resolved, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch {
    // create below
  }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(resolved, secret, { encoding: 'utf8', mode: 0o600 });
  return secret;
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(JSON.stringify(payload));
}

function parseCookies(cookieHeader) {
  const map = {};
  for (const part of String(cookieHeader || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) map[key] = decodeURIComponent(val);
  }
  return map;
}

function readRawBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let aborted = false;

    req.on('data', (chunk) => {
      if (aborted) return;
      total += chunk.length;
      if (total > maxBytes) {
        aborted = true;
        const err = new Error('Uploaded file exceeds the 5 MB limit.');
        err.statusCode = 413;
        reject(err);
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (aborted) return;
      resolve(Buffer.concat(chunks));
    });

    req.on('error', (err) => {
      if (!aborted) reject(err);
    });
  });
}

function extractMultipartFile(buffer, contentType) {
  const match = /boundary=([^;]+)/i.exec(String(contentType || ''));
  if (!match) return null;
  const boundaryText = match[1].trim().replace(/^"|"$/g, '');
  const boundaryBuf = Buffer.from(`--${boundaryText}`);
  const headerEndSep = Buffer.from('\r\n\r\n');

  let offset = buffer.indexOf(boundaryBuf);
  while (offset !== -1) {
    const partStart = offset + boundaryBuf.length;
    if (buffer.slice(partStart, partStart + 2).toString() === '--') break;
    const headersStart = partStart + 2; // skip \r\n
    const headerEnd = buffer.indexOf(headerEndSep, headersStart);
    if (headerEnd === -1) break;

    const headerStr = buffer.slice(headersStart, headerEnd).toString('utf8');
    const nextBoundary = buffer.indexOf(boundaryBuf, headerEnd + 4);
    if (nextBoundary === -1) break;

    // Strip trailing \r\n or \n before next boundary
    let endIdx = nextBoundary;
    if (endIdx >= 2 && buffer[endIdx - 2] === 0x0d && buffer[endIdx - 1] === 0x0a) {
      endIdx -= 2;
    } else if (endIdx >= 1 && buffer[endIdx - 1] === 0x0a) {
      endIdx -= 1;
    }
    const bodySlice = buffer.slice(headerEnd + 4, Math.max(headerEnd + 4, endIdx));
    if (/filename="/i.test(headerStr)) {
      const fnMatch = /filename="([^"]*)"/i.exec(headerStr);
      const ctMatch = /content-type:\s*([^\r\n]+)/i.exec(headerStr);
      return {
        fileName: fnMatch ? fnMatch[1] : 'upload.bin',
        mimeType: ctMatch ? ctMatch[1].trim() : '',
        bytes: new Uint8Array(bodySlice),
      };
    }
    offset = nextBoundary;
  }
  return null;
}

function toPublicGalleryItem(row) {
  return {
    id: row.id,
    userId: row.userId,
    fileName: row.fileName,
    originalName: row.originalName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    uploadedAt: row.uploadedAt,
    url: `/api/gallery/file/${encodeURIComponent(row.id)}`,
  };
}

/**
 * Creates the server HTTP handler for Auth Session + My Gallery endpoints.
 */
export function createGalleryHttpHandler({ db, storage, secretPath }) {
  const secret = loadOrCreateSessionSecret(secretPath);

  function signToken({ userId, role, isGuest }) {
    const payloadObj = {
      userId: String(userId),
      role: String(role || 'student'),
      isGuest: Boolean(isGuest),
      exp: Date.now() + SESSION_TTL_MS,
    };
    const payloadB64 = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
    return `${payloadB64}.${sig}`;
  }

  function verifyToken(token) {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    try {
      const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
      if (!parsed?.userId || Number(parsed.exp || 0) < Date.now()) {
        return null;
      }
      return {
        userId: String(parsed.userId),
        role: String(parsed.role || 'student'),
        isGuest: isGuestUser({ userId: parsed.userId, mode: parsed.isGuest ? 'local-demo' : 'local' }),
      };
    } catch {
      return null;
    }
  }

  function authenticateRequest(req) {
    const authHeader = String(req.headers.authorization || '');
    if (authHeader.toLowerCase().startsWith('bearer ')) {
      const bearerToken = authHeader.slice(7).trim();
      const verified = verifyToken(bearerToken);
      if (verified) return verified;
    }
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      const verified = verifyToken(cookies[SESSION_COOKIE_NAME]);
      if (verified) return verified;
    }
    return null;
  }

  return async function handleGalleryRequest(req, res, next) {
    const urlObj = new URL(req.url || '/', 'http://localhost');
    const pathname = urlObj.pathname;
    const method = String(req.method || 'GET').toUpperCase();

    if (!pathname.startsWith('/api/auth/') && !pathname.startsWith('/api/gallery')) {
      return next?.();
    }

    try {
      // 1. Session registration / renewal
      if (pathname === '/api/auth/session' && method === 'POST') {
        const raw = await readRawBody(req, 256 * 1024);
        const body = JSON.parse(raw.toString('utf8') || '{}');
        const userId = String(body.userId || '').trim();
        if (!userId) {
          return sendJson(res, 400, { error: 'userId is required to establish a session.' });
        }

        const role = body.role === 'company' || body.role === 'developer' ? body.role : 'student';
        const isGuest = isGuestUser({ userId, mode: body.mode });
        db.upsertUser({
          userId,
          email: body.email || '',
          role,
          isGuest,
          record: body.record || null,
        });

        const token = signToken({ userId, role, isGuest });
        const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
        const cookieVal = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}`;

        return sendJson(
          res,
          200,
          {
            token,
            userId,
            role,
            isGuest,
            maxUploads: getUploadLimitForUser(isGuest),
          },
          { 'Set-Cookie': cookieVal }
        );
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        return sendJson(
          res,
          200,
          { ok: true },
          { 'Set-Cookie': `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0` }
        );
      }

      if (pathname === '/api/auth/profile' && method === 'PUT') {
        const auth = authenticateRequest(req);
        if (!auth) {
          return sendJson(res, 401, { error: 'Authentication required.' });
        }
        const raw = await readRawBody(req, 512 * 1024);
        const body = JSON.parse(raw.toString('utf8') || '{}');
        db.upsertUser({
          userId: auth.userId,
          email: body.email || '',
          role: auth.role,
          isGuest: auth.isGuest,
          record: body,
        });
        return sendJson(res, 200, { saved: true });
      }

      // All gallery routes below require verified server authentication
      const auth = authenticateRequest(req);
      if (!auth) {
        return sendJson(res, 401, { error: 'Please sign in to access My Gallery.' });
      }

      const maxUploads = getUploadLimitForUser(auth.isGuest);

      // 2. List authenticated user's own images
      if (pathname === '/api/gallery' && method === 'GET') {
        const rows = db.listUserImages(auth.userId);
        return sendJson(res, 200, {
          items: rows.map(toPublicGalleryItem),
          count: rows.length,
          maxUploads,
          isGuest: auth.isGuest,
        });
      }

      // 3. Upload a picture (binary or multipart/form-data)
      if (pathname === '/api/gallery/upload' && method === 'POST') {
        const currentCount = db.countUserImages(auth.userId);
        if (currentCount >= maxUploads) {
          return sendJson(res, 403, {
            error: auth.isGuest
              ? `Guest accounts can save up to ${maxUploads} pictures. Delete an existing picture or create a registered account for up to 20.`
              : `Upload limit reached (${maxUploads} pictures max). Delete an existing picture to upload more.`,
          });
        }

        const rawBuffer = await readRawBody(req, MAX_REQUEST_BYTES);
        const contentType = String(req.headers['content-type'] || '');

        let fileName = '';
        let mimeType = contentType;
        let bytes;

        if (contentType.toLowerCase().includes('multipart/form-data')) {
          const part = extractMultipartFile(rawBuffer, contentType);
          if (!part) {
            return sendJson(res, 400, { error: 'No image file found in upload payload.' });
          }
          fileName = part.fileName;
          mimeType = part.mimeType;
          bytes = part.bytes;
        } else {
          const encodedName = String(req.headers['x-file-name'] || 'picture.jpg');
          try {
            fileName = decodeURIComponent(encodedName);
          } catch {
            fileName = encodedName;
          }
          mimeType = String(req.headers['x-file-mime'] || contentType);
          bytes = new Uint8Array(rawBuffer);
        }

        const validation = validateGalleryBinary({
          name: fileName,
          type: mimeType,
          bytes,
        });
        if (!validation.ok) {
          return sendJson(res, 400, { error: validation.error });
        }

        const { storageKey, fileName: uniqueFileName } = await storage.saveFile({
          userId: auth.userId,
          buffer: Buffer.from(bytes),
          ext: validation.detected.ext,
        });

        const item = db.insertImage({
          id: `gal-${crypto.randomUUID()}`,
          userId: auth.userId,
          fileName: uniqueFileName,
          originalName: sanitizeDisplayFilename(fileName),
          storageKey,
          mimeType: validation.detected.mimeType,
          sizeBytes: bytes.length,
          uploadedAt: new Date().toISOString(),
        });

        return sendJson(res, 201, {
          item: toPublicGalleryItem(item),
          count: currentCount + 1,
          maxUploads,
          isGuest: auth.isGuest,
        });
      }

      // 4. Serve binary image file (owner-enforced on server!)
      if (pathname.startsWith('/api/gallery/file/') && method === 'GET') {
        const id = decodeURIComponent(pathname.slice('/api/gallery/file/'.length));
        const row = db.getImageById(id);
        if (!row) {
          return sendJson(res, 404, { error: 'Picture not found.' });
        }
        if (row.userId !== auth.userId) {
          return sendJson(res, 403, { error: 'You do not have permission to view this picture.' });
        }

        const fileRes = await storage.readFile({ storageKey: row.storageKey });
        if (!fileRes.exists || !fileRes.buffer) {
          return sendJson(res, 404, { error: 'Picture file is missing on server.' });
        }

        res.statusCode = 200;
        res.setHeader('Content-Type', row.mimeType);
        res.setHeader('Content-Length', String(fileRes.buffer.length));
        res.setHeader('Cache-Control', 'private, max-age=300');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.end(fileRes.buffer);
        return undefined;
      }

      // 5. Delete picture (owner-enforced on server!)
      if (pathname.startsWith('/api/gallery/') && method === 'DELETE') {
        const id = decodeURIComponent(pathname.slice('/api/gallery/'.length));
        if (!id || id.includes('/')) {
          return sendJson(res, 400, { error: 'Invalid picture ID.' });
        }
        const existing = db.getImageById(id);
        if (!existing) {
          return sendJson(res, 404, { error: 'Picture not found.' });
        }
        if (existing.userId !== auth.userId) {
          return sendJson(res, 403, { error: 'You can delete only your own pictures.' });
        }

        const removed = db.deleteImageOwned({ id, userId: auth.userId });
        if (removed) {
          await storage.deleteFile({ storageKey: removed.storageKey });
        }
        const count = db.countUserImages(auth.userId);
        return sendJson(res, 200, {
          deleted: true,
          id,
          count,
          maxUploads,
          isGuest: auth.isGuest,
        });
      }

      return sendJson(res, 404, { error: `Unknown API route: ${method} ${pathname}` });
    } catch (err) {
      const status = Number(err?.statusCode || 500);
      return sendJson(res, status, { error: err?.message || 'Server error in gallery endpoint.' });
    }
  };
}
