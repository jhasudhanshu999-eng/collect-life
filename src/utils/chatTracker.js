/**
 * Lightweight, zero-cost local NLP/intent & interest extractor for the AI Guide side-panel.
 * Tracks evolving interests, skill gaps, opportunity types, and urgency,
 * and live re-ranks Scholarships, Events, Job Vacancies, and Free Skill Courses.
 */

const INTEREST_RULES = [
  { pattern: /\b(cloud|aws|serverless|lambda|devops|docker)\b/i, tag: 'Cloud & AWS', field: 'coding-programming' },
  { pattern: /\b(ai|ml|machine learning|llm|genai|data science)\b/i, tag: 'AI & ML', field: 'coding-programming' },
  { pattern: /\b(react|frontend|full[- ]?stack|web dev|javascript|node|html|css)\b/i, tag: 'Full-Stack Web', field: 'coding-programming' },
  { pattern: /\b(dsa|competitive|algorithms|icpc|codeforces|coding contest|cs50)\b/i, tag: 'Competitive Coding', field: 'coding-programming' },
  { pattern: /\b(python)\b/i, tag: 'Python', field: 'coding-programming' },
  { pattern: /\b(hackathon|sih|buildathon|coding)\b/i, tag: 'Hackathons', field: 'coding-programming' },
  { pattern: /\b(ui\/?ux|figma|product design|design system|typography)\b/i, tag: 'UI/UX Design', field: 'art-craft' },
  { pattern: /\b(illustration|drawing|sketch|painting|fine art|art)\b/i, tag: 'Drawing & Illustration', field: 'art-craft' },
  { pattern: /\b(brand|motion|graphic|creative)\b/i, tag: 'Creative Design', field: 'art-craft' },
  { pattern: /\b(robotics|autonomous|drone|ros|mechatronics)\b/i, tag: 'Robotics', field: 'engineering-core' },
  { pattern: /\b(iot|embedded|firmware|stm32|esp32|microcontroller)\b/i, tag: 'Embedded & IoT', field: 'engineering-core' },
  { pattern: /\b(vlsi|semiconductor|verilog|fpga|ece)\b/i, tag: 'VLSI & Silicon', field: 'engineering-core' },
  { pattern: /\b(ev|electric|mechanical|civil|cad|core|get)\b/i, tag: 'Core Engineering', field: 'engineering-core' },
  { pattern: /\b(case study|consulting|strategy|management)\b/i, tag: 'Case Study & Strategy', field: 'business-management' },
  { pattern: /\b(pitch|startup|founder|entrepreneur|venture)\b/i, tag: 'Startup Pitch', field: 'business-management' },
  { pattern: /\b(analyst|analytics|sql|excel|finance|valuation|product operations|business)\b/i, tag: 'Business Analytics', field: 'business-management' },
];

const NEED_RULES = [
  { pattern: /\b(paid|stipend|salary|ctc)\b/i, need: 'Paid Stipend / CTC' },
  { pattern: /\b(summer|2027|2026)\b/i, need: 'Upcoming Batch / Summer Cycle' },
  { pattern: /\b(remote|online|work from home|wfh)\b/i, need: 'Remote / Online' },
  { pattern: /\b(scholarships?|tuition|financial aid|fee waiver|grants?)\b/i, need: 'Financial Aid / Scholarships' },
  { pattern: /\b(interns?|internships?|trainees?)\b/i, need: 'Internships' },
  { pattern: /\b(freshers?|full[- ]?time|jobs?|vacanc(?:y|ies)|hiring|placements?)\b/i, need: 'Full-Time / Fresher Roles' },
  { pattern: /\b(free courses?|nptel|swayam|coursera|freecodecamp|mit ocw|cs50|learn|skill gap|certificate)\b/i, need: 'Free Skill Courses' },
  { pattern: /\b(beginner|first time|team)\b/i, need: 'Team / Student Friendly' },
];

const SKILL_GAP_PATTERNS = [
  /(?:learn|improve|master|study|practice|brush up on|course on|courses for|weak in)\s+([a-zA-Z0-9+.#/\- ]{2,28})/i,
];

/**
 * Extracts structured signals from a user message and merges them with existing chat state.
 */
export function extractChatSignals(message, currentChatState = {}) {
  const text = String(message || '').trim();
  const prevInterests = Array.isArray(currentChatState.trackedInterests)
    ? currentChatState.trackedInterests
    : [];
  const prevNeeds = Array.isArray(currentChatState.currentNeeds)
    ? currentChatState.currentNeeds
    : [];
  const prevSkillGaps = Array.isArray(currentChatState.skillGaps)
    ? currentChatState.skillGaps
    : [];

  const extractedTags = [];
  let detectedField = currentChatState.preferredField || '';

  for (const rule of INTEREST_RULES) {
    if (rule.pattern.test(text)) {
      extractedTags.push(rule.tag);
      if (!detectedField) {
        detectedField = rule.field;
      }
    }
  }

  const extractedNeeds = [];
  for (const rule of NEED_RULES) {
    if (rule.pattern.test(text)) {
      extractedNeeds.push(rule.need);
    }
  }

  const extractedGaps = [];
  for (const gapRe of SKILL_GAP_PATTERNS) {
    const match = gapRe.exec(text);
    if (match?.[1]) {
      const cleaned = match[1]
        .replace(/\b(from|on|in|for|with|free|nptel|coursera|closing|soon)\b.*$/i, '')
        .trim();
      if (cleaned.length >= 2) {
        extractedGaps.push(cleaned);
      }
    }
  }

  // Opportunity kind inference
  let preferredKind = currentChatState.preferredKind || '';
  if (/\b(courses?|nptel|swayam|coursera|freecodecamp|mit ocw|cs50|learn|skill gap|syllabus|certificate)\b/i.test(text)) {
    preferredKind = 'course';
  } else if (/\b(scholarships?|tuition|fee|income|financial aid|grants?)\b/i.test(text)) {
    preferredKind = 'scholarship';
  } else if (/\b(interns?|internships?|jobs?|vacanc(?:y|ies)|hiring|trainees?|ctc|placements?)\b/i.test(text)) {
    preferredKind = 'vacancy';
  } else if (/\b(hackathons?|contests?|competitions?|challenges?|pitch(?:es)?|case stud(?:y|ies)|drawing)\b/i.test(text)) {
    preferredKind = 'competition';
  }

  const urgencyFocus =
    /\b(this month|this week|urgent|closing soon|soon|deadline|immediate|fast)\b/i.test(text)
      ? true
      : Boolean(currentChatState.urgencyFocus);

  const trackedInterests = Array.from(new Set([...extractedTags, ...prevInterests])).slice(0, 10);
  const currentNeeds = Array.from(new Set([...extractedNeeds, ...prevNeeds])).slice(0, 8);
  const skillGaps = Array.from(new Set([...extractedGaps, ...prevSkillGaps])).slice(0, 6);

  return {
    trackedInterests,
    currentNeeds,
    skillGaps,
    preferredKind,
    preferredField: detectedField,
    urgencyFocus,
    newlyAddedTags: extractedTags,
    newlyAddedNeeds: extractedNeeds,
    newlyAddedGaps: extractedGaps,
  };
}

/**
 * Processes a user chat prompt, updates tracked interests/needs/skill gaps,
 * and generates a concise personalized advisor response across all feeds.
 */
export function runChatAdvisor({ message, currentChatState = {}, rankedFeeds = {}, profile = {} }) {
  const updatedSignals = extractChatSignals(message, currentChatState);
  const firstName = profile?.fullName ? profile.fullName.split(' ')[0] : 'there';

  let pool = rankedFeeds.forYou || [];
  if (updatedSignals.preferredKind === 'scholarship') {
    pool = (rankedFeeds.scholarships || []).filter((s) => s.eligibilityStatus !== 'ineligible');
  } else if (updatedSignals.preferredKind === 'vacancy') {
    pool = (rankedFeeds.challenges || []).filter((c) => c.kind === 'vacancy');
  } else if (updatedSignals.preferredKind === 'competition') {
    pool = (rankedFeeds.challenges || []).filter((c) => c.kind === 'competition');
  } else if (updatedSignals.preferredKind === 'course') {
    pool = rankedFeeds.courses || [];
  }

  // Pick top 2 from primary pool + 1 top free course if primary wasn't already courses
  const primaryMatches = pool.slice(0, 3);
  const courseSuggestion =
    updatedSignals.preferredKind !== 'course' && (rankedFeeds.courses || []).length > 0
      ? [rankedFeeds.courses[0]]
      : [];

  const combinedRecs = [...primaryMatches, ...courseSuggestion]
    .filter((item, idx, arr) => arr.findIndex((x) => x.id === item.id) === idx)
    .slice(0, 3);

  const signalSummaryParts = [];
  if (updatedSignals.newlyAddedTags.length > 0) {
    signalSummaryParts.push(`tracked interests (${updatedSignals.newlyAddedTags.join(', ')})`);
  }
  if (updatedSignals.newlyAddedGaps.length > 0) {
    signalSummaryParts.push(`skill goals (${updatedSignals.newlyAddedGaps.join(', ')})`);
  }
  if (updatedSignals.newlyAddedNeeds.length > 0) {
    signalSummaryParts.push(`active needs (${updatedSignals.newlyAddedNeeds.join(', ')})`);
  }
  if (updatedSignals.urgencyFocus) {
    signalSummaryParts.push('closing-soon priority');
  }

  let replyText = '';
  if (signalSummaryParts.length > 0) {
    replyText = `Got it, ${firstName}! Updated from your preferences with ${signalSummaryParts.join(' and ')} — Scholarships, Events, Vacancies, and Free Courses are sorted for you.`;
  } else if (/reset|clear/i.test(message)) {
    replyText = 'You can clear your tracked signals anytime in Settings → Reset Chat Memory. Tell me any skill to learn, hackathon, job role, or scholarship need!';
  } else if (/document|cert|bonafide|income/i.test(message)) {
    replyText = `Make sure your core documents (College ID, Income Certificate, Bonafide, Resume, Portfolio) are checked off in Credentials & Docs so your Scholarship Readiness bar stays green, ${firstName}.`;
  } else {
    replyText = `I refreshed your personalized feed, ${firstName}. Try asking for "free NPTEL DSA courses", "paid AWS summer internships", "UI/UX contests closing soon", or "low-income scholarships".`;
  }

  return {
    nextChatState: {
      trackedInterests: updatedSignals.trackedInterests,
      currentNeeds: updatedSignals.currentNeeds,
      skillGaps: updatedSignals.skillGaps,
      preferredKind: updatedSignals.preferredKind,
      preferredField: updatedSignals.preferredField,
      urgencyFocus: updatedSignals.urgencyFocus,
    },
    replyText,
    recommendations: combinedRecs.map((item) => ({
      id: item.id,
      itemType: item.itemType,
      title: item.name || item.title,
      matchScore: item.matchScore,
      subtitle: item.platform || item.provider || item.organizer,
    })),
    didUpdateSignals:
      updatedSignals.newlyAddedTags.length > 0 ||
      updatedSignals.newlyAddedNeeds.length > 0 ||
      updatedSignals.newlyAddedGaps.length > 0 ||
      updatedSignals.preferredKind !== (currentChatState.preferredKind || '') ||
      updatedSignals.urgencyFocus !== Boolean(currentChatState.urgencyFocus),
  };
}

/**
 * Formats compact chat prompt messages for external LLM providers configured in Developer Console.
 */
export function buildAdvisorMessages({
  userMessage,
  history = [],
  profile = {},
  chatState = {},
  rankedFeeds = {},
}) {
  const topCandidates = (rankedFeeds.forYou || []).slice(0, 8).map((item) => ({
    id: item.id,
    itemType: item.itemType,
    title: item.name || item.title,
    org: item.platform || item.provider || item.organizer || '',
    deadline: item.deadline || item.timeline || '',
    matchScore: item.matchScore || 0,
  }));

  const systemPrompt = [
    'You are the collect-life AI Study & Opportunity Guide for Indian students.',
    'Give concise, practical, encouraging advice (under 110 words) referencing exact matching opportunities when relevant.',
    'Student context:',
    `- Name: ${profile.fullName || 'Student'}, Degree/Branch: ${profile.degree || ''} ${profile.branch || ''}, Year: ${profile.yearOfStudy || ''}`,
    `- Location: ${[profile.city, profile.state].filter(Boolean).join(', ') || 'India'}, College: ${profile.college || 'Not specified'}`,
    `- Skills: ${(profile.skills || []).join(', ') || 'General'}, Goals: ${profile.careerGoals || 'Career & scholarships'}`,
    `- Tracked interests: ${(chatState.trackedInterests || []).join(', ') || 'None yet'}`,
    `- Top matched feed items JSON: ${JSON.stringify(topCandidates)}`,
    'At the very end, optionally append <signals>{"interests":[],"needs":[],"skillGaps":[],"recommendedIds":[]}</signals> containing any newly discovered student interests or matching item IDs.',
  ].join('\n');

  const recentHistory = (Array.isArray(history) ? history : [])
    .slice(-6)
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && m.text)
    .map((m) => ({ role: m.role, content: String(m.text).slice(0, 600) }));

  return [
    { role: 'system', content: systemPrompt },
    ...recentHistory,
    { role: 'user', content: String(userMessage || '') },
  ];
}

/**
 * Parses a custom LLM provider reply, strips optional <signals> JSON, merges tracked interests,
 * and attaches up to 3 relevant clickable recommendations from rankedFeeds.
 */
export function parseAdvisorLlmResponse({
  rawText,
  userMessage = '',
  currentChatState = {},
  rankedFeeds = {},
}) {
  let cleanText = String(rawText || '').trim();
  let parsedSignals = {};

  const sigMatch = /<signals>([\s\S]*?)<\/signals>/i.exec(cleanText);
  if (sigMatch?.[1]) {
    cleanText = cleanText.replace(sigMatch[0], '').trim();
    try {
      const json = JSON.parse(sigMatch[1].trim());
      if (json && typeof json === 'object') {
        parsedSignals = json;
      }
    } catch {
      // Ignore malformed optional <signals> JSON
    }
  }

  const ruleSignals = extractChatSignals(userMessage, currentChatState);
  const llmInterests = Array.isArray(parsedSignals.interests)
    ? parsedSignals.interests.map((x) => String(x).trim()).filter(Boolean)
    : [];
  const llmNeeds = Array.isArray(parsedSignals.needs)
    ? parsedSignals.needs.map((x) => String(x).trim()).filter(Boolean)
    : [];
  const llmGaps = Array.isArray(parsedSignals.skillGaps)
    ? parsedSignals.skillGaps.map((x) => String(x).trim()).filter(Boolean)
    : [];

  const trackedInterests = Array.from(
    new Set([...llmInterests, ...ruleSignals.trackedInterests])
  ).slice(0, 10);
  const currentNeeds = Array.from(
    new Set([...llmNeeds, ...ruleSignals.currentNeeds])
  ).slice(0, 8);
  const skillGaps = Array.from(
    new Set([...llmGaps, ...ruleSignals.skillGaps])
  ).slice(0, 6);

  const allPool = [
    ...(rankedFeeds.forYou || []),
    ...(rankedFeeds.scholarships || []),
    ...(rankedFeeds.challenges || []),
    ...(rankedFeeds.courses || []),
  ];
  const requestedIds = Array.isArray(parsedSignals.recommendedIds)
    ? parsedSignals.recommendedIds.map(String)
    : [];

  const matchedById = requestedIds
    .map((id) => allPool.find((item) => String(item.id) === id))
    .filter(Boolean);

  const fallbackMatches = (rankedFeeds.forYou || []).slice(0, 3);
  const picked = (matchedById.length > 0 ? matchedById : fallbackMatches)
    .filter((item, idx, arr) => arr.findIndex((x) => x.id === item.id) === idx)
    .slice(0, 3);

  const prevInterests = Array.isArray(currentChatState.trackedInterests)
    ? currentChatState.trackedInterests
    : [];
  const prevNeeds = Array.isArray(currentChatState.currentNeeds)
    ? currentChatState.currentNeeds
    : [];
  const prevGaps = Array.isArray(currentChatState.skillGaps)
    ? currentChatState.skillGaps
    : [];

  const didUpdateSignals =
    trackedInterests.length > prevInterests.length ||
    currentNeeds.length > prevNeeds.length ||
    skillGaps.length > prevGaps.length ||
    ruleSignals.preferredKind !== (currentChatState.preferredKind || '') ||
    ruleSignals.urgencyFocus !== Boolean(currentChatState.urgencyFocus);

  return {
    replyText: cleanText || 'Updated your feed based on your goals.',
    nextChatState: {
      trackedInterests,
      currentNeeds,
      skillGaps,
      preferredKind: ruleSignals.preferredKind,
      preferredField: ruleSignals.preferredField,
      urgencyFocus: ruleSignals.urgencyFocus,
    },
    recommendations: picked.map((item) => ({
      id: item.id,
      itemType: item.itemType,
      title: item.name || item.title,
      matchScore: item.matchScore,
      subtitle: item.platform || item.provider || item.organizer,
    })),
    didUpdateSignals,
  };
}

/**
 * Deterministic instant profile & readiness audit (works offline / zero-cost).
 */
export function runInstantAccountAudit({
  profile = {},
  documents = {},
  rankedFeeds = {},
}) {
  const firstName = profile?.fullName ? profile.fullName.split(' ')[0] : 'there';
  const eligibleScholarships = (rankedFeeds.scholarships || []).filter(
    (s) => s.eligibilityStatus !== 'ineligible'
  );
  const topScholarship = eligibleScholarships[0];
  const topEvent = (rankedFeeds.challenges || [])[0];
  const topCourse = (rankedFeeds.courses || [])[0];

  const docChecks = [
    { keys: ['College ID', 'collegeId'], label: 'College ID' },
    { keys: ['Income Certificate', 'incomeCert'], label: 'Income Certificate' },
    { keys: ['Bonafide', 'bonafide'], label: 'Bonafide Certificate' },
    { keys: ['Resume', 'resume'], label: 'Updated Resume' },
    { keys: ['Portfolio', 'portfolio'], label: 'GitHub / Portfolio' },
  ];
  const missingDocs = docChecks
    .filter((entry) => !entry.keys.some((k) => Boolean(documents?.[k])))
    .map((entry) => entry.label);

  const lines = [
    `**Quick Account Audit for ${firstName}:**`,
    `- **Scholarships:** ${eligibleScholarships.length} active match(es)${topScholarship ? ` (Top: ${topScholarship.name}, ${topScholarship.matchScore}% match)` : ''}.`,
    `- **Opportunities:** ${topEvent ? `${topEvent.title} (${topEvent.organizer || topEvent.kind})` : 'Browse Challenges & Vacancies for fresh deadlines'}.`,
    `- **Skill Boost:** ${topCourse ? `${topCourse.title} on ${topCourse.platform}` : 'Explore Free Courses to close skill gaps'}.`,
    missingDocs.length > 0
      ? `- **Next Document Step:** Upload/prepare **${missingDocs.slice(0, 3).join(', ')}** in Profile → Credentials & Docs.`
      : '- **Document Readiness:** All 5 core documents checked! You are application-ready.',
  ];

  const recommendations = [topScholarship, topEvent, topCourse]
    .filter(Boolean)
    .slice(0, 3)
    .map((item) => ({
      id: item.id,
      itemType: item.itemType,
      title: item.name || item.title,
      matchScore: item.matchScore,
      subtitle: item.platform || item.provider || item.organizer,
    }));

  return {
    replyText: lines.join('\n'),
    recommendations,
  };
}

export function buildAuditMessages({
  profile = {},
  documents = {},
  chatState = {},
  rankedFeeds = {},
}) {
  const missingDocs = Object.entries(documents || {})
    .filter(([, ok]) => !ok)
    .map(([k]) => k);
  return buildAdvisorMessages({
    userMessage: `Audit my student profile (${profile.degree || ''} ${profile.branch || ''}, CGPA ${profile.cgpa || 'N/A'}, income ${profile.incomeBracket || 'N/A'}), missing docs: ${missingDocs.join(', ') || 'none'}, and suggest my 3 best next actions across scholarships, events, and free courses.`,
    profile,
    chatState,
    rankedFeeds,
  });
}
