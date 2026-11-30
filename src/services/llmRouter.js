/**
 * Unified Multi-Provider Custom LLM API Router for Developer-configured keys.
 * Supports Google Gemini, Groq, OpenRouter, or any OpenAI-compatible endpoint
 * with ordered automatic fallback (Primary -> Secondary -> Local Rule Engine).
 *
 * Keys are stored strictly in browser localStorage (never hardcoded in source files).
 */

const LLM_CONFIG_KEY = 'collect_life_dev_llm_config_v1';

export const PROVIDER_PRESETS = [
  {
    id: 'gemini',
    label: 'Google Gemini (Free Tier)',
    preset: 'gemini',
    defaultEndpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
    defaultModel: 'gemini-2.5-flash',
    docsHint: 'Uses Gemini generateContent REST API with x-goog-api-key header.',
  },
  {
    id: 'groq',
    label: 'Groq (Fast Inference)',
    preset: 'groq',
    defaultEndpoint: 'https://api.groq.com/openai/v1/chat/completions',
    defaultModel: 'llama-3.1-8b-instant',
    docsHint: 'OpenAI-compatible Bearer token endpoint.',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    preset: 'openrouter',
    defaultEndpoint: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModel: 'meta-llama/llama-3.1-8b-instruct:free',
    docsHint: 'Supports :free models via Bearer token.',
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

export function getActiveProviderSummary(config = loadLlmConfig()) {
  const enabled = (config.providers || []).filter((p) => p.enabled && p.apiKey?.trim());
  if (enabled.length === 0) {
    return {
      mode: 'local',
      label: 'Fast Local Rule Engine',
      count: 0,
    };
  }
  return {
    mode: 'custom',
    label: `${enabled[0].name || enabled[0].preset} (${enabled[0].model})`,
    count: enabled.length,
  };
}

async function callSingleProvider(provider, { messages, temperature = 0.25, maxTokens = 260 }) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 12000) : null;

  try {
    const apiKey = String(provider.apiKey || '').trim();
    const model = String(provider.model || '').trim();
    const endpoint = String(provider.endpoint || '').trim().replace(/\/+$/, '');

    if (!apiKey || !endpoint || !model) {
      throw new Error('Missing API key, endpoint, or model name');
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

    // Standard OpenAI-compatible chat completions (Groq, OpenRouter, OpenAI, custom)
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
      throw new Error(data?.error?.message || `HTTP ${res.status} from ${provider.name || provider.preset}`);
    }
    const text = data?.choices?.[0]?.message?.content?.trim() || '';
    if (!text) throw new Error('Empty completion text');
    return text;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

/**
 * Tests a single provider configuration live from the Developer Console.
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
 * Routes a chat prompt through configured enabled providers in priority order,
 * falling back automatically to the next provider or the local rule engine.
 */
export async function routeChatCompletion({
  messages,
  temperature = 0.25,
  maxTokens = 260,
  configOverride = null,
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

  return {
    text: null,
    usedFallback: true,
    providerName: 'Local Rule Engine',
    model: 'deterministic-nlp',
    errors,
  };
}
