import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  rankRecommendations,
  scoreChallengeOrVacancy,
  scoreCourse,
  scoreScholarship,
  toMatcherProfile,
} from '../src/utils/recommender.js';
import {
  buildAdvisorMessages,
  extractChatSignals,
  parseAdvisorLlmResponse,
  runChatAdvisor,
  runInstantAccountAudit,
} from '../src/utils/chatTracker.js';
import {
  computeReadinessMetrics,
  formatExplicitDeadlineDate,
  getDocumentReadinessSummary,
} from '../src/logic/challengesFilter.js';
import { buildIcsContent } from '../src/utils/icsExport.js';
import { sanitizeProfileStrings } from '../src/utils/storage.js';
import {
  hasWelcomeCookie,
  hasWelcomeStorage,
  markWelcomeAccepted,
  shouldShowWelcomeGate,
} from '../src/utils/welcomeGate.js';
import {
  ALL_STATES_LIST,
  ALL_UTS_LIST,
  getCitiesForState,
  searchIndianColleges,
} from '../src/utils/indiaGeo.js';
import { pickShuffledInspiration } from '../src/data/inspirationItems.js';
import {
  getActiveProviderSummary,
  routeChatCompletion,
} from '../src/services/llmRouter.js';
import { normalizeCompanyListing } from '../src/services/api.js';

const scholarships = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'public/data/scholarships.json'), 'utf-8')
);
const challenges = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'public/data/challenges.json'), 'utf-8')
).events;
const courses = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'public/data/courses.json'), 'utf-8')
).courses;

const sampleUserContext = {
  profile: {
    fullName: 'Aarav Sharma',
    handle: 'aarav_dev',
    college: 'NIT Pune',
    field: 'coding-programming',
    degreeBranch: 'B.Tech Computer Science',
    course: 'UG',
    yearSemester: '3rd Year UG',
    marksPercent: 80,
    income: 350000,
    state: 'Maharashtra',
    category: 'OBC',
    gender: 'Female',
    skills: ['React', 'AWS', 'Python'],
    careerGoals: ['Summer Internship'],
    preferredMode: 'Hybrid',
    preferredLocation: 'Bengaluru',
    documentReadiness: {
      'College ID': true,
      'Income Certificate': false,
      Bonafide: true,
      Resume: true,
      Portfolio: true,
    },
  },
  interaction: {
    savedIds: ['course-cs50x-harvard'],
    favoriteIds: ['coding-sih-national-2026'],
    dismissedIds: [],
    recentCategories: ['coding-programming'],
    applicationStatuses: { 'coding-sih-national-2026': 'applied' },
  },
  chatState: {
    trackedInterests: ['Cloud & AWS', 'React'],
    currentNeeds: ['Internships'],
    skillGaps: ['DSA'],
    preferredKind: 'vacancy',
    urgencyFocus: false,
  },
};

test('toMatcherProfile maps onboarding fields accurately for matcher.js', () => {
  const mapped = toMatcherProfile({
    fullName: 'Riya',
    state: 'Delhi',
    category: 'General',
    incomeBracket: 'under-2.5l',
    yearSemester: '2nd Year UG',
    cgpa: 8.5,
    gender: 'Female',
  });
  assert.equal(mapped.course, 'UG');
  assert.equal(mapped.income, 200000);
  assert.ok(mapped.marks >= 80);
});

test('scoreChallengeOrVacancy boosts profile field, skills, and chat interests', () => {
  const cloudIntern = challenges.find((c) => c.id === 'coding-vacancy-sde-intern-2027');
  const drawingContest = challenges.find((c) => c.id === 'art-drawing-national-open-2026');

  const cloudScored = scoreChallengeOrVacancy(cloudIntern, sampleUserContext, new Date('2026-11-29T12:00:00Z'));
  const drawingScored = scoreChallengeOrVacancy(drawingContest, sampleUserContext, new Date('2026-11-29T12:00:00Z'));

  assert.ok(cloudScored.matchScore > drawingScored.matchScore);
  assert.ok(cloudScored.matchScore >= 75);
  assert.equal(drawingScored.isFavorite, false);
});

test('scoreCourse ranks free courses aligned with branch, skills, and chat skill gaps', () => {
  const nptelDsa = courses.find((c) => c.id === 'course-nptel-dsa-python');
  const calArtsUi = courses.find((c) => c.id === 'course-coursera-calarts-uiux');

  const dsaScored = scoreCourse(nptelDsa, sampleUserContext);
  const uiScored = scoreCourse(calArtsUi, sampleUserContext);

  assert.ok(dsaScored.matchScore > uiScored.matchScore);
  assert.ok(dsaScored.matchScore >= 75);
  assert.equal(dsaScored.itemType, 'course');
});

test('scoreScholarship and rankRecommendations filter expired items and rank courses', () => {
  const expired = scholarships.find((s) => s.id === 'sample-10');
  const scoredExpired = scoreScholarship(expired, sampleUserContext, new Date('2026-11-29T12:00:00Z'));
  assert.equal(scoredExpired.isExpired, true);

  const ranked = rankRecommendations({
    scholarships,
    challenges,
    courses,
    userContext: sampleUserContext,
    referenceDate: new Date('2026-11-29T12:00:00Z'),
  });

  assert.ok(ranked.scholarships.every((s) => s.id !== 'sample-10'));
  assert.ok(ranked.scholarships[0].eligibilityStatus === 'eligible');
  assert.equal(ranked.courses.length, courses.length);
  assert.ok(ranked.forYou.length > 5);
});

test('chatTracker extracts course goals, skill gaps, and triggers recommendations', () => {
  const extracted = extractChatSignals('I want free NPTEL courses to learn Python and DSA');
  assert.equal(extracted.preferredKind, 'course');
  assert.ok(extracted.trackedInterests.includes('Python'));
  assert.ok(extracted.trackedInterests.includes('Competitive Coding'));
  assert.ok(extracted.currentNeeds.includes('Free Skill Courses'));
  assert.ok(extracted.skillGaps.some((g) => g.toLowerCase().includes('python')));

  const ranked = rankRecommendations({
    scholarships,
    challenges,
    courses,
    userContext: { ...sampleUserContext, chatState: extracted },
    referenceDate: new Date('2026-11-29T12:00:00Z'),
  });

  const advisor = runChatAdvisor({
    message: 'I want free NPTEL courses to learn Python and DSA',
    currentChatState: {},
    rankedFeeds: ranked,
    profile: sampleUserContext.profile,
  });

  assert.equal(advisor.didUpdateSignals, true);
  assert.ok(advisor.recommendations.some((r) => r.itemType === 'course'));
  assert.ok(advisor.replyText.includes('Updated from your preferences'));
});

test('getDocumentReadinessSummary and buildIcsContent compute exact readiness & RFC 5545 calendar', () => {
  const readiness = getDocumentReadinessSummary(sampleUserContext.profile);
  assert.equal(readiness.readyCount, 4);
  assert.equal(readiness.total, 5);
  assert.deepEqual(readiness.missing, ['Income Certificate']);
  assert.ok(readiness.summaryText.includes('4/5 docs ready'));

  const ics = buildIcsContent([
    {
      id: 'coding-sih-national-2026',
      title: 'Smart India Hackathon Deadline',
      dueDate: '2026-12-18',
      description: 'Submit idea deck',
      url: 'https://www.sih.gov.in/',
    },
  ]);
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261218'));
  assert.ok(ics.includes('DTEND;VALUE=DATE:20261219'));
  assert.ok(ics.includes('SUMMARY:Smart India Hackathon Deadline'));
  assert.ok(ics.includes('END:VCALENDAR'));
});

test('All-India geo directory, inspiration gallery, custom LLM router fallback, and advisor helpers work cleanly', async () => {
  assert.equal(ALL_STATES_LIST.length, 28);
  assert.equal(ALL_UTS_LIST.length, 8);
  const wbCities = getCitiesForState('West Bengal');
  assert.ok(wbCities.includes('Haldia'));

  const haldiaMatches = searchIndianColleges({
    state: 'West Bengal',
    city: 'Haldia',
    query: 'Haldia Institute',
  });
  assert.ok(haldiaMatches.some((c) => c.name.includes('Haldia Institute of Technology')));

  const inspSet = pickShuffledInspiration(4);
  assert.equal(inspSet.length, 4);
  assert.ok(inspSet.filter((i) => i.type === 'image').length >= 2);

  const summary = getActiveProviderSummary({ providers: [] });
  assert.equal(summary.mode, 'local');

  const routed = await routeChatCompletion({
    messages: [{ role: 'user', content: 'Hello' }],
    configOverride: { providers: [], enableLocalFallback: true },
  });
  assert.equal(routed.usedFallback, true);
  assert.equal(routed.providerName, 'Local Rule Engine');

  const ranked = rankRecommendations({
    scholarships,
    challenges,
    courses,
    userContext: sampleUserContext,
    referenceDate: new Date('2026-11-29T12:00:00Z'),
  });

  const advisorMsgs = buildAdvisorMessages({
    userMessage: 'Looking for AWS cloud courses',
    profile: sampleUserContext.profile,
    chatState: sampleUserContext.chatState,
    rankedFeeds: ranked,
  });
  assert.equal(advisorMsgs[0].role, 'system');
  assert.ok(advisorMsgs[0].content.includes('Aarav Sharma'));

  const parsed = parseAdvisorLlmResponse({
    rawText:
      'Start with NPTEL Cloud Computing.\n<signals>{"interests":["Cloud & AWS"],"needs":["Free Skill Courses"],"skillGaps":["AWS"],"recommendedIds":[]}</signals>',
    userMessage: 'Looking for AWS cloud courses',
    currentChatState: {},
    rankedFeeds: ranked,
  });
  assert.equal(parsed.replyText, 'Start with NPTEL Cloud Computing.');
  assert.ok(parsed.nextChatState.trackedInterests.includes('Cloud & AWS'));

  const audit = runInstantAccountAudit({
    profile: sampleUserContext.profile,
    documents: sampleUserContext.profile.documentReadiness,
    rankedFeeds: ranked,
  });
  assert.ok(audit.replyText.includes('Income Certificate'));

  const companyVacancy = normalizeCompanyListing({
    kind: 'vacancy',
    title: 'Frontend Cloud Intern',
    organizer: 'NovaCloud India',
    tags: 'React, AWS',
  });
  assert.equal(companyVacancy.source, 'company-portal');
  assert.equal(companyVacancy.itemType, 'challenge');
});

test('readiness math shows exact 0% for 0/5 docs, formats IST dates, sanitizes gibberish, and checks welcome flags', () => {
  const ranked = rankRecommendations({
    scholarships,
    challenges,
    courses,
    userContext: sampleUserContext,
    referenceDate: new Date('2026-11-29T12:00:00Z'),
  });

  const zeroDocUser = {
    ...sampleUserContext,
    profile: {
      ...sampleUserContext.profile,
      documentReadiness: {
        'College ID': false,
        'Income Certificate': false,
        Bonafide: false,
        Resume: false,
        Portfolio: false,
      },
    },
  };
  const zeroMetrics = computeReadinessMetrics(zeroDocUser, ranked);
  assert.equal(zeroMetrics.docsPct, 0);
  assert.equal(zeroMetrics.readyCount, 0);

  assert.equal(formatExplicitDeadlineDate('2026-12-02'), 'Dec 2, 2026 · 11:59 PM IST');

  const cleaned = sanitizeProfileStrings({
    fullName: 'EIWLKDSFEWs',
    handle: 'fyguihj',
    college: 'NIT Pune',
    degreeBranch: 'B.Tech CSE',
  });
  assert.equal(cleaned.fullName, '');
  assert.equal(cleaned.handle, 'student');
  assert.equal(cleaned.college, 'NIT Pune');
  assert.equal(cleaned.degreeBranch, 'B.Tech CSE');

  assert.equal(hasWelcomeCookie('other=1; collect_life_welcomed=1'), true);
  assert.equal(hasWelcomeCookie('other=1'), false);
  assert.equal(hasWelcomeStorage({ getItem: () => '1' }), true);
  assert.equal(hasWelcomeStorage({ getItem: () => null }), false);

  // Verify shouldShowWelcomeGate & markWelcomeAccepted with simulated cleared cookies / localStorage
  const store = new Map();
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  globalThis.window = {
    localStorage: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v),
    },
  };
  globalThis.document = { cookie: '' };
  assert.equal(shouldShowWelcomeGate(), true);
  markWelcomeAccepted();
  assert.equal(store.get('collect_life_welcomed'), '1');
  assert.ok(globalThis.document.cookie.includes('collect_life_welcomed=1'));
  assert.equal(shouldShowWelcomeGate(), false);
  // Clearing cookie alone re-triggers Welcome Gate
  globalThis.document.cookie = '';
  assert.equal(shouldShowWelcomeGate(), true);
  globalThis.window = prevWin;
  globalThis.document = prevDoc;
});
