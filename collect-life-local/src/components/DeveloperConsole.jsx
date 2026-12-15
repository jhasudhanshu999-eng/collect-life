import { useState } from 'react';
import {
  PROVIDER_PRESETS,
  loadLlmConfig,
  saveLlmConfig,
  testEnvSarvamConnection,
  testProviderConnection,
} from '../services/llmRouter.js';
import {
  IconCheck,
  IconMoon,
  IconPlus,
  IconSparkles,
  IconSun,
  IconTrash,
} from './Icons.jsx';

export default function DeveloperConsole({
  user,
  theme,
  sarvamEnvStatus = { proxyAvailable: false, envKeysCount: 0, defaultModel: 'sarvam-105b' },
  onToggleTheme,
  onSignOut,
  onOpenStudentDemo,
  onConfigUpdated,
}) {
  const [config, setConfig] = useState(() => loadLlmConfig());
  const [preset, setPreset] = useState('sarvam');
  const [name, setName] = useState('Primary Sarvam AI');
  const [endpoint, setEndpoint] = useState(PROVIDER_PRESETS[0].defaultEndpoint);
  const [model, setModel] = useState(PROVIDER_PRESETS[0].defaultModel);
  const [apiKey, setApiKey] = useState('');
  const [testResults, setTestResults] = useState({});
  const [envTestResult, setEnvTestResult] = useState(null);
  const [testingEnv, setTestingEnv] = useState(false);
  const [testingId, setTestingId] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  function commitConfig(nextConfig, note = '') {
    const saved = saveLlmConfig(nextConfig);
    setConfig(saved);
    onConfigUpdated?.(saved);
    if (note) setStatusMsg(note);
  }

  function handlePresetChange(nextPresetId) {
    setPreset(nextPresetId);
    const meta = PROVIDER_PRESETS.find((p) => p.id === nextPresetId) || PROVIDER_PRESETS[0];
    setName(meta.label.split(' (')[0]);
    setEndpoint(meta.defaultEndpoint);
    setModel(meta.defaultModel);
  }

  function handleAddProvider(e) {
    e.preventDefault();
    if (!apiKey.trim() || !endpoint.trim() || !model.trim()) {
      setStatusMsg('Enter provider name, endpoint, model, and API key.');
      return;
    }
    const newEntry = {
      id: `prov-${Date.now()}`,
      preset,
      name: name.trim() || preset,
      endpoint: endpoint.trim(),
      model: model.trim(),
      apiKey: apiKey.trim(),
      enabled: true,
      createdAt: new Date().toISOString(),
    };
    commitConfig(
      {
        ...config,
        providers: [...(config.providers || []), newEntry],
      },
      `Added ${newEntry.name} to Sarvam routing chain.`
    );
    setApiKey('');
  }

  function handleToggleProvider(id) {
    const nextProviders = config.providers.map((p) =>
      p.id === id ? { ...p, enabled: !p.enabled } : p
    );
    commitConfig({ ...config, providers: nextProviders }, 'Updated provider active status.');
  }

  function handleMoveProvider(index, delta) {
    const target = index + delta;
    if (target < 0 || target >= config.providers.length) return;
    const copy = [...config.providers];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    commitConfig({ ...config, providers: copy }, 'Updated Priority #1 -> #2 routing order.');
  }

  function handleDeleteProvider(id) {
    const nextProviders = config.providers.filter((p) => p.id !== id);
    commitConfig({ ...config, providers: nextProviders }, 'Removed provider configuration.');
  }

  async function handleTestProvider(provider) {
    setTestingId(provider.id);
    const result = await testProviderConnection(provider);
    setTestResults((prev) => ({ ...prev, [provider.id]: result }));
    setTestingId('');
  }

  async function handleTestEnvSarvam() {
    setTestingEnv(true);
    const result = await testEnvSarvamConnection(sarvamEnvStatus.defaultModel || 'sarvam-105b');
    setEnvTestResult(result);
    setTestingEnv(false);
  }

  const enabledCount = (config.providers || []).filter((p) => p.enabled && p.apiKey?.trim()).length;
  const envCount = Number(sarvamEnvStatus?.envKeysCount || 0);

  return (
    <div className="role-portal-shell">
      <header className="mindly-navbar">
        <div className="mindly-brand">
          <span className="brand-dot" aria-hidden="true" />
          <span className="brand-word">collect-life°</span>
          <span className="role-badge-pill">Developer Console (Local)</span>
        </div>
        <div className="role-header-actions">
          <button
            type="button"
            className="mindly-icon-btn"
            onClick={onToggleTheme}
            title="Toggle Light / Dark theme"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <IconSun size={16} /> : <IconMoon size={16} />}
          </button>
          <button type="button" className="secondary-btn small" onClick={onOpenStudentDemo}>
            Preview Student View
          </button>
          <button type="button" className="mindly-cta-pill" onClick={onSignOut}>
            Sign Out
          </button>
        </div>
      </header>

      <main className="role-portal-main">
        <section className="role-hero-card">
          <div>
            <span className="eyebrow">Sarvam AI Local Router · Zero AWS</span>
            <h1>Sarvam AI Key &amp; Fallback Console</h1>
            <p className="muted">
              Signed in as <strong>{user?.email}</strong>. Route the AI Study Guide (⌘J) through{' '}
              <strong>Sarvam AI</strong> keys configured in <code>.env</code> (proxied via{' '}
              <code>/api/sarvam/chat</code>) and/or UI-managed keys stored in{' '}
              <code>localStorage</code>: UI Priority #1 &rarr; #2 &rarr; <code>.env</code> Sarvam
              key(s) &rarr; Local Rule Engine.
            </p>
          </div>
          <div className="router-status-box">
            <span className="small muted">Active Route Chain</span>
            <strong>
              {enabledCount > 0 || envCount > 0
                ? `${enabledCount} UI Key(s) + ${envCount} .env Sarvam Key(s)`
                : 'Fast Local Rule Engine (Offline)'}
            </strong>
          </div>
        </section>

        <section className="portal-panel" style={{ marginBottom: 16 }}>
          <div className="panel-head-row">
            <div>
              <h2>Server-Side <code>.env</code> Sarvam Status</h2>
              <p className="muted small">
                {envCount > 0
                  ? `${envCount} Sarvam API key(s) detected in .env (${sarvamEnvStatus.defaultModel}). Secret keys never enter browser JS.`
                  : 'No SARVAM_API_KEY found in .env yet. Paste SARVAM_API_KEY=... in collect-life-local/.env and restart Vite, or add keys below.'}
              </p>
            </div>
            {envCount > 0 && (
              <button
                type="button"
                className="secondary-btn small"
                disabled={testingEnv}
                onClick={handleTestEnvSarvam}
              >
                {testingEnv ? 'Testing .env...' : 'Test .env Sarvam Key'}
              </button>
            )}
          </div>
          {envTestResult && (
            <div style={{ marginTop: 10 }}>
              <span className={`test-result-pill ${envTestResult.ok ? 'is-ok' : 'is-fail'}`}>
                {envTestResult.ok ? (
                  <>
                    <IconCheck size={13} /> Connected ({envTestResult.latencyMs}ms): "{envTestResult.reply}"
                  </>
                ) : (
                  envTestResult.error
                )}
              </span>
            </div>
          )}
        </section>

        {statusMsg && (
          <div className="banner-note" role="status">
            <IconSparkles size={15} /> {statusMsg}
          </div>
        )}

        <div className="role-two-col">
          <section className="portal-panel">
            <h2>Add Sarvam / Custom AI Key</h2>
            <p className="muted small">
              Sarvam requests route through Vite&apos;s local proxy when running on localhost to prevent browser CORS issues.
            </p>
            <form onSubmit={handleAddProvider} className="ob-form-grid" style={{ marginTop: 14 }}>
              <label className="ob-label">
                <span>Provider Preset</span>
                <select value={preset} onChange={(e) => handlePresetChange(e.target.value)}>
                  {PROVIDER_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="ob-label">
                <span>Display Label</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Primary Sarvam AI"
                />
              </label>

              <label className="ob-label ob-span-2">
                <span>Endpoint URL</span>
                <input
                  type="url"
                  value={endpoint}
                  onChange={(e) => setEndpoint(e.target.value)}
                  required
                />
              </label>

              <label className="ob-label">
                <span>Model ID</span>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="sarvam-105b"
                  required
                />
              </label>

              <label className="ob-label">
                <span>API Key (Stored Locally Only)</span>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Paste Sarvam API key..."
                  required
                />
              </label>

              <div className="ob-span-2">
                <button type="submit" className="primary-btn">
                  <IconPlus size={15} /> Add Key to Router
                </button>
              </div>
            </form>
          </section>

          <section className="portal-panel">
            <div className="panel-head-row">
              <h2>Routing Fallback Order</h2>
              <label className="switch-inline small">
                <input
                  type="checkbox"
                  checked={config.enableLocalFallback !== false}
                  onChange={(e) =>
                    commitConfig(
                      { ...config, enableLocalFallback: e.target.checked },
                      'Updated Local Rule Engine fallback preference.'
                    )
                  }
                />
                <span>Local Rule Engine safety fallback</span>
              </label>
            </div>

            {(config.providers || []).length === 0 ? (
              <div className="empty-state compact-empty" style={{ marginTop: 14 }}>
                <p>No browser-stored keys added yet.</p>
                <span className="muted small">
                  {envCount > 0
                    ? `Currently using ${envCount} Sarvam key(s) from .env, with Local Rule Engine fallback.`
                    : 'AI Study Guide (⌘J) runs locally via our deterministic NLP rule engine until a Sarvam key is added.'}
                </span>
              </div>
            ) : (
              <div className="provider-list">
                {config.providers.map((prov, index) => {
                  const test = testResults[prov.id];
                  const maskedKey = prov.apiKey
                    ? `${prov.apiKey.slice(0, 4)}••••${prov.apiKey.slice(-4)}`
                    : 'Not set';
                  return (
                    <article
                      key={prov.id}
                      className={`provider-card ${prov.enabled ? '' : 'is-disabled'}`}
                    >
                      <div className="provider-card-top">
                        <div>
                          <span className="priority-badge">
                            Priority #{index + 1}
                          </span>
                          <strong>{prov.name}</strong>
                          <span className="muted small"> · {prov.model}</span>
                        </div>
                        <div className="provider-controls">
                          <button
                            type="button"
                            className="text-btn small"
                            disabled={index === 0}
                            onClick={() => handleMoveProvider(index, -1)}
                          >
                            Up
                          </button>
                          <button
                            type="button"
                            className="text-btn small"
                            disabled={index === config.providers.length - 1}
                            onClick={() => handleMoveProvider(index, 1)}
                          >
                            Down
                          </button>
                          <button
                            type="button"
                            className="text-btn small"
                            onClick={() => handleToggleProvider(prov.id)}
                          >
                            {prov.enabled ? 'Disable' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            className="text-btn small danger-text"
                            onClick={() => handleDeleteProvider(prov.id)}
                            aria-label="Remove provider"
                          >
                            <IconTrash size={14} />
                          </button>
                        </div>
                      </div>

                      <div className="provider-meta-row">
                        <code>{prov.endpoint}</code>
                        <span className="muted small">Key: {maskedKey}</span>
                      </div>

                      <div className="provider-test-row">
                        <button
                          type="button"
                          className="secondary-btn small"
                          disabled={testingId === prov.id}
                          onClick={() => handleTestProvider(prov)}
                        >
                          {testingId === prov.id ? 'Testing...' : 'Test Connection'}
                        </button>
                        {test && (
                          <span className={`test-result-pill ${test.ok ? 'is-ok' : 'is-fail'}`}>
                            {test.ok ? (
                              <>
                                <IconCheck size={13} /> Connected ({test.latencyMs}ms): "{test.reply}"
                              </>
                            ) : (
                              test.error
                            )}
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
