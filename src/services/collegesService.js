import {
  ALL_STATES_LIST,
  ALL_UTS_LIST,
  getCitiesForState,
  searchIndianColleges,
} from '../utils/indiaGeo.js';

const STOP_WORDS = new Set(['of', 'and', 'for', 'the', 'in', 'at', 'on', 'to', 'by']);
const stateShardCache = new Map();
const inFlightShardFetches = new Map();
let cachedStatesIndex = null;
let inFlightStatesFetch = null;

export function slugifyStateName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Generates normalized acronym variants for rapid institutional search
 * (e.g., "Haldia Institute of Technology" -> ["hit", "hiot"]).
 */
export function buildInstitutionAcronyms(name) {
  const words = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return [];
  const filtered = words.filter((w) => !STOP_WORDS.has(w)).map((w) => w[0]).join('');
  const raw = words.map((w) => w[0]).join('');
  return Array.from(new Set([filtered, raw].filter(Boolean)));
}

function buildFallbackStatesPayload() {
  const states = [
    ...ALL_STATES_LIST.map((name) => ({
      name,
      slug: slugifyStateName(name),
      type: 'State',
      districts: getCitiesForState(name),
      count: 0,
    })),
    ...ALL_UTS_LIST.map((name) => ({
      name,
      slug: slugifyStateName(name),
      type: 'Union Territory',
      districts: getCitiesForState(name),
      count: 0,
    })),
  ].sort((a, b) => a.name.localeCompare(b.name));

  return {
    source: 'local-fallback',
    totalColleges: 0,
    states,
  };
}

/**
 * Fetches `/data/colleges/states.json` (28 States + 8 UTs with unique districts)
 * once and caches in memory, falling back seamlessly offline.
 */
export async function fetchCollegeStates() {
  if (cachedStatesIndex) return cachedStatesIndex;
  if (inFlightStatesFetch) return inFlightStatesFetch;

  if (typeof fetch !== 'function') {
    cachedStatesIndex = buildFallbackStatesPayload();
    return cachedStatesIndex;
  }

  inFlightStatesFetch = (async () => {
    try {
      const res = await fetch('/data/colleges/states.json', {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const contentType = res.headers.get('content-type') || '';
      if (contentType && !contentType.includes('json')) {
        throw new Error('Unexpected non-JSON states response');
      }
      const data = await res.json();
      if (!data || !Array.isArray(data.states) || data.states.length === 0) {
        throw new Error('Empty states index');
      }
      cachedStatesIndex = data;
      return data;
    } catch {
      cachedStatesIndex = buildFallbackStatesPayload();
      return cachedStatesIndex;
    } finally {
      inFlightStatesFetch = null;
    }
  })();

  return inFlightStatesFetch;
}

/**
 * Fetches compact `[aisheCode, name, district, type]` rows for a single State/UT
 * from `/data/colleges/by-state/<slug>.json` once and caches in memory `Map`.
 */
export async function fetchCollegesByState(stateNameOrSlug) {
  const slug = slugifyStateName(stateNameOrSlug);
  if (!slug) return [];

  if (stateShardCache.has(slug)) {
    return stateShardCache.get(slug);
  }
  if (inFlightShardFetches.has(slug)) {
    return inFlightShardFetches.get(slug);
  }

  const fallbackForState = () => {
    const localRows = searchIndianColleges({ state: stateNameOrSlug }).map((c, idx) => [
      `SEED-${idx + 1}`,
      c.name,
      c.city || '',
      c.type || 'Institution',
    ]);
    stateShardCache.set(slug, localRows);
    return localRows;
  };

  if (typeof fetch !== 'function') {
    return fallbackForState();
  }

  const promise = (async () => {
    try {
      const res = await fetch(`/data/colleges/by-state/${slug}.json`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const contentType = res.headers.get('content-type') || '';
      if (contentType && !contentType.includes('json')) {
        throw new Error('Unexpected non-JSON college shard response');
      }
      const rows = await res.json();
      if (!Array.isArray(rows)) throw new Error('Invalid shard array');
      stateShardCache.set(slug, rows);
      return rows;
    } catch {
      return fallbackForState();
    } finally {
      inFlightShardFetches.delete(slug);
    }
  })();

  inFlightShardFetches.set(slug, promise);
  return promise;
}

export function clearCollegesCacheForTests() {
  stateShardCache.clear();
  inFlightShardFetches.clear();
  cachedStatesIndex = null;
  inFlightStatesFetch = null;
  cachedAllIndiaRows = null;
  inFlightAllIndiaFetch = null;
}

let cachedAllIndiaRows = null;
let inFlightAllIndiaFetch = null;

/**
 * Lazy-loads all State/UT shards in parallel batches into the shared Map cache
 * so searching "College / University" before selecting a State works across all of India
 * with zero JS bundle bloat.
 */
export async function fetchAllCollegesDirectory() {
  if (cachedAllIndiaRows) return cachedAllIndiaRows;
  if (inFlightAllIndiaFetch) return inFlightAllIndiaFetch;

  inFlightAllIndiaFetch = (async () => {
    try {
      const statesPayload = await fetchCollegeStates();
      const states = Array.isArray(statesPayload?.states) ? statesPayload.states : [];
      const merged = [];
      const BATCH_SIZE = 8;

      for (let i = 0; i < states.length; i += BATCH_SIZE) {
        const batch = states.slice(i, i + BATCH_SIZE);
        const batchResults = await Promise.all(
          batch.map(async (st) => {
            const rows = await fetchCollegesByState(st.name);
            return rows.map((row) =>
              Array.isArray(row)
                ? [row[0] || '', row[1] || '', row[2] || '', row[3] || '', st.name]
                : { ...row, state: row?.state || st.name }
            );
          })
        );
        for (const list of batchResults) {
          merged.push(...list);
        }
      }

      cachedAllIndiaRows = merged;
      return merged;
    } finally {
      inFlightAllIndiaFetch = null;
    }
  })();

  return inFlightAllIndiaFetch;
}

/**
 * High-speed search across compact AISHE tuples `[aisheCode, name, district, type]`.
 * Supports district scoping + "Search across entire state" toggle + acronym/substring matching,
 * returning at most `limit` (default 50) ranked items for locked 60 FPS dropdown rendering.
 */
export function filterStateColleges({
  rows = [],
  district = '',
  searchEntireState = false,
  query = '',
  limit = 50,
} = {}) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { totalMatches: 0, items: [] };
  }

  const normDistrict = String(district || '').trim().toLowerCase();
  const cleanQuery = String(query || '').trim().toLowerCase();
  const queryAlpha = cleanQuery.replace(/[^a-z0-9]/g, '');
  const tokens = cleanQuery.split(/\s+/).filter(Boolean);

  const scored = [];

  for (let i = 0; i < rows.length; i += 1) {
    const raw = rows[i];
    const aisheCode = String(Array.isArray(raw) ? raw[0] : raw?.aisheCode || '').trim();
    const name = String(Array.isArray(raw) ? raw[1] : raw?.name || '').trim();
    const rowDistrict = String(Array.isArray(raw) ? raw[2] : raw?.district || raw?.city || '').trim();
    const type = String(Array.isArray(raw) ? raw[3] : raw?.type || '').trim();
    const rowState = String(Array.isArray(raw) ? raw[4] || '' : raw?.state || '').trim();

    if (!name) continue;
    if (!searchEntireState && normDistrict && rowDistrict.toLowerCase() !== normDistrict) {
      continue;
    }

    const lowerName = name.toLowerCase();
    const lowerCode = aisheCode.toLowerCase();
    const lowerDistrict = rowDistrict.toLowerCase();
    const lowerType = type.toLowerCase();
    const lowerState = rowState.toLowerCase();

    let rank = 10;

    if (cleanQuery) {
      const acronyms = buildInstitutionAcronyms(name);
      const exactAcronym = queryAlpha.length >= 2 && acronyms.some((ac) => ac === queryAlpha);
      const prefixAcronym =
        queryAlpha.length >= 2 && acronyms.some((ac) => ac.startsWith(queryAlpha));
      const directSubstr = lowerName.includes(cleanQuery) || lowerCode.includes(cleanQuery);
      const multiToken =
        tokens.length > 1 &&
        tokens.every(
          (tok) =>
            lowerName.includes(tok) ||
            lowerDistrict.includes(tok) ||
            lowerState.includes(tok) ||
            lowerCode.includes(tok) ||
            lowerType.includes(tok)
        );
      const metaSubstr =
        lowerDistrict.includes(cleanQuery) ||
        lowerState.includes(cleanQuery) ||
        lowerType.includes(cleanQuery);

      if (!exactAcronym && !prefixAcronym && !directSubstr && !multiToken && !metaSubstr) {
        continue;
      }

      if (lowerCode === cleanQuery) rank = 120;
      else if (exactAcronym) rank = 105;
      else if (lowerName.startsWith(cleanQuery)) rank = 95;
      else if (prefixAcronym) rank = 85;
      else if (directSubstr) rank = 70;
      else if (multiToken) rank = 55;
      else rank = 30;
    } else if (normDistrict && lowerDistrict === normDistrict) {
      rank = 50;
    }

    scored.push({
      aisheCode,
      name,
      district: rowDistrict,
      state: rowState,
      type,
      rank,
    });
  }

  scored.sort((a, b) => {
    if (b.rank !== a.rank) return b.rank - a.rank;
    return a.name.localeCompare(b.name);
  });

  return {
    totalMatches: scored.length,
    items: scored.slice(0, Math.max(1, limit)),
  };
}
