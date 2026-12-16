/**
 * Local Multi-Key AI Router powered primarily by Sarvam AI (sarvam-105b),
 * supporting both server-side `.env` Sarvam keys (via Vite proxy `/api/sarvam/chat`)
 * and user-configured keys stored in browser localStorage, with automatic fallback
 * across Priority #1 -> #2 -> `.env` Sarvam keys -> Deterministic Local Rule Engine.
 */

const LLM_CONFIG_KEY = 'collect_life_local_sarvam_llm_config_v1';

export const PROVIDER_PRESETS = [
  {
    id: 'sarvam',
    label: 'Sarvam AI (Sarvam-105B)',
    preset: 'sarvam',
    defaultEndpoint: 'https://api.sarvam.ai/v2/chat/completions',
    defaultModel: 'sarvam-105b',
    docsHint: 'Uses api-subscription-key via local Vite proxy (/api/sarvam/chat) to avoid CORS.',
  },
  {
    id: 'sarvam-conversations',
    label: 'Sarvam AI (Conversations)',
    preset: 'sarvam',
    defaultEndpoint: 'https://api.sarvam.ai/v2/chat/completions',
    defaultModel: 'sarvam-105b-conversations',
    docsHint: 'Conversational dialogue variant of Sarvam-105B.',
  },
  {
    id: 'gemini',
    label: 'Google Gemini (Optional)',
    preset: 'gemini',
    defaultEndpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
    defaultModel: 'gemini-2.5-flash',
    docsHint: 'Optional alternative: Gemini generateContent API with x-goog-api-key header.',
  },
  {
    id: 'openai-compatible',
    label: 'Custom OpenAI-Compatible Endpoint',
    preset: 'openai-compatible',
    defaultEndpoint: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-4o-mini',
    docsHint: 'Any /v1/chat/completions endpoint accepting Bearer auth.',
  },
];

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
    return {
      ...createDefaultLlmConfig(),
      ...(parsed || {}),
      providers: Array.isArray(parsed?.providers) ? parsed.providers : [],
    };
  } catch {
    return createDefaultLlmConfig();
  }
}

export function saveLlmConfig(config) {
  const next = {
    ...createDefaultLlmConfig(),
    ...(config || {}),
    providers: Array.isArray(config?.providers) ? config.providers : [],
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

/**
 * Queries the local Vite dev/preview middleware for `.env` Sarvam key status
 * without ever exposing secret keys to client JavaScript.
 */
export async function fetchSarvamEnvStatus() {
  if (typeof fetch !== 'function' || typeof window === 'undefined') {
    return { proxyAvailable: false, envKeysCount: 0, defaultModel: 'sarvam-105b' };
  }
  try {
    const res = await fetch('/api/sarvam/status', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('json')) {
      return { proxyAvailable: false, envKeysCount: 0, defaultModel: 'sarvam-105b' };
    }
    const data = await res.json();
    return {
      proxyAvailable: Boolean(data?.proxyAvailable),
      envKeysCount: Number(data?.envKeysCount || 0),
      defaultModel: String(data?.defaultModel || 'sarvam-105b'),
    };
  } catch {
    return { proxyAvailable: false, envKeysCount: 0, defaultModel: 'sarvam-105b' };
  }
}

export function getActiveProviderSummary(
  config = loadLlmConfig(),
  envStatus = { proxyAvailable: false, envKeysCount: 0, defaultModel: 'sarvam-105b' }
) {
  const enabled = (config.providers || []).filter((p) => p.enabled && p.apiKey?.trim());
  if (enabled.length > 0) {
    return {
      mode: 'custom',
      label: `${enabled[0].name || enabled[0].preset} (${enabled[0].model})`,
      count: enabled.length + Number(envStatus?.envKeysCount || 0),
    };
  }
  if (Number(envStatus?.envKeysCount || 0) > 0) {
    const model = envStatus?.defaultModel || 'sarvam-105b';
    return {
      mode: 'sarvam-env',
      label: `Sarvam AI (.env · ${model})`,
      count: Number(envStatus.envKeysCount),
    };
  }
  return {
    mode: 'local',
    label: 'Fast Local Rule Engine',
    count: 0,
  };
}

function extractChatReplyText(data) {
  const message = data?.choices?.[0]?.message;
  const content = typeof message?.content === 'string' ? message.content.trim() : '';
  if (content) return content;
  return '';
}

async function callSarvamViaProxyOrDirect({
  apiKey = '',
  endpoint = 'https://api.sarvam.ai/v2/chat/completions',
  model = 'sarvam-105b',
  messages,
  temperature = 0.25,
  maxTokens = 800,
  reasoningEffort = 'none',
  signal,
}) {
  const effectiveMaxTokens = Math.max(Number(maxTokens || 0), 64);
  const payload = {
    endpoint,
    model,
    messages,
    temperature,
    max_tokens: effectiveMaxTokens,
    reasoning_effort: reasoningEffort,
  };

  // Prefer same-origin Vite proxy first so browser CORS never blocks Sarvam AI
  if (typeof window !== 'undefined') {
    const proxyRes = await fetch('/api/sarvam/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { 'x-sarvam-api-key': apiKey } : {}),
      },
      signal,
      body: JSON.stringify(payload),
    });

    const contentType = proxyRes.headers.get('content-type') || '';
    if (proxyRes.status !== 404 && contentType.includes('json')) {
      const data = await proxyRes.json().catch(() => ({}));
      if (!proxyRes.ok) {
        throw new Error(data?.error || `HTTP ${proxyRes.status} from Sarvam proxy`);
      }
      const text = extractChatReplyText(data);
      if (!text) throw new Error('Empty response from Sarvam AI');
      return {
        text,
        model: data?.model || model,
      };
    }
  }

  // Fallback direct call when running without Vite proxy (e.g., unit tests or static server)
  if (!apiKey) {
    throw new Error('No Sarvam API key available for direct connection');
  }
  const directRes = await fetch(endpoint, {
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
      max_tokens: effectiveMaxTokens,
      ...(reasoningEffort !== null ? { reasoning_effort: reasoningEffort } : {}),
    }),
  });

  const data = await directRes.json().catch(() => ({}));
  if (!directRes.ok) {
    throw new Error(data?.error?.message || data?.message || `HTTP ${directRes.status} from Sarvam AI`);
  }
  const text = extractChatReplyText(data);
  if (!text) throw new Error('Empty completion text from Sarvam AI');
  return {
    text,
    model: data?.model || model,
  };
}

async function callSingleProvider(provider, { messages, temperature = 0.25, maxTokens = 420 }) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 16000) : null;

  try {
    const apiKey = String(provider.apiKey || '').trim();
    const model = String(provider.model || 'sarvam-105b').trim();
    const endpoint = String(
      provider.endpoint || 'https://api.sarvam.ai/v2/chat/completions'
    )
      .trim()
      .replace(/\/+$/, '');

    if (!apiKey || !endpoint || !model) {
      throw new Error('Missing API key, endpoint, or model name');
    }

    if (provider.preset === 'sarvam' || endpoint.includes('api.sarvam.ai')) {
      const res = await callSarvamViaProxyOrDirect({
        apiKey,
        endpoint,
        model,
        messages,
        temperature,
        maxTokens,
        signal: controller?.signal,
      });
      return res.text;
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

    // Generic OpenAI-compatible chat completions
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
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
      throw new Error(data?.error?.message || `HTTP ${res.status} from ${provider.name || provider.preset}`);
    }
    const text = extractChatReplyText(data);
    if (!text) throw new Error('Empty completion text');
    return text;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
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
      maxTokens: 64,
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

export async function testEnvSarvamConnection(defaultModel = 'sarvam-105b') {
  const started = Date.now();
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 16000) : null;
  try {
    const res = await callSarvamViaProxyOrDirect({
      apiKey: '',
      model: defaultModel,
      messages: [
        { role: 'system', content: 'Respond concisely with "OK".' },
        { role: 'user', content: 'Connection ping: reply with OK.' },
      ],
      temperature: 0,
      maxTokens: 64,
      signal: controller?.signal,
    });
    return {
      ok: true,
      latencyMs: Date.now() - started,
      reply: res.text,
      error: '',
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      reply: '',
      error: err?.message || 'Connection test failed',
    };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

/**
 * Routes a chat prompt through:
 * 1) User-configured enabled providers in Priority order
 * 2) Server-side `.env` Sarvam API key(s) via `/api/sarvam/chat` (when configured)
 * 3) Deterministic Local Rule Engine fallback
 */
export async function routeChatCompletion({
  messages,
  temperature = 0.25,
  maxTokens = 420,
  configOverride = null,
  envStatus = null,
}) {
  const config = configOverride || loadLlmConfig();
  const enabledProviders = (config.providers || []).filter(
    (p) => p.enabled && String(p.apiKey || '').trim()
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

  let resolvedEnvStatus = envStatus;
  if (
    (!resolvedEnvStatus || Number(resolvedEnvStatus.envKeysCount || 0) === 0) &&
    typeof window !== 'undefined'
  ) {
    resolvedEnvStatus = await fetchSarvamEnvStatus();
  }

  if (Number(resolvedEnvStatus?.envKeysCount || 0) > 0) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 16000) : null;
    try {
      const model = resolvedEnvStatus?.defaultModel || 'sarvam-105b';
      const res = await callSarvamViaProxyOrDirect({
        apiKey: '',
        model,
        messages,
        temperature,
        maxTokens,
        signal: controller?.signal,
      });
      return {
        text: res.text,
        usedFallback: false,
        providerName: 'Sarvam AI (.env)',
        model: res.model || model,
        errors,
      };
    } catch (err) {
      errors.push(`Sarvam AI (.env): ${err?.message || 'failed'}`);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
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
