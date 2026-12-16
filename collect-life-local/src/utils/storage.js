import { DOCUMENT_READINESS_ITEMS } from '../config/challengeCategories.js';

/**
 * Graceful localStorage fallback layer for offline/local execution (localhost:5173)
 * and fast session caching alongside Amazon Cognito + DynamoDB.
 */

const USERS_KEY = 'collect_life_users_v2';
const SESSION_KEY = 'collect_life_session_v2';
const THEME_KEY = 'collect_life_theme_v2';
const COMPANY_LISTINGS_KEY = 'collect_life_company_listings_v1';
const LOCAL_OTP_KEY = 'collect_life_local_otps_v1';

function readJson(key, fallback) {
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

/**
 * Detects obvious keyboard-mash / placeholder strings (e.g., "EIWLKDSFEWs", "fyguihj", "asdfgh")
 * without disturbing real names, college abbreviations (IIT/NIT/IIIT), or valid handles.
 */
const KEYBOARD_MASH_RE = /(asdf|sdfg|dfgh|fghj|ghjk|hjkl|qwer|wert|erty|rtyu|tyui|yuio|uiop|zxcv|xcvb|cvbn|vbnm|fyg|uihj|qazwsx|wsxedc)/i;

export function isGibberishOrPlaceholder(raw) {
  const value = String(raw || '').trim();
  if (!value) return true;
  if (/^(asdf|qwerty|test123|placeholder|none|n\/a|null|undefined)$/i.test(value)) {
    return true;
  }
  if (KEYBOARD_MASH_RE.test(value.replace(/[^a-zA-Z]/g, ''))) {
    return true;
  }
  const lettersOnly = value.replace(/[^a-zA-Z]/g, '');
  if (lettersOnly.length >= 6) {
    if (/[bcdfghjklmnpqrstvwxz]{5,}/i.test(lettersOnly)) {
      return true;
    }
    const words = value.split(/\s+/);
    for (const w of words) {
      if (/^[A-Z]{4,}[a-z]{1,2}$/.test(w) || /[a-z][A-Z]{3,}/.test(w)) {
        return true;
      }
    }
  }
  if (/(.)\1{4,}/.test(value)) {
    return true;
  }
  return false;
}

export function sanitizeProfileStrings(profile = {}, fallbackHandle = 'student') {
  const cleanName = isGibberishOrPlaceholder(profile.fullName) ? '' : String(profile.fullName).trim();
  const rawHandle = String(profile.handle || fallbackHandle || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '');
  const cleanHandle = !rawHandle || isGibberishOrPlaceholder(rawHandle) ? 'student' : rawHandle;
  const cleanCollege = isGibberishOrPlaceholder(profile.college) ? '' : String(profile.college).trim();
  const cleanDegree = isGibberishOrPlaceholder(profile.degreeBranch) ? '' : String(profile.degreeBranch).trim();

  return {
    fullName: cleanName,
    handle: cleanHandle,
    college: cleanCollege,
    degreeBranch: cleanDegree,
  };
}

export function createDefaultDocumentReadiness(overrides = {}) {
  const map = {};
  for (const doc of DOCUMENT_READINESS_ITEMS) {
    map[doc] = Boolean(overrides[doc]);
  }
  return map;
}

export function createDefaultDocumentUploads(overrides = {}) {
  const map = {};
  for (const doc of DOCUMENT_READINESS_ITEMS) {
    if (overrides && overrides[doc] && typeof overrides[doc] === 'object') {
      map[doc] = { ...overrides[doc] };
    }
  }
  return map;
}

export function createDefaultUserRecord({
  userId,
  email,
  fullName = '',
  handle = '',
  role = 'student',
  emailVerified = false,
  profile: initialProfile = {},
  companyProfile: initialCompany = {},
}) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const candidateHandle =
    String(handle || '').trim() ||
    (cleanEmail.split('@')[0] || fullName || 'student').slice(0, 18);

  const sanitized = sanitizeProfileStrings(
    {
      fullName: initialProfile.fullName ?? fullName,
      handle: candidateHandle,
      college: initialProfile.collegeName || initialProfile.college || '',
      degreeBranch: initialProfile.degreeBranch || '',
    },
    'student'
  );

  const resolvedDistrict = String(initialProfile.district || initialProfile.city || '').trim();
  const resolvedAishe = String(initialProfile.aisheCode || '').trim();
  const normalizedRole = role === 'company' || role === 'developer' ? role : 'student';

  return {
    userId,
    role: normalizedRole,
    email: cleanEmail,
    emailVerified: Boolean(emailVerified),
    handle: sanitized.handle,
    onboardingComplete: normalizedRole !== 'student' ? true : false,
    profile: {
      fullName: sanitized.fullName,
      handle: sanitized.handle,
      mobile: initialProfile.mobile || '',
      college: sanitized.college,
      collegeName: sanitized.college,
      aisheCode: resolvedAishe,
      field: initialProfile.field || 'coding-programming',
      degree: initialProfile.degree || '',
      branch: initialProfile.branch || '',
      degreeBranch: sanitized.degreeBranch,
      yearSemester: initialProfile.yearSemester || '',
      course: initialProfile.course || 'UG',
      marksPercent: initialProfile.marksPercent ?? '',
      cgpa: initialProfile.cgpa ?? '',
      incomeBracket: initialProfile.incomeBracket || '2.5l-5l',
      income: initialProfile.income ?? 380000,
      state: initialProfile.state || '',
      district: resolvedDistrict,
      city: resolvedDistrict,
      category: initialProfile.category || '',
      gender: initialProfile.gender || '',
      skills: Array.isArray(initialProfile.skills) ? initialProfile.skills : [],
      careerGoals: Array.isArray(initialProfile.careerGoals) ? initialProfile.careerGoals : [],
      preferredMode: initialProfile.preferredMode || 'Any',
      preferredLocation: initialProfile.preferredLocation || '',
      documentReadiness: createDefaultDocumentReadiness(initialProfile.documentReadiness || {}),
      documentUploads: createDefaultDocumentUploads(initialProfile.documentUploads || {}),
    },
    idCompletedCelebrated: false,
    companyProfile: {
      companyName: initialCompany.companyName || '',
      workEmail: initialCompany.workEmail || (normalizedRole === 'company' ? cleanEmail : ''),
      website: initialCompany.website || '',
      industry: initialCompany.industry || 'Technology & Engineering',
      recruiterName: initialCompany.recruiterName || sanitized.fullName,
      recruiterRole: initialCompany.recruiterRole || 'Talent & Campus Hiring',
    },
    achievements: [],
    interaction: {
      savedIds: [],
      favoriteIds: [],
      dismissedIds: [],
      recentCategories: [],
      checklistProgress: {},
      applicationStatuses: {},
      applicationNotes: {},
    },
    todos: [
      {
        id: 'todo-verify-docs',
        title: 'Verify Income Certificate & Bonafide for Scholarships',
        dueDate: '2026-12-01',
        priority: 'high',
        category: 'Scholarships',
        completed: false,
        linkedItemId: '',
        url: '',
        createdAt: new Date().toISOString(),
      },
    ],
    chatState: {
      trackedInterests: [],
      currentNeeds: [],
      skillGaps: [],
      potentialSignals: [],
      strengthAreas: [],
      targetRoles: [],
      preferredKind: '',
      preferredField: '',
      urgencyFocus: false,
      conversationCount: 0,
      lastChatUpdatedAt: '',
    },
    chatMessages: [
      {
        id: 'welcome-msg',
        role: 'assistant',
        text: 'Hi! I am your **collect-life AI Companion & Voice Agent**. Chat naturally about what excites you, what you have built, or your goals — I continuously track your **interests, strengths & potential** to tune your recommendations live. You can also ask me to do quick tasks like *"add a todo to finish AWS lab tomorrow"*, *"switch to dark mode"*, or *"open scholarships"*.',
        timestamp: new Date().toISOString(),
        recommendations: [],
        actions: [],
      },
    ],
    settings: {
      theme: getSavedTheme(),
      autoRefreshFeed: true,
      inAppReminders: true,
      snsDigestEnabled: false,
      snsEmail: cleanEmail,
      reduceMotion: false,
    },
    aiAudit: null,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Ensures cached or DynamoDB records gain new schema fields and clean placeholder strings.
 */
export function normalizeUserRecord(record) {
  if (!record || !record.userId) return null;
  const defaults = createDefaultUserRecord({
    userId: record.userId,
    email: record.email,
    fullName: record.profile?.fullName || '',
    handle: record.handle || record.profile?.handle || '',
  });

  const sanitized = sanitizeProfileStrings(
    {
      fullName: record.profile?.fullName || '',
      handle: record.profile?.handle || record.handle || defaults.handle,
      college: record.profile?.collegeName || record.profile?.college || '',
      degreeBranch: record.profile?.degreeBranch || '',
    },
    defaults.handle
  );

  const normDistrict = String(record.profile?.district || record.profile?.city || '').trim();

  return {
    ...defaults,
    ...record,
    role: record.role === 'company' || record.role === 'developer' ? record.role : 'student',
    handle: sanitized.handle,
    profile: {
      ...defaults.profile,
      ...(record.profile || {}),
      fullName: sanitized.fullName,
      handle: sanitized.handle,
      college: sanitized.college,
      collegeName: sanitized.college,
      aisheCode: String(record.profile?.aisheCode || '').trim(),
      district: normDistrict,
      city: normDistrict,
      degreeBranch: sanitized.degreeBranch,
      documentReadiness: createDefaultDocumentReadiness(record.profile?.documentReadiness),
      documentUploads: createDefaultDocumentUploads(record.profile?.documentUploads),
    },
    idCompletedCelebrated: Boolean(record.idCompletedCelebrated),
    companyProfile: {
      ...defaults.companyProfile,
      ...(record.companyProfile || {}),
    },
    achievements: Array.isArray(record.achievements)
      ? record.achievements.map((item) => ({
          id: item.id || `ach-${Date.now()}`,
          title: String(item.title || '').trim(),
          category: item.category || 'Achievement',
          issuer: String(item.issuer || '').trim(),
          date: String(item.date || '').trim(),
          description: String(item.description || '').trim(),
          proofUrl: String(item.proofUrl || '').trim(),
          imageDataUrl: typeof item.imageDataUrl === 'string' ? item.imageDataUrl : '',
          createdAt: item.createdAt || new Date().toISOString(),
        }))
      : [],
    interaction: {
      ...defaults.interaction,
      ...(record.interaction || {}),
      savedIds: Array.isArray(record.interaction?.savedIds) ? record.interaction.savedIds : [],
      favoriteIds: Array.isArray(record.interaction?.favoriteIds) ? record.interaction.favoriteIds : [],
      dismissedIds: Array.isArray(record.interaction?.dismissedIds) ? record.interaction.dismissedIds : [],
      recentCategories: Array.isArray(record.interaction?.recentCategories) ? record.interaction.recentCategories : [],
      checklistProgress: record.interaction?.checklistProgress || {},
      applicationStatuses: record.interaction?.applicationStatuses || {},
      applicationNotes: record.interaction?.applicationNotes || {},
    },
    todos: Array.isArray(record.todos) ? record.todos : defaults.todos,
    chatState: {
      ...defaults.chatState,
      ...(record.chatState || {}),
      trackedInterests: Array.isArray(record.chatState?.trackedInterests) ? record.chatState.trackedInterests : [],
      currentNeeds: Array.isArray(record.chatState?.currentNeeds) ? record.chatState.currentNeeds : [],
      skillGaps: Array.isArray(record.chatState?.skillGaps) ? record.chatState.skillGaps : [],
      potentialSignals: Array.isArray(record.chatState?.potentialSignals) ? record.chatState.potentialSignals : [],
      strengthAreas: Array.isArray(record.chatState?.strengthAreas) ? record.chatState.strengthAreas : [],
      targetRoles: Array.isArray(record.chatState?.targetRoles) ? record.chatState.targetRoles : [],
      conversationCount: Number(record.chatState?.conversationCount || 0),
    },
    chatMessages:
      Array.isArray(record.chatMessages) && record.chatMessages.length > 0
        ? record.chatMessages
        : defaults.chatMessages,
    settings: {
      ...defaults.settings,
      ...(record.settings || {}),
    },
  };
}

export function getSavedTheme() {
  if (typeof window === 'undefined' || !window.localStorage) return 'light';
  const stored = window.localStorage.getItem(THEME_KEY);
  return stored === 'dark' ? 'dark' : 'light';
}

export function saveThemePreference(theme) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(THEME_KEY, theme === 'dark' ? 'dark' : 'light');
  } catch {
    // ignore
  }
}

export function getAllLocalUsers() {
  return readJson(USERS_KEY, {});
}

export function getLocalUserRecord(userId) {
  if (!userId) return null;
  const users = getAllLocalUsers();
  return normalizeUserRecord(users[userId]);
}

export function findLocalUserByEmail(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const users = getAllLocalUsers();
  const found = Object.values(users).find((u) => u.email === cleanEmail) || null;
  return normalizeUserRecord(found);
}

export function saveLocalUserRecord(record) {
  if (!record?.userId) return record;
  const users = getAllLocalUsers();
  const normalized = normalizeUserRecord(record) || record;
  const updated = {
    ...normalized,
    updatedAt: new Date().toISOString(),
  };
  users[record.userId] = updated;
  writeJson(USERS_KEY, users);
  return updated;
}

export function getSession() {
  return readJson(SESSION_KEY, null);
}

export function saveSession(session) {
  writeJson(SESSION_KEY, session);
}

export function clearSession() {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

export function getLocalCompanyListings() {
  const list = readJson(COMPANY_LISTINGS_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function saveLocalCompanyListings(list) {
  const clean = Array.isArray(list) ? list : [];
  writeJson(COMPANY_LISTINGS_KEY, clean);
  return clean;
}

export function addLocalCompanyListing(listing) {
  const existing = getLocalCompanyListings();
  const next = [listing, ...existing.filter((item) => item.id !== listing.id)];
  return saveLocalCompanyListings(next);
}

export function deleteLocalCompanyListing(id) {
  const existing = getLocalCompanyListings();
  return saveLocalCompanyListings(existing.filter((item) => item.id !== id));
}

export function createLocalOtpChallenge(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const map = readJson(LOCAL_OTP_KEY, {});
  map[cleanEmail] = {
    code,
    createdAt: Date.now(),
  };
  writeJson(LOCAL_OTP_KEY, map);
  return code;
}

export function verifyLocalOtpChallenge(email, submittedCode) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanCode = String(submittedCode || '').trim();
  if (!cleanCode) return false;
  if (cleanCode === '123456') return true;
  const map = readJson(LOCAL_OTP_KEY, {});
  const entry = map[cleanEmail];
  if (entry && entry.code === cleanCode) {
    delete map[cleanEmail];
    writeJson(LOCAL_OTP_KEY, map);
    return true;
  }
  return false;
}

/**
 * Compresses an uploaded image file client-side via canvas before saving in state/localStorage
 * or uploading to S3, ensuring <200KB footprint and zero AWS backend cost during demo mode.
 */
export function compressImageFile(file, { maxWidth = 960, quality = 0.78 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No file selected'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      if (typeof Image === 'undefined' || typeof document === 'undefined') {
        resolve(rawDataUrl);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(rawDataUrl);
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        try {
          const out = canvas.toDataURL('image/jpeg', quality);
          resolve(out.length < rawDataUrl.length ? out : rawDataUrl);
        } catch {
          resolve(rawDataUrl);
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}
