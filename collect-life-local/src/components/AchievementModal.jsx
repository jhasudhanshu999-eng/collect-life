import { useEffect, useState } from 'react';
import { compressImageFile } from '../utils/storage.js';
import { IconAward, IconCheck, IconPlus, IconTrash, IconX } from './Icons.jsx';

const ACHIEVEMENT_CATEGORIES = [
  'Hackathon Win',
  'Scholarship',
  'Certification',
  'Project',
  'Competition',
];

export function AchievementModal({ open, initialItem = null, onClose, onSave }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Hackathon Win');
  const [issuer, setIssuer] = useState('');
  const [date, setDate] = useState('');
  const [description, setDescription] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTitle(initialItem?.title || '');
    setCategory(initialItem?.category || 'Hackathon Win');
    setIssuer(initialItem?.issuer || '');
    setDate(initialItem?.date || '');
    setDescription(initialItem?.description || '');
    setProofUrl(initialItem?.proofUrl || '');
    setImageDataUrl(initialItem?.imageDataUrl || '');
    setError('');
  }, [open, initialItem]);

  if (!open) return null;

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please upload a PNG, JPG, or WebP screenshot/certificate image.');
      return;
    }
    setUploading(true);
    setError('');
    try {
      const compressed = await compressImageFile(file, { maxWidth: 960, quality: 0.78 });
      setImageDataUrl(compressed);
    } catch (err) {
      setError(err?.message || 'Could not process image.');
    } finally {
      setUploading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!title.trim() || !issuer.trim()) {
      setError('Please enter both an achievement title and issuing organization.');
      return;
    }
    onSave({
      id: initialItem?.id || `ach-${Date.now()}`,
      title: title.trim(),
      category,
      issuer: issuer.trim(),
      date: date.trim() || '2026',
      description: description.trim(),
      proofUrl: proofUrl.trim(),
      imageDataUrl,
      createdAt: initialItem?.createdAt || new Date().toISOString(),
    });
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Add or edit achievement">
      <div className="modal-card achievement-modal">
        <div className="modal-head">
          <div className="modal-title-group">
            <span className="modal-icon-badge">
              <IconAward size={16} />
            </span>
            <div>
              <h2>{initialItem ? 'Edit Achievement' : 'Add Achievement & Certification'}</h2>
              <p className="muted small">
                Featured in your LinkedIn-style portfolio and included in Export Resume (PDF).
              </p>
            </div>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close modal">
            <IconX size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="ob-form-grid" style={{ marginTop: 14 }}>
          <label className="ob-label ob-span-2">
            <span>Achievement / Certificate Title *</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Smart India Hackathon Finalist / AWS Cloud Practitioner"
              required
            />
          </label>

          <label className="ob-label">
            <span>Category</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {ACHIEVEMENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="ob-label">
            <span>Issuing Organization *</span>
            <input
              type="text"
              value={issuer}
              onChange={(e) => setIssuer(e.target.value)}
              placeholder="e.g. MoE Innovation Cell, AWS, Coursera"
              required
            />
          </label>

          <label className="ob-label">
            <span>Date / Month Year</span>
            <input
              type="text"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              placeholder="e.g. Nov 2026"
            />
          </label>

          <label className="ob-label">
            <span>Credential / Proof URL (Optional)</span>
            <input
              type="url"
              value={proofUrl}
              onChange={(e) => setProofUrl(e.target.value)}
              placeholder="https://verify.example/cert/..."
            />
          </label>

          <label className="ob-label ob-span-2">
            <span>Description / Outcome</span>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Highlight what you built, rank achieved, or key tech skills applied..."
            />
          </label>

          <div className="ob-label ob-span-2">
            <span>Media Upload — Certificate, Trophy or Project Photo (Compressed client-side)</span>
            <div className="ach-upload-box">
              <label className="secondary-btn small ach-file-trigger">
                <IconPlus size={14} /> {uploading ? 'Compressing...' : imageDataUrl ? 'Replace Image' : 'Upload Certificate / Photo'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />
              </label>
              {imageDataUrl && (
                <button
                  type="button"
                  className="text-btn small danger-text"
                  onClick={() => setImageDataUrl('')}
                >
                  <IconTrash size={13} /> Remove Image
                </button>
              )}
            </div>
            {imageDataUrl && (
              <div className="ach-upload-preview">
                <img src={imageDataUrl} alt="Achievement preview" />
              </div>
            )}
          </div>

          {error && (
            <div className="ob-span-2 auth-error-banner" role="alert">
              {error}
            </div>
          )}

          <div className="ob-span-2 modal-footer-actions">
            <button type="button" className="secondary-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary-btn" disabled={uploading}>
              <IconCheck size={15} /> {initialItem ? 'Save Changes' : 'Add Achievement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AchievementLightboxModal({ item, onClose }) {
  if (!item || !item.imageDataUrl) return null;

  return (
    <div
      className="modal-backdrop lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onClick={onClose}
    >
      <div className="lightbox-card" onClick={(e) => e.stopPropagation()}>
        <div className="lightbox-head">
          <div>
            <span className="pill-soft">{item.category}</span>
            <h3>{item.title}</h3>
            <p className="muted small">
              {item.issuer} {item.date ? `· ${item.date}` : ''}
            </p>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close preview">
            <IconX size={18} />
          </button>
        </div>
        <div className="lightbox-img-wrap">
          <img src={item.imageDataUrl} alt={item.title} />
        </div>
        {item.description && <p className="lightbox-desc">{item.description}</p>}
      </div>
    </div>
  );
}
