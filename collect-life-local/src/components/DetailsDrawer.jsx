import { useEffect, useRef } from 'react';
import { PIPELINE_STAGES } from '../config/challengeCategories.js';
import { getChallengeDeadlineMeta, sanitizeExternalUrl } from '../logic/challengesFilter.js';
import { formatRupees } from '../logic/matcher.js';
import { downloadIcsCalendar } from '../utils/icsExport.js';
import {
  IconBookmark,
  IconCalendar,
  IconCheckSquare,
  IconHeart,
  IconX,
} from './Icons.jsx';

/**
 * Right-Side Slide-Over Details Drawer for Scholarships, Events, Job Vacancies, and Free Courses.
 * Includes To-Do Reminder creation, one-click .ics export, Application Pipeline selector,
 * Favorite/Bookmark toggles, and Scholarship Document Checklist.
 */
export default function DetailsDrawer({
  item,
  checklistMap = {},
  onToggleChecklistDoc,
  onToggleSave,
  onToggleFavorite,
  onSetPipelineStatus,
  onAddTodoFromItem,
  onDismiss,
  onToast,
  onClose,
}) {
  const closeRef = useRef(null);

  useEffect(() => {
    if (!item) return undefined;
    const prevFocus = document.activeElement;
    closeRef.current?.focus();

    function onKeyDown(e) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (prevFocus && typeof prevFocus.focus === 'function') {
        prevFocus.focus();
      }
    };
  }, [item, onClose]);

  if (!item) return null;

  const isScholarship = item.itemType === 'scholarship';
  const isCourse = item.itemType === 'course';
  const title = item.name || item.title;
  const org = isCourse ? item.provider || item.platform : item.provider || item.organizer;
  const deadlineMeta = isCourse ? null : getChallengeDeadlineMeta(item.deadline);
  const safeUrl = sanitizeExternalUrl(item.applyUrl);

  const itemChecklist = checklistMap[item.id] || {};
  const docs = Array.isArray(item.documents) ? item.documents : [];
  const completedDocs = docs.filter((doc) => Boolean(itemChecklist[doc])).length;

  const paragraphs = String(item.fullDetails || item.description || item.summary || '')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  function handleExportIcs() {
    downloadIcsCalendar(
      [
        {
          id: item.id,
          title,
          dueDate: deadlineMeta?.rawDate || '',
          description: `${org} — ${item.matchReason}`,
          url: safeUrl,
          location: item.location || item.platform || '',
        },
      ],
      `${title.slice(0, 32).replace(/[^a-z0-9]+/gi, '-')}.ics`
    );
    onToast?.('Calendar reminder (.ics) downloaded');
  }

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
        aria-labelledby="drawer-title"
      >
        <div className="drawer-header">
          <div className="drawer-top-badges">
            <span className="match-badge mono-num">{item.matchScore}% Match</span>
            <span
              className={
                !isCourse && deadlineMeta?.isUrgent
                  ? 'urgency-badge urgency-badge-hot mono-num'
                  : 'urgency-badge mono-num'
              }
            >
              {isCourse ? item.difficulty || 'Free Course' : deadlineMeta?.text}
            </span>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close details drawer"
          >
            <IconX />
          </button>
        </div>

        <div className="drawer-body">
          <div className="drawer-eyebrow">
            {isScholarship
              ? 'Scholarship Scheme'
              : isCourse
                ? `100% Free Course · ${item.platform}`
                : `${item.subcategory || 'Opportunity'} · ${item.kind === 'vacancy' ? 'Company Vacancy' : 'Competition'}`}
          </div>
          <h2 id="drawer-title" className="drawer-title editorial-serif-sub">
            {title}
          </h2>
          <p className="drawer-org">{org}</p>

          <div className="drawer-match-callout">
            <strong>Why this matches you:</strong> {item.matchReason}
          </div>

          {/* Reminder & Application Pipeline Bar */}
          <div className="drawer-quick-toolbar">
            <button
              type="button"
              className="btn btn-secondary btn-pill btn-sm"
              onClick={() => onAddTodoFromItem?.(item)}
            >
              <IconCheckSquare size={14} />
              Add to To-Do / Set Reminder
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-pill btn-sm"
              onClick={handleExportIcs}
            >
              <IconCalendar size={14} />
              Export .ics
            </button>
          </div>

          <div className="drawer-pipeline-bar">
            <span className="meta-label">Application Pipeline:</span>
            <div className="pipeline-pill-row">
              {PIPELINE_STAGES.map((st) => {
                const active = item.pipelineStatus === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    className={active ? 'pipeline-chip pipeline-chip-active' : 'pipeline-chip'}
                    onClick={() => onSetPipelineStatus?.(item.id, active ? '' : st.id)}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="drawer-info-grid">
            {isCourse ? (
              <>
                <div className="drawer-info-cell">
                  <span className="meta-label">Platform &amp; Cost</span>
                  <strong>{item.platform} &bull; {item.cost || '100% Free'}</strong>
                </div>
                <div className="drawer-info-cell">
                  <span className="meta-label">Duration</span>
                  <strong>{item.duration || 'Self-paced'}</strong>
                </div>
                <div className="drawer-info-cell">
                  <span className="meta-label">Difficulty</span>
                  <strong>{item.difficulty}</strong>
                </div>
                <div className="drawer-info-cell">
                  <span className="meta-label">Certificate</span>
                  <strong className="reward-accent">{item.certificateType || 'Free Audit'}</strong>
                </div>
              </>
            ) : isScholarship ? (
              <>
                <div className="drawer-info-cell">
                  <span className="meta-label">Deadline</span>
                  <strong className="mono-num">{deadlineMeta?.text}</strong>
                </div>
                <div className="drawer-info-cell">
                  <span className="meta-label">Benefit / Amount</span>
                  <strong className="reward-accent">{item.amount || 'Check official link'}</strong>
                </div>
                <div className="drawer-info-cell">
                  <span className="meta-label">Income Limit</span>
                  <strong>&le; ₹{formatRupees(item.maxIncome)} / yr</strong>
                </div>
                <div className="drawer-info-cell">
                  <span className="meta-label">Minimum Marks</span>
                  <strong>{item.minMarks}%</strong>
                </div>
                <div className="drawer-info-cell drawer-info-span">
                  <span className="meta-label">Eligible States / Courses / Branches</span>
                  <strong>
                    {(item.states || []).join(', ')} &bull; {(item.courses || []).join(', ')} &bull;{' '}
                    {(item.branches || ['ALL']).join(', ')}
                  </strong>
                </div>
              </>
            ) : (
              <>
                <div className="drawer-info-cell">
                  <span className="meta-label">Deadline</span>
                  <strong className="mono-num">{deadlineMeta?.text}</strong>
                </div>
                <div className="drawer-info-cell">
                  <span className="meta-label">Mode &amp; Location</span>
                  <strong>{item.mode || 'Online'} &bull; {item.location || 'Remote'}</strong>
                </div>
                <div className="drawer-info-cell">
                  <span className="meta-label">
                    {item.kind === 'vacancy' ? 'Stipend / Package' : 'Reward / Prize'}
                  </span>
                  <strong className="reward-accent">{item.rewardOrPackage || 'Check link'}</strong>
                </div>
                <div className="drawer-info-cell">
                  <span className="meta-label">Source</span>
                  <strong>{item.source || 'Official Feed'}</strong>
                </div>
              </>
            )}
          </div>

          {!isScholarship && !isCourse && (
            <div className="drawer-section">
              <h3>Eligibility Criteria</h3>
              <p className="drawer-eligibility-box">{item.eligibility}</p>
            </div>
          )}

          {isScholarship && (
            <div className="drawer-section">
              <h3>Eligibility Breakdown</h3>
              <ul className="eligibility-check-list">
                {(item.passedChecks || []).map((reason, idx) => (
                  <li key={`pass-${idx}`} className="check-pass">
                    &#10003; {reason}
                  </li>
                ))}
                {(item.failedChecks || []).map((reason, idx) => (
                  <li key={`fail-${idx}`} className="check-fail">
                    &#10007; {reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="drawer-section">
            <h3>
              {isScholarship
                ? 'Scheme Overview'
                : isCourse
                  ? 'Syllabus & Free Access Guide'
                  : 'Full Description, Rules & Highlights'}
            </h3>
            <div className="drawer-prose">
              {paragraphs.map((block, idx) => {
                const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
                const bullets = lines.filter((l) => l.startsWith('- '));
                if (bullets.length > 0) {
                  const headings = lines.filter((l) => !l.startsWith('- '));
                  return (
                    <div key={idx}>
                      {headings.map((h, i) => <p key={i} className="prose-heading">{h}</p>)}
                      <ul className="prose-list">
                        {bullets.map((b, i) => <li key={i}>{b.slice(2)}</li>)}
                      </ul>
                    </div>
                  );
                }
                return <p key={idx}>{block}</p>;
              })}
            </div>
          </div>

          {isScholarship && docs.length > 0 && (
            <div className="drawer-section">
              <div className="checklist-head">
                <h3>Scheme Documents Checklist</h3>
                <span className="checklist-count mono-num">{completedDocs}/{docs.length} ready</span>
              </div>
              <div className="checklist-items">
                {docs.map((docName) => {
                  const checked = Boolean(itemChecklist[docName]);
                  return (
                    <label key={docName} className={checked ? 'checklist-row checklist-row-done' : 'checklist-row'}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleChecklistDoc(item.id, docName)}
                      />
                      <span>{docName}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {Array.isArray(item.skills || item.tags) && (item.skills || item.tags).length > 0 && (
            <div className="drawer-section">
              <h3>{isCourse ? 'Skills Covered' : 'Tags'}</h3>
              <div className="tag-row">
                {(item.skills || item.tags).map((tag) => (
                  <span key={tag} className="tag-chip">{tag}</span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="drawer-footer">
          <div className="drawer-footer-left">
            <button
              type="button"
              className={item.isFavorite ? 'card-icon-action card-heart-active' : 'card-icon-action'}
              aria-label="Favorite"
              onClick={() => onToggleFavorite?.(item)}
            >
              <IconHeart filled={Boolean(item.isFavorite)} size={15} />
            </button>
            <button
              type="button"
              className={item.isSaved ? 'btn btn-secondary btn-pill btn-sm save-btn-active' : 'btn btn-secondary btn-pill btn-sm'}
              onClick={() => onToggleSave?.(item.id, item)}
            >
              <IconBookmark filled={Boolean(item.isSaved)} size={14} />
              {item.isSaved ? 'Saved' : 'Save'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-pill btn-sm"
              onClick={() => {
                onDismiss(item.id);
                onClose();
              }}
            >
              {item.isDismissed ? 'Restore' : 'Hide'}
            </button>
          </div>

          {safeUrl ? (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-pill"
            >
              {isCourse ? 'Start Free Course' : 'Apply Official'} &#8599;
            </a>
          ) : (
            <button type="button" className="btn btn-primary btn-pill" disabled>
              Link Unavailable
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
