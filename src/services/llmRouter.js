/**
 * Categorized Multi-Provider AI API Router for Developer-configured keys.
 * Developers only paste an API key per category — provider endpoint and best default model
 * are auto-resolved internally with ordered failover and zero-cost local fallbacks.
 *
 * Keys are stored strictly in browser localStorage (never hardcoded in source files).
 */

const LLM_CONFIG_KEY = 'collect_life_dev_llm_config_v1';

export const AI_SERVICE_CATEGORIES = [
  {
    id: 'chatbot',
    label: 'AI Chatbot & Guide',
    shortLabel: 'Chatbot (⌘J)',
    description: 'Powers Study Guide chat replies, interest extraction, and account audits.',
    fallbackLabel: 'Fast Local Rule Engine ($0 Offline)',
    allowedProviders: ['gemini', 'groq', 'openrouter', 'openai'],
  },
  {
    id: 'voice',
    label: 'Voice Narration & Agent',
    shortLabel: 'Voice & Agent',
    description: 'Powers spoken narration, read-aloud walk-throughs, and voice-agent workflows.',
    fallbackLabel: 'Browser Web Speech API ($0 Built-in)',
    allowedProviders: ['elevenlabs', 'openai', 'deepgram', 'gemini'],
  },
  {
    id: 'resume-audit',
    label: 'Resume & Docs AI',
    shortLabel: 'Resume & Docs',
    description: 'Optional AI polish for achievement bullets, cover notes, and readiness tips.',
    fallbackLabel: 'Instant Deterministic Audit ($0 Offline)',
    allowedProviders: ['gemini', 'groq', 'openrouter', 'openai'],
  },
  {
    id: 'embeddings-search',
    label: 'Smart Search & Matching',
    shortLabel: 'Search & Match',
    description: 'Optional semantic boost for ranking scholarships, hackathons, and vacancies.',
    fallbackLabel: '6-Rule Deterministic Matcher ($0 Offline)',
    allowedProviders: ['gemini', 'openai', 'openrouter'],
  },
];

export const PROVIDER_CATALOG = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    badge: 'Gemini',
    defaultEndpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
    modelsByCategory: {
      chatbot: 'gemini-2.5-flash',
      voice: 'gemini-2.5-flash',
      'resume-audit': 'gemini-2.5-flash',
      'embeddings-search': 'text-embedding-004',
    },
  },
  groq: {
    id: 'groq',
    label: 'Groq (Fast Inference)',
    badge: 'Groq',
    defaultEndpoint: 'https://api.groq.com/openai/v1/chat/completions',
    modelsByCategory: {
      chatbot: 'llama-3.1-8b-instant',
      'resume-audit': 'llama-3.1-8b-instant',
    },
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    badge: 'OpenRouter',
    defaultEndpoint: 'https://openrouter.ai/api/v1/chat/completions',
    modelsByCategory: {
      chatbot: 'meta-llama/llama-3.1-8b-instruct:free',
      'resume-audit': 'meta-llama/llama-3.1-8b-instruct:free',
      'embeddings-search': 'meta-llama/llama-3.1-8b-instruct:free',
    },
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    badge: 'OpenAI',
    defaultEndpoint: 'https://api.openai.com/v1/chat/completions',
    modelsByCategory: {
      chatbot: 'gpt-4o-mini',
      voice: 'gpt-4o-mini-tts',
      'resume-audit': 'gpt-4o-mini',
      'embeddings-search': 'text-embedding-3-small',
    },
  },
  elevenlabs: {
    id: 'elevenlabs',
    label: 'ElevenLabs Voice',
    badge: 'ElevenLabs',
    defaultEndpoint: 'https://api.elevenlabs.io/v1/voices',
    modelsByCategory: {
      voice: 'eleven_flash_v2_5',
    },
  },
  deepgram: {
    id: 'deepgram',
    label: 'Deepgram Voice Agent',
    badge: 'Deepgram',
    defaultEndpoint: 'https://api.deepgram.com/v1/projects',
    modelsByCategory: {
      voice: 'aura-asteria-en',
    },
  },
};

// Backwards-compatible array export
export const PROVIDER_PRESETS = Object.values(PROVIDER_CATALOG).map((meta) => ({
  id: meta.id,
  label: meta.label,
  preset: meta.id,
  defaultEndpoint: meta.defaultEndpoint,
  defaultModel: meta.modelsByCategory.chatbot || meta.modelsByCategory.voice || 'auto',
}));

/**
 * Automatically identifies the AI provider purely from the pasted API key format.
 * Never logs or persists raw unmatched secrets.
 */
export function detectProviderFromKey(rawKey, categoryId = 'chatbot') {
  const key = String(rawKey || '').trim();
  if (!key) return null;

  if (key.startsWith('AIza')) return 'gemini';
  if (key.startsWith('gsk_')) return 'groq';
  if (key.startsWith('sk-or-v1-') || key.startsWith('sk-or-')) return 'openrouter';
  if (key.startsWith('sk_')) return 'elevenlabs';
  if (key.startsWith('sk-proj-') || (key.startsWith('sk-') && !key.startsWith('sk-ant-'))) {
    return 'openai';
  }
  if (categoryId === 'voice' && /^[a-f0-9]{40}$/i.test(key)) {
    return 'deepgram';
  }
  return null;
}

/**
 * Resolves internal endpoint URL and best default model for a `(providerId, categoryId)` pair
 * so developers never paste URLs or type model IDs manually.
 */
export function resolveProviderConfig(providerId, categoryId = 'chatbot') {
  const catMeta = AI_SERVICE_CATEGORIES.find((c) => c.id === categoryId) || AI_SERVICE_CATEGORIES[0];
  const fallbackId = catMeta.allowedProviders[0] || 'gemini';
  const resolvedId = PROVIDER_CATALOG[providerId] ? providerId : fallbackId;
  const meta = PROVIDER_CATALOG[resolvedId];
  const model =
    meta.modelsByCategory[categoryId] ||
    meta.modelsByCategory.chatbot ||
    meta.modelsByCategory.voice ||
    'auto';

  return {
    preset: meta.id,
    name: meta.label,
    endpoint: meta.defaultEndpoint,
    model,
    category: catMeta.id,
  };
}

export function createDefaultLlmConfig() {
  return {
    providers: [],
    enableLocalFallback: true,
    updatedAt: '',
    lastUsedProvider: 'Local Rule Engine',
    lastFallbackNotice: '',
  };
}

export function loadLlmConfig() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultLlmConfig();
  }
  try {
    const raw = window.localStorage.getItem(LLM_CONFIG_KEY);
    if (!raw) return createDefaultLlmConfig();
    const parsed = JSON.parse(raw);
    const normalizedProviders = (Array.isArray(parsed?.providers) ? parsed.providers : []).map(
      (p) => ({
        ...p,
        category: AI_SERVICE_CATEGORIES.some((c) => c.id === p.category)
          ? p.category
          : 'chatbot',
      })
    );
    return {
      ...createDefaultLlmConfig(),
      ...(parsed || {}),
      providers: normalizedProviders,
    };
  } catch {
    return createDefaultLlmConfig();
  }
}

export function saveLlmConfig(config) {
  const next = {
    ...createDefaultLlmConfig(),
    ...(config || {}),
    providers: (Array.isArray(config?.providers) ? config.providers : []).map((p) => ({
      ...p,
      category: AI_SERVICE_CATEGORIES.some((c) => c.id === p.category)
        ? p.category
        : 'chatbot',
    })),
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(LLM_CONFIG_KEY, JSON.stringify(next));
    } catch {
      // ignore storage limits
    }
  }
  return next;
}

export function getProvidersForCategory(config = loadLlmConfig(), category = 'chatbot') {
  return (config.providers || []).filter((p) => (p.category || 'chatbot') === category);
}

export function getActiveProviderSummary(config = loadLlmConfig(), category = 'chatbot') {
  const catMeta = AI_SERVICE_CATEGORIES.find((c) => c.id === category) || AI_SERVICE_CATEGORIES[0];
  const enabled = getProvidersForCategory(config, category).filter(
    (p) => p.enabled && p.apiKey?.trim()
  );
  if (enabled.length === 0) {
    return {
      mode: 'local',
      label: catMeta.id === 'chatbot' ? 'Fast Local Rule Engine' : catMeta.fallbackLabel,
      count: 0,
    };
  }
  return {
    mode: 'custom',
    label: `${enabled[0].name || enabled[0].preset}`,
    count: enabled.length,
  };
}

async function callSingleProvider(provider, { messages, temperature = 0.25, maxTokens = 260 }) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 12000) : null;

  try {
    const apiKey = String(provider.apiKey || '').trim();
    const resolved = resolveProviderConfig(provider.preset, provider.category || 'chatbot');
    const model = String(provider.model || resolved.model || '').trim();
    const endpoint = String(provider.endpoint || resolved.endpoint || '').trim().replace(/\/+$/, '');

    if (!apiKey || !endpoint) {
      throw new Error('Missing API key');
    }

    if (provider.preset === 'elevenlabs') {
      const res = await fetch(endpoint, {
        method: 'GET',
        headers: { 'xi-api-key': apiKey },
        signal: controller?.signal,
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.detail?.message || `HTTP ${res.status} from ElevenLabs`);
      }
      const data = await res.json().catch(() => ({}));
      const count = Array.isArray(data?.voices) ? data.voices.length : 0;
      return `ElevenLabs connected (${count} voices available)`;
    }

    if (provider.preset === 'deepgram') {
      const res = await fetch(endpoint, {
        method: 'GET',
        headers: { Authorization: `Token ${apiKey}` },
        signal: controller?.signal,
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.err_msg || `HTTP ${res.status} from Deepgram`);
      }
      return 'Deepgram voice key verified';
    }

    if (provider.preset === 'gemini') {
      const url = endpoint.includes(':generateContent')
        ? endpoint
        : `${endpoint}/${encodeURIComponent(model)}:generateContent`;

      const systemMsg = messages.find((m) => m.role === 'system')?.content || '';
      const contents = messages
        .filter((m) => m.role !== 'system')
        .map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: String(m.content || '') }],
        }));

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: controller?.signal,
        body: JSON.stringify({
          ...(systemMsg ? { systemInstruction: { parts: [{ text: systemMsg }] } } : {}),
          contents,
          generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,
          },
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error?.message || `HTTP ${res.status} from Gemini`);
      }
      const text =
        data?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || '')
          .join('')
          .trim() || '';
      if (!text) throw new Error('Empty response from Gemini');
      return text;
    }

    // Standard OpenAI-compatible chat completions (Groq, OpenRouter, OpenAI)
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    };
    if (provider.preset === 'openrouter' && typeof window !== 'undefined') {
      headers['HTTP-Referer'] = window.location.origin;
      headers['X-Title'] = 'collect-life';
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      signal: controller?.signal,
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        data?.error?.message || `HTTP ${res.status} from ${provider.name || provider.preset}`
      );
    }
    const text = data?.choices?.[0]?.message?.content?.trim() || '';
    if (!text) throw new Error('Empty completion text');
    return text;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

/**
 * Tests a single provider API key live from the Developer Console.
 */
export async function testProviderConnection(provider) {
  const started = Date.now();
  try {
    const reply = await callSingleProvider(provider, {
      messages: [
        { role: 'system', content: 'Respond concisely with "OK".' },
        { role: 'user', content: 'Connection ping: reply with OK.' },
      ],
      temperature: 0,
      maxTokens: 20,
    });
    return {
      ok: true,
      latencyMs: Date.now() - started,
      reply,
      error: '',
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      reply: '',
      error: err?.message || 'Connection test failed',
    };
  }
}

/**
 * Routes a prompt through enabled providers matching `category` in priority order,
 * falling back cleanly to the next key or the zero-cost Local Rule Engine.
 */
export async function routeChatCompletion({
  messages,
  category = 'chatbot',
  temperature = 0.25,
  maxTokens = 260,
  configOverride = null,
}) {
  const config = configOverride || loadLlmConfig();
  const enabledProviders = getProvidersForCategory(config, category).filter(
    (p) =>
      p.enabled &&
      String(p.apiKey || '').trim() &&
      p.preset !== 'elevenlabs' &&
      p.preset !== 'deepgram'
  );

  const errors = [];
  for (const provider of enabledProviders) {
    try {
      const text = await callSingleProvider(provider, { messages, temperature, maxTokens });
      return {
        text,
        usedFallback: false,
        providerName: provider.name || provider.preset,
        model: provider.model,
        errors,
      };
    } catch (err) {
      errors.push(`${provider.name || provider.preset}: ${err?.message || 'failed'}`);
    }
  }

  return {
    text: null,
    usedFallback: true,
    providerName: 'Local Rule Engine',
    model: 'deterministic-nlp',
    errors,
  };
}
