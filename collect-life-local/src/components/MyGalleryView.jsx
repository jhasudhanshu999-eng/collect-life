import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteGalleryItem,
  fetchGalleryItems,
  uploadGalleryFile,
  validateFileInBrowser,
} from '../services/galleryApi.js';
import {
  GUEST_MAX_GALLERY_ITEMS,
  REGISTERED_MAX_GALLERY_ITEMS,
  formatFileSize,
  isGuestUser,
} from '../utils/galleryValidation.js';
import { IconImage, IconTrash, IconUpload, IconX } from './Icons.jsx';

function formatUploadTimestamp(iso) {
  if (!iso) return 'Just now';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/**
 * My Gallery view:
 * - Drag-and-drop & file picker upload (multiple JPG, PNG, WEBP up to 5 MB each)
 * - Instant thumbnail previews & live byte upload progress
 * - Responsive grid of saved pictures persisted on local server + SQLite DB
 * - Full-size Lightbox viewer & per-picture Delete (owner-enforced on server)
 */
export default function MyGalleryView({ user, session, onToast }) {
  const [items, setItems] = useState([]);
  const [maxUploads, setMaxUploads] = useState(() =>
    isGuestUser({ userId: session?.userId, mode: session?.mode })
      ? GUEST_MAX_GALLERY_ITEMS
      : REGISTERED_MAX_GALLERY_ITEMS
  );
  const [isGuest, setIsGuest] = useState(() =>
    isGuestUser({ userId: session?.userId, mode: session?.mode })
  );
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionErrors, setActionErrors] = useState([]);
  const [isDragging, setIsDragging] = useState(false);

  // Active upload queue: [{ id, name, size, previewUrl, progress, status, error }]
  const [uploadQueue, setUploadQueue] = useState([]);
  const [deletingId, setDeletingId] = useState('');
  const [lightboxItem, setLightboxItem] = useState(null);

  const fileInputRef = useRef(null);
  const previewUrlsRef = useRef([]);

  const loadGallery = useCallback(async () => {
    if (!session?.userId) return;
    setIsLoading(true);
    setLoadError('');
    try {
      const res = await fetchGalleryItems(session, user);
      setItems(res.items);
      setMaxUploads(res.maxUploads);
      setIsGuest(res.isGuest);
    } catch (err) {
      setLoadError(err?.message || 'Unable to load your saved pictures from the local server.');
    } finally {
      setIsLoading(false);
    }
  }, [session, user]);

  useEffect(() => {
    loadGallery();
  }, [loadGallery]);

  useEffect(() => {
    return () => {
      for (const url of previewUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      previewUrlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!lightboxItem) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') setLightboxItem(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxItem]);

  async function processSelectedFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    setActionErrors([]);
    const errorsFound = [];
    const availableSlots = Math.max(0, maxUploads - items.length);

    if (availableSlots <= 0) {
      setActionErrors([
        isGuest
          ? `Guest upload limit reached (${maxUploads} pictures max). Delete a picture or create an account for up to ${REGISTERED_MAX_GALLERY_ITEMS} pictures.`
          : `Gallery limit reached (${maxUploads} pictures max). Delete a picture to upload more.`,
      ]);
      return;
    }

    const candidates = files.slice(0, availableSlots);
    if (files.length > availableSlots) {
      errorsFound.push(
        `Only ${availableSlots} upload slot${availableSlots === 1 ? '' : 's'} remaining (${isGuest ? 'guest limit' : 'limit'}: ${maxUploads}). Extra files were skipped.`
      );
    }

    const validEntries = [];
    for (let i = 0; i < candidates.length; i += 1) {
      const file = candidates[i];
      const check = await validateFileInBrowser(file);
      if (!check.ok) {
        errorsFound.push(check.error);
        continue;
      }
      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.push(previewUrl);
      validEntries.push({
        queueId: `up-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        name: file.name,
        size: file.size,
        previewUrl,
        progress: 0,
        status: 'uploading',
        error: '',
      });
    }

    if (errorsFound.length > 0) {
      setActionErrors(errorsFound);
    }
    if (validEntries.length === 0) return;

    setUploadQueue((prev) => [
      ...validEntries.map(({ file: _f, ...rest }) => rest),
      ...prev,
    ]);

    for (const entry of validEntries) {
      try {
        const result = await uploadGalleryFile({
          file: entry.file,
          session,
          userRecord: user,
          onProgress: (pct) => {
            setUploadQueue((prev) =>
              prev.map((q) => (q.queueId === entry.queueId ? { ...q, progress: pct } : q))
            );
          },
        });

        setUploadQueue((prev) =>
          prev.map((q) =>
            q.queueId === entry.queueId ? { ...q, progress: 100, status: 'done' } : q
          )
        );
        if (result?.item) {
          setItems((prev) => [result.item, ...prev.filter((x) => x.id !== result.item.id)]);
          onToast?.(`Saved "${entry.name}" to My Gallery`);
        }
      } catch (err) {
        const msg = err?.message || `Failed to upload "${entry.name}".`;
        setUploadQueue((prev) =>
          prev.map((q) =>
            q.queueId === entry.queueId ? { ...q, status: 'error', error: msg } : q
          )
        );
        setActionErrors((prev) => [...prev, msg]);
      }
    }
  }

  function handleFileInputChange(e) {
    processSelectedFiles(e.target.files);
    e.target.value = '';
  }

  function handleDrop(e) {
    e.preventDefault();
    setIsDragging(false);
    processSelectedFiles(e.dataTransfer?.files);
  }

  async function handleDelete(item) {
    if (!item?.id) return;
    setDeletingId(item.id);
    setActionErrors([]);
    try {
      await deleteGalleryItem({ id: item.id, session, userRecord: user });
      setItems((prev) => prev.filter((x) => x.id !== item.id));
      if (lightboxItem?.id === item.id) {
        setLightboxItem(null);
      }
      onToast?.(`Deleted "${item.originalName}"`);
    } catch (err) {
      setActionErrors([err?.message || 'Could not delete this picture.']);
    } finally {
      setDeletingId('');
    }
  }

  function clearCompletedQueue() {
    setUploadQueue((prev) => prev.filter((q) => q.status === 'uploading'));
  }

  return (
    <div className="view-stack">
      <section className="surface-card gallery-header-card">
        <div className="gallery-header-top">
          <div>
            <span className="kicker-text">Private Local Vault &middot; Persistent Storage</span>
            <h2 className="editorial-serif-sub gallery-heading">My Gallery</h2>
            <p className="muted-copy">
              Upload your personal photos, certificates, or study notes. Saved securely on the local server
              and visible only to your account.
            </p>
          </div>
          <div className="gallery-quota-pill mono-num">
            <IconImage size={15} />
            <span>
              {items.length} / {maxUploads} {isGuest ? '(Guest Limit)' : 'Saved'}
            </span>
          </div>
        </div>

        {isGuest && (
          <div className="alert-banner alert-info" role="note" style={{ marginTop: 12 }}>
            <span>
              <strong>Guest Account Limit:</strong> Demo guest accounts can store up to{' '}
              <strong>{GUEST_MAX_GALLERY_ITEMS}</strong> pictures. Create a regular account on Sign In
              to unlock up to <strong>{REGISTERED_MAX_GALLERY_ITEMS}</strong> pictures.
            </span>
          </div>
        )}
      </section>

      {/* Drag & Drop + Picker Upload Zone */}
      <section
        className={`surface-card gallery-dropzone ${isDragging ? 'is-dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={handleDrop}
        aria-label="Upload pictures to My Gallery"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          onChange={handleFileInputChange}
          aria-label="Choose JPG, PNG, or WEBP pictures"
        />

        <div className="gallery-drop-icon" aria-hidden="true">
          <IconUpload size={22} />
        </div>
        <h3>Drag &amp; drop pictures here</h3>
        <p className="muted-copy">
          Select one or multiple files &middot; Only <strong>JPG</strong>, <strong>PNG</strong>, or{' '}
          <strong>WEBP</strong> up to <strong>5 MB</strong> each
        </p>
        <div className="gallery-drop-actions">
          <button
            type="button"
            className="btn btn-primary btn-pill"
            disabled={items.length >= maxUploads}
            onClick={() => fileInputRef.current?.click()}
          >
            <IconUpload size={15} />
            {items.length >= maxUploads ? 'Upload Limit Reached' : 'Choose Pictures'}
          </button>
        </div>
      </section>

      {loadError && (
        <div className="alert-banner alert-error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn btn-secondary btn-pill btn-sm" onClick={loadGallery}>
            Retry
          </button>
        </div>
      )}

      {actionErrors.length > 0 && (
        <div className="alert-banner alert-error gallery-error-stack" role="alert">
          <div>
            {actionErrors.map((msg, idx) => (
              <div key={idx}>{msg}</div>
            ))}
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Dismiss upload errors"
            onClick={() => setActionErrors([])}
          >
            <IconX size={14} />
          </button>
        </div>
      )}

      {/* Upload Preview & Progress Queue */}
      {uploadQueue.length > 0 && (
        <section className="surface-card gallery-queue-card" aria-label="Upload queue">
          <div className="gallery-queue-head">
            <strong>Uploads ({uploadQueue.length})</strong>
            {uploadQueue.every((q) => q.status !== 'uploading') && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={clearCompletedQueue}
              >
                Clear Completed
              </button>
            )}
          </div>
          <div className="gallery-queue-list">
            {uploadQueue.map((q) => (
              <div key={q.queueId} className="gallery-queue-item">
                <img src={q.previewUrl} alt={q.name} className="gallery-queue-thumb" />
                <div className="gallery-queue-body">
                  <div className="gallery-queue-meta">
                    <strong className="gallery-filename">{q.name}</strong>
                    <span className="muted-copy mono-num">{formatFileSize(q.size)}</span>
                  </div>
                  <div
                    className="gallery-progress-track"
                    role="progressbar"
                    aria-valuenow={q.progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className={`gallery-progress-fill ${q.status === 'error' ? 'is-error' : q.status === 'done' ? 'is-done' : ''}`}
                      style={{ width: `${q.progress}%` }}
                    />
                  </div>
                  <small className={q.status === 'error' ? 'field-error' : 'muted-copy'}>
                    {q.status === 'error'
                      ? q.error
                      : q.status === 'done'
                        ? 'Saved to local server'
                        : `Uploading... ${q.progress}%`}
                  </small>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Saved Pictures Grid */}
      {isLoading ? (
        <div className="my-gallery-grid">
          {[1, 2, 3].map((n) => (
            <div key={n} className="opp-card skeleton-card">
              <div className="skeleton-line skeleton-short" />
              <div className="skeleton-line skeleton-title" />
              <div className="skeleton-line" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="surface-card empty-state-card">
          <h3>Your gallery is empty</h3>
          <p className="muted-copy">
            Upload JPG, PNG, or WEBP pictures above. They stay saved across refreshes, logouts, and server restarts.
          </p>
        </div>
      ) : (
        <div className="my-gallery-grid">
          {items.map((item) => (
            <article key={item.id} className="surface-card my-gallery-card">
              <button
                type="button"
                className="my-gallery-thumb-btn"
                onClick={() => setLightboxItem(item)}
                aria-label={`Open ${item.originalName} full size`}
              >
                <img
                  src={item.url}
                  alt={item.originalName}
                  className="my-gallery-img"
                  loading="lazy"
                />
              </button>
              <div className="my-gallery-card-body">
                <strong className="gallery-filename" title={item.originalName}>
                  {item.originalName}
                </strong>
                <span className="muted-copy mono-num">
                  {formatFileSize(item.sizeBytes)} &middot; {formatUploadTimestamp(item.uploadedAt)}
                </span>
                <div className="my-gallery-card-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-pill btn-sm"
                    onClick={() => setLightboxItem(item)}
                  >
                    Full Size
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-pill btn-sm"
                    disabled={deletingId === item.id}
                    onClick={() => handleDelete(item)}
                  >
                    <IconTrash size={13} />
                    {deletingId === item.id ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Full-Size Picture Lightbox */}
      {lightboxItem && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxItem(null);
          }}
        >
          <div className="lightbox-card" role="dialog" aria-modal="true" aria-label={lightboxItem.originalName}>
            <div className="lightbox-head">
              <div>
                <span className="kicker-text">My Gallery &middot; Full Size</span>
                <h3>{lightboxItem.originalName}</h3>
                <span className="muted-copy mono-num">
                  {formatFileSize(lightboxItem.sizeBytes)} &middot;{' '}
                  {formatUploadTimestamp(lightboxItem.uploadedAt)} &middot; ID: {lightboxItem.fileName}
                </span>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close full-size picture"
                onClick={() => setLightboxItem(null)}
              >
                <IconX size={16} />
              </button>
            </div>
            <div className="lightbox-img-wrap">
              <img src={lightboxItem.url} alt={lightboxItem.originalName} />
            </div>
            <div className="modal-footer-actions" style={{ marginTop: 14 }}>
              <button
                type="button"
                className="btn btn-danger btn-pill btn-sm"
                disabled={deletingId === lightboxItem.id}
                onClick={() => handleDelete(lightboxItem)}
              >
                <IconTrash size={13} />
                {deletingId === lightboxItem.id ? 'Deleting...' : 'Delete Picture'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-pill btn-sm"
                onClick={() => setLightboxItem(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
