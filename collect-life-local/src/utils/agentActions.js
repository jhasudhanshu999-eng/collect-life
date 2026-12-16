/**
 * Deterministic, strictly whitelisted web-app agent actions for collect-life.
 * Parses natural-language text or voice commands (or optional <action>{...}</action>
 * emitted by Sarvam AI / custom LLM) into safe UI mutations.
 */

const ALLOWED_ACTION_TYPES = new Set([
  'navigate',
  'search',
  'reset_search',
  'toggle_theme',
  'add_todo',
  'open_item',
  'bookmark_top',
  'run_audit',
  'scroll_feed',
  'open_readiness',
]);

const ALLOWED_PAGES = new Set([
  'dashboard',
  'scholarships',
  'challenges',
  'vacancies',
  'courses',
  'saves',
  'todos',
  'profile',
]);

const PAGE_SYNONYMS = [
  { page: 'scholarships', re: /\b(scholarships?|financial aid|tuition|grants?)\b/i },
  { page: 'challenges', re: /\b(challenges?|hackathons?|competitions?|contests?)\b/i },
  { page: 'vacancies', re: /\b(vacanc(?:y|ies)|internships?|jobs?|hiring|placements?)\b/i },
  { page: 'courses', re: /\b(free courses?|courses?|nptel|coursera|cs50|learning)\b/i },
  { page: 'saves', re: /\b(my saves?|saved|bookmarks?|favorites?|pipeline)\b/i },
  { page: 'todos', re: /\b(to-?dos?|reminders?|tasks?|deadlines? list|checklist)\b/i },
  { page: 'profile', re: /\b(profile|account|settings|achievements?|credentials?|resume)\b/i },
  { page: 'dashboard', re: /\b(dashboard|home|overview)\b/i },
];

function parseSimpleDate(text) {
  const lower = String(text || '').toLowerCase();
  const isoMatch = /\b(\d{4}-\d{2}-\d{2})\b/.exec(lower);
  if (isoMatch?.[1]) return isoMatch[1];

  const now = new Date();
  if (/\btoday\b/.test(lower)) {
    return now.toISOString().slice(0, 10);
  }
  if (/\btomorrow\b/.test(lower)) {
    now.setDate(now.getDate() + 1);
    return now.toISOString().slice(0, 10);
  }
  if (/\bnext week\b/.test(lower)) {
    now.setDate(now.getDate() + 7);
    return now.toISOString().slice(0, 10);
  }
  return '';
}

/**
 * Validates and sanitizes any <action> JSON emitted by an external LLM so only safe,
 * pre-approved UI operations can ever execute.
 */
export function sanitizeAgentAction(rawAction) {
  if (!rawAction || typeof rawAction !== 'object') return null;
  const type = String(rawAction.type || '').trim().toLowerCase();
  if (!ALLOWED_ACTION_TYPES.has(type)) return null;

  const params = rawAction.params && typeof rawAction.params === 'object' ? rawAction.params : {};

  if (type === 'navigate') {
    const page = String(params.page || rawAction.page || '').trim().toLowerCase();
    if (!ALLOWED_PAGES.has(page)) return null;
    return { type: 'navigate', params: { page } };
  }

  if (type === 'search') {
    const query = String(params.query || rawAction.query || '').trim().slice(0, 80);
    if (!query) return null;
    return { type: 'search', params: { query } };
  }

  if (type === 'toggle_theme') {
    const rawTheme = String(params.theme || rawAction.theme || 'toggle').trim().toLowerCase();
    const theme = rawTheme === 'dark' || rawTheme === 'light' ? rawTheme : 'toggle';
    return { type: 'toggle_theme', params: { theme } };
  }

  if (type === 'add_todo') {
    const title = String(params.title || rawAction.title || '').trim().slice(0, 120);
    if (!title) return null;
    const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(params.dueDate || '').trim())
      ? String(params.dueDate).trim()
      : parseSimpleDate(params.dueDate || '');
    const priority = ['high', 'medium', 'low'].includes(String(params.priority || '').toLowerCase())
      ? String(params.priority).toLowerCase()
      : 'medium';
    const category = String(params.category || 'Application').trim().slice(0, 32) || 'Application';
    return { type: 'add_todo', params: { title, dueDate, priority, category } };
  }

  if (type === 'open_item' || type === 'bookmark_top') {
    const query = String(params.query || params.keyword || rawAction.query || '').trim().slice(0, 80);
    return { type, params: { query } };
  }

  return { type, params: {} };
}

/**
 * Deterministically detects a safe web-app task command directly from user text or voice transcript.
 */
export function detectAgentActionFromText(rawMessage) {
  const text = String(rawMessage || '').trim();
  if (!text) return null;

  // 1. Add To-Do / Reminder / Task
  const todoMatch =
    /\b(?:add|create|set|make|schedule)\s+(?:a\s+)?(?:new\s+)?(?:to-?do|reminder|task)\s*(?:to|for|called|:)?\s+(.+)/i.exec(
      text
    ) ||
    /\bremind\s+me\s+(?:to|about)\s+(.+)/i.exec(text);
  if (todoMatch?.[1]) {
    const rawRest = todoMatch[1].trim();
    const dueDate = parseSimpleDate(rawRest);
    const cleanedTitle = rawRest
      .replace(/\b(?:by|on|for|before|due)\s+(?:today|tomorrow|next week|\d{4}-\d{2}-\d{2})\b/gi, '')
      .replace(/\b(?:today|tomorrow|next week)\b/gi, '')
      .replace(/[.,!?]+$/, '')
      .trim();
    if (cleanedTitle.length >= 2) {
      return {
        type: 'add_todo',
        params: {
          title: cleanedTitle.charAt(0).toUpperCase() + cleanedTitle.slice(1),
          dueDate,
          priority: /\burgent|important|high\b/i.test(text) ? 'high' : 'medium',
          category: /scholarship/i.test(text)
            ? 'Scholarships'
            : /course|nptel|study|dsa|lab/i.test(text)
              ? 'Course'
              : 'Application',
        },
      };
    }
  }

  // 2. Theme Toggle
  if (/\b(dark mode|night mode|switch to dark|turn on dark|enable dark)\b/i.test(text)) {
    return { type: 'toggle_theme', params: { theme: 'dark' } };
  }
  if (/\b(light mode|day mode|switch to light|turn on light|enable light)\b/i.test(text)) {
    return { type: 'toggle_theme', params: { theme: 'light' } };
  }
  if (/\b(toggle theme|change theme|switch theme)\b/i.test(text)) {
    return { type: 'toggle_theme', params: { theme: 'toggle' } };
  }

  // 3. Account Audit / Readiness Drawer
  if (/\b(audit my (?:profile|account)|run (?:an? )?audit|check my readiness|next steps audit)\b/i.test(text)) {
    return { type: 'run_audit', params: {} };
  }
  if (/\b(open readiness|document checklist|check my docs|readiness drawer)\b/i.test(text)) {
    return { type: 'open_readiness', params: {} };
  }

  // 4. Clear Search / Filters
  if (/\b(clear search|reset filters?|show all opportunities)\b/i.test(text)) {
    return { type: 'reset_search', params: {} };
  }

  // 5. Bookmark top matching item
  const bookmarkMatch =
    /\b(?:bookmark|save|star)\s+(?:the\s+)?(?:top|first|best)\s+(.+)/i.exec(text);
  if (bookmarkMatch?.[1]) {
    return {
      type: 'bookmark_top',
      params: { query: bookmarkMatch[1].replace(/[.,!?]+$/, '').trim() },
    };
  }

  // 6. Navigation commands ("open scholarships", "go to vacancies", "take me to profile")
  if (/\b(?:open|go to|navigate to|take me to|switch to|show me|visit)\b/i.test(text)) {
    for (const entry of PAGE_SYNONYMS) {
      if (entry.re.test(text)) {
        // Guard against "open details for Smart India Hackathon"
        if (/\bdetails?\s+(?:for|of)\b/i.test(text)) break;
        return { type: 'navigate', params: { page: entry.page } };
      }
    }
  }

  // 7. Search / Filter Feed
  const searchMatch =
    /\b(?:search|filter|look up)\s+(?:the\s+feed\s+)?(?:for\s+)?(.+)/i.exec(text);
  if (searchMatch?.[1]) {
    const query = searchMatch[1]
      .replace(/\b(?:on|in)\s+(?:the\s+)?(?:feed|dashboard|app)\b/gi, '')
      .replace(/[.,!?]+$/, '')
      .trim()
      .slice(0, 60);
    if (query.length >= 2) {
      return { type: 'search', params: { query } };
    }
  }

  // 8. Open Details for a specific item
  const openItemMatch = /\bopen\s+details?\s+(?:for|of)\s+(.+)/i.exec(text);
  if (openItemMatch?.[1]) {
    return {
      type: 'open_item',
      params: { query: openItemMatch[1].replace(/[.,!?]+$/, '').trim() },
    };
  }

  // 9. Scroll to Feed
  if (/\b(scroll down|show recommendations|go to feed|show my feed)\b/i.test(text)) {
    return { type: 'scroll_feed', params: {} };
  }

  return null;
}

export function getAgentActionLabel(action) {
  if (!action) return '';
  switch (action.type) {
    case 'navigate':
      return `Opened ${action.params?.page || 'section'}`;
    case 'search':
      return `Filtered feed for "${action.params?.query}"`;
    case 'reset_search':
      return 'Cleared feed search';
    case 'toggle_theme':
      return action.params?.theme === 'dark'
        ? 'Switched to Dark Mode'
        : action.params?.theme === 'light'
          ? 'Switched to Light Mode'
          : 'Toggled Theme';
    case 'add_todo':
      return `Added To-Do: ${action.params?.title}${action.params?.dueDate ? ` (${action.params.dueDate})` : ''}`;
    case 'open_item':
      return `Opened details for "${action.params?.query}"`;
    case 'bookmark_top':
      return `Bookmarked top match for "${action.params?.query}"`;
    case 'run_audit':
      return 'Ran Profile & Readiness Audit';
    case 'open_readiness':
      return 'Opened Document Readiness';
    case 'scroll_feed':
      return 'Scrolled to Recommended Feed';
    default:
      return '';
  }
}
