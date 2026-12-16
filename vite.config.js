import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const CONFIG_DIR = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_ENV_FALLBACK_DIR = path.join(CONFIG_DIR, 'collect-life-local');

const SARVAM_BASE = 'https://api.sarvam.ai';
const SARVAM_CHAT_ENDPOINT = `${SARVAM_BASE}/v2/chat/completions`;
const SARVAM_TTS_ENDPOINT = `${SARVAM_BASE}/text-to-speech`;
const SARVAM_STT_ENDPOINT = `${SARVAM_BASE}/speech-to-text`;

const SARVAM_DEFAULT_CHAT_MODEL = 'sarvam-105b';
const SARVAM_DEFAULT_TTS_MODEL = 'bulbul:v4-flash';
const SARVAM_DEFAULT_STT_MODEL = 'saaras:v4';

const ALLOWED_CHAT_HOSTS = new Set(['api.sarvam.ai']);
const MAX_JSON_BODY_BYTES = 12_000_000; // supports base64 audio blobs up to ~30s

function parseEnvKeys(env) {
  return [env.SARVAM_API_KEYS || '', env.SARVAM_API_KEY || '']
    .join(',')
    .split(/[\r\n,]+/)
    .map((k) => k.trim())
    .filter(Boolean);
}

function parseSarvamEnv(mode) {
  const rootEnv = loadEnv(mode, CONFIG_DIR, '');
  let keys = parseEnvKeys(rootEnv);
  let source = keys.length > 0 ? 'root.env' : '';
  let defaultChatModel = (rootEnv.SARVAM_MODEL || '').trim();

  if (keys.length === 0 && fs.existsSync(path.join(LOCAL_ENV_FALLBACK_DIR, '.env'))) {
    const localEnv = loadEnv(mode, LOCAL_ENV_FALLBACK_DIR, '');
    keys = parseEnvKeys(localEnv);
    if (keys.length > 0) source = 'local.env';
    if (!defaultChatModel) defaultChatModel = (localEnv.SARVAM_MODEL || '').trim();
  }

  return {
    envKeys: Array.from(new Set(keys)),
    source,
    defaultChatModel: defaultChatModel || SARVAM_DEFAULT_CHAT_MODEL,
  };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_JSON_BODY_BYTES) {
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

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function resolveAllowedSarvamUrl(rawUrl, fallbackUrl) {
  const candidate = String(rawUrl || fallbackUrl).trim() || fallbackUrl;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' && ALLOWED_CHAT_HOSTS.has(parsed.hostname)) {
      return parsed.toString();
    }
  } catch {
    // ignore malformed URL
  }
  return fallbackUrl;
}

function getCandidateKeys(req, envKeys) {
  const headerKey = String(req.headers['x-sarvam-api-key'] || '').trim();
  return headerKey ? { keys: [headerKey], isHeader: true } : { keys: envKeys, isHeader: false };
}

function attachSarvamMiddleware(middlewares, mode) {
  middlewares.use('/api/sarvam/status', (req, res, next) => {
    if (req.method !== 'GET') return next();
    const { envKeys, source, defaultChatModel } = parseSarvamEnv(mode);
    sendJson(res, 200, {
      proxyAvailable: true,
      envKeysCount: envKeys.length,
      source: source || 'none',
      defaultModel: defaultChatModel,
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
      const { envKeys, defaultChatModel } = parseSarvamEnv(mode);
      const body = await readJsonBody(req);
      const { keys: candidateKeys, isHeader } = getCandidateKeys(req, envKeys);

      if (candidateKeys.length === 0) {
        sendJson(res, 400, {
          error: 'No Sarvam API key configured. Add SARVAM_API_KEY in .env or add a Sarvam key in Developer Console.',
        });
        return;
      }

      const targetUrl = resolveAllowedSarvamUrl(body.endpoint, SARVAM_CHAT_ENDPOINT);
      const model = String(body.model || defaultChatModel).trim() || defaultChatModel;
      const messages = Array.isArray(body.messages) ? body.messages : [];
      const temperature = typeof body.temperature === 'number' ? body.temperature : 0.3;
      const maxTokens = typeof body.max_tokens === 'number' ? body.max_tokens : 600;
      const reasoningEffort =
        body.reasoning_effort !== undefined ? body.reasoning_effort : 'none';

      const errors = [];
      for (let i = 0; i < candidateKeys.length; i += 1) {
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
              'api-subscription-key': candidateKeys[i],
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
            usedEnvKeyIndex: isHeader ? null : i,
          });
          return;
        } catch (err) {
          errors.push(err?.message || 'Sarvam chat request failed');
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
      const { keys: candidateKeys } = getCandidateKeys(req, envKeys);

      if (candidateKeys.length === 0) {
        sendJson(res, 400, {
          error: 'No Sarvam API key configured for Bulbul TTS.',
        });
        return;
      }

      const text = String(body.text || '').trim().slice(0, 2400);
      if (!text) {
        sendJson(res, 400, { error: 'Text is required for speech synthesis.' });
        return;
      }

      const model =
        body.model === 'bulbul:v3' ? 'bulbul:v3' : SARVAM_DEFAULT_TTS_MODEL;
      const defaultSpeaker =
        model === 'bulbul:v3' ? 'shubh' : 'shubh_enhi_ads';
      const speaker = String(body.speaker || defaultSpeaker).trim() || defaultSpeaker;
      const languageCode = String(body.target_language_code || 'en-IN').trim() || 'en-IN';
      const pace = Number.isFinite(Number(body.pace))
        ? Math.max(0.5, Math.min(2.0, Number(body.pace)))
        : 1.0;
      const sampleRate = Number.isFinite(Number(body.speech_sample_rate))
        ? Number(body.speech_sample_rate)
        : 24000;
      const codec = body.output_audio_codec === 'mp3' ? 'mp3' : 'wav';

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
              speech_sample_rate: sampleRate,
              output_audio_codec: codec,
            }),
          });

          const data = await upstream.json().catch(() => ({}));
          if (!upstream.ok) {
            const msg = data?.error?.message || data?.message || `HTTP ${upstream.status} from Sarvam TTS`;
            errors.push(msg);
            continue;
          }

          sendJson(res, 200, {
            request_id: data?.request_id || '',
            audios: Array.isArray(data?.audios) ? data.audios : [],
            model,
            speaker,
            languageCode,
            codec,
          });
          return;
        } catch (err) {
          errors.push(err?.message || 'Sarvam TTS request failed');
        }
      }

      sendJson(res, 502, {
        error: errors.join(' | ') || 'Sarvam Bulbul TTS failed.',
      });
    } catch (err) {
      sendJson(res, 400, { error: err?.message || 'Bad request' });
    }
  });

  middlewares.use('/api/sarvam/stt', async (req, res, next) => {
    if (req.method !== 'POST') return next();
    try {
      const { envKeys } = parseSarvamEnv(mode);
      const body = await readJsonBody(req);
      const { keys: candidateKeys } = getCandidateKeys(req, envKeys);

      if (candidateKeys.length === 0) {
        sendJson(res, 400, {
          error: 'No Sarvam API key configured for Saaras STT.',
        });
        return;
      }

      const base64Audio = String(body.audioBase64 || '').trim();
      if (!base64Audio) {
        sendJson(res, 400, { error: 'Audio data is required for transcription.' });
        return;
      }

      const mimeType = String(body.mimeType || 'audio/webm').split(';')[0] || 'audio/webm';
      const ext = mimeType.includes('wav')
        ? 'wav'
        : mimeType.includes('mp4') || mimeType.includes('m4a')
          ? 'm4a'
          : mimeType.includes('ogg')
            ? 'ogg'
            : mimeType.includes('mpeg') || mimeType.includes('mp3')
              ? 'mp3'
              : 'webm';
      const fileName = String(body.fileName || `voice.${ext}`).trim();
      const model = String(body.model || SARVAM_DEFAULT_STT_MODEL).trim() || SARVAM_DEFAULT_STT_MODEL;
      const modeOpt = ['transcribe', 'translate', 'verbatim', 'translit', 'codemix'].includes(
        body.mode
      )
        ? body.mode
        : 'transcribe';
      const languageCode = String(body.languageCode || '').trim();

      const audioBuffer = Buffer.from(base64Audio, 'base64');
      const errors = [];
      for (const key of candidateKeys) {
        try {
          const form = new FormData();
          form.append('file', new Blob([audioBuffer], { type: mimeType }), fileName);
          form.append('model', model);
          form.append('mode', modeOpt);
          if (languageCode) {
            form.append('language_code', languageCode);
          }

          const upstream = await fetch(SARVAM_STT_ENDPOINT, {
            method: 'POST',
            headers: {
              'api-subscription-key': key,
            },
            body: form,
          });

          const data = await upstream.json().catch(() => ({}));
          if (!upstream.ok) {
            const msg = data?.error?.message || data?.message || `HTTP ${upstream.status} from Sarvam STT`;
            errors.push(msg);
            continue;
          }

          sendJson(res, 200, {
            request_id: data?.request_id || '',
            transcript: String(data?.transcript || '').trim(),
            language_code: data?.language_code || languageCode || 'en-IN',
            language_probability: data?.language_probability ?? null,
            model,
            mode: modeOpt,
          });
          return;
        } catch (err) {
          errors.push(err?.message || 'Sarvam STT request failed');
        }
      }

      sendJson(res, 502, {
        error: errors.join(' | ') || 'Sarvam Saaras STT failed.',
      });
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

// Dev/preview includes CORS-free Sarvam AI proxy (/api/sarvam/*); static dist/ stays 100% S3 + CloudFront ready.
export default defineConfig({
  plugins: [react(), sarvamLocalProxyPlugin()],
  worker: {
    format: 'es',
  },
  build: {
    target: 'esnext',
  },
});
