import { useEffect, useState } from 'react';
import {
  saveLlmConfig,
  testEnvSarvamConnection,
  testProviderConnection,
} from '../services/llmRouter.js';
import { IconCheck, IconPlus, IconTrash, IconX } from './Icons.jsx';

const SARVAM_MODELS = [
  { id: 'sarvam-105b', label: 'sarvam-105b (Recommended Flagship)' },
  { id: 'sarvam-105b-conversations', label: 'sarvam-105b-conversations (Voice Agent)' },
  { id: 'glm5.3-flash', label: 'glm5.3-flash (Fast)' },
  { id: 'gemma4', label: 'gemma4 (Balanced)' },
  { id: 'deepseekv4.1-flash-1017', label: 'deepseekv4.1-flash-1017 (Coding)' },
];

/**
 * Settings Modal: Visual theme, Reduce Motion, local Deadline Preferences,
 * Sarvam AI API Key manager (UI keys + `.env` status), Reset Chat Memory, Export JSON, Sign Out.
 */
export default function SettingsModal({
  isOpen,
  theme,
  user,
  llmConfig,
  sarvamEnvStatus = { proxyAvailable: false, envKeysCount: 0, defaultModel: 'sarvam-105b' },
  onUpdateLlmConfig,
  onToggleTheme,
  onUpdateSettings,
  onResetChatMemory,
  onExportData,
  onSignOut,
  onClose,
}) {
  const [sarvamLabel, setSarvamLabel] = useState('Sarvam Key');
  const [sarvamModel, setSarvamModel] = useState('sarvam-105b');
  const [sarvamApiKey, setSarvamApiKey] = useState('');
  const [keyTestMap, setKeyTestMap] = useState({});
  const [testingKeyId, setTestingKeyId] = useState('');
  const [envTest, setEnvTest] = useState(null);
  const [testingEnv, setTestingEnv] = useState(false);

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
  const providers = Array.isArray(llmConfig?.providers) ? llmConfig.providers : [];
  const envKeysCount = Number(sarvamEnvStatus?.envKeysCount || 0);

  function commitProviders(nextProviders) {
    const saved = saveLlmConfig({
      ...(llmConfig || {}),
      providers: nextProviders,
    });
    onUpdateLlmConfig?.(saved);
  }

  function handleAddSarvamKey(e) {
    e.preventDefault();
    const cleanKey = sarvamApiKey.trim();
    if (!cleanKey) return;
    const nextEntry = {
      id: `sarvam-${Date.now()}`,
      preset: 'sarvam',
      name: sarvamLabel.trim() || `Sarvam AI #${providers.length + 1}`,
      endpoint: 'https://api.sarvam.ai/v2/chat/completions',
      model: sarvamModel,
      apiKey: cleanKey,
      enabled: true,
      createdAt: new Date().toISOString(),
    };
    commitProviders([...providers, nextEntry]);
    setSarvamApiKey('');
    setSarvamLabel(`Sarvam Key #${providers.length + 2}`);
  }

  function handleToggleKey(id) {
    commitProviders(providers.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p)));
  }

  function handleRemoveKey(id) {
    commitProviders(providers.filter((p) => p.id !== id));
  }

  async function handleTestUiKey(prov) {
    setTestingKeyId(prov.id);
    const res = await testProviderConnection(prov);
    setKeyTestMap((prev) => ({ ...prev, [prov.id]: res }));
    setTestingKeyId('');
  }

  async function handleTestEnv() {
    setTestingEnv(true);
    const res = await testEnvSarvamConnection(sarvamEnvStatus?.defaultModel || 'sarvam-105b');
    setEnvTest(res);
    setTestingEnv(false);
  }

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
            <span className="kicker-text">Account, Sarvam AI &amp; Accessibility</span>
            <h2 id="settings-title" className="editorial-serif-sub">Settings</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close settings">
            <IconX />
          </button>
        </div>

        <div className="settings-list">
          <div className="setting-row setting-row-col">
            <div className="setting-row-top">
              <div>
                <strong>Sarvam AI API Keys (Study Guide &amp; Audit)</strong>
                <p className="muted-copy">
                  {envKeysCount > 0
                    ? `${envKeysCount} key(s) active in .env (${sarvamEnvStatus.defaultModel}). You can also add fallback UI keys below.`
                    : 'Add one or more Sarvam API keys below, or set SARVAM_API_KEY in collect-life-local/.env.'}
                </p>
              </div>
              {envKeysCount > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary btn-pill btn-sm"
                  disabled={testingEnv}
                  onClick={handleTestEnv}
                >
                  {testingEnv ? 'Testing...' : 'Test .env Key'}
                </button>
              )}
            </div>

            {envTest && (
              <span className={`test-result-pill ${envTest.ok ? 'is-ok' : 'is-fail'}`}>
                {envTest.ok ? (
                  <>
                    <IconCheck size={12} /> .env Connected ({envTest.latencyMs}ms): &quot;{envTest.reply}&quot;
                  </>
                ) : (
                  envTest.error
                )}
              </span>
            )}

            <form className="sarvam-mini-form" onSubmit={handleAddSarvamKey}>
              <input
                type="text"
                aria-label="Key label"
                value={sarvamLabel}
                onChange={(e) => setSarvamLabel(e.target.value)}
                placeholder="Label (e.g. Personal Sarvam)"
              />
              <select
                aria-label="Sarvam model"
                value={sarvamModel}
                onChange={(e) => setSarvamModel(e.target.value)}
              >
                {SARVAM_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <input
                type="password"
                aria-label="Sarvam API key"
                value={sarvamApiKey}
                onChange={(e) => setSarvamApiKey(e.target.value)}
                placeholder="Paste Sarvam API subscription key..."
              />
              <button type="submit" className="btn btn-primary btn-pill btn-sm">
                <IconPlus size={13} /> Add Key
              </button>
            </form>

            {providers.length > 0 && (
              <div className="sarvam-key-list">
                {providers.map((prov, index) => {
                  const test = keyTestMap[prov.id];
                  const masked = prov.apiKey
                    ? `${prov.apiKey.slice(0, 4)}••••${prov.apiKey.slice(-4)}`
                    : 'Not set';
                  return (
                    <div key={prov.id} className="sarvam-key-row">
                      <div className="sarvam-key-meta">
                        <strong>#{index + 1} {prov.name}</strong>
                        <span className="muted-copy mono-num">{prov.model} · {masked}</span>
                        {test && (
                          <span className={`test-result-pill ${test.ok ? 'is-ok' : 'is-fail'}`}>
                            {test.ok ? `OK (${test.latencyMs}ms)` : test.error}
                          </span>
                        )}
                      </div>
                      <div className="sarvam-key-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-pill btn-sm"
                          disabled={testingKeyId === prov.id}
                          onClick={() => handleTestUiKey(prov)}
                        >
                          {testingKeyId === prov.id ? '...' : 'Test'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-pill btn-sm"
                          onClick={() => handleToggleKey(prov.id)}
                        >
                          {prov.enabled ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Remove ${prov.name}`}
                          onClick={() => handleRemoveKey(prov.id)}
                        >
                          <IconTrash size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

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
                <strong>Deadline Email Digest Preference (Local)</strong>
                <p className="muted-copy">
                  Save a reminder email preference locally alongside 3-day in-app alerts &amp; .ics exports.
                </p>
              </div>
              <label className="switch-label">
                <input
                  type="checkbox"
                  checked={snsDigestEnabled}
                  onChange={(e) => onUpdateSettings({ snsDigestEnabled: e.target.checked })}
                />
                <span>{snsDigestEnabled ? 'Saved' : 'Off'}</span>
              </label>
            </div>
            {snsDigestEnabled && (
              <div className="sns-email-field">
                <label htmlFor="sns-email-input" className="sr-only">Digest Email</label>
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
              <p className="muted-copy">Fetch latest local JSON feeds (public/data/) when opening workspace.</p>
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
