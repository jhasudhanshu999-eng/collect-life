import { DOCUMENT_READINESS_ITEMS } from '../config/challengeCategories.js';
import { getDaysLeft, isExpired } from './matcher.js';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Allows only safe http/https URLs for external apply links.
 */
export function sanitizeExternalUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return '';
  }
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Formats an ISO-8601 timestamp into a clear local/IST readable badge label.
 */
export function formatLastUpdated(isoString) {
  if (typeof isoString !== 'string' || !isoString.trim()) {
    return 'Recently updated';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return 'Recently updated';
  }
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

/**
 * Formats a YYYY-MM-DD deadline into an explicit date + IST time context
 * (e.g., "Dec 2, 2026 · 11:59 PM IST") alongside relative countdown text.
 */
export function formatExplicitDeadlineDate(deadlineStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(deadlineStr || '').trim());
  if (!match) return '';
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = MONTHS_SHORT[monthIdx];
  if (!monthName) return '';
  return `${monthName} ${day}, ${year} · 11:59 PM IST`;
}

/**
 * Computes Document Readiness metrics cleanly from actual checked documents (0-100%).
 */
export function getDocumentReadinessSummary(profile, requiredDocs = DOCUMENT_READINESS_ITEMS) {
  const docs = Array.isArray(requiredDocs) && requiredDocs.length > 0 ? requiredDocs : DOCUMENT_READINESS_ITEMS;
  const readinessMap = profile?.documentReadiness || {};
  const ready = [];
  const missing = [];

  for (const doc of docs) {
    if (readinessMap[doc]) {
      ready.push(doc);
    } else {
      missing.push(doc);
    }
  }

  const total = docs.length;
  const readyCount = ready.length;
  const percent = total > 0 ? Math.round((readyCount / total) * 100) : 0;

  return {
    total,
    readyCount,
    percent,
    ready,
    missing,
    summaryText:
      missing.length === 0
        ? `All ${total}/${total} core documents ready`
        : `${readyCount}/${total} docs ready — Missing: ${missing.join(', ')}`,
  };
}

/**
 * Computes exact 0-100% metrics for Readiness Overview without artificial minimum floors.
 */
export function computeReadinessMetrics(user, ranked) {
  const scholarships = ranked?.scholarships || [];
  const eligibleCount = scholarships.filter((s) => s.eligibilityStatus === 'eligible').length;
  const almostCount = scholarships.filter((s) => s.eligibilityStatus === 'almost').length;
  const eligibilityPct =
    scholarships.length > 0
      ? Math.round(((eligibleCount + almostCount * 0.4) / scholarships.length) * 100)
      : 0;

  const readiness = getDocumentReadinessSummary(user?.profile);
  const docsPct = readiness.percent;

  const pool = [...(ranked?.challenges || []), ...(ranked?.courses || [])];
  const topFive = pool.slice(0, 5);
  const skillPct =
    topFive.length > 0
      ? Math.round(topFive.reduce((sum, item) => sum + (item.matchScore || 0), 0) / topFive.length)
      : 0;

  const savedTotal = new Set([
    ...(user?.interaction?.savedIds || []),
    ...(user?.interaction?.favoriteIds || []),
  ]).size;
  const statusVals = Object.values(user?.interaction?.applicationStatuses || {});
  const progressed = statusVals.filter((s) => s && s !== 'saved').length;
  const completedTodos = (user?.todos || []).filter((t) => t.completed).length;
  const totalTodos = (user?.todos || []).length;
  const momentumPct = Math.min(
    100,
    savedTotal * 12 + progressed * 20 + completedTodos * 15 + (totalTodos > 0 ? 5 : 0)
  );

  const overallPct = Math.round((eligibilityPct + docsPct + skillPct + momentumPct) / 4);

  return {
    eligibilityPct,
    docsPct,
    skillPct,
    momentumPct,
    overallPct,
    eligibleCount,
    almostCount,
    missingDocs: readiness.missing,
    readyCount: readiness.readyCount,
    totalDocs: readiness.total,
    readinessText: readiness.summaryText,
    savedTotal,
    progressed,
  };
}

/**
 * Returns formatted deadline badge metadata with explicit IST date + relative countdown.
 */
export function getChallengeDeadlineMeta(deadlineStr, referenceDate = new Date()) {
  if (typeof deadlineStr !== 'string' || !deadlineStr.trim()) {
    return {
      text: 'Check official link',
      shortLabel: 'Check official link',
      explicitDate: '',
      rawDate: '',
      daysLeft: null,
      isUrgent: false,
      isSoonThreeDays: false,
      isExpired: false,
    };
  }

  const trimmed = deadlineStr.trim();
  const daysLeft = getDaysLeft(trimmed, referenceDate);

  if (daysLeft === null) {
    return {
      text: trimmed,
      shortLabel: trimmed,
      explicitDate: '',
      rawDate: '',
      daysLeft: null,
      isUrgent: false,
      isSoonThreeDays: false,
      isExpired: false,
    };
  }

  const expired = isExpired(trimmed, referenceDate);
  const explicitDate = formatExplicitDeadlineDate(trimmed);
  let relativeLabel = `${daysLeft} days left`;
  if (expired) {
    relativeLabel = 'Closed';
  } else if (daysLeft === 0) {
    relativeLabel = 'Closes today';
  } else if (daysLeft === 1) {
    relativeLabel = '1 day left';
  }

  return {
    text: `${relativeLabel} (${explicitDate})`,
    shortLabel: relativeLabel,
    explicitDate,
    rawDate: trimmed,
    daysLeft,
    isUrgent: !expired && daysLeft <= 14,
    isSoonThreeDays: !expired && daysLeft <= 3,
    isExpired: expired,
  };
}

/**
 * Counts events per categoryId plus total (`all`).
 */
export function countByCategory(events) {
  const counts = { all: 0 };
  if (!Array.isArray(events)) {
    return counts;
  }
  for (const item of events) {
    counts.all += 1;
    if (item?.categoryId) {
      counts[item.categoryId] = (counts[item.categoryId] || 0) + 1;
    }
  }
  return counts;
}

/**
 * Filters challenges by field category, optional subcategory, opportunity kind, and keyword search.
 */
export function filterChallenges(events, filters = {}) {
  if (!Array.isArray(events)) {
    return [];
  }

  const {
    categoryId = 'all',
    subcategory = 'all',
    kind = 'all',
    mode = 'all',
    query = '',
  } = filters;

  const tokens = String(query || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  return events.filter((item) => {
    if (!item) return false;

    if (categoryId !== 'all' && item.categoryId !== categoryId) {
      return false;
    }

    if (subcategory !== 'all' && item.subcategory !== subcategory) {
      return false;
    }

    if (kind !== 'all' && item.kind !== kind) {
      return false;
    }

    if (mode !== 'all' && String(item.mode || '').toLowerCase() !== String(mode).toLowerCase()) {
      return false;
    }

    if (tokens.length > 0) {
      const searchable = [
        item.title,
        item.organizer,
        item.subcategory,
        item.summary,
        item.fullDetails,
        item.location,
        item.eligibility,
        item.rewardOrPackage,
        ...(Array.isArray(item.tags) ? item.tags : []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const allMatch = tokens.every((token) => searchable.includes(token));
      if (!allMatch) {
        return false;
      }
    }

    return true;
  });
}
