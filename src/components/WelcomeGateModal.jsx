import { useEffect, useRef } from 'react';
import { IconSparkles, IconX } from './Icons.jsx';

const PINTEREST_BOARD_URL = 'https://www.pinterest.com/ideas/free-education/907340982297/';

/**
 * First-Visit Welcome Gate Modal.
 * Appears whenever localStorage (`collect_life_welcomed`) or cookie (`collect_life_welcomed=1`)
 * is missing, featuring a theme-blended local educational visual and Pinterest link.
 */
export default function WelcomeGateModal({ isOpen, onEnter }) {
  const enterBtnRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    enterBtnRef.current?.focus();

    function onKeyDown(e) {
      if (e.key === 'Escape') {
        onEnter();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onEnter]);

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop welcome-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onEnter();
      }}
    >
      <div
        className="modal-panel welcome-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-gate-title"
      >
        <div className="welcome-modal-top">
          <span className="glass-pill">
            <IconSparkles size={12} />
            Open Access · $0 Forever
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close welcome dialog"
            onClick={onEnter}
          >
            <IconX size={16} />
          </button>
        </div>

        <h2 id="welcome-gate-title" className="editorial-display welcome-title">
          Welcome to collect-life
        </h2>

        <blockquote className="welcome-quote">
          &ldquo;Education should never be gated by circumstance — every scholarship, open university
          course, and career milestone belongs within every student&rsquo;s reach.&rdquo;
        </blockquote>

        <div className="welcome-visual-frame">
          <img
            src="/welcome-education.svg"
            alt="Free and accessible education for all — verified scholarships, open courses, and student internships"
            className="welcome-visual-img"
          />
        </div>

        <div className="welcome-actions-row">
          <a
            href={PINTEREST_BOARD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary btn-pill"
          >
            Explore on Pinterest &#8599;
          </a>
          <button
            ref={enterBtnRef}
            type="button"
            className="btn btn-primary btn-pill"
            onClick={onEnter}
          >
            Enter collect-life &rarr;
          </button>
        </div>
      </div>
    </div>
  );
}
