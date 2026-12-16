/**
 * Shared Gallery Upload Validation (used identically by Browser UI and Node Server).
 * Allows only JPG, PNG, and WEBP up to 5 MB each, verified by binary magic bytes.
 */

export const MAX_GALLERY_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MIN_GALLERY_FILE_BYTES = 12;

export const ALLOWED_GALLERY_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
export const ALLOWED_GALLERY_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const REGISTERED_MAX_GALLERY_ITEMS = 20;
export const GUEST_MAX_GALLERY_ITEMS = 3;

export function isGuestUser({ userId = '', mode = '' } = {}) {
  const id = String(userId || '').trim();
  return mode === 'local-demo' || id.startsWith('local-demo-');
}

export function getUploadLimitForUser(isGuest) {
  return isGuest ? GUEST_MAX_GALLERY_ITEMS : REGISTERED_MAX_GALLERY_ITEMS;
}

export function formatFileSize(bytes) {
  const num = Number(bytes || 0);
  if (!Number.isFinite(num) || num <= 0) return '0 B';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function sanitizeDisplayFilename(rawName) {
  const base = String(rawName || 'photo')
    .replace(/[/\\]/g, '_')
    .replace(/[^\w.\- ()]/g, '_')
    .trim();
  return (base || 'photo').slice(0, 120);
}

/**
 * Inspects binary magic bytes so renamed/spoofed files (e.g., .svg or .txt as .jpg)
 * are rejected consistently on both browser and server.
 */
export function detectImageFormatFromBytes(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < MIN_GALLERY_FILE_BYTES) {
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { format: 'png', ext: 'png', mimeType: 'image/png' };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { format: 'jpg', ext: 'jpg', mimeType: 'image/jpeg' };
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { format: 'webp', ext: 'webp', mimeType: 'image/webp' };
  }

  return null;
}

export function validateGalleryFileMeta({ name = '', type = '', size = 0 } = {}) {
  const lowerName = String(name || '').toLowerCase();
  const hasKnownExt = ALLOWED_GALLERY_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  if (lowerName && lowerName.includes('.') && !hasKnownExt) {
    return {
      ok: false,
      error: `Unsupported file "${name}". Only JPG, PNG, and WEBP pictures are allowed.`,
    };
  }

  const normalizedMime = String(type || '').toLowerCase().trim();
  if (
    normalizedMime &&
    normalizedMime !== 'application/octet-stream' &&
    !ALLOWED_GALLERY_MIME_TYPES.includes(normalizedMime)
  ) {
    return {
      ok: false,
      error: `Unsupported format "${normalizedMime}". Only JPG, PNG, and WEBP are allowed.`,
    };
  }

  const byteSize = Number(size || 0);
  if (!Number.isFinite(byteSize) || byteSize < MIN_GALLERY_FILE_BYTES) {
    return { ok: false, error: 'File is empty or corrupted.' };
  }
  if (byteSize > MAX_GALLERY_FILE_BYTES) {
    return {
      ok: false,
      error: `"${name || 'Image'}" is ${formatFileSize(byteSize)}. Maximum size is 5 MB per picture.`,
    };
  }

  return { ok: true, error: '' };
}

export function validateGalleryBinary({ name = '', type = '', bytes }) {
  if (!(bytes instanceof Uint8Array)) {
    return { ok: false, error: 'Missing binary image data.', detected: null };
  }

  const metaCheck = validateGalleryFileMeta({ name, type, size: bytes.length });
  if (!metaCheck.ok) {
    return { ok: false, error: metaCheck.error, detected: null };
  }

  const detected = detectImageFormatFromBytes(bytes);
  if (!detected) {
    return {
      ok: false,
      error: `Invalid image content for "${name || 'file'}". Only genuine JPG, PNG, and WEBP files are accepted.`,
      detected: null,
    };
  }

  const lowerName = String(name || '').toLowerCase();
  if (lowerName.endsWith('.png') && detected.format !== 'png') {
    return { ok: false, error: 'File extension (.png) does not match actual image data.', detected: null };
  }
  if ((lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) && detected.format !== 'jpg') {
    return { ok: false, error: 'File extension (.jpg/.jpeg) does not match actual image data.', detected: null };
  }
  if (lowerName.endsWith('.webp') && detected.format !== 'webp') {
    return { ok: false, error: 'File extension (.webp) does not match actual image data.', detected: null };
  }

  return { ok: true, error: '', detected };
}
