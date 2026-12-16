import {
  MIN_GALLERY_FILE_BYTES,
  validateGalleryBinary,
  validateGalleryFileMeta,
} from '../utils/galleryValidation.js';

let activeServerToken = '';
let activeSessionUserId = '';

export function getActiveGalleryToken() {
  return activeServerToken;
}

/**
 * Registers or refreshes the authenticated local server session cookie + bearer token
 * so the server knows the exact user ID and guest status for My Gallery routes.
 */
export async function ensureGallerySession(session, userRecord = null) {
  if (!session?.userId || typeof fetch !== 'function') {
    activeServerToken = '';
    activeSessionUserId = '';
    return null;
  }

  if (activeServerToken && activeSessionUserId === session.userId) {
    return { token: activeServerToken, userId: session.userId };
  }

  const res = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({
      userId: session.userId,
      email: session.email || '',
      role: session.role || userRecord?.role || 'student',
      mode: session.mode || 'local',
      record: userRecord || null,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Could not establish gallery server session.');
  }

  activeServerToken = String(data?.token || '');
  activeSessionUserId = String(data?.userId || session.userId);
  return data;
}

export async function clearGallerySession() {
  activeServerToken = '';
  activeSessionUserId = '';
  if (typeof fetch !== 'function') return;
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
    });
  } catch {
    // ignore network shutdown errors on sign out
  }
}

export async function syncProfileToServer(record, session) {
  if (!record || !session?.userId || typeof fetch !== 'function') return;
  try {
    await ensureGallerySession(session, record);
    await fetch('/api/auth/profile', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(activeServerToken ? { Authorization: `Bearer ${activeServerToken}` } : {}),
      },
      credentials: 'same-origin',
      body: JSON.stringify(record),
    });
  } catch {
    // Graceful fallback when running unit tests or offline
  }
}

export async function fetchGalleryItems(session, userRecord = null) {
  await ensureGallerySession(session, userRecord);
  const res = await fetch('/api/gallery', {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      ...(activeServerToken ? { Authorization: `Bearer ${activeServerToken}` } : {}),
    },
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `HTTP ${res.status} loading gallery pictures`);
  }
  return {
    items: Array.isArray(data.items) ? data.items : [],
    count: Number(data.count || 0),
    maxUploads: Number(data.maxUploads || 20),
    isGuest: Boolean(data.isGuest),
  };
}

/**
 * Validates file type & 5 MB size in browser (including binary header check)
 * before uploading to the local server with live progress callbacks.
 */
export async function validateFileInBrowser(file) {
  if (!file) {
    return { ok: false, error: 'No file selected.' };
  }
  const metaCheck = validateGalleryFileMeta({
    name: file.name,
    type: file.type,
    size: file.size,
  });
  if (!metaCheck.ok) {
    return metaCheck;
  }

  const sliceLen = Math.min(file.size, Math.max(MIN_GALLERY_FILE_BYTES, 32));
  const buf = new Uint8Array(await file.slice(0, sliceLen).arrayBuffer());
  // Check header bytes with full size preserved
  const padded = new Uint8Array(Math.max(buf.length, MIN_GALLERY_FILE_BYTES));
  padded.set(buf);
  const binCheck = validateGalleryBinary({
    name: file.name,
    type: file.type,
    bytes: buf,
  });
  if (!binCheck.ok) {
    return { ok: false, error: binCheck.error };
  }
  return { ok: true, error: '' };
}

export async function uploadGalleryFile({ file, session, userRecord = null, onProgress }) {
  const preCheck = await validateFileInBrowser(file);
  if (!preCheck.ok) {
    throw new Error(preCheck.error);
  }

  await ensureGallerySession(session, userRecord);

  if (typeof XMLHttpRequest === 'undefined') {
    const res = await fetch('/api/gallery/upload', {
      method: 'POST',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
        'X-File-Name': encodeURIComponent(file.name || 'picture.jpg'),
        'X-File-Mime': file.type || 'application/octet-stream',
        ...(activeServerToken ? { Authorization: `Bearer ${activeServerToken}` } : {}),
      },
      credentials: 'same-origin',
      body: file,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `Upload failed (HTTP ${res.status})`);
    }
    onProgress?.(100);
    return data;
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/gallery/upload');
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name || 'picture.jpg'));
    xhr.setRequestHeader('X-File-Mime', file.type || 'application/octet-stream');
    if (activeServerToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${activeServerToken}`);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(99, Math.max(1, Math.round((event.loaded / event.total) * 100)));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve(data);
      } else {
        reject(new Error(data?.error || `Upload failed (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading picture to local server.'));
    };

    xhr.send(file);
  });
}

export async function deleteGalleryItem({ id, session, userRecord = null }) {
  await ensureGallerySession(session, userRecord);
  const res = await fetch(`/api/gallery/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: {
      Accept: 'application/json',
      ...(activeServerToken ? { Authorization: `Bearer ${activeServerToken}` } : {}),
    },
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Delete failed (HTTP ${res.status}).`);
  }
  return data;
}
