import { useEffect } from 'react';
import { DOCUMENT_READINESS_ITEMS } from '../config/challengeCategories.js';
import { IconArrowUpRight, IconAward, IconCheck, IconSparkles, IconX } from './Icons.jsx';

/**
 * Small celebratory modal shown strictly ONLY when all necessary certificates
 * (College ID, Income Certificate, Bonafide, Resume, Portfolio) are uploaded & verified.
 */
export default function IdCompletionPopup({ isOpen, studentName = '', onClose, onExplore }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose?.();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const firstName = String(studentName || '').trim().split(' ')[0];

  return (
    <div
      className="id-popup-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className="id-popup-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="id-completion-title"
      >
        <button
          type="button"
          className="icon-close-btn id-popup-close"
          onClick={onClose}
          aria-label="Close congratulations popup"
        >
          <IconX size={17} />
        </button>

        <div className="id-popup-icon-ring" aria-hidden="true">
          <IconAward size={26} />
        </div>

        <span className="id-popup-pill mono-num">
          <IconSparkles size={12} /> {DOCUMENT_READINESS_ITEMS.length}/{DOCUMENT_READINESS_ITEMS.length} CERTIFICATES VERIFIED
        </span>

        <h2 id="id-completion-title" className="editorial-serif-sub id-popup-title">
          Congratulations{firstName ? `, ${firstName}` : ''}!
        </h2>

        <p className="id-popup-message">
          Congratulations, you have completed your ID, but there is always more to go!
        </p>

        <p className="id-popup-sub">
          Every required certificate passed verification and is now attached to your profile. Keep
          building momentum—apply to matched scholarships, join upcoming hackathons, and explore
          verified internships.
        </p>

        <div className="id-popup-chips" aria-label="Verified certificates">
          {DOCUMENT_READINESS_ITEMS.map((doc) => (
            <span key={doc} className="id-verified-chip">
              <IconCheck size={11} /> {doc}
            </span>
          ))}
        </div>

        <div className="id-popup-actions">
          {onExplore && (
            <button
              type="button"
              className="secondary-btn small"
              onClick={() => {
                onClose?.();
                onExplore();
              }}
            >
              Explore Scholarships <IconArrowUpRight size={13} />
            </button>
          )}
          <button type="button" className="primary-btn small" onClick={onClose}>
            Keep Going &rarr;
          </button>
        </div>
      </div>
    </div>
  );
}
