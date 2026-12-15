import { useState } from 'react';
import { getChallengeDeadlineMeta } from '../logic/challengesFilter.js';
import {
  IconBookmark,
  IconChevronLeft,
  IconChevronRight,
  IconHeart,
  IconSparkles,
} from './Icons.jsx';

const STACK_ACCENTS = {
  'coding-programming': 'stack-accent-indigo',
  'art-craft': 'stack-accent-rose',
  'engineering-core': 'stack-accent-emerald',
  'business-management': 'stack-accent-violet',
  scholarship: 'stack-accent-sky',
  course: 'stack-accent-cyan',
};

/**
 * Interactive Layered Editorial Card Stack ("Spotlight / Closing This Week")
 * Light Mode: Stepped receding editorial deck (inspired by theme-ui_ref/videoframe_4382.png).
 * Dark Mode: Elevated spatial 3D perspective showcase with vibrant field glow (inspired by theme-ui_ref/1d4e9bc64a68c1e850da7c23e2d8bd6c.jpg).
 */
export default function SpotlightStack({
  items = [],
  onOpenDetails,
  onToggleSave,
  onToggleFavorite,
}) {
  const spotlightItems = items.slice(0, 4);
  const [activeIndex, setActiveIndex] = useState(0);

  if (spotlightItems.length === 0) return null;

  const safeIdx = activeIndex % spotlightItems.length;
  const activeItem = spotlightItems[safeIdx];
  const title = activeItem.name || activeItem.title;
  const org = activeItem.provider || activeItem.organizer || activeItem.platform;
  const deadlineMeta = getChallengeDeadlineMeta(activeItem.deadline);

  const accentKey =
    activeItem.itemType === 'scholarship'
      ? 'scholarship'
      : activeItem.itemType === 'course'
        ? 'course'
        : activeItem.categoryId || 'coding-programming';

  function stepPrev() {
    setActiveIndex((prev) => (prev - 1 + spotlightItems.length) % spotlightItems.length);
  }

  function stepNext() {
    setActiveIndex((prev) => (prev + 1) % spotlightItems.length);
  }

  return (
    <section className="spotlight-section" aria-label="Spotlight and closing this week">
      <div className="spotlight-header">
        <div>
          <span className="glass-pill">
            <IconSparkles size={12} />
            Spotlight · Closing This Week
          </span>
          <h3 className="editorial-serif-sub spotlight-heading">
            Priority opportunities curated for your deadline window
          </h3>
        </div>

        <div className="spotlight-controls">
          <span className="mono-num spotlight-counter">
            0{safeIdx + 1} / 0{spotlightItems.length}
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label="Previous spotlight item"
            onClick={stepPrev}
          >
            <IconChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Next spotlight item"
            onClick={stepNext}
          >
            <IconChevronRight size={16} />
          </button>
        </div>
      </div>

      <div className="spotlight-layout">
        {/* Visual Layered Editorial Deck */}
        <div className="spotlight-deck-wrap">
          <div className="spotlight-layer-back-2" aria-hidden="true">
            <span>SPOTLIGHT</span>
            <span>CURATED PICK</span>
          </div>
          <div className="spotlight-layer-back-1" aria-hidden="true" />

          <article className={`spotlight-front-card ${STACK_ACCENTS[accentKey] || 'stack-accent-indigo'}`}>
            <div className="spotlight-card-top">
              <span className="glass-pill mono-num">{activeItem.matchScore}% Match</span>
              <span
                className={
                  deadlineMeta.isUrgent
                    ? 'urgency-badge urgency-badge-hot mono-num'
                    : 'urgency-badge mono-num'
                }
              >
                {activeItem.itemType === 'course' ? activeItem.duration : deadlineMeta.text}
              </span>
            </div>

            <div className="spotlight-card-body">
              <span className="spotlight-kicker">
                {activeItem.itemType === 'scholarship'
                  ? 'Need-Based Scholarship'
                  : activeItem.itemType === 'course'
                    ? `Free Course · ${activeItem.platform}`
                    : `${activeItem.subcategory || 'Challenge'} · ${activeItem.kind === 'vacancy' ? 'Vacancy' : 'Competition'}`}
              </span>
              <h4 className="editorial-display spotlight-card-title">{title}</h4>
              <p className="spotlight-card-org">{org}</p>
              <p className="spotlight-card-reason">{activeItem.matchReason}</p>
            </div>

            <div className="spotlight-card-footer">
              <div className="card-quick-actions">
                <button
                  type="button"
                  className={
                    activeItem.isFavorite
                      ? 'card-icon-action card-heart-active'
                      : 'card-icon-action'
                  }
                  aria-label="Toggle favorite"
                  onClick={() => onToggleFavorite?.(activeItem)}
                >
                  <IconHeart filled={Boolean(activeItem.isFavorite)} size={15} />
                </button>
                <button
                  type="button"
                  className={
                    activeItem.isSaved ? 'save-icon-btn save-icon-btn-active' : 'save-icon-btn'
                  }
                  onClick={() => onToggleSave?.(activeItem.id, activeItem)}
                >
                  <IconBookmark filled={Boolean(activeItem.isSaved)} size={14} />
                  <span>{activeItem.isSaved ? 'Saved' : 'Save'}</span>
                </button>
              </div>

              <button
                type="button"
                className="btn btn-primary btn-pill btn-sm"
                onClick={() => onOpenDetails(activeItem)}
              >
                Open Spotlight &rarr;
              </button>
            </div>
          </article>

          <div className="spotlight-layer-bottom-1" aria-hidden="true" />
          <div className="spotlight-layer-bottom-2" aria-hidden="true" />
        </div>

        {/* Interactive Queue Selector */}
        <div className="spotlight-queue" role="tablist" aria-label="Spotlight items">
          {spotlightItems.map((entry, idx) => {
            const entryTitle = entry.name || entry.title;
            const entryOrg = entry.provider || entry.organizer || entry.platform;
            const isSelected = idx === safeIdx;
            const entryDeadline = getChallengeDeadlineMeta(entry.deadline);
            return (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={isSelected ? 'spotlight-queue-item spotlight-queue-active' : 'spotlight-queue-item'}
                onClick={() => setActiveIndex(idx)}
              >
                <div className="queue-item-meta">
                  <span className="mono-num queue-index">0{idx + 1}</span>
                  <span className="mono-num queue-score">{entry.matchScore}%</span>
                  {entryDeadline.daysLeft !== null && entryDeadline.daysLeft <= 7 && (
                    <span className="queue-urgent-dot" title="Closing soon" />
                  )}
                </div>
                <strong className="queue-item-title">{entryTitle}</strong>
                <small className="queue-item-sub">{entryOrg}</small>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
