import scholarshipsData from '../data/scholarships.json' with { type: 'json' };
import seedChallengesData from '../../data/challenges.json' with { type: 'json' };
import seedCoursesData from '../data/courses.json' with { type: 'json' };
import {
  addLocalCompanyListing,
  deleteLocalCompanyListing,
  getLocalCompanyListings,
  getLocalUserRecord,
  normalizeUserRecord,
  saveLocalCompanyListings,
  saveLocalUserRecord,
} from '../utils/storage.js';

const PROFILE_API_URL = (import.meta?.env?.VITE_PROFILE_API_URL || '').trim().replace(/\/+$/, '');

export function isBackendApiConfigured() {
  return Boolean(PROFILE_API_URL);
}

/**
 * Fetches scholarships from /data/scholarships.json (S3 + CloudFront or Vite public/data),
 * falling back gracefully to bundled src/data/scholarships.json.
 */
export async function fetchScholarships({ forceRefresh = false } = {}) {
  const endpoint = forceRefresh
    ? `/data/scholarships.json?ts=${Date.now()}`
    : '/data/scholarships.json';

  try {
    const response = await fetch(endpoint, {
      headers: { Accept: 'application/json' },
      cache: forceRefresh ? 'no-store' : 'default',
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} loading scholarships`);
    }
    const contentType = response.headers.get('content-type') || '';
    if (contentType && !contentType.includes('json')) {
      throw new Error('Unexpected non-JSON response for /data/scholarships.json');
    }
    const data = await response.json();
    return Array.isArray(data) ? data : scholarshipsData;
  } catch {
    return scholarshipsData;
  }
}

/**
 * Normalizes a challenges feed object into the guaranteed UI contract.
 */
export function normalizeChallengesFeed(payload) {
  const safePayload = payload && typeof payload === 'object' ? payload : {};
  return {
    lastUpdated: typeof safePayload.lastUpdated === 'string' ? safePayload.lastUpdated : '',
    categories: Array.isArray(safePayload.categories) ? safePayload.categories : [],
    events: Array.isArray(safePayload.events) ? safePayload.events : [],
  };
}

/**
 * Fetches live opportunities from /data/challenges.json (S3 + CloudFront or Vite public/data),
 * with a graceful fallback to the bundled seed dataset so the UI works offline and locally.
 */
export async function fetchChallenges({ forceRefresh = false } = {}) {
  const endpoint = forceRefresh
    ? `/data/challenges.json?ts=${Date.now()}`
    : '/data/challenges.json';

  try {
    const response = await fetch(endpoint, {
      headers: { Accept: 'application/json' },
      cache: forceRefresh ? 'no-store' : 'default',
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} while loading /data/challenges.json`);
    }

    const contentType = response.headers.get('content-type') || '';
    if (contentType && !contentType.includes('json')) {
      throw new Error('Unexpected non-JSON response for /data/challenges.json');
    }

    const parsed = await response.json();
    if (!parsed || !Array.isArray(parsed.events)) {
      throw new Error('Malformed challenges feed: missing events array');
    }

    return {
      data: normalizeChallengesFeed(parsed),
      isFallback: false,
      errorMessage: '',
    };
  } catch (error) {
    return {
      data: normalizeChallengesFeed(seedChallengesData),
      isFallback: true,
      errorMessage: error?.message || 'Live feed unavailable; showing bundled opportunities.',
    };
  }
}

/**
 * Fetches 100% free skill courses from /data/courses.json (NPTEL/SWAYAM, Coursera, freeCodeCamp, MIT OCW, CS50),
 * falling back seamlessly to bundled src/data/courses.json.
 */
export async function fetchCourses({ forceRefresh = false } = {}) {
  const endpoint = forceRefresh
    ? `/data/courses.json?ts=${Date.now()}`
    : '/data/courses.json';

  try {
    const response = await fetch(endpoint, {
      headers: { Accept: 'application/json' },
      cache: forceRefresh ? 'no-store' : 'default',
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} loading courses`);
    }
    const contentType = response.headers.get('content-type') || '';
    if (contentType && !contentType.includes('json')) {
      throw new Error('Unexpected non-JSON response for /data/courses.json');
    }
    const parsed = await response.json();
    const list = Array.isArray(parsed) ? parsed : parsed?.courses;
    return {
      courses: Array.isArray(list) ? list : seedCoursesData.courses,
      lastUpdated: parsed?.lastUpdated || seedCoursesData.lastUpdated || '',
    };
  } catch {
    return {
      courses: seedCoursesData.courses || [],
      lastUpdated: seedCoursesData.lastUpdated || '',
    };
  }
}

/**
 * Loads permanent user record from AWS Lambda + DynamoDB when configured,
 * falling back to localStorage cache seamlessly.
 */
export async function fetchUserProfile(session) {
  const cached = getLocalUserRecord(session?.userId);
  if (!PROFILE_API_URL || !session?.accessToken) {
    return { user: cached, source: 'local' };
  }

  try {
    const res = await fetch(`${PROFILE_API_URL}/profile`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`Profile API HTTP ${res.status}`);
    }
    const remote = await res.json();
    if (remote?.user) {
      const merged = saveLocalUserRecord(
        normalizeUserRecord({ ...(cached || {}), ...remote.user })
      );
      return { user: merged, source: 'dynamodb' };
    }
  } catch {
    // Graceful localStorage fallback
  }
  return { user: cached, source: 'local' };
}

/**
 * Persists user profile, onboardingComplete flag, favorites, saves, pipeline statuses,
 * todos, checklist progress, settings, and chatState to DynamoDB and localStorage cache.
 */
export async function persistUserRecord(record, session) {
  const savedLocal = saveLocalUserRecord(record);
  if (!PROFILE_API_URL || !session?.accessToken) {
    return { user: savedLocal, syncedToCloud: false };
  }

  try {
    const res = await fetch(`${PROFILE_API_URL}/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify(savedLocal),
    });
    if (!res.ok) {
      throw new Error(`Persist API HTTP ${res.status}`);
    }
    return { user: savedLocal, syncedToCloud: true };
  } catch {
    return { user: savedLocal, syncedToCloud: false };
  }
}

/**
 * Normalizes a Company Portal opportunity into a scholarship or challenge/vacancy feed record.
 */
export function normalizeCompanyListing(raw = {}) {
  const kind = raw.kind === 'scholarship' || raw.kind === 'competition' ? raw.kind : 'vacancy';
  const tags = Array.isArray(raw.tags)
    ? raw.tags.map((t) => String(t).trim()).filter(Boolean)
    : String(raw.tags || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
  const title = String(raw.title || raw.name || 'Untitled Opportunity').trim();
  const organizer = String(raw.organizer || raw.provider || raw.companyName || 'Verified Company').trim();
  const id = raw.id || `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    id,
    kind,
    itemType: kind === 'scholarship' ? 'scholarship' : 'challenge',
    source: 'company-portal',
    postedByEmail: raw.postedByEmail || '',
    category: raw.category || raw.categoryId || 'coding-programming',
    categoryId: raw.category || raw.categoryId || 'coding-programming',
    subcategory:
      raw.subcategory ||
      (kind === 'competition' ? 'Hackathon' : 'Tech Vacancies & Internships'),
    typeLabel:
      raw.typeLabel ||
      (kind === 'scholarship'
        ? 'Sponsored Grant'
        : kind === 'competition'
          ? 'Hackathon / Contest'
          : 'Internship / Vacancy'),
    title,
    name: title,
    organizer,
    provider: organizer,
    location: String(raw.location || raw.mode || 'Remote / India').trim(),
    mode: String(raw.mode || 'Hybrid').trim(),
    deadline: String(raw.deadline || '2026-12-31').trim(),
    stipendOrSalary: String(raw.reward || raw.stipendOrSalary || '').trim(),
    prizePool: String(raw.reward || raw.prizePool || '').trim(),
    amountDisplay: String(raw.reward || raw.amountDisplay || 'Sponsored Award').trim(),
    description: String(raw.description || '').trim(),
    eligibilitySummary: String(raw.eligibilitySummary || 'Open to eligible college students across India').trim(),
    eligibleCourses: Array.isArray(raw.eligibleCourses) && raw.eligibleCourses.length > 0
      ? raw.eligibleCourses
      : ['UG', 'PG', 'Diploma'],
    minMarks: Number(raw.minMarks || 0),
    maxIncome: Number(raw.maxIncome || 1200000),
    state: String(raw.state || 'All India').trim(),
    tags: tags.length > 0 ? tags : ['Campus Hiring'],
    applyUrl: String(raw.applyUrl || 'https://collect-life.example/apply').trim(),
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

export async function fetchCompanyListings() {
  const localListings = getLocalCompanyListings().map(normalizeCompanyListing);
  if (!PROFILE_API_URL) {
    return localListings;
  }

  try {
    const res = await fetch(`${PROFILE_API_URL}/listings`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Listings API HTTP ${res.status}`);
    }
    const remote = await res.json();
    const remoteItems = Array.isArray(remote?.listings)
      ? remote.listings.map(normalizeCompanyListing)
      : [];
    const mergedMap = new Map();
    for (const item of [...remoteItems, ...localListings]) {
      mergedMap.set(item.id, item);
    }
    const merged = Array.from(mergedMap.values());
    saveLocalCompanyListings(merged);
    return merged;
  } catch {
    return localListings;
  }
}

export async function publishCompanyListing(listing, session) {
  const normalized = normalizeCompanyListing(listing);
  const updatedLocal = addLocalCompanyListing(normalized);

  if (!PROFILE_API_URL || !session?.accessToken) {
    return { listing: normalized, allListings: updatedLocal, syncedToCloud: false };
  }

  try {
    const res = await fetch(`${PROFILE_API_URL}/listings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify(normalized),
    });
    if (!res.ok) {
      throw new Error(`Create listing HTTP ${res.status}`);
    }
    return { listing: normalized, allListings: updatedLocal, syncedToCloud: true };
  } catch {
    return { listing: normalized, allListings: updatedLocal, syncedToCloud: false };
  }
}

export async function deleteCompanyListing(id, session) {
  const updatedLocal = deleteLocalCompanyListing(id);
  if (!PROFILE_API_URL || !session?.accessToken) {
    return { allListings: updatedLocal, syncedToCloud: false };
  }

  try {
    const res = await fetch(`${PROFILE_API_URL}/listings/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });
    return { allListings: updatedLocal, syncedToCloud: res.ok };
  } catch {
    return { allListings: updatedLocal, syncedToCloud: false };
  }
}

export async function syncDeveloperConfig(config, session) {
  if (!PROFILE_API_URL || !session?.accessToken) {
    return { syncedToCloud: false };
  }
  try {
    const res = await fetch(`${PROFILE_API_URL}/dev/llm-config`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify(config),
    });
    return { syncedToCloud: res.ok };
  } catch {
    return { syncedToCloud: false };
  }
}

export async function fetchDeveloperConfig(session) {
  if (!PROFILE_API_URL || !session?.accessToken) return null;
  try {
    const res = await fetch(`${PROFILE_API_URL}/dev/llm-config`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.config || null;
  } catch {
    return null;
  }
}
