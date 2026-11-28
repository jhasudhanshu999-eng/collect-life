import { useEffect, useState } from 'react';
import ProfileForm from './components/ProfileForm.jsx';
import { fetchScholarships } from './services/api.js';
import {
  getAlmostEligibleScholarships,
  getDaysLeft,
  isExpired,
  matchScholarships,
  sortByNearestDeadline,
} from './logic/matcher.js';

export default function App() {
  // All data stays in React state (no localStorage)
  const [scholarships, setScholarships] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [profile, setProfile] = useState(null);
  const [matchedResults, setMatchedResults] = useState([]);
  const [almostResults, setAlmostResults] = useState([]);
  const [hiddenExpiredCount, setHiddenExpiredCount] = useState(0);

  async function loadData() {
    setIsLoading(true);
    setLoadError('');
    try {
      const data = await fetchScholarships();
      setScholarships(Array.isArray(data) ? data : []);
    } catch (error) {
      setLoadError(error?.message || 'Unable to load scholarships right now.');
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function handleProfileSubmit(submittedProfile) {
    setProfile(submittedProfile);

    const allMatches = matchScholarships(submittedProfile, scholarships);
    const activeMatches = sortByNearestDeadline(
      allMatches.filter((item) => !isExpired(item.deadline))
    );
    const expiredMatchesCount = allMatches.length - activeMatches.length;

    const allAlmost = getAlmostEligibleScholarships(submittedProfile, scholarships);
    const activeAlmost = sortByNearestDeadline(
      allAlmost.filter((item) => !isExpired(item.deadline))
    );

    setMatchedResults(activeMatches);
    setAlmostResults(activeAlmost);
    setHiddenExpiredCount(expiredMatchesCount);
  }

  function handleReset() {
    setProfile(null);
    setMatchedResults([]);
    setAlmostResults([]);
    setHiddenExpiredCount(0);
  }

  return (
    <div className="app-shell">
      <div className="tricolor-strip" aria-hidden="true" />

      <header className="app-header">
        <div className="container header-inner">
          <div>
            <span className="badge-pill">Techfest IIT Bombay &times; AWS Campus to Cloud</span>
            <h1>Scholarship Finder</h1>
            <p className="tagline">
              Enter your profile once. Discover Indian scholarships you actually qualify for.
            </p>
          </div>
        </div>
      </header>

      <main className="container main-content">
        <div className="sample-notice" role="note">
          <strong>Demo Data Notice:</strong> Currently showing 10 sample placeholder schemes (
          <code>sample: true</code>) for testing. Replace <code>src/data/scholarships.json</code>{' '}
          with verified schemes from official portals before launch.
        </div>

        {loadError && (
          <div className="error-banner" role="alert">
            <span>{loadError}</span>
            <button type="button" className="btn btn-secondary" onClick={loadData}>
              Retry
            </button>
          </div>
        )}

        <ProfileForm
          initialProfile={profile}
          isLoading={isLoading}
          onSubmit={handleProfileSubmit}
          onReset={handleReset}
        />

        {/* Step 1 verification preview (Step 2 will replace this with ScholarshipList & Cards) */}
        {profile && (
          <section className="card preview-card" aria-live="polite">
            <div className="section-header">
              <h2>
                {profile.name ? `Matches for ${profile.name}` : 'Your Step 1 Match Preview'}
              </h2>
              <p className="muted-text">
                Found <strong>{matchedResults.length}</strong> eligible scholarship
                {matchedResults.length === 1 ? '' : 's'} and{' '}
                <strong>{almostResults.length}</strong> almost-eligible option
                {almostResults.length === 1 ? '' : 's'}
                {hiddenExpiredCount > 0
                  ? ` (${hiddenExpiredCount} expired scheme hidden)`
                  : ''}
                .
              </p>
            </div>

            {matchedResults.length === 0 ? (
              <p className="empty-preview">
                No active sample scholarships matched all 6 rules for this profile. Try adjusting
                income, marks, or state, or check the almost-eligible section below.
              </p>
            ) : (
              <ul className="preview-list">
                {matchedResults.map((item) => {
                  const daysLeft = getDaysLeft(item.deadline);
                  return (
                    <li key={item.id} className="preview-item">
                      <div className="preview-item-top">
                        <strong>{item.name}</strong>
                        <span
                          className={
                            daysLeft !== null && daysLeft < 15
                              ? 'days-badge days-urgent'
                              : 'days-badge'
                          }
                        >
                          {daysLeft === 0 ? 'Closes today' : `${daysLeft} days left`} (
                          {item.deadline})
                        </span>
                      </div>
                      <p className="muted-text">{item.provider}</p>
                      <ul className="reason-list">
                        {item.reasons.map((reason, idx) => (
                          <li key={idx}>{reason}</li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            )}

            {almostResults.length > 0 && (
              <div className="almost-preview">
                <h3>Almost Eligible (Missed by 1 Rule)</h3>
                <ul className="preview-list">
                  {almostResults.map((item) => (
                    <li key={item.id} className="preview-item preview-item-almost">
                      <strong>{item.name}</strong>
                      <p className="fail-reason">Missed because: {item.failedReason}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
