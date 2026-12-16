import { useMemo, useState } from 'react';
import { computeReadinessMetrics, formatExplicitDeadlineDate } from '../logic/challengesFilter.js';
import DashboardAiStudio from './DashboardAiStudio.jsx';
import KineticGallery from './KineticGallery.jsx';
import {
  IconBell,
  IconBookOpen,
  IconBriefcase,
  IconCheckSquare,
  IconFourPointStar,
  IconScholarship,
  IconSearch,
  IconSparkles,
  IconUser,
} from './Icons.jsx';

const UNIFIED_TABS = [
  { id: 'all', label: 'All' },
  { id: 'scholarships', label: 'Scholarships' },
  { id: 'vacancies', label: 'Internships & Vacancies' },
  { id: 'competitions', label: 'Events & Hackathons' },
  { id: 'courses', label: 'Free Courses' },
];

/**
 * Mindly-inspired Editorial Dashboard Home Page:
 * - Centered Instrument Serif hero ("A clearer path / for your next move.")
 * - Crisp upward-looking inline SVG silhouette with rim-light shading & canvas fade
 * - Interactive orbiting frosted-glass cards (Scholarships, Challenges, Vacancies, Free Courses, To-Do)
 * - Tilted left ("Readiness & Docs") & right ("Saved & To-Do") cards with curved SVG connectors
 * - Interactive corner elements (Rotating theme toggle stamp, bottom-left counter, bottom-right AI trigger)
 * - Unified Pinterest-style masonry feed directly below the fold
 */
export default function DashboardView({
  user,
  theme = 'light',
  onToggleTheme,
  ranked,
  searchQuery,
  onSearchChange,
  onOpenCommandPalette,
  isLoading,
  feedError = false,
  onRetryFeeds,
  urgentAlerts = [],
  reduceMotion = false,
  onOpenReadiness,
  onRunAudit,
  isAuditing = false,
  onOpenDetails,
  onToggleSave,
  onToggleFavorite,
  onNavigate,
  onOpenChat,
  chatProviderLabel = 'Fast Local Rule Engine',
  sarvamEnvStatus = null,
  llmConfig = {},
  isGeneratingChat = false,
  speakingMessageId = '',
  autoSpeak = false,
  onToggleAutoSpeak,
  onSpeakMessage,
  onStopSpeech,
  onSendMessage,
  onResetChat,
  onRemoveChatSignal,
  onSelectChatModel,
  onSelectTtsModel,
  onSelectLanguage,
}) {
  const [streamTab, setStreamTab] = useState('all');

  const profile = user?.profile || {};
  const profileIncomplete = !profile.fullName || !profile.college || !profile.degreeBranch;
  const metrics = useMemo(() => computeReadinessMetrics(user, ranked), [user, ranked]);

  const savedCount = new Set([
    ...(user?.interaction?.savedIds || []),
    ...(user?.interaction?.favoriteIds || []),
  ]).size;
  const pendingTodosCount = (user?.todos || []).filter((t) => !t.completed).length;

  const tabCounts = useMemo(() => {
    const schol = (ranked.scholarships || []).filter(
      (s) => s.eligibilityStatus !== 'ineligible' && !s.isDismissed
    );
    const vac = (ranked.challenges || []).filter((c) => c.kind === 'vacancy' && !c.isDismissed);
    const comp = (ranked.challenges || []).filter((c) => c.kind === 'competition' && !c.isDismissed);
    const crs = (ranked.courses || []).filter((c) => !c.isDismissed);
    const all = [...schol, ...vac, ...comp, ...crs].sort((a, b) => b.matchScore - a.matchScore);
    return {
      all: all.length,
      scholarships: schol.length,
      vacancies: vac.length,
      competitions: comp.length,
      courses: crs.length,
      pools: { all, scholarships: schol, vacancies: vac, competitions: comp, courses: crs },
    };
  }, [ranked]);

  const totalLiveCount = Math.max(
    23,
    (ranked.scholarships?.length || 0) +
      (ranked.challenges?.length || 0) +
      (ranked.courses?.length || 0)
  );

  const tokens = String(searchQuery || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const visibleOpportunities = useMemo(() => {
    const pool = tabCounts.pools[streamTab] || tabCounts.pools.all;
    return pool.filter((item) => {
      if (tokens.length === 0) return true;
      const text = [
        item.name,
        item.title,
        item.provider,
        item.organizer,
        item.platform,
        item.subcategory,
        item.description,
        item.summary,
        item.matchReason,
        ...(Array.isArray(item.skills) ? item.skills : []),
        ...(Array.isArray(item.tags) ? item.tags : []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return tokens.every((token) => text.includes(token));
    });
  }, [tabCounts, streamTab, tokens]);

  const trackedInterests = user?.chatState?.trackedInterests || [];
  const currentNeeds = user?.chatState?.currentNeeds || [];
  const skillGaps = user?.chatState?.skillGaps || [];
  const potentialSignals = user?.chatState?.potentialSignals || [];
  const strengthAreas = user?.chatState?.strengthAreas || [];
  const targetRoles = user?.chatState?.targetRoles || [];
  const hasChatSignals =
    trackedInterests.length > 0 ||
    currentNeeds.length > 0 ||
    skillGaps.length > 0 ||
    potentialSignals.length > 0 ||
    strengthAreas.length > 0 ||
    targetRoles.length > 0;

  function scrollToFeed() {
    const target = document.getElementById('recommended-feed');
    if (target) {
      target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }
  }

  return (
    <div className="dashboard-page">
      {/* =========================================================
          ABOVE THE FOLD: Mindly-Style Editorial Hero + Silhouette
         ========================================================= */}
      <section className="mindly-hero" aria-label="collect-life Editorial Home">
        {/* Top-Right Rotating Circular Stamp (Interactive Theme Toggle) */}
        <button
          type="button"
          className="mindly-stamp-btn"
          onClick={onToggleTheme}
          title={
            theme === 'dark'
              ? 'Toggle Dark / Light Mode (Currently Dark)'
              : 'Toggle Dark / Light Mode (Currently Light)'
          }
          aria-label="Toggle Dark or Light color mode"
        >
          <svg viewBox="0 0 100 100" className="mindly-stamp-svg" aria-hidden="true">
            <defs>
              <path
                id="mindly-stamp-ring"
                d="M 50, 50 m -36, 0 a 36,36 0 1,1 72,0 a 36,36 0 1,1 -72,0"
              />
            </defs>
            <g className="mindly-stamp-rotator">
              <text className="mindly-stamp-text">
                <textPath href="#mindly-stamp-ring" startOffset="0%">
                  • STAY FOCUSED • GROW EVERYDAY
                </textPath>
              </text>
            </g>
            <path
              className="mindly-stamp-star"
              d="M50 36 L53.2 46.8 L64 50 L53.2 53.2 L50 64 L46.8 53.2 L36 50 L46.8 46.8 Z"
            />
          </svg>
        </button>

        {/* Centered Editorial Header */}
        <div className="mindly-hero-copy">
          <h1 className="editorial-display mindly-hero-title">
            A clearer path
            <br />
            <em>for your next move.</em>
          </h1>
          <p className="mindly-hero-subtitle">
            collect-life brings verified scholarships, hackathons, vacancies, and free courses into
            one calm space.
          </p>
          <div className="mindly-hero-ctas">
            <button
              type="button"
              className="mindly-cta-primary"
              onClick={scrollToFeed}
            >
              <span>Explore Feed</span>
              <span aria-hidden="true">&rarr;</span>
            </button>
            <button
              type="button"
              className="mindly-cta-secondary"
              onClick={onOpenChat}
            >
              <IconFourPointStar size={12} />
              <span>AI Guide (&#8984;J)</span>
            </button>
          </div>
        </div>

        {/* Centerpiece Composition: Curved Connectors + Tilted Cards + Silhouette + Orbiting Cards */}
        <div className="mindly-stage">
          {/* Thin Curved SVG Connector Lines (Desktop) */}
          <svg
            className="mindly-connectors-svg"
            viewBox="0 0 1120 365"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              className="mindly-connector-path"
              d="M 108 130 C 108 232, 185 268, 290 236"
            />
            <path
              className="mindly-connector-path"
              d="M 1012 148 C 1012 248, 925 278, 825 248"
            />
          </svg>

          {/* Left Tilted Card (-rotate-6): Readiness & Docs */}
          <button
            type="button"
            className="mindly-tilted-card mindly-tilted-left"
            onClick={onOpenReadiness}
          >
            <span className="tilted-card-icon-badge" aria-hidden="true">
              <span className="wave-bar wave-bar-1" />
              <span className="wave-bar wave-bar-2" />
              <span className="wave-bar wave-bar-3" />
              <span className="wave-bar wave-bar-4" />
            </span>
            <strong className="tilted-card-title">Readiness &amp; Docs</strong>
            <span className="tilted-card-sub mono-num">
              {metrics.readyCount}/{metrics.totalDocs} docs ready &middot; {metrics.overallPct}% match
            </span>
          </button>

          {/* Right Tilted Card (+rotate-6): Saved & To-Do */}
          <button
            type="button"
            className="mindly-tilted-card mindly-tilted-right"
            onClick={() => onNavigate('saves')}
          >
            <span className="tilted-avatar-stack" aria-hidden="true">
              <span className="stack-dot stack-dot-1">
                {profile.fullName ? profile.fullName[0].toUpperCase() : 'S'}
              </span>
              <span className="stack-dot stack-dot-2">
                <IconScholarship size={11} />
              </span>
              <span className="stack-dot stack-dot-3">
                <IconBriefcase size={11} />
              </span>
              <span className="stack-dot stack-dot-plus">+</span>
            </span>
            <strong className="tilted-card-title">Saved &amp; To-Do</strong>
            <span className="tilted-card-sub mono-num">
              {savedCount} saved &middot; {pendingTodosCount} reminders
            </span>
          </button>

          {/* Central Upward-Looking Photographic Editorial Silhouette */}
          <div className="mindly-silhouette-wrap" aria-hidden="true">
            <img
              src="/assets/hero-silhouette.png"
              alt=""
              className="mindly-silhouette-img"
              loading="eager"
              decoding="async"
            />
          </div>

          {/* Subtle Decorative Translucent Depth Planes (Non-Interactive Spatial Accents) */}
          <div className="orbit-ghost-shard orbit-ghost-left" aria-hidden="true" />
          <div className="orbit-ghost-shard orbit-ghost-right" aria-hidden="true" />

          {/* Interactive Orbiting Frosted-Glass Cards (Curved Arc on Desktop / 2-Col Grid on Mobile) */}
          <div className="mindly-orbit-layer">
            {/* 1. Top-Left Orbit Card: Scholarships */}
            <button
              type="button"
              className="mindly-orbit-card orbit-card-scholarships"
              onClick={() => onNavigate('scholarships')}
            >
              <span className="orbit-icon-pill orbit-icon-lime" aria-hidden="true">
                <IconScholarship size={15} />
              </span>
              <span className="orbit-card-copy">
                <strong>Scholarships</strong>
                <small>{tabCounts.scholarships} matched schemes</small>
              </span>
            </button>

            {/* 2. Center-Front Orbit Card: Challenges */}
            <button
              type="button"
              className="mindly-orbit-card orbit-card-challenges"
              onClick={() => onNavigate('challenges')}
            >
              <span className="orbit-icon-pill orbit-icon-violet" aria-hidden="true">
                <IconSparkles size={15} />
              </span>
              <span className="orbit-card-copy">
                <strong>Challenges</strong>
                <small>{tabCounts.competitions} hackathons &amp; contests</small>
              </span>
            </button>

            {/* 3. Right Orbit Card: Vacancies */}
            <button
              type="button"
              className="mindly-orbit-card orbit-card-vacancies"
              onClick={() => onNavigate('vacancies')}
            >
              <span className="orbit-icon-pill orbit-icon-amber" aria-hidden="true">
                <IconBriefcase size={15} />
              </span>
              <span className="orbit-card-copy">
                <strong>Vacancies</strong>
                <small>{tabCounts.vacancies} internships &amp; roles</small>
              </span>
            </button>

            {/* 4. Lower-Left Dark Frosted Glass Card: Free Courses */}
            <button
              type="button"
              className="mindly-orbit-card mindly-orbit-card-dark orbit-card-courses"
              onClick={() => onNavigate('courses')}
            >
              <span className="orbit-icon-pill orbit-icon-cyan" aria-hidden="true">
                <IconBookOpen size={15} />
              </span>
              <span className="orbit-card-copy">
                <strong>Free Courses</strong>
                <small>{tabCounts.courses} NPTEL &amp; Coursera</small>
              </span>
            </button>

            {/* 5. Lower-Right Dark Frosted Glass Card: To-Do */}
            <button
              type="button"
              className="mindly-orbit-card mindly-orbit-card-dark orbit-card-todos"
              onClick={() => onNavigate('todos')}
            >
              <span className="orbit-icon-pill orbit-icon-rose" aria-hidden="true">
                <IconCheckSquare size={15} />
              </span>
              <span className="orbit-card-copy">
                <strong>To-Do</strong>
                <small>
                  {urgentAlerts.length > 0
                    ? `${urgentAlerts.length} due within 3 days`
                    : `${pendingTodosCount} upcoming deadlines`}
                </small>
              </span>
            </button>
          </div>
        </div>

        {/* Bottom-Left & Bottom-Right Interactive Corner Elements */}
        <div className="mindly-hero-corners">
          <button
            type="button"
            className="mindly-bottom-left"
            onClick={scrollToFeed}
          >
            <span className="corner-hairline" aria-hidden="true" />
            <span className="corner-counter-copy">
              <strong className="mono-num">{totalLiveCount}+</strong> live opportunities updated daily
            </span>
            <span className="corner-icon-stack" aria-hidden="true">
              <span className="corner-dot corner-dot-emerald">
                <IconScholarship size={11} />
              </span>
              <span className="corner-dot corner-dot-violet">
                <IconSparkles size={11} />
              </span>
              <span className="corner-dot corner-dot-amber">
                <IconBriefcase size={11} />
              </span>
              <span className="corner-dot corner-dot-cyan">
                <IconBookOpen size={11} />
              </span>
              <span className="corner-dot corner-dot-plus">+</span>
            </span>
          </button>

          <button
            type="button"
            className="mindly-bottom-right"
            onClick={onOpenChat}
          >
            <span className="corner-star-row" aria-hidden="true">
              <IconFourPointStar size={14} />
            </span>
            <span className="corner-hairline" aria-hidden="true" />
            <span className="corner-tagline">
              Less chaos.
              <br />
              More clarity.
            </span>
          </button>
        </div>
      </section>

      {/* =========================================================
          CHATGPT / GEMINI-STYLE AI COMPANION & VOICE AGENT STUDIO
         ========================================================= */}
      <DashboardAiStudio
        user={user}
        chatMessages={user?.chatMessages || []}
        chatState={user?.chatState || {}}
        activeProviderLabel={chatProviderLabel}
        sarvamEnvStatus={sarvamEnvStatus}
        llmConfig={llmConfig}
        isGenerating={isGeneratingChat}
        speakingMessageId={speakingMessageId}
        autoSpeak={autoSpeak}
        onToggleAutoSpeak={onToggleAutoSpeak}
        onSpeakMessage={onSpeakMessage}
        onStopSpeech={onStopSpeech}
        onSendMessage={onSendMessage}
        onResetChat={onResetChat}
        onRemoveSignal={onRemoveChatSignal}
        onOpenRecommendation={(id) => {
          const hit =
            ranked.scholarships?.find((s) => s.id === id) ||
            ranked.challenges?.find((c) => c.id === id) ||
            ranked.courses?.find((c) => c.id === id);
          if (hit) onOpenDetails?.(hit);
        }}
        onSelectChatModel={onSelectChatModel}
        onSelectTtsModel={onSelectTtsModel}
        onSelectLanguage={onSelectLanguage}
        onOpenSidePanel={onOpenChat}
      />

      {/* =========================================================
          BELOW THE FOLD: Unified Recommended For You Masonry Feed
         ========================================================= */}
      <section id="recommended-feed" className="below-fold-feed" aria-label="Recommended for You">
        {/* Urgent Deadlines & Profile Nudge sit cleanly below the hero fold */}
        {(user?.settings?.inAppReminders ?? true) && urgentAlerts.length > 0 && (
          <div className="urgent-reminder-banner" role="status">
            <div className="urgent-reminder-left">
              <span className="urgent-bell-pill">
                <IconBell size={14} />
                <span className="mono-num">{urgentAlerts.length} DUE &le; 3 DAYS</span>
              </span>
              <div className="urgent-list-inline">
                <strong>
                  {urgentAlerts.length} deadline{urgentAlerts.length === 1 ? '' : 's'} within 3 days:
                </strong>{' '}
                <span>
                  {urgentAlerts
                    .map(
                      (a) =>
                        `${a.title} (${a.daysLeft === 0 ? 'Closes today' : `${a.daysLeft}d left`} · ${formatExplicitDeadlineDate(a.dueDate) || a.dueDate})`
                    )
                    .join(' · ')}
                </span>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-pill btn-sm"
              onClick={() => onNavigate('todos')}
            >
              Review Reminders &rarr;
            </button>
          </div>
        )}

        {profileIncomplete && (
          <div className="alert-banner alert-info" role="note">
            <span>
              <IconUser size={14} /> <strong>Complete your profile</strong> (name, college, and branch) for sharper matching.
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-pill btn-sm"
              onClick={() => onNavigate('profile')}
            >
              Edit Profile &rarr;
            </button>
          </div>
        )}

        <div className="feed-header-row">
          <div>
            <span className="kicker-text">Personalized Feed</span>
            <h2 className="editorial-serif-sub feed-section-title">Recommended for You</h2>
            <p className="muted-copy">
              Ranked by your credentials, saved items, and AI Guide signals ({visibleOpportunities.length} matches)
            </p>
          </div>

          <div className="feed-tools-row">
            <div className="inline-search-box">
              <IconSearch size={15} />
              <label htmlFor="dashboard-feed-search" className="sr-only">
                Filter recommended opportunities
              </label>
              <input
                id="dashboard-feed-search"
                type="search"
                placeholder="Search opportunities, skills, or press ⌘K..."
                value={searchQuery}
                onChange={(e) => onSearchChange?.(e.target.value)}
              />
              <button
                type="button"
                className="cmd-k-trigger"
                onClick={onOpenCommandPalette}
                title="Open Quick Command Search (⌘K)"
              >
                <kbd className="kbd-hint mono-num">&#8984;K</kbd>
              </button>
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-pill btn-sm"
              disabled={isAuditing}
              onClick={onRunAudit}
            >
              <IconSparkles size={14} />
              {isAuditing ? 'Updating...' : 'Next Steps'}
            </button>
          </div>
        </div>

        {hasChatSignals && (
          <div className="active-signals-strip" style={{ borderTop: 'none', paddingTop: 0 }}>
            <span className="signals-badge-title">
              <IconSparkles size={13} /> Active AI Guide Signals:
            </span>
            {[
              ...potentialSignals.map((s) => ({ key: `pot-${s}`, label: `Potential: ${s}` })),
              ...targetRoles.map((s) => ({ key: `role-${s}`, label: `Target: ${s}` })),
              ...trackedInterests.map((s) => ({ key: `int-${s}`, label: s })),
              ...strengthAreas.map((s) => ({ key: `str-${s}`, label: `Strength: ${s}` })),
              ...skillGaps.map((s) => ({ key: `gap-${s}`, label: `Learn: ${s}` })),
              ...currentNeeds.map((s) => ({ key: `need-${s}`, label: s })),
            ]
              .slice(0, 9)
              .map((sig) => (
                <span key={sig.key} className="mini-signal-pill">
                  {sig.label}
                </span>
              ))}
          </div>
        )}

        <div className="filter-toolbar surface-card">
          <div className="pill-tabs" role="tablist" aria-label="Opportunity stream categories">
            {UNIFIED_TABS.map((tab) => {
              const isSelected = streamTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={isSelected ? 'filter-pill filter-pill-active' : 'filter-pill'}
                  onClick={() => setStreamTab(tab.id)}
                >
                  {tab.label}
                  <span className="filter-pill-count mono-num">{tabCounts[tab.id] || 0}</span>
                </button>
              );
            })}
          </div>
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
        ) : visibleOpportunities.length === 0 ? (
          <div className="surface-card empty-state-card">
            <h3>No matching opportunities</h3>
            <p className="muted-copy">
              Try clearing your search or switching category tabs above.
            </p>
            {(streamTab !== 'all' || searchQuery) && (
              <button
                type="button"
                className="btn btn-secondary btn-pill btn-sm"
                onClick={() => {
                  setStreamTab('all');
                  onSearchChange?.('');
                }}
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <KineticGallery
            items={visibleOpportunities}
            batchSize={9}
            reduceMotion={reduceMotion}
            hasError={feedError}
            onRetry={onRetryFeeds}
            onOpenDetails={onOpenDetails}
            onToggleSave={onToggleSave}
            onToggleFavorite={onToggleFavorite}
          />
        )}
      </section>
    </div>
  );
}
