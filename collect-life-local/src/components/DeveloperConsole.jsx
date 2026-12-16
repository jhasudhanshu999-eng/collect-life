import { useEffect, useMemo, useState } from 'react';
import {
  AI_SERVICE_CATEGORIES,
  PROVIDER_CATALOG,
  detectProviderFromKey,
  fetchSarvamProxyStatus,
  getProvidersForCategory,
  loadLlmConfig,
  resolveProviderConfig,
  saveLlmConfig,
  testProviderConnection,
} from '../services/llmRouter.js';
import { syncDeveloperConfig } from '../services/api.js';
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
  session,
  theme,
  onToggleTheme,
  onSignOut,
  onOpenStudentDemo,
  onConfigUpdated,
}) {
  const [config, setConfig] = useState(() => loadLlmConfig());
  const [activeCategory, setActiveCategory] = useState('chatbot');
  const [selectedProvider, setSelectedProvider] = useState('auto');
  const [apiKey, setApiKey] = useState('');
  const [testResults, setTestResults] = useState({});
  const [testingId, setTestingId] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [sarvamEnvStatus, setSarvamEnvStatus] = useState(null);

  useEffect(() => {
    let active = true;
    fetchSarvamProxyStatus().then((st) => {
      if (active) setSarvamEnvStatus(st);
    });
    return () => {
      active = false;
    };
  }, []);

  const currentCatMeta = useMemo(
    () => AI_SERVICE_CATEGORIES.find((c) => c.id === activeCategory) || AI_SERVICE_CATEGORIES[0],
    [activeCategory]
  );

  const detectedProviderId = useMemo(
    () => detectProviderFromKey(apiKey, activeCategory),
    [apiKey, activeCategory]
  );

  const effectiveProviderId =
    selectedProvider !== 'auto'
      ? selectedProvider
      : detectedProviderId || currentCatMeta.allowedProviders[0];

  const categoryProviders = useMemo(
    () => getProvidersForCategory(config, activeCategory),
    [config, activeCategory]
  );

  const totalEnabledKeys = (config.providers || []).filter(
    (p) => p.enabled && p.apiKey?.trim()
  ).length;

  function commitConfig(nextConfig, note = '') {
    const saved = saveLlmConfig(nextConfig);
    setConfig(saved);
    onConfigUpdated?.(saved);
    syncDeveloperConfig(saved, session);
    if (note) setStatusMsg(note);
  }

  function handleCategorySwitch(catId) {
    setActiveCategory(catId);
    setSelectedProvider('auto');
    setApiKey('');
    setStatusMsg('');
  }

  function handleAddKey(e) {
    e.preventDefault();
    const trimmedKey = apiKey.trim();
    if (!trimmedKey) {
      setStatusMsg('Paste an API key to add it to this category.');
      return;
    }

    const chosenId = selectedProvider !== 'auto' ? selectedProvider : detectedProviderId;
    if (!chosenId) {
      setStatusMsg('Could not auto-detect provider prefix — pick one from the AI Provider dropdown.');
      return;
    }

    const resolved = resolveProviderConfig(chosenId, activeCategory);
    const newEntry = {
      id: `prov-${activeCategory}-${Date.now()}`,
      category: activeCategory,
      preset: resolved.preset,
      name: resolved.name,
      endpoint: resolved.endpoint,
      model: resolved.model,
      apiKey: trimmedKey,
      enabled: true,
      createdAt: new Date().toISOString(),
    };

    commitConfig(
      {
        ...config,
        providers: [...(config.providers || []), newEntry],
      },
      `Added ${newEntry.name} key under ${currentCatMeta.label}.`
    );
    setApiKey('');
    setSelectedProvider('auto');
  }

  function handleToggleProvider(id) {
    const nextProviders = config.providers.map((p) =>
      p.id === id ? { ...p, enabled: !p.enabled } : p
    );
    commitConfig({ ...config, providers: nextProviders }, 'Updated key status.');
  }

  function handleMoveProvider(catIndex, delta) {
    const targetCatIndex = catIndex + delta;
    if (targetCatIndex < 0 || targetCatIndex >= categoryProviders.length) return;
    const itemA = categoryProviders[catIndex];
    const itemB = categoryProviders[targetCatIndex];
    const nextProviders = [...config.providers];
    const idxA = nextProviders.findIndex((p) => p.id === itemA.id);
    const idxB = nextProviders.findIndex((p) => p.id === itemB.id);
    if (idxA === -1 || idxB === -1) return;
    [nextProviders[idxA], nextProviders[idxB]] = [nextProviders[idxB], nextProviders[idxA]];
    commitConfig(
      { ...config, providers: nextProviders },
      `Updated priority order for ${currentCatMeta.label}.`
    );
  }

  function handleDeleteProvider(id) {
    const nextProviders = config.providers.filter((p) => p.id !== id);
    commitConfig({ ...config, providers: nextProviders }, 'Removed API key.');
  }

  async function handleTestProvider(provider) {
    setTestingId(provider.id);
    const result = await testProviderConnection(provider);
    setTestResults((prev) => ({ ...prev, [provider.id]: result }));
    setTestingId('');
  }

  return (
    <div className="role-portal-shell">
      <header className="mindly-navbar">
        <div className="mindly-brand">
          <span className="brand-dot" aria-hidden="true" />
          <span className="brand-word">collect-life°</span>
          <span className="role-badge-pill">Developer Console</span>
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
            <span className="eyebrow">API-Key-Only Auto Router · Zero Manual URLs or Models</span>
            <h1>AI API Keys by Category</h1>
            <p className="muted">
              Signed in as <strong>{user?.email}</strong>. Pick an AI category and paste only the API key — endpoints and optimal models are routed automatically, stored strictly in browser <code>localStorage</code> with automatic zero-cost fallbacks.
            </p>
          </div>
          <div className="router-status-box">
            <span className="small muted">Active Keys Across App</span>
            <strong>
              {totalEnabledKeys > 0
                ? `${totalEnabledKeys} Browser Key(s)`
                : sarvamEnvStatus?.envKeysCount > 0
                  ? `Sarvam .env Proxy (${sarvamEnvStatus.envKeysCount} key)`
                  : '0 Keys · 100% Free Local Engines Active'}
            </strong>
            {sarvamEnvStatus?.proxyAvailable && sarvamEnvStatus?.envKeysCount > 0 && (
              <span className="small muted" style={{ display: 'block', marginTop: 4 }}>
                Sarvam V2 Chat, Bulbul v4/v3 TTS &amp; Saaras v4 STT proxy ready locally.
              </span>
            )}
          </div>
        </section>

        {/* AI Service Category Tabs */}
        <div className="dev-cat-tabs" role="tablist" aria-label="AI key categories">
          {AI_SERVICE_CATEGORIES.map((cat) => {
            const count = getProvidersForCategory(config, cat.id).filter(
              (p) => p.enabled && p.apiKey?.trim()
            ).length;
            const isActive = cat.id === activeCategory;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`dev-cat-tab ${isActive ? 'is-active' : ''}`}
                onClick={() => handleCategorySwitch(cat.id)}
              >
                <span>{cat.shortLabel}</span>
                <span className={`dev-cat-count mono-num ${count > 0 ? 'has-keys' : ''}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {statusMsg && (
          <div className="banner-note" role="status">
            <IconSparkles size={15} /> {statusMsg}
          </div>
        )}

        <div className="role-two-col">
          <section className="portal-panel">
            <h2>{currentCatMeta.label}</h2>
            <p className="muted small">{currentCatMeta.description}</p>

            <form onSubmit={handleAddKey} className="ob-form-grid" style={{ marginTop: 14 }}>
              <label className="ob-label ob-span-2">
                <span>AI Provider (Auto-Detected from Key)</span>
                <select
                  value={selectedProvider}
                  onChange={(e) => setSelectedProvider(e.target.value)}
                >
                  <option value="auto">
                    Auto-Detect from API Key (Recommended)
                  </option>
                  {currentCatMeta.allowedProviders.map((provId) => (
                    <option key={provId} value={provId}>
                      {PROVIDER_CATALOG[provId]?.label || provId}
                    </option>
                  ))}
                </select>
              </label>

              <label className="ob-label ob-span-2">
                <span>API Key (Stored Locally Only — Never Hardcoded)</span>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Paste API key only (endpoints & models configured automatically)..."
                  autoComplete="off"
                  required
                />
              </label>

              {apiKey.trim() && (
                <div className="ob-span-2 dev-detect-row">
                  <span
                    className={`dev-detect-pill ${
                      selectedProvider !== 'auto' || detectedProviderId ? 'is-detected' : 'is-warn'
                    }`}
                  >
                    {selectedProvider !== 'auto'
                      ? `Routing via ${PROVIDER_CATALOG[effectiveProviderId]?.label || effectiveProviderId}`
                      : detectedProviderId
                        ? `Auto-detected: ${PROVIDER_CATALOG[detectedProviderId]?.label || detectedProviderId}`
                        : 'Prefix not recognized — pick a provider above'}
                  </span>
                </div>
              )}

              <div className="ob-span-2">
                <button type="submit" className="primary-btn">
                  <IconPlus size={15} /> Add Key to {currentCatMeta.shortLabel}
                </button>
              </div>
            </form>
          </section>

          <section className="portal-panel">
            <div className="panel-head-row">
              <h2>Routing Order ({categoryProviders.length})</h2>
              <span className="muted small">Fallback: {currentCatMeta.fallbackLabel}</span>
            </div>

            {categoryProviders.length === 0 ? (
              <div className="empty-state compact-empty" style={{ marginTop: 14 }}>
                <p>No API keys added for {currentCatMeta.label} yet.</p>
                <span className="muted small">
                  Using <strong>{currentCatMeta.fallbackLabel}</strong> until you paste a key on the left.
                </span>
              </div>
            ) : (
              <div className="provider-list">
                {categoryProviders.map((prov, index) => {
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
                          <span className="priority-badge">Priority #{index + 1}</span>
                          <strong>{prov.name}</strong>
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
                            disabled={index === categoryProviders.length - 1}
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
                            aria-label={`Remove ${prov.name} key`}
                          >
                            <IconTrash size={14} />
                          </button>
                        </div>
                      </div>

                      <div className="provider-meta-row">
                        <span className="muted small">Key: <code>{maskedKey}</code></span>
                        <span className="priority-badge">{currentCatMeta.shortLabel}</span>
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
                                <IconCheck size={13} /> Connected ({test.latencyMs}ms): {test.reply}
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
