import { useMemo, useState } from 'react';
import { PIPELINE_STAGES } from '../config/challengeCategories.js';
import KineticGallery from './KineticGallery.jsx';

const SAVE_TABS = [
  { id: 'all', label: 'All Saved' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'courses', label: 'Courses' },
  { id: 'pipeline', label: 'Application Pipeline' },
];

/**
 * Dedicated "My Saves" section with All Saved, Favorites, Courses tabs
 * and interactive 4-stage Application Pipeline (Saved -> In Progress -> Applied -> Result).
 */
export default function SavesView({
  user,
  ranked,
  searchQuery,
  reduceMotion = false,
  onOpenDetails,
  onToggleSave,
  onToggleFavorite,
  onSetPipelineStatus,
  onNavigate,
}) {
  const [activeTab, setActiveTab] = useState('all');

  const savedSet = new Set(user?.interaction?.savedIds || []);
  const favSet = new Set(user?.interaction?.favoriteIds || []);
  const statusMap = user?.interaction?.applicationStatuses || {};

  const allItems = useMemo(
    () => [
      ...(ranked.scholarships || []),
      ...(ranked.challenges || []),
      ...(ranked.courses || []),
    ],
    [ranked]
  );

  const tokens = String(searchQuery || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const matchesSearch = (item) => {
    if (tokens.length === 0) return true;
    const text = [
      item.name,
      item.title,
      item.provider,
      item.organizer,
      item.platform,
      item.matchReason,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return tokens.every((t) => text.includes(t));
  };

  const allSavedItems = useMemo(
    () =>
      allItems.filter(
        (item) =>
          (savedSet.has(item.id) || favSet.has(item.id) || Boolean(statusMap[item.id])) &&
          matchesSearch(item)
      ),
    [allItems, savedSet, favSet, statusMap, tokens]
  );

  const favoriteItems = useMemo(
    () => allItems.filter((item) => favSet.has(item.id) && matchesSearch(item)),
    [allItems, favSet, tokens]
  );

  const savedCourseItems = useMemo(
    () =>
      (ranked.courses || []).filter(
        (c) => (savedSet.has(c.id) || favSet.has(c.id) || Boolean(statusMap[c.id])) && matchesSearch(c)
      ),
    [ranked.courses, savedSet, favSet, statusMap, tokens]
  );

  const pipelineGroups = useMemo(() => {
    const groups = {
      saved: [],
      in_progress: [],
      applied: [],
      result: [],
    };

    for (const item of allSavedItems) {
      const st = statusMap[item.id] || 'saved';
      if (groups[st]) {
        groups[st].push(item);
      } else {
        groups.saved.push(item);
      }
    }
    return groups;
  }, [allSavedItems, statusMap]);

  const tabCounts = {
    all: allSavedItems.length,
    favorites: favoriteItems.length,
    courses: savedCourseItems.length,
    pipeline: allSavedItems.length,
  };

  const activeGridItems =
    activeTab === 'favorites'
      ? favoriteItems
      : activeTab === 'courses'
        ? savedCourseItems
        : allSavedItems;

  return (
    <div className="view-stack">
      <div className="filter-toolbar surface-card">
        <div className="toolbar-top-row">
          <div className="pill-tabs" role="tablist" aria-label="My Saves tabs">
            {SAVE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={activeTab === tab.id ? 'filter-pill filter-pill-active' : 'filter-pill'}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
                <span className="filter-pill-count mono-num">{tabCounts[tab.id]}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {activeTab === 'pipeline' ? (
        allSavedItems.length === 0 ? (
          <div className="surface-card empty-state-card">
            <h3>Your Application Pipeline is empty</h3>
            <p className="muted-copy">
              Heart or bookmark any scholarship, event, job, or course to track progress across Saved → In Progress → Applied → Result.
            </p>
            <button type="button" className="btn btn-primary btn-pill btn-sm" onClick={() => onNavigate('dashboard')}>
              Explore Opportunities
            </button>
          </div>
        ) : (
          <div className="pipeline-board">
            {PIPELINE_STAGES.map((stage) => {
              const stageItems = pipelineGroups[stage.id] || [];
              return (
                <section key={stage.id} className="surface-card pipeline-column">
                  <header className="pipeline-col-head">
                    <span className={`pipeline-stage-dot pipeline-dot-${stage.tone}`} />
                    <h4>{stage.label}</h4>
                    <span className="mono-num pipeline-col-count">{stageItems.length}</span>
                  </header>

                  <div className="pipeline-cards">
                    {stageItems.length === 0 ? (
                      <p className="pipeline-empty-hint">No items in {stage.label}</p>
                    ) : (
                      stageItems.map((item) => {
                        const title = item.name || item.title;
                        const org = item.provider || item.organizer || item.platform;
                        return (
                          <div key={item.id} className="pipeline-item-card">
                            <div className="pipeline-item-top">
                              <span className="match-badge mono-num">{item.matchScore}%</span>
                              <span className="mono-num pipeline-deadline">
                                {item.deadline || item.duration || 'Open'}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="pipeline-item-title-btn"
                              onClick={() => onOpenDetails(item)}
                            >
                              {title}
                            </button>
                            <small className="pipeline-item-org">{org}</small>

                            <div className="pipeline-stage-select-row">
                              <label htmlFor={`stage-${item.id}`} className="sr-only">
                                Pipeline stage for {title}
                              </label>
                              <select
                                id={`stage-${item.id}`}
                                value={statusMap[item.id] || 'saved'}
                                onChange={(e) => onSetPipelineStatus(item.id, e.target.value)}
                              >
                                {PIPELINE_STAGES.map((st) => (
                                  <option key={st.id} value={st.id}>{st.label}</option>
                                ))}
                              </select>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )
      ) : activeGridItems.length === 0 ? (
        <div className="surface-card empty-state-card">
          <h3>
            {activeTab === 'favorites'
              ? 'No favorited items yet'
              : activeTab === 'courses'
                ? 'No saved free courses yet'
                : 'No saved opportunities yet'}
          </h3>
          <p className="muted-copy">
            Click the Heart or Save button on any card across Scholarships, Challenges, Vacancies, or Courses.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-pill btn-sm"
            onClick={() => onNavigate(activeTab === 'courses' ? 'courses' : 'dashboard')}
          >
            Browse {activeTab === 'courses' ? 'Free Courses' : 'Dashboard'}
          </button>
        </div>
      ) : (
        <KineticGallery
          items={activeGridItems}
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
