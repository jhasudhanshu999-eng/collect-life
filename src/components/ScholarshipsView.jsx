import { useMemo, useState } from 'react';
import { DOCUMENT_READINESS_ITEMS } from '../config/challengeCategories.js';
import { getDocumentReadinessSummary } from '../logic/challengesFilter.js';
import { formatRupees } from '../logic/matcher.js';
import { IconCheck } from './Icons.jsx';
import KineticGallery from './KineticGallery.jsx';

const SCHOLARSHIP_FILTERS = [
  { id: 'recommended', label: 'Recommended for You' },
  { id: 'eligible', label: 'Eligible Only' },
  { id: 'almost', label: 'Almost Eligible (1 Rule)' },
  { id: 'all', label: 'All Active Schemes' },
];

/**
 * Scholarships for Students in Need view with Document Readiness Bar
 * and Kinetic Infinite-Scroll Gallery.
 */
export default function ScholarshipsView({
  profile,
  scholarships,
  searchQuery,
  isLoading,
  reduceMotion = false,
  onToggleDocumentReady,
  onOpenDetails,
  onToggleSave,
  onToggleFavorite,
}) {
  const [filterMode, setFilterMode] = useState('recommended');

  const readiness = useMemo(() => getDocumentReadinessSummary(profile), [profile]);

  const tokens = String(searchQuery || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const counts = useMemo(() => {
    const eligible = scholarships.filter((s) => s.eligibilityStatus === 'eligible').length;
    const almost = scholarships.filter((s) => s.eligibilityStatus === 'almost').length;
    return {
      recommended: eligible + almost,
      eligible,
      almost,
      all: scholarships.length,
    };
  }, [scholarships]);

  const filtered = useMemo(() => {
    return scholarships.filter((item) => {
      if (filterMode === 'recommended' && item.eligibilityStatus === 'ineligible') return false;
      if (filterMode === 'eligible' && item.eligibilityStatus !== 'eligible') return false;
      if (filterMode === 'almost' && item.eligibilityStatus !== 'almost') return false;

      if (tokens.length > 0) {
        const text = `${item.name} ${item.provider} ${item.description} ${item.matchReason} ${(item.branches || []).join(' ')}`.toLowerCase();
        if (!tokens.every((t) => text.includes(t))) return false;
      }
      return true;
    });
  }, [scholarships, filterMode, tokens]);

  return (
    <div className="view-stack">
      <section className="surface-card readiness-card" aria-label="Document Readiness Status">
        <div className="readiness-head">
          <div>
            <span className="kicker-text">Scholarship Document Readiness</span>
            <h3 className="readiness-summary">{readiness.summaryText}</h3>
          </div>
          <span className="mono-num readiness-percent-pill">{readiness.percent}% Ready</span>
        </div>

        <div
          className="readiness-track"
          role="progressbar"
          aria-valuenow={readiness.percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="readiness-fill" style={{ width: `${readiness.percent}%` }} />
        </div>

        <div className="readiness-pills-row">
          {DOCUMENT_READINESS_ITEMS.map((docName) => {
            const isReady = Boolean(profile?.documentReadiness?.[docName]);
            return (
              <button
                key={docName}
                type="button"
                className={isReady ? 'doc-ready-pill doc-ready-pill-active' : 'doc-ready-pill'}
                aria-pressed={isReady}
                onClick={() => onToggleDocumentReady?.(docName)}
              >
                <span className="doc-ready-check" aria-hidden="true">
                  {isReady && <IconCheck size={12} />}
                </span>
                <span>{docName}</span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="sample-notice" role="note">
        <strong>Eligibility Context:</strong> Evaluated for{' '}
        <strong>{profile?.degreeBranch || profile?.course}</strong> &bull; {profile?.yearSemester || 'Student'} &bull;{' '}
        {profile?.state || 'State not set'} &bull; {profile?.category || 'General'} &bull; ₹
        {formatRupees(profile?.income ?? 0)}/yr &bull; {profile?.marksPercent ?? 0}% marks. (Dataset includes sample
        seed records marked <code>sample: true</code>.)
      </div>

      <div className="filter-toolbar surface-card">
        <div className="pill-tabs" role="tablist" aria-label="Scholarship filters">
          {SCHOLARSHIP_FILTERS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filterMode === tab.id}
              className={filterMode === tab.id ? 'filter-pill filter-pill-active' : 'filter-pill'}
              onClick={() => setFilterMode(tab.id)}
            >
              {tab.label}
              <span className="filter-pill-count mono-num">{counts[tab.id]}</span>
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="cards-grid">
          {[1, 2, 3].map((n) => (
            <div key={n} className="opp-card skeleton-card">
              <div className="skeleton-line skeleton-short" />
              <div className="skeleton-line skeleton-title" />
              <div className="skeleton-line" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface-card empty-state-card">
          <h3>No scholarships match the current filter</h3>
          <p className="muted-copy">
            Try switching to &ldquo;All Active Schemes&rdquo; or updating your credentials from your Profile page.
          </p>
          {filterMode !== 'all' && (
            <button type="button" className="btn btn-secondary btn-pill btn-sm" onClick={() => setFilterMode('all')}>
              Show All Active Schemes
            </button>
          )}
        </div>
      ) : (
        <KineticGallery
          items={filtered}
          batchSize={6}
          reduceMotion={reduceMotion}
          onOpenDetails={onOpenDetails}
          onToggleSave={onToggleSave}
          onToggleFavorite={onToggleFavorite}
        />
      )}
    </div>
  );
}
