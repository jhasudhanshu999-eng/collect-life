import { useRef } from 'react';
import { getChallengeDeadlineMeta } from '../logic/challengesFilter.js';
import { formatRupees } from '../logic/matcher.js';
import {
  IconAward,
  IconBookmark,
  IconCalendar,
  IconClock,
  IconHeart,
  IconMapPin,
} from './Icons.jsx';

const FIELD_ACCENTS = {
  'coding-programming': 'accent-coding',
  'art-craft': 'accent-art',
  'engineering-core': 'accent-engineering',
  'business-management': 'accent-business',
  scholarship: 'accent-scholarship',
  course: 'accent-course',
};

const PIPELINE_LABELS = {
  saved: 'Saved',
  in_progress: 'In Progress',
  applied: 'Applied',
  result: 'Result',
};

function getEyebrowText(item) {
  if (item.itemType === 'scholarship') {
    return item.eligibilityStatus === 'almost'
      ? 'Scholarship · Almost Eligible'
      : 'Scholarship · Eligible Match';
  }
  if (item.itemType === 'course') {
    return `Free Course · ${item.platform || 'Open Education'}`;
  }
  const kindLabel = item.kind === 'vacancy' ? 'Vacancy' : item.subcategory || 'Competition';
  const fieldNames = {
    'coding-programming': 'Coding & Tech',
    'art-craft': 'Art & Craft',
    'engineering-core': 'Engineering & Core',
    'business-management': 'Business & Mgmt',
  };
  return `${fieldNames[item.categoryId] || 'Opportunity'} · ${kindLabel}`;
}

/**
 * Pinterest-Style Opportunity Pin Card with tactile 3D hover tilt,
 * variable-height summary & tags, explicit IST deadline context,
 * Save/Favorite controls, and View Details trigger.
 */
export default function OpportunityCard({
  item,
  reduceMotion = false,
  onOpenDetails,
  onToggleSave,
  onToggleFavorite,
}) {
  const cardRef = useRef(null);

  const isScholarship = item.itemType === 'scholarship';
  const isCourse = item.itemType === 'course';
  const accentClass = isScholarship
    ? FIELD_ACCENTS.scholarship
    : isCourse
      ? FIELD_ACCENTS.course
      : FIELD_ACCENTS[item.categoryId] || 'accent-coding';

  const deadlineMeta = isCourse ? null : getChallengeDeadlineMeta(item.deadline);
  const title = item.name || item.title;
  const org = isCourse ? item.provider || item.platform : item.provider || item.organizer;

  const rightBadgeText = isCourse
    ? item.difficulty || 'Free'
    : deadlineMeta.shortLabel;

  const row1Left = isCourse
    ? item.duration || 'Self-paced'
    : deadlineMeta?.explicitDate || item.deadline || 'Check official link';

  const row1Right = isCourse
    ? item.certificateFree
      ? 'Free Certificate'
      : item.certificateType || 'Free Audit'
    : isScholarship
      ? `${(item.courses || []).slice(0, 2).join(', ') || 'All Levels'}`
      : `${item.mode || 'Online'} · ${item.location || 'Remote'}`;

  const row2Full = isCourse
    ? `Skills: ${(item.skills || []).slice(0, 4).join(', ')}`
    : isScholarship
      ? `${item.amount ? `${item.amount} · ` : ''}Income ≤ ₹${formatRupees(item.maxIncome)}`
      : item.rewardOrPackage || 'Check official link';

  const snippet = item.summary || item.description || '';

  function handlePointerMove(e) {
    if (reduceMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / rect.width;
    const yPct = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - yPct) * 6;
    const ry = (xPct - 0.5) * 7;
    cardRef.current.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
    cardRef.current.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
    cardRef.current.style.setProperty('--mx', `${(xPct * 100).toFixed(1)}%`);
    cardRef.current.style.setProperty('--my', `${(yPct * 100).toFixed(1)}%`);
  }

  function handlePointerLeave() {
    if (!cardRef.current) return;
    cardRef.current.style.setProperty('--rx', '0deg');
    cardRef.current.style.setProperty('--ry', '0deg');
  }

  return (
    <article
      ref={cardRef}
      className={`opp-card kinetic-opp-card pin-card ${accentClass}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div className="opp-card-top">
        <span className="match-badge mono-num">{item.matchScore}% Match</span>
        <span
          className={
            !isCourse && deadlineMeta?.isUrgent
              ? 'urgency-badge urgency-badge-hot mono-num'
              : 'urgency-badge mono-num'
          }
        >
          {rightBadgeText}
        </span>
      </div>

      <div className="opp-eyebrow-row">
        <span className="opp-eyebrow">{getEyebrowText(item)}</span>
        {item.pipelineStatus && (
          <span className={`pipeline-mini-tag pipeline-mini-${item.pipelineStatus}`}>
            {PIPELINE_LABELS[item.pipelineStatus] || item.pipelineStatus}
          </span>
        )}
      </div>

      <h3 className="opp-title">{title}</h3>
      <p className="opp-org">{org}</p>

      {snippet && <p className="pin-card-summary">{snippet}</p>}

      <p className="opp-reason" title={item.matchReason}>
        {item.matchReason}
      </p>

      <div className="opp-meta-grid">
        <div className="opp-meta-cell opp-meta-span">
          {isCourse ? <IconClock /> : <IconCalendar />}
          <span className="wrap-cell">{row1Left}</span>
        </div>
        <div className="opp-meta-cell opp-meta-span">
          <IconMapPin />
          <span className="wrap-cell">{row1Right}</span>
        </div>
        <div className="opp-meta-cell opp-meta-span">
          <IconAward />
          <span className="wrap-cell">{row2Full}</span>
        </div>
      </div>

      <div className="opp-card-footer">
        <div className="card-quick-actions">
          <button
            type="button"
            className={item.isFavorite ? 'card-icon-action card-heart-active' : 'card-icon-action'}
            aria-label={item.isFavorite ? `Remove ${title} from Favorites` : `Add ${title} to Favorites`}
            aria-pressed={Boolean(item.isFavorite)}
            title={item.isFavorite ? 'Favorited' : 'Add to Favorites'}
            onClick={() => onToggleFavorite?.(item)}
          >
            <IconHeart filled={Boolean(item.isFavorite)} size={15} />
          </button>

          <button
            type="button"
            className={item.isSaved ? 'save-icon-btn save-icon-btn-active' : 'save-icon-btn'}
            aria-label={item.isSaved ? `Remove bookmark for ${title}` : `Bookmark ${title}`}
            aria-pressed={Boolean(item.isSaved)}
            onClick={() => onToggleSave?.(item.id, item)}
          >
            <IconBookmark filled={Boolean(item.isSaved)} size={14} />
            <span>{item.isSaved ? 'Saved' : 'Save'}</span>
          </button>
        </div>

        <button
          type="button"
          className="view-details-btn"
          onClick={() => onOpenDetails(item)}
        >
          View Details &rarr;
        </button>
      </div>
    </article>
  );
}
