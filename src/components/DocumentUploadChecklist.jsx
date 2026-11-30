import { useState } from 'react';
import { DOCUMENT_READINESS_ITEMS } from '../config/challengeCategories.js';
import { verifyUploadedDocument } from '../utils/documentVerifier.js';
import { IconCheck, IconPlus, IconSparkles, IconTrash, IconX } from './Icons.jsx';

function formatBytes(bytes) {
  const num = Number(bytes || 0);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${Math.round(num / 1024)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Interactive Certificate & Document Upload Checklist with binary signature,
 * resolution, size, and duplicate verification for all necessary student ID documents.
 */
export default function DocumentUploadChecklist({
  documentReadiness = {},
  documentUploads = {},
  onUploadVerifiedDoc,
  onRemoveDoc,
  compact = false,
}) {
  const [verifyingDoc, setVerifyingDoc] = useState('');
  const [docErrors, setDocErrors] = useState({});

  const verifiedCount = DOCUMENT_READINESS_ITEMS.filter(
    (doc) => Boolean(documentReadiness?.[doc]) && documentUploads?.[doc]?.status === 'verified'
  ).length;
  const allComplete = verifiedCount === DOCUMENT_READINESS_ITEMS.length;

  async function handleFileSelect(docName, e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setVerifyingDoc(docName);
    setDocErrors((prev) => {
      const copy = { ...prev };
      delete copy[docName];
      return copy;
    });

    try {
      const result = await verifyUploadedDocument(file, docName, documentUploads);
      if (!result.verified) {
        setDocErrors((prev) => ({
          ...prev,
          [docName]: result.message || `Verification failed for ${docName}.`,
        }));
        return;
      }
      await onUploadVerifiedDoc?.(docName, result.record);
    } catch (err) {
      setDocErrors((prev) => ({
        ...prev,
        [docName]: err?.message || `Could not verify ${docName}. Please try again.`,
      }));
    } finally {
      setVerifyingDoc('');
    }
  }

  return (
    <div className={`doc-verify-section ${compact ? 'is-compact' : ''}`}>
      <div className="doc-verify-summary-row">
        <span className="muted-copy small">
          Upload &amp; verify all {DOCUMENT_READINESS_ITEMS.length} necessary certificates (PDF, PNG, JPG, or WebP) to complete your ID.
        </span>
        <span className={`doc-count-pill mono-num ${allComplete ? 'is-complete' : ''}`}>
          {allComplete ? (
            <>
              <IconSparkles size={12} /> {verifiedCount}/{DOCUMENT_READINESS_ITEMS.length} Verified
            </>
          ) : (
            `${verifiedCount}/${DOCUMENT_READINESS_ITEMS.length} Verified`
          )}
        </span>
      </div>

      <div className="doc-verify-list">
        {DOCUMENT_READINESS_ITEMS.map((docName) => {
          const upload = documentUploads?.[docName];
          const isVerified = Boolean(documentReadiness?.[docName]) && upload?.status === 'verified';
          const isBusy = verifyingDoc === docName;
          const errorMsg = docErrors[docName];

          return (
            <div
              key={docName}
              className={`doc-verify-row ${isVerified ? 'is-verified' : ''} ${errorMsg ? 'is-error' : ''}`}
            >
              <div className="doc-verify-main">
                <div className="doc-verify-title-line">
                  <span className={`doc-ready-check ${isVerified ? 'is-checked' : ''}`} aria-hidden="true">
                    {isVerified && <IconCheck size={12} />}
                  </span>
                  <strong>{docName}</strong>
                  <span className={`doc-status-badge ${isVerified ? 'badge-verified' : 'badge-pending'}`}>
                    {isBusy ? 'Verifying...' : isVerified ? 'Verified ✓' : 'Upload Required'}
                  </span>
                </div>

                {isVerified && upload && (
                  <div className="doc-file-meta">
                    {upload.previewUrl && (
                      <img
                        src={upload.previewUrl}
                        alt={`${docName} thumbnail`}
                        className="doc-mini-thumb"
                      />
                    )}
                    <span className="mono-num">
                      {upload.fileName} &middot; {formatBytes(upload.sizeBytes)} &middot;{' '}
                      {String(upload.format || 'doc').toUpperCase()}
                    </span>
                  </div>
                )}

                {errorMsg && (
                  <div className="doc-verify-error" role="alert">
                    <IconX size={13} /> <span>{errorMsg}</span>
                  </div>
                )}
              </div>

              <div className="doc-verify-actions">
                <label className="secondary-btn small doc-upload-trigger">
                  <IconPlus size={13} />
                  <span>{isBusy ? 'Checking...' : isVerified ? 'Replace' : 'Upload & Verify'}</span>
                  <input
                    type="file"
                    accept=".pdf,image/png,image/jpeg,image/webp"
                    disabled={isBusy}
                    aria-label={`Upload and verify ${docName}`}
                    onChange={(e) => handleFileSelect(docName, e)}
                    style={{ display: 'none' }}
                  />
                </label>

                {isVerified && (
                  <button
                    type="button"
                    className="text-btn small danger-text"
                    aria-label={`Remove ${docName}`}
                    onClick={() => onRemoveDoc?.(docName)}
                  >
                    <IconTrash size={13} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
