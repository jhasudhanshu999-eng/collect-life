import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { createGalleryDb } from './server/galleryDb.js';
import { createGalleryHttpHandler } from './server/galleryHttp.js';
import { createLocalGalleryStorage } from './server/galleryStorage.js';

const CONFIG_DIR = path.dirname(fileURLToPath(import.meta.url));
const SARVAM_BASE = 'https://api.sarvam.ai';
const SARVAM_DEFAULT_ENDPOINT = `${SARVAM_BASE}/v2/chat/completions`;
const SARVAM_TTS_ENDPOINT = `${SARVAM_BASE}/text-to-speech`;
const SARVAM_STT_ENDPOINT = `${SARVAM_BASE}/speech-to-text`;
const SARVAM_DEFAULT_MODEL = 'sarvam-105b';
const SARVAM_DEFAULT_TTS_MODEL = 'bulbul:v4-flash';
const SARVAM_DEFAULT_STT_MODEL = 'saaras:v4';

function parseSarvamEnv(mode) {
  const env = loadEnv(mode, CONFIG_DIR, '');
  const listRaw = [env.SARVAM_API_KEYS || '', env.SARVAM_API_KEY || '']
    .join(',')
    .split(/[\r\n,]+/)
    .map((k) => k.trim())
    .filter(Boolean);

  return {
    envKeys: Array.from(new Set(listRaw)),
    defaultModel: (env.SARVAM_MODEL || SARVAM_DEFAULT_MODEL).trim() || SARVAM_DEFAULT_MODEL,
  };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > 12_000_000) {
        reject(new Error('Request payload too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function resolveAllowedSarvamUrl(rawUrl) {
  const candidate = String(rawUrl || SARVAM_DEFAULT_ENDPOINT).trim() || SARVAM_DEFAULT_ENDPOINT;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' && parsed.hostname === 'api.sarvam.ai') {
      return parsed.toString();
    }
  } catch {
    // fallback below
  }
  return SARVAM_DEFAULT_ENDPOINT;
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function attachSarvamMiddleware(middlewares, mode) {
  middlewares.use('/api/sarvam/status', (req, res, next) => {
    if (req.method !== 'GET') return next();
    const { envKeys, defaultModel } = parseSarvamEnv(mode);
    sendJson(res, 200, {
      proxyAvailable: true,
      envKeysCount: envKeys.length,
      defaultModel,
      models: {
        chat: ['sarvam-105b', 'sarvam-105b-conversations', 'glm5.3-flash', 'gemma4', 'deepseekv4.1-flash-1017'],
        tts: [SARVAM_DEFAULT_TTS_MODEL, 'bulbul:v3'],
        stt: [SARVAM_DEFAULT_STT_MODEL],
      },
    });
  });

  middlewares.use('/api/sarvam/chat', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    try {
      const { envKeys, defaultModel } = parseSarvamEnv(mode);
      const body = await readJsonBody(req);
      const headerKey = String(req.headers['x-sarvam-api-key'] || '').trim();
      const candidateKeys = headerKey ? [headerKey] : envKeys;

      if (candidateKeys.length === 0) {
        sendJson(res, 400, {
          error: 'No Sarvam API key configured. Add SARVAM_API_KEY in .env or configure a key in Settings / Developer Console.',
        });
        return;
      }

      const targetUrl = resolveAllowedSarvamUrl(body.endpoint);
      const model = String(body.model || defaultModel).trim() || defaultModel;
      const messages = Array.isArray(body.messages) ? body.messages : [];
      const temperature = typeof body.temperature === 'number' ? body.temperature : 0.25;
      const maxTokens = typeof body.max_tokens === 'number' ? body.max_tokens : 800;
      const reasoningEffort = body.reasoning_effort !== undefined ? body.reasoning_effort : 'none';

      const errors = [];
      for (let i = 0; i < candidateKeys.length; i += 1) {
        const key = candidateKeys[i];
        try {
          const upstreamBody = {
            model,
            messages,
            temperature,
            max_tokens: maxTokens,
            ...(reasoningEffort !== null && String(model).startsWith('sarvam')
              ? { reasoning_effort: reasoningEffort }
              : {}),
          };
          const upstream = await fetch(targetUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'api-subscription-key': key,
            },
            body: JSON.stringify(upstreamBody),
          });

          const data = await upstream.json().catch(() => ({}));
          if (!upstream.ok) {
            const msg = data?.error?.message || data?.message || `HTTP ${upstream.status} from Sarvam AI`;
            errors.push(msg);
            continue;
          }

          sendJson(res, 200, {
            ...data,
            usedModel: model,
            usedEnvKeyIndex: headerKey ? null : i,
          });
          return;
        } catch (err) {
          errors.push(err?.message || 'Sarvam request failed');
        }
      }

      sendJson(res, 502, {
        error: errors.join(' | ') || 'All Sarvam API keys failed.',
      });
    } catch (err) {
      sendJson(res, 400, { error: err?.message || 'Bad request' });
    }
  });

  middlewares.use('/api/sarvam/tts', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    try {
      const { envKeys } = parseSarvamEnv(mode);
      const body = await readJsonBody(req);
      const headerKey = String(req.headers['x-sarvam-api-key'] || '').trim();
      const candidateKeys = headerKey ? [headerKey] : envKeys;
      if (candidateKeys.length === 0) {
        sendJson(res, 400, { error: 'No Sarvam API key configured for Bulbul TTS.' });
        return;
      }
      const text = String(body.text || '').trim().slice(0, 2400);
      if (!text) {
        sendJson(res, 400, { error: 'Text is required for speech synthesis.' });
        return;
      }
      const model = body.model === 'bulbul:v3' ? 'bulbul:v3' : SARVAM_DEFAULT_TTS_MODEL;
      const speaker = String(body.speaker || (model === 'bulbul:v3' ? 'shubh' : 'shubh_enhi_ads')).trim();
      const languageCode = String(body.target_language_code || 'en-IN').trim() || 'en-IN';
      const pace = Number.isFinite(Number(body.pace)) ? Math.max(0.5, Math.min(2.0, Number(body.pace))) : 1.0;

      const errors = [];
      for (const key of candidateKeys) {
        try {
          const upstream = await fetch(SARVAM_TTS_ENDPOINT, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'api-subscription-key': key,
            },
            body: JSON.stringify({
              text,
              target_language_code: languageCode,
              model,
              speaker,
              pace,
              speech_sample_rate: 24000,
              output_audio_codec: body.output_audio_codec === 'mp3' ? 'mp3' : 'wav',
            }),
          });
          const data = await upstream.json().catch(() => ({}));
          if (!upstream.ok) {
            errors.push(data?.error?.message || data?.message || `HTTP ${upstream.status} from Sarvam TTS`);
            continue;
          }
          sendJson(res, 200, {
            request_id: data?.request_id || '',
            audios: Array.isArray(data?.audios) ? data.audios : [],
            model,
            speaker,
            languageCode,
            codec: body.output_audio_codec === 'mp3' ? 'mp3' : 'wav',
          });
          return;
        } catch (err) {
          errors.push(err?.message || 'Sarvam TTS failed');
        }
      }
      sendJson(res, 502, { error: errors.join(' | ') || 'Sarvam Bulbul TTS failed.' });
    } catch (err) {
      sendJson(res, 400, { error: err?.message || 'Bad request' });
    }
  });

  middlewares.use('/api/sarvam/stt', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    try {
      const { envKeys } = parseSarvamEnv(mode);
      const body = await readJsonBody(req);
      const headerKey = String(req.headers['x-sarvam-api-key'] || '').trim();
      const candidateKeys = headerKey ? [headerKey] : envKeys;
      if (candidateKeys.length === 0) {
        sendJson(res, 400, { error: 'No Sarvam API key configured for Saaras STT.' });
        return;
      }
      const base64Audio = String(body.audioBase64 || '').trim();
      if (!base64Audio) {
        sendJson(res, 400, { error: 'Audio data is required for transcription.' });
        return;
      }
      const mimeType = String(body.mimeType || 'audio/webm').split(';')[0] || 'audio/webm';
      const audioBuffer = Buffer.from(base64Audio, 'base64');
      const errors = [];
      for (const key of candidateKeys) {
        try {
          const form = new FormData();
          form.append('file', new Blob([audioBuffer], { type: mimeType }), body.fileName || 'voice.webm');
          form.append('model', body.model || SARVAM_DEFAULT_STT_MODEL);
          form.append('mode', body.mode || 'transcribe');
          if (body.languageCode) form.append('language_code', body.languageCode);

          const upstream = await fetch(SARVAM_STT_ENDPOINT, {
            method: 'POST',
            headers: { 'api-subscription-key': key },
            body: form,
          });
          const data = await upstream.json().catch(() => ({}));
          if (!upstream.ok) {
            errors.push(data?.error?.message || data?.message || `HTTP ${upstream.status} from Sarvam STT`);
            continue;
          }
          sendJson(res, 200, {
            request_id: data?.request_id || '',
            transcript: String(data?.transcript || '').trim(),
            language_code: data?.language_code || body.languageCode || 'en-IN',
            model: body.model || SARVAM_DEFAULT_STT_MODEL,
          });
          return;
        } catch (err) {
          errors.push(err?.message || 'Sarvam STT failed');
        }
      }
      sendJson(res, 502, { error: errors.join(' | ') || 'Sarvam Saaras STT failed.' });
    } catch (err) {
      sendJson(res, 400, { error: err?.message || 'Bad request' });
    }
  });
}

function sarvamLocalProxyPlugin() {
  let activeMode = 'development';
  return {
    name: 'sarvam-local-proxy',
    configResolved(config) {
      activeMode = config.mode || 'development';
    },
    configureServer(server) {
      attachSarvamMiddleware(server.middlewares, activeMode);
    },
    configurePreviewServer(server) {
      attachSarvamMiddleware(server.middlewares, activeMode);
    },
  };
}

function galleryLocalServerPlugin() {
  let middleware = null;

  function ensureMiddleware() {
    if (middleware) return middleware;
    const serverDataDir = path.join(CONFIG_DIR, 'server-data');
    const db = createGalleryDb({ dbPath: path.join(serverDataDir, 'collect_life.db') });
    const storage = createLocalGalleryStorage({
      uploadsDir: path.join(serverDataDir, 'uploads'),
    });
    middleware = createGalleryHttpHandler({
      db,
      storage,
      secretPath: path.join(serverDataDir, '.session-secret'),
    });
    return middleware;
  }

  return {
    name: 'collect-life-gallery-server',
    configureServer(server) {
      server.middlewares.use(ensureMiddleware());
    },
    configurePreviewServer(server) {
      server.middlewares.use(ensureMiddleware());
    },
  };
}

// Local-only Vite config with Sarvam AI proxy and persistent My Gallery server
export default defineConfig({
  plugins: [react(), sarvamLocalProxyPlugin(), galleryLocalServerPlugin()],
  build: {
    target: 'esnext',
  },
});
