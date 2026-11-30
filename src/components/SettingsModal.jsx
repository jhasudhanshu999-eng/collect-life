import { useEffect } from 'react';
import { IconX } from './Icons.jsx';

/**
 * Settings Modal: Theme toggle, Reduce Motion accessibility toggle,
 * 3-Day In-App & SNS Email Digest preferences, Auto-Refresh, Reset Chat Memory,
 * Export My Data (JSON), and Sign Out.
 */
export default function SettingsModal({
  isOpen,
  theme,
  user,
  onToggleTheme,
  onUpdateSettings,
  onResetChatMemory,
  onExportData,
  onSignOut,
  onClose,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    function handleEsc(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const autoRefresh = user?.settings?.autoRefreshFeed ?? true;
  const inAppReminders = user?.settings?.inAppReminders ?? true;
  const reduceMotion = Boolean(user?.settings?.reduceMotion);
  const snsDigestEnabled = Boolean(user?.settings?.snsDigestEnabled);
  const snsEmail = user?.settings?.snsEmail ?? user?.email ?? '';

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="modal-header">
          <div>
            <span className="kicker-text">Account &amp; Accessibility</span>
            <h2 id="settings-title" className="editorial-serif-sub">Settings</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close settings">
            <IconX />
          </button>
        </div>

        <div className="settings-list">
          <div className="setting-row">
            <div>
              <strong>Visual Mode</strong>
              <p className="muted-copy">Switch between Editorial Light (#FAF9F6) and Spatial Dark (#070709).</p>
            </div>
            <button type="button" className="btn btn-secondary btn-pill btn-sm" onClick={onToggleTheme}>
              {theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
            </button>
          </div>

          <div className="setting-row">
            <div>
              <strong>Reduce Motion</strong>
              <p className="muted-copy">Disable 3D card tilt and scroll motion effects.</p>
            </div>
            <label className="switch-label">
              <input
                type="checkbox"
                checked={reduceMotion}
                onChange={(e) => onUpdateSettings({ reduceMotion: e.target.checked })}
              />
              <span>{reduceMotion ? 'Reduced' : 'Full 3D'}</span>
            </label>
          </div>

          <div className="setting-row">
            <div>
              <strong>3-Day In-App Deadline Banners</strong>
              <p className="muted-copy">Show urgent alerts on Dashboard &amp; To-Do list within 3 days.</p>
            </div>
            <label className="switch-label">
              <input
                type="checkbox"
                checked={inAppReminders}
                onChange={(e) => onUpdateSettings({ inAppReminders: e.target.checked })}
              />
              <span>{inAppReminders ? 'Enabled' : 'Muted'}</span>
            </label>
          </div>

          <div className="setting-row setting-row-col">
            <div className="setting-row-top">
              <div>
                <strong>Amazon SNS Email Digest (Free Tier)</strong>
                <p className="muted-copy">
                  Email alerts when high-priority deadlines are 3 days away (1,000 free emails/mo).
                </p>
              </div>
              <label className="switch-label">
                <input
                  type="checkbox"
                  checked={snsDigestEnabled}
                  onChange={(e) => onUpdateSettings({ snsDigestEnabled: e.target.checked })}
                />
                <span>{snsDigestEnabled ? 'Subscribed' : 'Off'}</span>
              </label>
            </div>
            {snsDigestEnabled && (
              <div className="sns-email-field">
                <label htmlFor="sns-email-input" className="sr-only">SNS Digest Email</label>
                <input
                  id="sns-email-input"
                  type="email"
                  value={snsEmail}
                  placeholder="student@college.edu"
                  onChange={(e) => onUpdateSettings({ snsEmail: e.target.value })}
                />
              </div>
            )}
          </div>

          <div className="setting-row">
            <div>
              <strong>Feed Auto-Refresh</strong>
              <p className="muted-copy">Fetch latest S3 / CloudFront JSON feeds when opening workspace.</p>
            </div>
            <label className="switch-label">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => onUpdateSettings({ autoRefreshFeed: e.target.checked })}
              />
              <span>{autoRefresh ? 'Enabled' : 'Manual'}</span>
            </label>
          </div>

          <div className="setting-row">
            <div>
              <strong>Reset Guide Preferences</strong>
              <p className="muted-copy">Clear tracked interests &amp; skill goals from AI Study &amp; Opportunity Guide.</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-pill btn-sm"
              onClick={onResetChatMemory}
            >
              Reset Memory
            </button>
          </div>

          <div className="setting-row">
            <div>
              <strong>Export My Data (JSON)</strong>
              <p className="muted-copy">Download credentials, saves, pipeline, todos &amp; chat state.</p>
            </div>
            <button type="button" className="btn btn-secondary btn-pill btn-sm" onClick={onExportData}>
              Export JSON
            </button>
          </div>
        </div>

        <div className="settings-footer">
          <button type="button" className="btn btn-danger btn-pill" onClick={onSignOut}>
            Sign Out
          </button>
          <button type="button" className="btn btn-primary btn-pill" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
