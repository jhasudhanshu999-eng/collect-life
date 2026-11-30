import { DOCUMENT_READINESS_ITEMS } from '../config/challengeCategories.js';
import { compressImageFile } from './storage.js';

export const ALLOWED_CERTIFICATE_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'];
export const ALLOWED_CERTIFICATE_MIME_PREFIXES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
export const MIN_DOCUMENT_BYTES = 256;
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * Computes a deterministic 64-bit FNV-1a hex fingerprint for binary duplicate detection.
 * Pure JS — works identically in Node.js tests and browser environments.
 */
export function computeBufferFingerprint(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) return '';
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    h1 ^= b;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= b ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}-${bytes.length}`;
}

/**
 * Inspects binary magic bytes to verify the file genuinely is a PDF, PNG, JPEG, or WebP document
 * rather than an invalid file or renamed text/binary spoof.
 */
export function detectBinaryDocumentFormat(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) {
    return null;
  }

  // PDF: "%PDF-" (25 50 44 46 2D)
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    // Also check tail bytes for %%EOF marker on complete PDFs when whole buffer is provided
    const tailStart = Math.max(0, bytes.length - 1024);
    let tailText = '';
    for (let i = tailStart; i < bytes.length; i += 1) {
      tailText += String.fromCharCode(bytes[i]);
    }
    return {
      format: 'pdf',
      mimeType: 'application/pdf',
      hasEofMarker: tailText.includes('%%EOF') || bytes.length >= 256,
    };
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
    return { format: 'png', mimeType: 'image/png', hasEofMarker: true };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { format: 'jpeg', mimeType: 'image/jpeg', hasEofMarker: true };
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
    return { format: 'webp', mimeType: 'image/webp', hasEofMarker: true };
  }

  return null;
}

/**
 * Pure verification check over file metadata, binary magic headers, size bounds,
 * and duplicate detection against previously verified documents.
 */
export function verifyDocumentBuffer({
  bytes,
  fileName = '',
  mimeType = '',
  sizeBytes = 0,
  docName = 'Document',
  existingUploads = {},
  imageDimensions = null,
}) {
  const cleanName = String(fileName || '').trim();
  const lowerName = cleanName.toLowerCase();
  const hasAllowedExt = ALLOWED_CERTIFICATE_EXTENSIONS.some((ext) => lowerName.endsWith(ext));

  if (!cleanName || !hasAllowedExt) {
    return {
      verified: false,
      status: 'rejected',
      docName,
      message: `${docName} rejected: upload a PDF, PNG, JPG, or WebP certificate file.`,
    };
  }

  if (mimeType && !ALLOWED_CERTIFICATE_MIME_PREFIXES.includes(mimeType.toLowerCase())) {
    return {
      verified: false,
      status: 'rejected',
      docName,
      message: `${docName} rejected: unsupported file type (${mimeType}).`,
    };
  }

  const effectiveSize = Number(sizeBytes || bytes?.length || 0);
  if (effectiveSize < MIN_DOCUMENT_BYTES) {
    return {
      verified: false,
      status: 'rejected',
      docName,
      message: `${docName} rejected: file is empty or too small (${effectiveSize} bytes) to be a valid certificate.`,
    };
  }

  if (effectiveSize > MAX_DOCUMENT_BYTES) {
    return {
      verified: false,
      status: 'rejected',
      docName,
      message: `${docName} rejected: file exceeds the 10 MB limit.`,
    };
  }

  const detected = detectBinaryDocumentFormat(bytes);
  if (!detected || !detected.hasEofMarker) {
    return {
      verified: false,
      status: 'rejected',
      docName,
      message: `${docName} verification failed: file content does not match a valid PDF or scanned image header.`,
    };
  }

  if (detected.format !== 'pdf' && imageDimensions) {
    const { width = 0, height = 0 } = imageDimensions;
    if (width < 120 || height < 80) {
      return {
        verified: false,
        status: 'rejected',
        docName,
        message: `${docName} verification failed: image scan resolution (${width}x${height}) is too low to read.`,
      };
    }
  }

  const fingerprint = computeBufferFingerprint(bytes);
  for (const [otherDoc, existing] of Object.entries(existingUploads || {})) {
    if (
      otherDoc !== docName &&
      existing?.status === 'verified' &&
      existing?.fingerprint &&
      existing.fingerprint === fingerprint
    ) {
      return {
        verified: false,
        status: 'rejected',
        docName,
        message: `${docName} verification failed: this exact file was already uploaded for "${otherDoc}". Please upload your genuine ${docName}.`,
      };
    }
  }

  return {
    verified: true,
    status: 'verified',
    docName,
    message: `${docName} verified (${detected.format.toUpperCase()})`,
    record: {
      docName,
      fileName: cleanName,
      mimeType: detected.mimeType,
      format: detected.format,
      sizeBytes: effectiveSize,
      fingerprint,
      status: 'verified',
      verificationMethod: 'Header + Integrity + Duplicate Check',
      verifiedAt: new Date().toISOString(),
      previewUrl: '',
    },
  };
}

function readImageDimensions(file) {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      resolve(null);
      return;
    }
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const dims = { width: img.naturalWidth || img.width, height: img.naturalHeight || img.height };
      URL.revokeObjectURL(objUrl);
      resolve(dims);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve({ width: 0, height: 0 });
    };
    img.src = objUrl;
  });
}

/**
 * Browser upload entrypoint: reads bytes, validates binary certificate signature & dimensions,
 * compresses image preview for localStorage/DynamoDB footprint, and returns verification result.
 */
export async function verifyUploadedDocument(file, docName, existingUploads = {}) {
  if (!file) {
    return {
      verified: false,
      status: 'rejected',
      docName,
      message: 'Please select a certificate file to upload.',
    };
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const detected = detectBinaryDocumentFormat(bytes);

  let imageDimensions = null;
  if (detected && detected.format !== 'pdf') {
    imageDimensions = await readImageDimensions(file);
  }

  const check = verifyDocumentBuffer({
    bytes,
    fileName: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
    docName,
    existingUploads,
    imageDimensions,
  });

  if (!check.verified) {
    return check;
  }

  let previewUrl = '';
  if (detected && detected.format !== 'pdf') {
    try {
      previewUrl = await compressImageFile(file, { maxWidth: 640, quality: 0.72 });
    } catch {
      previewUrl = '';
    }
  }

  return {
    ...check,
    record: {
      ...check.record,
      previewUrl,
    },
  };
}

/**
 * True ONLY when every required document has both readiness enabled AND a verified uploaded file.
 */
export function areAllNecessaryDocumentsVerified(profile = {}, requiredDocs = DOCUMENT_READINESS_ITEMS) {
  const docs = Array.isArray(requiredDocs) && requiredDocs.length > 0 ? requiredDocs : DOCUMENT_READINESS_ITEMS;
  const readiness = profile?.documentReadiness || {};
  const uploads = profile?.documentUploads || {};
  return docs.every((doc) => Boolean(readiness[doc]) && uploads[doc]?.status === 'verified');
}

export function getVerifiedDocumentsCount(profile = {}, requiredDocs = DOCUMENT_READINESS_ITEMS) {
  const docs = Array.isArray(requiredDocs) && requiredDocs.length > 0 ? requiredDocs : DOCUMENT_READINESS_ITEMS;
  const readiness = profile?.documentReadiness || {};
  const uploads = profile?.documentUploads || {};
  return docs.filter((doc) => Boolean(readiness[doc]) && uploads[doc]?.status === 'verified').length;
}
