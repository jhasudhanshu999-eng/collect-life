import { useEffect, useMemo, useRef } from 'react';
import { DOCUMENT_READINESS_ITEMS } from '../config/challengeCategories.js';
import { computeReadinessMetrics } from '../logic/challengesFilter.js';
import { IconCheck, IconSparkles, IconX } from './Icons.jsx';

/**
 * Interactive Profile & Document Readiness Checklist Drawer,
 * opened from the Left Tilted Card ("Readiness & Docs") on the Dashboard Hero.
 */
export default function ReadinessDrawer({
  isOpen,
  user,
  ranked,
  auditResult,
  isAuditing = false,
  onToggleDocumentReady,
  onRunAudit,
  onNavigate,
  onOpenItemById,
  onClose,
}) {
  const closeRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevFocus = document.activeElement;
    closeRef.current?.focus();

    function handleEsc(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('keydown', handleEsc);
      if (prevFocus && typeof prevFocus.focus === 'function') {
        prevFocus.focus();
      }
    };
  }, [isOpen, onClose]);

  const metrics = useMemo(() => computeReadinessMetrics(user, ranked), [user, ranked]);

  if (!isOpen) return null;

  const profile = user?.profile || {};

  return (
    <div
      className="drawer-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        className="details-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="readiness-drawer-title"
      >
        <div className="drawer-header">
          <div className="drawer-top-badges">
            <span className="match-badge mono-num">{metrics.overallPct}% Overall Readiness</span>
            <span className="urgency-badge mono-num">
              {metrics.readyCount}/{metrics.totalDocs} Docs Ready
            </span>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close Readiness Checklist drawer"
          >
            <IconX />
          </button>
        </div>

        <div className="drawer-body">
          <div className="drawer-eyebrow">Profile &amp; Document Readiness</div>
          <h2 id="readiness-drawer-title" className="drawer-title editorial-serif-sub">
            {profile.fullName ? `${profile.fullName}'s Readiness` : 'Readiness & Docs Checklist'}
          </h2>
          <p className="drawer-org">
            {profile.degreeBranch || profile.course || 'Student Track'}
            {profile.college ? ` · ${profile.college}` : ''}
          </p>

          <div className="drawer-info-grid">
            <div className="drawer-info-cell">
              <span className="meta-label">Scholarship Match</span>
              <strong className="mono-num">
                {metrics.eligibilityPct}% ({metrics.eligibleCount} eligible)
              </strong>
            </div>
            <div className="drawer-info-cell">
              <span className="meta-label">Document Readiness</span>
              <strong className="mono-num">{metrics.docsPct}%</strong>
            </div>
            <div className="drawer-info-cell">
              <span className="meta-label">Skill &amp; Course Fit</span>
              <strong className="mono-num">{metrics.skillPct}%</strong>
            </div>
            <div className="drawer-info-cell">
              <span className="meta-label">Application Momentum</span>
              <strong className="mono-num">{metrics.momentumPct}%</strong>
            </div>
          </div>

          <div className="drawer-section">
            <div className="checklist-head">
              <h3>Core Documents Checklist</h3>
              <span className="checklist-count mono-num">
                {metrics.readyCount}/{metrics.totalDocs} ready
              </span>
            </div>
            <p className="muted-copy" style={{ marginBottom: 10 }}>
              Tick the documents you already have scanned &amp; verified. Your status updates
              scholarships and readiness live across the workspace.
            </p>
            <div className="checklist-items">
              {DOCUMENT_READINESS_ITEMS.map((docName) => {
                const checked = Boolean(profile.documentReadiness?.[docName]);
                return (
                  <label
                    key={docName}
                    className={checked ? 'checklist-row checklist-row-done' : 'checklist-row'}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleDocumentReady?.(docName)}
                    />
                    <span style={{ flex: 1 }}>{docName}</span>
                    {checked && <IconCheck size={14} />}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="drawer-section">
            <div className="checklist-head">
              <h3>Recommended Next Steps</h3>
              <button
                type="button"
                className="link-action-btn"
                disabled={isAuditing}
                onClick={onRunAudit}
              >
                <IconSparkles size={13} /> {isAuditing ? 'Updating...' : 'Refresh'}
              </button>
            </div>
            {auditResult?.points?.length > 0 ? (
              <ol className="audit-points-list">
                {auditResult.points.map((pt) => (
                  <li key={pt.id}>
                    <div>
                      <strong>{pt.label}:</strong> {pt.text}
                    </div>
                    {pt.itemId ? (
                      <button
                        type="button"
                        className="link-action-btn"
                        onClick={() => {
                          onClose();
                          onOpenItemById?.(pt.itemId);
                        }}
                      >
                        View &rarr;
                      </button>
                    ) : pt.route ? (
                      <button
                        type="button"
                        className="link-action-btn"
                        onClick={() => {
                          onClose();
                          onNavigate?.(pt.route);
                        }}
                      >
                        Open &rarr;
                      </button>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted-copy">
                Click Refresh above to generate a 3-point action plan from your credentials and saved items.
              </p>
            )}
          </div>
        </div>

        <div className="drawer-footer">
          <button
            type="button"
            className="btn btn-secondary btn-pill btn-sm"
            onClick={() => {
              onClose();
              onNavigate?.('profile');
            }}
          >
            Full Profile &amp; Credentials
          </button>
          <button
            type="button"
            className="btn btn-primary btn-pill btn-sm"
            onClick={() => {
              onClose();
              onNavigate?.('scholarships');
            }}
          >
            Browse Scholarships &rarr;
          </button>
        </div>
      </aside>
    </div>
  );
}
