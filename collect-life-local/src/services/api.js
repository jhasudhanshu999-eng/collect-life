import scholarshipsData from '../data/scholarships.json' with { type: 'json' };
import seedChallengesData from '../../data/challenges.json' with { type: 'json' };
import seedCoursesData from '../data/courses.json' with { type: 'json' };
import {
  addLocalCompanyListing,
  deleteLocalCompanyListing,
  getLocalCompanyListings,
  getLocalUserRecord,
  saveLocalUserRecord,
} from '../utils/storage.js';
import { syncProfileToServer } from './galleryApi.js';

/**
 * Local-only data service (zero AWS dependencies).
 * Fetches feeds from Vite public/data/*.json with bundled src/data/ fallback,
 * and persists user profiles & company listings in browser localStorage.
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

export function normalizeChallengesFeed(payload) {
  const safePayload = payload && typeof payload === 'object' ? payload : {};
  return {
    lastUpdated: typeof safePayload.lastUpdated === 'string' ? safePayload.lastUpdated : '',
    categories: Array.isArray(safePayload.categories) ? safePayload.categories : [],
    events: Array.isArray(safePayload.events) ? safePayload.events : [],
  };
}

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

export async function fetchUserProfile(session) {
  const cached = getLocalUserRecord(session?.userId);
  return { user: cached, source: 'local' };
}

export async function persistUserRecord(record, session = null) {
  const savedLocal = saveLocalUserRecord(record);
  if (session?.userId) {
    syncProfileToServer(savedLocal, session);
  }
  return { user: savedLocal, syncedToCloud: false };
}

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
  return getLocalCompanyListings().map(normalizeCompanyListing);
}

export async function publishCompanyListing(listing) {
  const normalized = normalizeCompanyListing(listing);
  const updatedLocal = addLocalCompanyListing(normalized);
  return { listing: normalized, allListings: updatedLocal, syncedToCloud: false };
}

export async function deleteCompanyListing(id) {
  const updatedLocal = deleteLocalCompanyListing(id);
  return { allListings: updatedLocal, syncedToCloud: false };
}

export async function syncDeveloperConfig() {
  return { syncedToCloud: false };
}
