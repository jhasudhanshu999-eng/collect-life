import { useMemo, useState } from 'react';
import {
  CHALLENGE_CATEGORIES,
  COURSE_DIFFICULTIES,
  COURSE_PLATFORMS,
} from '../config/challengeCategories.js';
import KineticGallery from './KineticGallery.jsx';

/**
 * Kinetic Free Skill Courses section curating 100% free courses from
 * NPTEL / SWAYAM, Coursera (Free/Audit), freeCodeCamp, MIT OpenCourseWare, and Harvard CS50.
 */
export default function CoursesView({
  courses = [],
  profile,
  searchQuery,
  isLoading,
  reduceMotion = false,
  onOpenDetails,
  onToggleSave,
  onToggleFavorite,
}) {
  const [selectedField, setSelectedField] = useState('all');
  const [selectedPlatform, setSelectedPlatform] = useState('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState('all');
  const [freeCertOnly, setFreeCertOnly] = useState(false);

  const tokens = String(searchQuery || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const filtered = useMemo(() => {
    return courses.filter((course) => {
      if (selectedField !== 'all' && course.categoryId !== selectedField) return false;
      if (selectedPlatform !== 'all' && course.platform !== selectedPlatform) return false;
      if (selectedDifficulty !== 'all' && course.difficulty !== selectedDifficulty) return false;
      if (freeCertOnly && !course.certificateFree) return false;

      if (tokens.length > 0) {
        const text = [
          course.title,
          course.platform,
          course.provider,
          course.difficulty,
          course.summary,
          course.certificateType,
          ...(course.skills || []),
          ...(course.tags || []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!tokens.every((t) => text.includes(t))) return false;
      }
      return true;
    });
  }, [courses, selectedField, selectedPlatform, selectedDifficulty, freeCertOnly, tokens]);

  const fieldCounts = useMemo(() => {
    const map = { all: courses.length };
    for (const c of courses) {
      map[c.categoryId] = (map[c.categoryId] || 0) + 1;
    }
    return map;
  }, [courses]);

  return (
    <div className="view-stack">
      <section className="surface-card courses-hero-banner">
        <div>
          <span className="kicker-text">100% Free Learning Tracks · $0 Tuition</span>
          <h2 className="editorial-serif-sub">
            Curated free courses ranked for {profile?.degreeBranch || profile?.course || 'your goals'}
          </h2>
          <p className="muted-copy">
            NPTEL / SWAYAM (IITs &amp; IISc), Coursera Free Audit, freeCodeCamp, MIT OpenCourseWare &amp; Harvard CS50.
          </p>
        </div>
        <label className="switch-label">
          <input
            type="checkbox"
            checked={freeCertOnly}
            onChange={(e) => setFreeCertOnly(e.target.checked)}
          />
          <span>Free Certificate Only</span>
        </label>
      </section>

      <div className="filter-toolbar surface-card">
        <div className="toolbar-top-row">
          <div className="segmented-control" role="group" aria-label="Difficulty filter">
            <button
              type="button"
              className={selectedDifficulty === 'all' ? 'seg-btn seg-btn-active' : 'seg-btn'}
              onClick={() => setSelectedDifficulty('all')}
            >
              All Levels
            </button>
            {COURSE_DIFFICULTIES.map((diff) => (
              <button
                key={diff}
                type="button"
                className={selectedDifficulty === diff ? 'seg-btn seg-btn-active' : 'seg-btn'}
                onClick={() => setSelectedDifficulty(diff)}
              >
                {diff}
              </button>
            ))}
          </div>

          <div className="sort-control">
            <label htmlFor="course-platform-select">Platform:</label>
            <select
              id="course-platform-select"
              value={selectedPlatform}
              onChange={(e) => setSelectedPlatform(e.target.value)}
            >
              <option value="all">All Free Platforms</option>
              {COURSE_PLATFORMS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="pill-tabs" role="tablist" aria-label="Course fields">
          <button
            type="button"
            role="tab"
            aria-selected={selectedField === 'all'}
            className={selectedField === 'all' ? 'filter-pill filter-pill-active' : 'filter-pill'}
            onClick={() => setSelectedField('all')}
          >
            All Fields
            <span className="filter-pill-count mono-num">{fieldCounts.all || 0}</span>
          </button>
          {CHALLENGE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selectedField === cat.id}
              className={selectedField === cat.id ? 'filter-pill filter-pill-active' : 'filter-pill'}
              onClick={() => setSelectedField(cat.id)}
            >
              <span className={`field-dot field-dot-${cat.id}`} aria-hidden="true" />
              {cat.name}
              <span className="filter-pill-count mono-num">{fieldCounts[cat.id] || 0}</span>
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
          <h3>No free courses match these filters</h3>
          <p className="muted-copy">Try selecting &ldquo;All Free Platforms&rdquo; or clearing filters.</p>
          <button
            type="button"
            className="btn btn-secondary btn-pill btn-sm"
            onClick={() => {
              setSelectedField('all');
              setSelectedPlatform('all');
              setSelectedDifficulty('all');
              setFreeCertOnly(false);
            }}
          >
            Reset Course Filters
          </button>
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
