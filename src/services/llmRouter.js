/**
 * Categorized Multi-Provider AI API Router for Developer-configured keys & Sarvam AI suite.
 * Developers only paste an API key per category — provider endpoints and optimal models
 * are auto-resolved internally with ordered failover and zero-cost local fallbacks.
 *
 * Also supports the local CORS-free Vite proxy (/api/sarvam/*) backed by git-ignored .env
 * (SARVAM_API_KEY / SARVAM_API_KEYS) with graceful fallback on static S3 + CloudFront hosting.
 *
 * Keys are NEVER hardcoded in source files.
 */

const LLM_CONFIG_KEY = 'collect_life_dev_llm_config_v1';
const SARVAM_CHAT_URL = 'https://api.sarvam.ai/v2/chat/completions';
const SARVAM_TTS_URL = 'https://api.sarvam.ai/text-to-speech';

export const SARVAM_MODEL_OPTIONS = {
  chat: [
    {
      id: 'sarvam-105b',
      label: 'Sarvam-105B',
      description: 'Flagship 128K reasoning, coding & agentic model',
      badge: 'Flagship',
    },
    {
      id: 'sarvam-105b-conversations',
      label: 'Sarvam-105B Conv.',
      description: 'Tuned for real-time voice agent & dialogue turns',
      badge: 'Voice Agent',
    },
    {
      id: 'glm5.3-flash',
      label: 'GLM 5.3 Flash',
      description: 'Fast lightweight open-weight model on Sarvam V2',
      badge: 'Fast',
    },
    {
      id: 'gemma4',
      label: 'Gemma 4',
      description: 'Balanced open-weight chat & explanation model',
      badge: 'Balanced',
    },
    {
      id: 'deepseekv4.1-flash-1017',
      label: 'DeepSeek v4.1 Flash',
      description: 'Sharp analytical & technical reasoning on Sarvam V2',
      badge: 'Coding',
    },
    {
      id: 'local',
      label: 'Local Rule Engine',
      description: 'Zero-latency $0 offline advisor & action executor',
      badge: '$0 Local',
    },
  ],
  tts: [
    {
      id: 'bulbul:v4-flash',
      label: 'Bulbul v4 Flash',
      defaultSpeaker: 'shubh_enhi_ads',
      speakers: [
        { id: 'shubh_enhi_ads', label: 'Shubh (EN/HI Expressive)' },
        { id: 'simran_en_customer', label: 'Simran (EN Clear)' },
        { id: 'ishita_hi_devotional', label: 'Ishita (HI Warm)' },
      ],
    },
    {
      id: 'bulbul:v3',
      label: 'Bulbul v3',
      defaultSpeaker: 'shubh',
      speakers: [
        { id: 'shubh', label: 'Shubh (Default)' },
        { id: 'ritu', label: 'Ritu' },
        { id: 'priya', label: 'Priya' },
        { id: 'aditya', label: 'Aditya' },
        { id: 'kavya', label: 'Kavya' },
        { id: 'rohan', label: 'Rohan' },
        { id: 'simran', label: 'Simran' },
      ],
    },
    {
      id: 'browser-speech',
      label: 'Browser Voice ($0)',
      defaultSpeaker: 'default',
      speakers: [{ id: 'default', label: 'System Voice' }],
    },
  ],
  stt: [
    { id: 'saaras:v4', label: 'Saaras v4', modes: ['transcribe', 'codemix', 'translate', 'verbatim', 'translit'] },
  ],
  languages: [
    { code: 'en-IN', label: 'English (India)' },
    { code: 'hi-IN', label: 'Hindi (हिन्दी)' },
    { code: 'bn-IN', label: 'Bengali (বাংলা)' },
    { code: 'ta-IN', label: 'Tamil (தமிழ்)' },
    { code: 'te-IN', label: 'Telugu (తెలుగు)' },
    { code: 'mr-IN', label: 'Marathi (मराठी)' },
    { code: 'gu-IN', label: 'Gujarati (ગુજરાતી)' },
    { code: 'kn-IN', label: 'Kannada (ಕನ್ನಡ)' },
    { code: 'ml-IN', label: 'Malayalam (മലയാളം)' },
    { code: 'pa-IN', label: 'Punjabi (ਪੰਜਾਬੀ)' },
    { code: 'od-IN', label: 'Odia (ଓଡ଼ିଆ)' },
  ],
};

export const AI_SERVICE_CATEGORIES = [
  {
    id: 'chatbot',
    label: 'AI Chatbot & Agent',
    shortLabel: 'Chatbot & Agent',
    description: 'Powers the Dashboard LLM Studio, Study Guide (⌘J), interest/potential tracking, and in-app agent actions.',
    fallbackLabel: 'Fast Local Rule Engine ($0 Offline)',
    allowedProviders: [
      'sarvam',
      'sarvam-conversations',
      'sarvam-glm',
      'sarvam-gemma',
      'sarvam-deepseek',
      'gemini',
      'groq',
      'openrouter',
      'openai',
    ],
  },
  {
    id: 'voice',
    label: 'Voice Narration & Agent',
    shortLabel: 'Voice & Agent',
    description: 'Powers Bulbul TTS spoken narration, Saaras v4 mic transcription, and talkable voice-agent workflows.',
    fallbackLabel: 'Browser Web Speech API ($0 Built-in)',
    allowedProviders: [
      'sarvam-voice',
      'sarvam-conversations',
      'sarvam',
      'elevenlabs',
      'openai',
      'deepgram',
      'gemini',
    ],
  },
  {
    id: 'resume-audit',
    label: 'Resume & Docs AI',
    shortLabel: 'Resume & Docs',
    description: 'Optional AI polish for achievement bullets, cover notes, and scholarship readiness tips.',
    fallbackLabel: 'Instant Deterministic Audit ($0 Offline)',
    allowedProviders: [
      'sarvam',
      'sarvam-deepseek',
      'sarvam-glm',
      'gemini',
      'groq',
      'openrouter',
      'openai',
    ],
  },
  {
    id: 'embeddings-search',
    label: 'Smart Search & Matching',
    shortLabel: 'Search & Match',
    description: 'Optional semantic boost for ranking scholarships, hackathons, courses, and vacancies.',
    fallbackLabel: '6-Rule Deterministic Matcher ($0 Offline)',
    allowedProviders: ['sarvam', 'gemini', 'openai', 'openrouter'],
  },
];

export const PROVIDER_CATALOG = {
  sarvam: {
    id: 'sarvam',
    label: 'Sarvam AI (sarvam-105b)',
    badge: 'Sarvam-105B',
    isSarvam: true,
    defaultEndpoint: SARVAM_CHAT_URL,
    modelsByCategory: {
      chatbot: 'sarvam-105b',
      voice: 'bulbul:v4-flash',
      'resume-audit': 'sarvam-105b',
      'embeddings-search': 'sarvam-105b',
    },
  },
  'sarvam-conversations': {
    id: 'sarvam-conversations',
    label: 'Sarvam Conversational (105B Voice Agent)',
    badge: 'Sarvam Conv.',
    isSarvam: true,
    defaultEndpoint: SARVAM_CHAT_URL,
    modelsByCategory: {
      chatbot: 'sarvam-105b-conversations',
      voice: 'bulbul:v3',
    },
  },
  'sarvam-voice': {
    id: 'sarvam-voice',
    label: 'Sarvam Voice (Bulbul v4 Flash + Saaras v4)',
    badge: 'Sarvam Voice',
    isSarvam: true,
    defaultEndpoint: SARVAM_TTS_URL,
    modelsByCategory: {
      voice: 'bulbul:v4-flash',
    },
  },
  'sarvam-glm': {
    id: 'sarvam-glm',
    label: 'Sarvam V2 — GLM 5.3 Flash',
    badge: 'GLM 5.3 Flash',
    isSarvam: true,
    defaultEndpoint: SARVAM_CHAT_URL,
    modelsByCategory: {
      chatbot: 'glm5.3-flash',
      'resume-audit': 'glm5.3-flash',
    },
  },
  'sarvam-gemma': {
    id: 'sarvam-gemma',
    label: 'Sarvam V2 — Gemma 4',
    badge: 'Gemma 4',
    isSarvam: true,
    defaultEndpoint: SARVAM_CHAT_URL,
    modelsByCategory: {
      chatbot: 'gemma4',
    },
  },
  'sarvam-deepseek': {
    id: 'sarvam-deepseek',
    label: 'Sarvam V2 — DeepSeek v4.1 Flash',
    badge: 'DeepSeek Flash',
    isSarvam: true,
    defaultEndpoint: SARVAM_CHAT_URL,
    modelsByCategory: {
      chatbot: 'deepseekv4.1-flash-1017',
      'resume-audit': 'deepseekv4.1-flash-1017',
    },
  },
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

export const PROVIDER_PRESETS = Object.values(PROVIDER_CATALOG).map((meta) => ({
  id: meta.id,
  label: meta.label,
  preset: meta.id,
  defaultEndpoint: meta.defaultEndpoint,
  defaultModel: meta.modelsByCategory.chatbot || meta.modelsByCategory.voice || 'auto',
}));

function isSarvamKeyShape(key) {
  return /^sk_[a-zA-Z0-9]{6,14}_[a-zA-Z0-9_-]{12,}$/.test(key);
}

export function isSarvamProvider(preset) {
  return Boolean(PROVIDER_CATALOG[preset]?.isSarvam);
}

/**
 * Automatically identifies the AI provider purely from the pasted API key format.
 * Distinguishes Sarvam AI keys (`sk_<id>_<secret>`) from ElevenLabs (`sk_<hex>`)
 * while never logging or hardcoding raw keys.
 */
export function detectProviderFromKey(rawKey, categoryId = 'chatbot') {
  const key = String(rawKey || '').trim();
  if (!key) return null;

  if (key.startsWith('AIza')) return 'gemini';
  if (key.startsWith('gsk_')) return 'groq';
  if (key.startsWith('sk-or-v1-') || key.startsWith('sk-or-')) return 'openrouter';
  if (key.startsWith('sk_')) {
    if (isSarvamKeyShape(key)) {
      return categoryId === 'voice' ? 'sarvam-voice' : 'sarvam';
    }
    return categoryId === 'voice' ? 'elevenlabs' : 'sarvam';
  }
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
  const fallbackId = catMeta.allowedProviders[0] || 'sarvam';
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
    preferredChatModel: 'sarvam-105b',
    preferredTtsModel: 'bulbul:v4-flash',
    preferredTtsSpeaker: 'shubh_enhi_ads',
    preferredLanguage: 'en-IN',
    autoSpeakReplies: false,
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

export function getFirstSarvamKey(config = loadLlmConfig(), preferredCategory = '') {
  const providers = Array.isArray(config?.providers) ? config.providers : [];
  if (preferredCategory) {
    const exact = providers.find(
      (p) =>
        p.enabled &&
        p.category === preferredCategory &&
        isSarvamProvider(p.preset) &&
        String(p.apiKey || '').trim()
    );
    if (exact) return String(exact.apiKey).trim();
  }
  const anySarvam = providers.find(
    (p) => p.enabled && isSarvamProvider(p.preset) && String(p.apiKey || '').trim()
  );
  return anySarvam ? String(anySarvam.apiKey).trim() : '';
}

export function getActiveProviderSummary(
  config = loadLlmConfig(),
  category = 'chatbot',
  sarvamEnvStatus = null
) {
  const catMeta = AI_SERVICE_CATEGORIES.find((c) => c.id === category) || AI_SERVICE_CATEGORIES[0];
  const enabled = getProvidersForCategory(config, category).filter(
    (p) => p.enabled && p.apiKey?.trim()
  );

  if (enabled.length > 0) {
    return {
      mode: 'custom',
      label: `${enabled[0].name || enabled[0].preset}`,
      count: enabled.length,
    };
  }

  if (
    sarvamEnvStatus?.proxyAvailable &&
    sarvamEnvStatus?.envKeysCount > 0 &&
    (category === 'chatbot' || category === 'voice' || category === 'resume-audit')
  ) {
    const modelLabel =
      category === 'voice'
        ? config?.preferredTtsModel || 'bulbul:v4-flash'
        : config?.preferredChatModel && config.preferredChatModel !== 'local'
          ? config.preferredChatModel
          : sarvamEnvStatus.defaultModel || 'sarvam-105b';
    return {
      mode: 'sarvam-proxy',
      label: `Sarvam AI · ${modelLabel}`,
      count: sarvamEnvStatus.envKeysCount,
    };
  }

  return {
    mode: 'local',
    label: catMeta.id === 'chatbot' ? 'Fast Local Rule Engine' : catMeta.fallbackLabel,
    count: 0,
  };
}

/**
 * Checks whether the local Vite Sarvam proxy (/api/sarvam/status) is available.
 * Returns { proxyAvailable: false } cleanly on static S3 + CloudFront deployments.
 */
export async function fetchSarvamProxyStatus() {
  if (typeof fetch === 'undefined') {
    return { proxyAvailable: false, envKeysCount: 0, source: 'none', defaultModel: 'sarvam-105b' };
  }
  try {
    const res = await fetch('/api/sarvam/status', { method: 'GET' });
    const ct = res.headers?.get?.('content-type') || '';
    if (!res.ok || !ct.includes('application/json')) {
      return { proxyAvailable: false, envKeysCount: 0, source: 'none', defaultModel: 'sarvam-105b' };
    }
    const data = await res.json();
    return {
      proxyAvailable: Boolean(data?.proxyAvailable),
      envKeysCount: Number(data?.envKeysCount || 0),
      source: data?.source || 'none',
      defaultModel: data?.defaultModel || 'sarvam-105b',
      models: data?.models || null,
    };
  } catch {
    return { proxyAvailable: false, envKeysCount: 0, source: 'none', defaultModel: 'sarvam-105b' };
  }
}

async function callSarvamChat({
  apiKey = '',
  model = 'sarvam-105b',
  messages,
  temperature = 0.28,
  maxTokens = 460,
  signal,
}) {
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers['x-sarvam-api-key'] = apiKey;

  // Prefer local Vite proxy to avoid browser CORS & rotate .env keys safely.
  let proxyRes = null;
  try {
    proxyRes = await fetch('/api/sarvam/chat', {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify({
        endpoint: SARVAM_CHAT_URL,
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
        reasoning_effort: 'none',
      }),
    });
  } catch {
    proxyRes = null;
  }

  if (proxyRes) {
    const ct = proxyRes.headers?.get?.('content-type') || '';
    if (ct.includes('application/json')) {
      const data = await proxyRes.json().catch(() => ({}));
      if (!proxyRes.ok) {
        throw new Error(data?.error || `HTTP ${proxyRes.status} from Sarvam proxy`);
      }
      const text = data?.choices?.[0]?.message?.content?.trim() || '';
      if (!text) throw new Error('Empty completion text from Sarvam AI');
      return text;
    }
  }

  // Direct fallback for static deployments when developer added a Sarvam key
  if (!apiKey) {
    throw new Error('Sarvam proxy unavailable and no browser API key configured');
  }

  const direct = await fetch(SARVAM_CHAT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-subscription-key': apiKey,
    },
    signal,
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      ...(String(model).startsWith('sarvam') ? { reasoning_effort: 'none' } : {}),
    }),
  });
  const data = await direct.json().catch(() => ({}));
  if (!direct.ok) {
    throw new Error(data?.error?.message || data?.message || `HTTP ${direct.status} from Sarvam AI`);
  }
  const text = data?.choices?.[0]?.message?.content?.trim() || '';
  if (!text) throw new Error('Empty completion text from Sarvam AI');
  return text;
}

async function callSingleProvider(provider, { messages, temperature = 0.25, maxTokens = 360 }) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 16000) : null;

  try {
    const apiKey = String(provider.apiKey || '').trim();
    const resolved = resolveProviderConfig(provider.preset, provider.category || 'chatbot');
    const model = String(provider.model || resolved.model || '').trim();
    const endpoint = String(provider.endpoint || resolved.endpoint || '').trim().replace(/\/+$/, '');

    if (!apiKey && !isSarvamProvider(provider.preset)) {
      throw new Error('Missing API key');
    }

    if (provider.preset === 'sarvam-voice') {
      const tts = await synthesizeVoiceWithSarvam({
        text: 'Sarvam voice is connected.',
        model: 'bulbul:v4-flash',
        apiKeyOverride: apiKey,
      });
      return `Sarvam Bulbul v4 Flash connected (${tts.codec.toUpperCase()} ready)`;
    }

    if (isSarvamProvider(provider.preset)) {
      const chatModel =
        provider.category === 'voice' && String(model).startsWith('bulbul:')
          ? 'sarvam-105b-conversations'
          : model;
      return await callSarvamChat({
        apiKey,
        model: chatModel,
        messages,
        temperature,
        maxTokens,
        signal: controller?.signal,
      });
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
export async function testEnvSarvamConnection(model = 'sarvam-105b') {
  const started = Date.now();
  try {
    const reply = await callSarvamChat({
      model,
      messages: [
        { role: 'system', content: 'Respond concisely with "OK".' },
        { role: 'user', content: 'Connection ping: reply with OK.' },
      ],
      temperature: 0,
      maxTokens: 20,
    });
    return { ok: true, latencyMs: Date.now() - started, reply, error: '' };
  } catch (err) {
    return { ok: false, latencyMs: Date.now() - started, reply: '', error: err?.message || 'Sarvam .env test failed' };
  }
}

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
 * Routes a prompt through:
 * 1) Explicit Sarvam model selected by user via local proxy (or Sarvam key)
 * 2) Enabled providers matching `category` in Developer Console priority order
 * 3) Local `.env` Sarvam proxy (when running locally with .env configured)
 * 4) Zero-cost deterministic Local Rule Engine fallback
 */
export async function routeChatCompletion({
  messages,
  category = 'chatbot',
  temperature = 0.28,
  maxTokens = 440,
  preferredModel = '',
  sarvamEnvStatus = null,
  configOverride = null,
}) {
  const config = configOverride || loadLlmConfig();
  if (preferredModel === 'local') {
    return {
      text: null,
      usedFallback: true,
      providerName: 'Local Rule Engine',
      model: 'deterministic-nlp',
      errors: [],
    };
  }

  const errors = [];
  const sarvamKey = getFirstSarvamKey(config, category);
  const canUseSarvamProxy = Boolean(
    sarvamEnvStatus?.proxyAvailable && sarvamEnvStatus?.envKeysCount > 0
  );

  // Honor explicit Sarvam model pick from Dashboard AI Studio dropdown
  if (
    preferredModel &&
    preferredModel !== 'local' &&
    (sarvamKey || canUseSarvamProxy)
  ) {
    try {
      const text = await callSarvamChat({
        apiKey: sarvamKey,
        model: preferredModel,
        messages,
        temperature,
        maxTokens,
      });
      return {
        text,
        usedFallback: false,
        providerName: 'Sarvam AI',
        model: preferredModel,
        errors,
      };
    } catch (err) {
      errors.push(`Sarvam AI (${preferredModel}): ${err?.message || 'failed'}`);
    }
  }

  const enabledProviders = getProvidersForCategory(config, category).filter(
    (p) =>
      p.enabled &&
      String(p.apiKey || '').trim() &&
      p.preset !== 'elevenlabs' &&
      p.preset !== 'deepgram' &&
      p.preset !== 'sarvam-voice'
  );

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

  if (canUseSarvamProxy && !preferredModel) {
    const model =
      config.preferredChatModel && config.preferredChatModel !== 'local'
        ? config.preferredChatModel
        : sarvamEnvStatus.defaultModel || 'sarvam-105b';
    try {
      const text = await callSarvamChat({
        model,
        messages,
        temperature,
        maxTokens,
      });
      return {
        text,
        usedFallback: false,
        providerName: 'Sarvam AI (.env Proxy)',
        model,
        errors,
      };
    } catch (err) {
      errors.push(`Sarvam proxy: ${err?.message || 'failed'}`);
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

/**
 * Strips light markdown symbols before sending text to TTS narration so spoken voice sounds natural.
 */
export function cleanTextForSpeech(text) {
  return String(text || '')
    .replace(/<action>[\s\S]*?<\/action>/gi, '')
    .replace(/<signals>[\s\S]*?<\/signals>/gi, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^[•\-*]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1800);
}

/**
 * Synthesizes natural Indian-language speech via Sarvam Bulbul TTS (`bulbul:v4-flash` or `bulbul:v3`).
 */
export async function synthesizeVoiceWithSarvam({
  text,
  model = 'bulbul:v4-flash',
  speaker = '',
  languageCode = 'en-IN',
  pace = 1.0,
  codec = 'wav',
  apiKeyOverride = '',
  configOverride = null,
}) {
  const cleanText = cleanTextForSpeech(text);
  if (!cleanText) throw new Error('No text to synthesize');

  const config = configOverride || loadLlmConfig();
  const apiKey = String(apiKeyOverride || getFirstSarvamKey(config, 'voice') || '').trim();
  const resolvedModel = model === 'bulbul:v3' ? 'bulbul:v3' : 'bulbul:v4-flash';
  const defaultSpeaker = resolvedModel === 'bulbul:v3' ? 'shubh' : 'shubh_enhi_ads';
  const resolvedSpeaker = speaker || defaultSpeaker;

  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers['x-sarvam-api-key'] = apiKey;

  let res = null;
  try {
    res = await fetch('/api/sarvam/tts', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        text: cleanText,
        target_language_code: languageCode,
        model: resolvedModel,
        speaker: resolvedSpeaker,
        pace,
        speech_sample_rate: 24000,
        output_audio_codec: codec,
      }),
    });
  } catch {
    res = null;
  }

  if (res && (res.headers?.get?.('content-type') || '').includes('application/json')) {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || `HTTP ${res.status} from Sarvam TTS`);
    const base64Audio = data?.audios?.[0];
    if (!base64Audio) throw new Error('Empty audio payload from Sarvam Bulbul');
    return {
      audioDataUrl: `data:audio/${data.codec || codec};base64,${base64Audio}`,
      model: data.model || resolvedModel,
      speaker: data.speaker || resolvedSpeaker,
      codec: data.codec || codec,
    };
  }

  if (!apiKey) {
    throw new Error('Sarvam TTS proxy unavailable and no voice key configured');
  }

  const direct = await fetch(SARVAM_TTS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-subscription-key': apiKey,
    },
    body: JSON.stringify({
      text: cleanText,
      target_language_code: languageCode,
      model: resolvedModel,
      speaker: resolvedSpeaker,
      pace,
      speech_sample_rate: 24000,
      output_audio_codec: codec,
    }),
  });
  const data = await direct.json().catch(() => ({}));
  if (!direct.ok) throw new Error(data?.error?.message || `HTTP ${direct.status} from Sarvam TTS`);
  const base64Audio = data?.audios?.[0];
  if (!base64Audio) throw new Error('Empty audio payload from Sarvam Bulbul');
  return {
    audioDataUrl: `data:audio/${codec};base64,${base64Audio}`,
    model: resolvedModel,
    speaker: resolvedSpeaker,
    codec,
  };
}

let activeAudioEl = null;

export function stopActiveSpeech() {
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

/**
 * Speaks text using Sarvam Bulbul TTS first (`bulbul:v4-flash` / `bulbul:v3`),
 * falling back seamlessly to the browser's built-in Web Speech API ($0).
 */
export async function speakTextWithFallback({
  text,
  model = 'bulbul:v4-flash',
  speaker = '',
  languageCode = 'en-IN',
  pace = 1.0,
  sarvamEnvStatus = null,
  configOverride = null,
  onStart,
  onEnd,
}) {
  stopActiveSpeech();
  const cleanText = cleanTextForSpeech(text);
  if (!cleanText) {
    onEnd?.();
    return { engine: 'none' };
  }

  const config = configOverride || loadLlmConfig();
  const hasSarvamVoice =
    model !== 'browser-speech' &&
    (Boolean(getFirstSarvamKey(config, 'voice')) ||
      Boolean(sarvamEnvStatus?.proxyAvailable && sarvamEnvStatus?.envKeysCount > 0));

  if (hasSarvamVoice && typeof Audio !== 'undefined') {
    try {
      const tts = await synthesizeVoiceWithSarvam({
        text: cleanText,
        model,
        speaker,
        languageCode,
        pace,
        configOverride: config,
      });
      const audio = new Audio(tts.audioDataUrl);
      activeAudioEl = audio;
      audio.onplay = () => onStart?.(tts.model);
      audio.onended = () => {
        if (activeAudioEl === audio) activeAudioEl = null;
        onEnd?.();
      };
      audio.onerror = () => {
        if (activeAudioEl === audio) activeAudioEl = null;
        onEnd?.();
      };
      await audio.play();
      return { engine: tts.model, speaker: tts.speaker };
    } catch {
      // Gracefully fall through to Web Speech API
    }
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = languageCode || 'en-IN';
      utter.rate = Math.max(0.75, Math.min(1.35, pace));
      utter.onstart = () => onStart?.('browser-speech');
      utter.onend = () => onEnd?.();
      utter.onerror = () => onEnd?.();
      window.speechSynthesis.speak(utter);
      return { engine: 'browser-speech' };
    } catch {
      onEnd?.();
    }
  }

  onEnd?.();
  return { engine: 'unavailable' };
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read audio clip'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIdx = dataUrl.indexOf(',');
      resolve(commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl);
    };
    reader.readAsDataURL(blob);
  });
}

/**
 * Transcribes recorded audio via Sarvam Saaras v4 STT proxy (/api/sarvam/stt).
 */
export async function transcribeAudioWithSarvam({
  audioBlob,
  model = 'saaras:v4',
  mode = 'codemix',
  languageCode = '',
  configOverride = null,
}) {
  if (!audioBlob) throw new Error('Audio blob is required');
  const config = configOverride || loadLlmConfig();
  const apiKey = getFirstSarvamKey(config, 'voice');
  const audioBase64 = await blobToBase64(audioBlob);

  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers['x-sarvam-api-key'] = apiKey;

  const res = await fetch('/api/sarvam/stt', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      audioBase64,
      mimeType: audioBlob.type || 'audio/webm',
      model,
      mode,
      languageCode,
    }),
  });
  const ct = res.headers?.get?.('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error('Saaras STT proxy unavailable');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `HTTP ${res.status} from Sarvam STT`);
  }
  return {
    transcript: String(data?.transcript || '').trim(),
    languageCode: data?.language_code || languageCode || 'en-IN',
    model: data?.model || model,
  };
}
