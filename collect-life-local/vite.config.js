import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { createGalleryDb } from './server/galleryDb.js';
import { createGalleryHttpHandler } from './server/galleryHttp.js';
import { createLocalGalleryStorage } from './server/galleryStorage.js';

const CONFIG_DIR = path.dirname(fileURLToPath(import.meta.url));
const SARVAM_DEFAULT_ENDPOINT = 'https://api.sarvam.ai/v2/chat/completions';
const SARVAM_DEFAULT_MODEL = 'sarvam-105b';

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
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error('Request payload too large'));
      }
    });
    req.on('end', () => {
      try {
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

function attachSarvamMiddleware(middlewares, mode) {
  middlewares.use('/api/sarvam/status', (req, res, next) => {
    if (req.method !== 'GET') return next();
    const { envKeys, defaultModel } = parseSarvamEnv(mode);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        proxyAvailable: true,
        envKeysCount: envKeys.length,
        defaultModel,
      })
    );
  });

  middlewares.use('/api/sarvam/chat', async (req, res, next) => {
    if (req.method !== 'POST') return next();

    try {
      const { envKeys, defaultModel } = parseSarvamEnv(mode);
      const body = await readJsonBody(req);
      const headerKey = String(req.headers['x-sarvam-api-key'] || '').trim();
      const candidateKeys = headerKey ? [headerKey] : envKeys;

      if (candidateKeys.length === 0) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            error: 'No Sarvam API key configured. Add SARVAM_API_KEY in .env or configure a key in Settings / Developer Console.',
          })
        );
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
            ...(reasoningEffort !== null ? { reasoning_effort: reasoningEffort } : {}),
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

          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              ...data,
              usedEnvKeyIndex: headerKey ? null : i,
            })
          );
          return;
        } catch (err) {
          errors.push(err?.message || 'Sarvam request failed');
        }
      }

      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          error: errors.join(' | ') || 'All Sarvam API keys failed.',
        })
      );
    } catch (err) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: err?.message || 'Bad request' }));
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
