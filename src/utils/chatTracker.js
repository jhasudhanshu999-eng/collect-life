/**
 * Lightweight, zero-cost NLP/intent, potential & interest extractor for collect-life AI Studio & Guide.
 * Continuously tracks evolving interests, potential traits, strengths, target roles, skill gaps,
 * opportunity needs, and safe web-app agent actions — tuning recommendations live.
 */

import { detectAgentActionFromText, sanitizeAgentAction } from './agentActions.js';

const INTEREST_RULES = [
  { pattern: /\b(cloud|aws|serverless|lambda|devops|docker|kubernetes)\b/i, tag: 'Cloud & AWS', field: 'coding-programming' },
  { pattern: /\b(ai|ml|machine learning|llm|genai|deep learning|data science)\b/i, tag: 'AI & ML', field: 'coding-programming' },
  { pattern: /\b(react|frontend|full[- ]?stack|web dev|javascript|typescript|node|html|css)\b/i, tag: 'Full-Stack Web', field: 'coding-programming' },
  { pattern: /\b(dsa|competitive|algorithms|icpc|codeforces|leetcode|coding contest|cs50)\b/i, tag: 'Competitive Coding', field: 'coding-programming' },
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

const POTENTIAL_RULES = [
  {
    pattern: /\b(built|building|shipped|deploy(?:ed|ing)?|app|full[- ]?stack|serverless|api|project|prototype)\b/i,
    trait: 'Systems Builder',
  },
  {
    pattern: /\b(research|paper|publish|dataset|benchmark|experiment|physics|math|thesis|model)\b/i,
    trait: 'Research Aptitude',
  },
  {
    pattern: /\b(lead|leading|captain|organize|club|mentor|pitch|founder|community|team lead)\b/i,
    trait: 'Leadership & Initiative',
  },
  {
    pattern: /\b(figma|ux|user flow|design|wireframe|storytelling|brand|illustration|sketch)\b/i,
    trait: 'Product & Design Thinking',
  },
  {
    pattern: /\b(dsa|leetcode|codeforces|icpc|olympiad|algorithm|debug|optimi[sz]e|solve)\b/i,
    trait: 'Analytical Problem Solver',
  },
  {
    pattern: /\b(hardware|pcb|robot|drone|arduino|esp32|stm32|verilog|fpga|circuit|sensor)\b/i,
    trait: 'Hardware & Deep-Tech',
  },
  {
    pattern: /\b(case study|market|finance|valuation|strategy|consult|roi|pitch deck)\b/i,
    trait: 'Business & Strategy Acumen',
  },
];

const TARGET_ROLE_RULES = [
  { pattern: /\b(sde|software engineer|backend|frontend|full[- ]?stack|developer)\b/i, role: 'Software Engineer / SDE' },
  { pattern: /\b(cloud engineer|devops|serverless|aws intern|sre)\b/i, role: 'Cloud / DevOps Engineer' },
  { pattern: /\b(ai engineer|ml engineer|data scientist|genai|llm)\b/i, role: 'AI / ML Engineer' },
  { pattern: /\b(ui\/?ux|product designer|graphic designer|illustrator)\b/i, role: 'UI/UX & Product Designer' },
  { pattern: /\b(product manager|analyst|consulting|business analyst)\b/i, role: 'Product / Business Analyst' },
  { pattern: /\b(embedded|robotics|vlsi|hardware|core engineer)\b/i, role: 'Core / Embedded Engineer' },
  { pattern: /\b(research intern|phd|fellowship)\b/i, role: 'Research Intern / Fellow' },
];

const SKILL_GAP_PATTERNS = [
  /(?:learn|improve|master|study|practice|brush up on|course on|courses for|weak in|struggling with)\s+([a-zA-Z0-9+.#/\- ]{2,28})/i,
];

const STRENGTH_PATTERNS = [
  /(?:good at|strong in|experienced (?:in|with)|love working on|confident in|won|skilled in)\s+([a-zA-Z0-9+.#/\- ]{2,28})/i,
];

function cleanExtractedPhrase(raw) {
  return String(raw || '')
    .replace(/\b(from|on|in|for|with|and|free|nptel|coursera|closing|soon|because|that|so|to)\b.*$/i, '')
    .replace(/[.,!?]+$/, '')
    .trim();
}

/**
 * Extracts structured interest, need, skill-gap, potential, strength, and role signals
 * from a user message and merges them with existing chat state.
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
  const prevPotential = Array.isArray(currentChatState.potentialSignals)
    ? currentChatState.potentialSignals
    : [];
  const prevStrengths = Array.isArray(currentChatState.strengthAreas)
    ? currentChatState.strengthAreas
    : [];
  const prevRoles = Array.isArray(currentChatState.targetRoles)
    ? currentChatState.targetRoles
    : [];

  const extractedTags = [];
  let detectedField = currentChatState.preferredField || '';
  for (const rule of INTEREST_RULES) {
    if (rule.pattern.test(text)) {
      extractedTags.push(rule.tag);
      if (!detectedField) detectedField = rule.field;
    }
  }

  const extractedNeeds = [];
  for (const rule of NEED_RULES) {
    if (rule.pattern.test(text)) {
      extractedNeeds.push(rule.need);
    }
  }

  const extractedPotential = [];
  for (const rule of POTENTIAL_RULES) {
    if (rule.pattern.test(text)) {
      extractedPotential.push(rule.trait);
    }
  }

  const extractedRoles = [];
  for (const rule of TARGET_ROLE_RULES) {
    if (rule.pattern.test(text)) {
      extractedRoles.push(rule.role);
    }
  }

  const extractedGaps = [];
  for (const gapRe of SKILL_GAP_PATTERNS) {
    const match = gapRe.exec(text);
    if (match?.[1]) {
      const cleaned = cleanExtractedPhrase(match[1]);
      if (cleaned.length >= 2) extractedGaps.push(cleaned);
    }
  }

  const extractedStrengths = [];
  for (const stRe of STRENGTH_PATTERNS) {
    const match = stRe.exec(text);
    if (match?.[1]) {
      const cleaned = cleanExtractedPhrase(match[1]);
      if (cleaned.length >= 2) extractedStrengths.push(cleaned);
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
  const potentialSignals = Array.from(new Set([...extractedPotential, ...prevPotential])).slice(0, 8);
  const strengthAreas = Array.from(new Set([...extractedStrengths, ...prevStrengths])).slice(0, 8);
  const targetRoles = Array.from(new Set([...extractedRoles, ...prevRoles])).slice(0, 6);

  return {
    trackedInterests,
    currentNeeds,
    skillGaps,
    potentialSignals,
    strengthAreas,
    targetRoles,
    preferredKind,
    preferredField: detectedField,
    urgencyFocus,
    conversationCount: Number(currentChatState.conversationCount || 0) + 1,
    newlyAddedTags: extractedTags,
    newlyAddedNeeds: extractedNeeds,
    newlyAddedGaps: extractedGaps,
    newlyAddedPotential: extractedPotential,
    newlyAddedStrengths: extractedStrengths,
    newlyAddedRoles: extractedRoles,
  };
}

/**
 * Computes a clean, live summary of how tuned the recommendation algorithm is
 * based on profile completeness + tracked conversation signals.
 */
export function computeStudentPotentialSnapshot(profile = {}, chatState = {}) {
  const interests = Array.isArray(chatState.trackedInterests) ? chatState.trackedInterests : [];
  const potential = Array.isArray(chatState.potentialSignals) ? chatState.potentialSignals : [];
  const strengths = Array.isArray(chatState.strengthAreas) ? chatState.strengthAreas : [];
  const roles = Array.isArray(chatState.targetRoles) ? chatState.targetRoles : [];
  const gaps = Array.isArray(chatState.skillGaps) ? chatState.skillGaps : [];
  const needs = Array.isArray(chatState.currentNeeds) ? chatState.currentNeeds : [];

  const profileSignals =
    (profile.fullName ? 1 : 0) +
    (profile.college ? 1 : 0) +
    (profile.degreeBranch ? 1 : 0) +
    (Array.isArray(profile.skills) && profile.skills.length > 0 ? 2 : 0) +
    (Number(profile.cgpa) > 0 || Number(profile.marksPercent) > 0 ? 1 : 0);

  const signalCount =
    interests.length + potential.length + strengths.length + roles.length + gaps.length + needs.length;

  const tuningScore = Math.min(99, 24 + profileSignals * 6 + Math.min(40, signalCount * 5));
  const readinessLabel =
    tuningScore >= 85
      ? 'Deeply Tuned'
      : tuningScore >= 60
        ? 'Actively Adapting'
        : 'Warming Up';

  const topTrait = potential[0] || (interests[0] ? `${interests[0]} Explorer` : 'Discovering Potential');

  return {
    tuningScore,
    signalCount,
    readinessLabel,
    topTrait,
    topRoles: roles.slice(0, 2),
  };
}

/**
 * Processes a user chat prompt locally, detects optional safe agent action,
 * updates tracked interests/potential/needs/skill gaps, and generates a tailored reply.
 */
export function runChatAdvisor({ message, currentChatState = {}, rankedFeeds = {}, profile = {} }) {
  const updatedSignals = extractChatSignals(message, currentChatState);
  const detectedAction = detectAgentActionFromText(message);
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
    signalSummaryParts.push(`interests (${updatedSignals.newlyAddedTags.join(', ')})`);
  }
  if (updatedSignals.newlyAddedPotential.length > 0) {
    signalSummaryParts.push(`potential (${updatedSignals.newlyAddedPotential.join(', ')})`);
  }
  if (updatedSignals.newlyAddedStrengths.length > 0) {
    signalSummaryParts.push(`strengths (${updatedSignals.newlyAddedStrengths.join(', ')})`);
  }
  if (updatedSignals.newlyAddedRoles.length > 0) {
    signalSummaryParts.push(`target roles (${updatedSignals.newlyAddedRoles.join(', ')})`);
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
  if (detectedAction && signalSummaryParts.length === 0) {
    replyText = `Done, ${firstName}! I executed that right away in the app. Keep chatting about your projects, goals, or skills so I can keep sharpening your recommendations.`;
  } else if (signalSummaryParts.length > 0) {
    replyText = `Got it, ${firstName}! Updated from your preferences with **${signalSummaryParts.join(' · ')}** — your **Recommended for You** feed is now tuned.`;
  } else if (/reset|clear/i.test(message)) {
    replyText = 'You can clear your tracked signals anytime with **New Chat** or **Settings → Reset Chat Memory**. Tell me any project you built, skill to learn, or opportunity you want!';
  } else if (/document|cert|bonafide|income/i.test(message)) {
    replyText = `Make sure your core documents (College ID, Income Certificate, Bonafide, Resume, Portfolio) are verified inside **Credentials & Docs** so your Scholarship Readiness stays green, ${firstName}.`;
  } else {
    replyText = `I refreshed your personalized feed, ${firstName}. Tell me about what you are building, your strengths, or say commands like **"add a todo to practice DSA tomorrow"**, **"open scholarships"**, or **"switch to dark mode"**.`;
  }

  return {
    nextChatState: {
      trackedInterests: updatedSignals.trackedInterests,
      currentNeeds: updatedSignals.currentNeeds,
      skillGaps: updatedSignals.skillGaps,
      potentialSignals: updatedSignals.potentialSignals,
      strengthAreas: updatedSignals.strengthAreas,
      targetRoles: updatedSignals.targetRoles,
      preferredKind: updatedSignals.preferredKind,
      preferredField: updatedSignals.preferredField,
      urgencyFocus: updatedSignals.urgencyFocus,
      conversationCount: updatedSignals.conversationCount,
    },
    replyText,
    detectedAction,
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
      updatedSignals.newlyAddedPotential.length > 0 ||
      updatedSignals.newlyAddedStrengths.length > 0 ||
      updatedSignals.newlyAddedRoles.length > 0 ||
      updatedSignals.preferredKind !== (currentChatState.preferredKind || '') ||
      updatedSignals.urgencyFocus !== Boolean(currentChatState.urgencyFocus),
  };
}

/**
 * Formats chat prompt messages for Sarvam AI / external LLM providers.
 * Instructs the model to act as a warm, perceptive companion + safe web-app agent.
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
    'You are collect-life AI — a warm, sharp, ChatGPT/Gemini-style student mentor, career companion, and in-app voice agent for Indian students.',
    'Keep responses concise (under 130 words), conversational, practical, and easy to read aloud. You can answer general study/career/hackathon questions too.',
    'Continuously notice the student’s evolving interests, hidden potential traits, strengths, target roles, and skill gaps.',
    'Student context:',
    `- Name: ${profile.fullName || 'Student'}, Degree/Branch: ${profile.degreeBranch || `${profile.degree || ''} ${profile.branch || ''}`.trim() || 'Student'}, Year: ${profile.yearSemester || ''}`,
    `- Location: ${[profile.district || profile.city, profile.state].filter(Boolean).join(', ') || 'India'}, College: ${profile.collegeName || profile.college || 'Not specified'}`,
    `- Skills: ${(profile.skills || []).join(', ') || 'General'}, Goals: ${(Array.isArray(profile.careerGoals) ? profile.careerGoals.join(', ') : profile.careerGoals) || 'Career & scholarships'}`,
    `- Tracked interests: ${(chatState.trackedInterests || []).join(', ') || 'None yet'}`,
    `- Tracked potential: ${(chatState.potentialSignals || []).join(', ') || 'Discovering'}`,
    `- Tracked strengths: ${(chatState.strengthAreas || []).join(', ') || 'None yet'}`,
    `- Top matched feed items JSON: ${JSON.stringify(topCandidates)}`,
    'At the very end, optionally append:',
    '<signals>{"interests":[],"needs":[],"skillGaps":[],"potential":[],"strengths":[],"targetRoles":[],"recommendedIds":[]}</signals>',
    'And ONLY if the user explicitly asks to perform an app action, append ONE safe action tag:',
    '<action>{"type":"navigate|search|reset_search|toggle_theme|add_todo|open_item|bookmark_top|run_audit|scroll_feed|open_readiness","params":{}}</action>',
    'Valid pages for navigate: dashboard, scholarships, challenges, vacancies, courses, saves, todos, profile.',
  ].join('\n');

  const recentHistory = (Array.isArray(history) ? history : [])
    .slice(-8)
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && m.text)
    .map((m) => ({ role: m.role, content: String(m.text).slice(0, 700) }));

  return [
    { role: 'system', content: systemPrompt },
    ...recentHistory,
    { role: 'user', content: String(userMessage || '') },
  ];
}

/**
 * Parses a Sarvam / custom LLM reply, strips optional <signals> & <action> tags,
 * merges tracked interests & potential traits, validates any safe UI action,
 * and attaches up to 3 clickable recommendations from rankedFeeds.
 */
export function parseAdvisorLlmResponse({
  rawText,
  userMessage = '',
  currentChatState = {},
  rankedFeeds = {},
}) {
  let cleanText = String(rawText || '').trim();
  let parsedSignals = {};
  let llmAction = null;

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

  const actionMatch = /<action>([\s\S]*?)<\/action>/i.exec(cleanText);
  if (actionMatch?.[1]) {
    cleanText = cleanText.replace(actionMatch[0], '').trim();
    try {
      const json = JSON.parse(actionMatch[1].trim());
      llmAction = sanitizeAgentAction(json);
    } catch {
      // Ignore malformed optional <action> JSON
    }
  }

  const ruleSignals = extractChatSignals(userMessage, currentChatState);
  const toList = (val) =>
    Array.isArray(val) ? val.map((x) => String(x).trim()).filter(Boolean) : [];

  const trackedInterests = Array.from(
    new Set([...toList(parsedSignals.interests), ...ruleSignals.trackedInterests])
  ).slice(0, 10);
  const currentNeeds = Array.from(
    new Set([...toList(parsedSignals.needs), ...ruleSignals.currentNeeds])
  ).slice(0, 8);
  const skillGaps = Array.from(
    new Set([...toList(parsedSignals.skillGaps), ...ruleSignals.skillGaps])
  ).slice(0, 6);
  const potentialSignals = Array.from(
    new Set([...toList(parsedSignals.potential), ...ruleSignals.potentialSignals])
  ).slice(0, 8);
  const strengthAreas = Array.from(
    new Set([...toList(parsedSignals.strengths), ...ruleSignals.strengthAreas])
  ).slice(0, 8);
  const targetRoles = Array.from(
    new Set([...toList(parsedSignals.targetRoles), ...ruleSignals.targetRoles])
  ).slice(0, 6);

  const allPool = [
    ...(rankedFeeds.forYou || []),
    ...(rankedFeeds.scholarships || []),
    ...(rankedFeeds.challenges || []),
    ...(rankedFeeds.courses || []),
  ];
  const requestedIds = toList(parsedSignals.recommendedIds);
  const matchedById = requestedIds
    .map((id) => allPool.find((item) => String(item.id) === id))
    .filter(Boolean);

  const fallbackMatches = (rankedFeeds.forYou || []).slice(0, 3);
  const picked = (matchedById.length > 0 ? matchedById : fallbackMatches)
    .filter((item, idx, arr) => arr.findIndex((x) => x.id === item.id) === idx)
    .slice(0, 3);

  const prevLen = (k) => (Array.isArray(currentChatState[k]) ? currentChatState[k].length : 0);
  const didUpdateSignals =
    trackedInterests.length > prevLen('trackedInterests') ||
    currentNeeds.length > prevLen('currentNeeds') ||
    skillGaps.length > prevLen('skillGaps') ||
    potentialSignals.length > prevLen('potentialSignals') ||
    strengthAreas.length > prevLen('strengthAreas') ||
    targetRoles.length > prevLen('targetRoles') ||
    ruleSignals.preferredKind !== (currentChatState.preferredKind || '') ||
    ruleSignals.urgencyFocus !== Boolean(currentChatState.urgencyFocus);

  return {
    replyText: cleanText || 'Updated your feed based on your goals.',
    action: llmAction || detectAgentActionFromText(userMessage),
    nextChatState: {
      trackedInterests,
      currentNeeds,
      skillGaps,
      potentialSignals,
      strengthAreas,
      targetRoles,
      preferredKind: ruleSignals.preferredKind,
      preferredField: ruleSignals.preferredField,
      urgencyFocus: ruleSignals.urgencyFocus,
      conversationCount: ruleSignals.conversationCount,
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
    userMessage: `Audit my student profile (${profile.degreeBranch || profile.degree || ''}, CGPA ${profile.cgpa || 'N/A'}, income ${profile.incomeBracket || 'N/A'}), missing docs: ${missingDocs.join(', ') || 'none'}, and suggest my 3 best next actions across scholarships, events, and free courses.`,
    profile,
    chatState,
    rankedFeeds,
  });
}
