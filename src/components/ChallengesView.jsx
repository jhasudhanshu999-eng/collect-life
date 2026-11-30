import { useEffect, useMemo, useState } from 'react';
import { OPPORTUNITY_KINDS, buildCategoryList } from '../config/challengeCategories.js';
import KineticGallery from './KineticGallery.jsx';

const MODE_OPTIONS = ['all', 'Online', 'Hybrid', 'Offline'];
const COMPENSATION_OPTIONS = [
  { id: 'all', label: 'All Stipends / CTC' },
  { id: 'stipend', label: 'Paid Internships' },
  { id: 'ctc', label: 'Full-Time CTC' },
];

/**
 * Kinetic Infinite-Scroll Events & Competitions / Job Vacancies Gallery.
 */
export default function ChallengesView({
  mode = 'all',
  feedCategories,
  challenges,
  searchQuery,
  isFallback,
  fallbackNote,
  isLoading,
  reduceMotion = false,
  onRefresh,
  onOpenDetails,
  onToggleSave,
  onToggleFavorite,
}) {
  const defaultKind = mode === 'vacancies' ? 'vacancy' : mode === 'competitions' ? 'competition' : 'all';

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedSubcategory, setSelectedSubcategory] = useState('all');
  const [selectedKind, setSelectedKind] = useState(defaultKind);
  const [selectedWorkMode, setSelectedWorkMode] = useState('all');
  const [compensationFilter, setCompensationFilter] = useState('all');
  const [sortBy, setSortBy] = useState('recommended');

  useEffect(() => {
    setSelectedKind(defaultKind);
    setSelectedSubcategory('all');
    setCompensationFilter('all');
  }, [defaultKind]);

  const categories = useMemo(() => buildCategoryList(feedCategories), [feedCategories]);

  const activeCategoryConfig = useMemo(
    () => categories.find((cat) => cat.id === selectedCategory) || null,
    [categories, selectedCategory]
  );

  const kindScoped = useMemo(() => {
    if (selectedKind === 'all') return challenges;
    return challenges.filter((c) => c.kind === selectedKind);
  }, [challenges, selectedKind]);

  const counts = useMemo(() => {
    const map = { all: kindScoped.length };
    for (const c of kindScoped) {
      map[c.categoryId] = (map[c.categoryId] || 0) + 1;
    }
    return map;
  }, [kindScoped]);

  const tokens = String(searchQuery || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const filtered = useMemo(() => {
    const matched = kindScoped.filter((item) => {
      if (selectedCategory !== 'all' && item.categoryId !== selectedCategory) return false;
      if (selectedSubcategory !== 'all' && item.subcategory !== selectedSubcategory) return false;
      if (selectedWorkMode !== 'all' && String(item.mode || '').toLowerCase() !== selectedWorkMode.toLowerCase()) {
        return false;
      }

      if (compensationFilter !== 'all') {
        const pkg = `${item.rewardOrPackage || ''} ${item.title || ''}`.toLowerCase();
        if (compensationFilter === 'stipend' && !/(stipend|intern|\/month)/i.test(pkg)) {
          return false;
        }
        if (compensationFilter === 'ctc' && !/(lpa|ctc|fresher|trainee|full-time)/i.test(pkg)) {
          return false;
        }
      }

      if (tokens.length > 0) {
        const text = [
          item.title,
          item.organizer,
          item.subcategory,
          item.summary,
          item.fullDetails,
          item.location,
          item.eligibility,
          item.rewardOrPackage,
          ...(Array.isArray(item.tags) ? item.tags : []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!tokens.every((t) => text.includes(t))) return false;
      }
      return true;
    });

    if (sortBy === 'deadline') {
      return [...matched].sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999));
    }
    return matched;
  }, [
    kindScoped,
    selectedCategory,
    selectedSubcategory,
    selectedWorkMode,
    compensationFilter,
    tokens,
    sortBy,
  ]);

  function selectCategory(id) {
    setSelectedCategory(id);
    setSelectedSubcategory('all');
  }

  return (
    <div className="view-stack">
      {isFallback && (
        <div className="alert-banner alert-warn" role="note">
          <span>
            <strong>Local Feed Mode:</strong> Showing curated seed opportunities ({fallbackNote}).
          </span>
          <button type="button" className="btn btn-secondary btn-pill btn-sm" onClick={onRefresh}>
            Retry Live Feed
          </button>
        </div>
      )}

      <div className="filter-toolbar surface-card">
        <div className="toolbar-top-row">
          {mode === 'all' ? (
            <div className="segmented-control" role="group" aria-label="Opportunity type filter">
              {OPPORTUNITY_KINDS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={selectedKind === opt.id ? 'seg-btn seg-btn-active' : 'seg-btn'}
                  onClick={() => setSelectedKind(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="segmented-control" role="group" aria-label="Participation mode filter">
              {MODE_OPTIONS.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={selectedWorkMode === m ? 'seg-btn seg-btn-active' : 'seg-btn'}
                  onClick={() => setSelectedWorkMode(m)}
                >
                  {m === 'all' ? 'All Modes' : m}
                </button>
              ))}
            </div>
          )}

          <div className="toolbar-right-controls">
            {mode === 'vacancies' && (
              <div className="sort-control">
                <label htmlFor="comp-filter">Package:</label>
                <select
                  id="comp-filter"
                  value={compensationFilter}
                  onChange={(e) => setCompensationFilter(e.target.value)}
                >
                  {COMPENSATION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>{opt.label}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="sort-control">
              <label htmlFor="challenges-sort">Sort:</label>
              <select
                id="challenges-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="recommended">Recommended for You</option>
                <option value="deadline">Nearest Deadline</option>
              </select>
            </div>
          </div>
        </div>

        <div className="pill-tabs" role="tablist" aria-label="Field categories">
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            className={selectedCategory === 'all' ? 'filter-pill filter-pill-active' : 'filter-pill'}
            onClick={() => selectCategory('all')}
          >
            All Fields
            <span className="filter-pill-count mono-num">{counts.all || 0}</span>
          </button>

          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat.id}
              className={selectedCategory === cat.id ? 'filter-pill filter-pill-active' : 'filter-pill'}
              onClick={() => selectCategory(cat.id)}
            >
              <span className={`field-dot field-dot-${cat.id}`} aria-hidden="true" />
              {cat.name}
              <span className="filter-pill-count mono-num">{counts[cat.id] || 0}</span>
            </button>
          ))}
        </div>

        {activeCategoryConfig?.subcategories?.length > 0 && (
          <div className="subcat-row">
            <span className="subcat-label">Subcategory:</span>
            <button
              type="button"
              className={selectedSubcategory === 'all' ? 'subcat-btn subcat-btn-active' : 'subcat-btn'}
              onClick={() => setSelectedSubcategory('all')}
            >
              All
            </button>
            {activeCategoryConfig.subcategories.map((sub) => (
              <button
                key={sub}
                type="button"
                className={selectedSubcategory === sub ? 'subcat-btn subcat-btn-active' : 'subcat-btn'}
                onClick={() => setSelectedSubcategory(sub)}
              >
                {sub}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="section-bar">
        <p className="muted-copy">
          Showing <strong className="mono-num">{filtered.length}</strong> of{' '}
          <strong className="mono-num">{kindScoped.length}</strong>{' '}
          {mode === 'vacancies' ? 'job vacancies & internships' : 'challenges & competitions'}
          {sortBy === 'recommended' ? ' (sorted by Match Score)' : ' (sorted by Nearest Deadline)'}
        </p>
        {(selectedCategory !== 'all' ||
          selectedSubcategory !== 'all' ||
          selectedWorkMode !== 'all' ||
          compensationFilter !== 'all') && (
          <button
            type="button"
            className="link-action-btn"
            onClick={() => {
              setSelectedCategory('all');
              setSelectedSubcategory('all');
              setSelectedWorkMode('all');
              setCompensationFilter('all');
              if (mode === 'all') setSelectedKind('all');
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="cards-grid">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="opp-card skeleton-card">
              <div className="skeleton-line skeleton-short" />
              <div className="skeleton-line skeleton-title" />
              <div className="skeleton-line" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface-card empty-state-card">
          <h3>No matching {mode === 'vacancies' ? 'vacancies' : 'competitions'}</h3>
          <p className="muted-copy">
            Try resetting your field, mode, or top search keyword.
          </p>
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
