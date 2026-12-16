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
  computeStudentPotentialSnapshot,
  extractChatSignals,
  parseAdvisorLlmResponse,
  runChatAdvisor,
  runInstantAccountAudit,
} from '../src/utils/chatTracker.js';
import {
  detectAgentActionFromText,
  getAgentActionLabel,
  sanitizeAgentAction,
} from '../src/utils/agentActions.js';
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
  AI_SERVICE_CATEGORIES,
  SARVAM_MODEL_OPTIONS,
  cleanTextForSpeech,
  detectProviderFromKey,
  getActiveProviderSummary,
  getProvidersForCategory,
  resolveProviderConfig,
  routeChatCompletion,
} from '../src/services/llmRouter.js';
import { normalizeCompanyListing } from '../src/services/api.js';
import {
  areAllNecessaryDocumentsVerified,
  verifyDocumentBuffer,
} from '../src/utils/documentVerifier.js';
import {
  buildInstitutionAcronyms,
  clearCollegesCacheForTests,
  fetchAllCollegesDirectory,
  fetchCollegesByState,
  fetchCollegeStates,
  filterStateColleges,
  slugifyStateName,
} from '../src/services/collegesService.js';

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

test('documentVerifier validates binary PDF/image headers, rejects spoofs/duplicates, and gates ID completion', () => {
  const makePdfBytes = (label) => {
    const body = `%PDF-1.4\n% ${label}\n` + 'x'.repeat(300) + '\n%%EOF';
    return new TextEncoder().encode(body);
  };
  const makePngBytes = (seedByte) => {
    const arr = new Uint8Array(320);
    arr.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d], 0);
    arr.fill(seedByte, 16);
    return arr;
  };

  // Rejects spoofed PDF (plain text renamed .pdf)
  const spoofed = verifyDocumentBuffer({
    bytes: new TextEncoder().encode('hello world plain text '.repeat(20)),
    fileName: 'income.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 460,
    docName: 'Income Certificate',
  });
  assert.equal(spoofed.verified, false);
  assert.match(spoofed.message, /verification failed/i);

  // Rejects tiny undersized image resolution
  const tinyPng = verifyDocumentBuffer({
    bytes: makePngBytes(11),
    fileName: 'tiny.png',
    mimeType: 'image/png',
    sizeBytes: 320,
    docName: 'College ID',
    imageDimensions: { width: 40, height: 30 },
  });
  assert.equal(tinyPng.verified, false);
  assert.match(tinyPng.message, /resolution/i);

  // Accepts real PDF & PNG files and detects duplicates across documents
  const collegePdf = verifyDocumentBuffer({
    bytes: makePdfBytes('College ID 01'),
    fileName: 'college-id.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 340,
    docName: 'College ID',
  });
  assert.equal(collegePdf.verified, true);

  const duplicateReuse = verifyDocumentBuffer({
    bytes: makePdfBytes('College ID 01'),
    fileName: 'reused-income.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 340,
    docName: 'Income Certificate',
    existingUploads: { 'College ID': collegePdf.record },
  });
  assert.equal(duplicateReuse.verified, false);
  assert.match(duplicateReuse.message, /already uploaded/i);

  // Verifies all 5 necessary documents must be verified before ID completion triggers
  const docFiles = [
    ['College ID', collegePdf.record],
    ['Income Certificate', verifyDocumentBuffer({ bytes: makePdfBytes('Income Cert 02'), fileName: 'income.pdf', mimeType: 'application/pdf', sizeBytes: 340, docName: 'Income Certificate' }).record],
    ['Bonafide', verifyDocumentBuffer({ bytes: makePdfBytes('Bonafide 03'), fileName: 'bonafide.pdf', mimeType: 'application/pdf', sizeBytes: 340, docName: 'Bonafide' }).record],
    ['Resume', verifyDocumentBuffer({ bytes: makePdfBytes('Resume 04'), fileName: 'resume.pdf', mimeType: 'application/pdf', sizeBytes: 340, docName: 'Resume' }).record],
    ['Portfolio', verifyDocumentBuffer({ bytes: makePngBytes(77), fileName: 'portfolio.png', mimeType: 'image/png', sizeBytes: 320, docName: 'Portfolio', imageDimensions: { width: 800, height: 600 } }).record],
  ];

  const partialProfile = {
    documentReadiness: { 'College ID': true, 'Income Certificate': true, Bonafide: true, Resume: true, Portfolio: false },
    documentUploads: Object.fromEntries(docFiles.slice(0, 4)),
  };
  assert.equal(areAllNecessaryDocumentsVerified(partialProfile), false);

  const fakedNoUploadProfile = {
    documentReadiness: { 'College ID': true, 'Income Certificate': true, Bonafide: true, Resume: true, Portfolio: true },
    documentUploads: {},
  };
  assert.equal(areAllNecessaryDocumentsVerified(fakedNoUploadProfile), false);

  const completeProfile = {
    documentReadiness: { 'College ID': true, 'Income Certificate': true, Bonafide: true, Resume: true, Portfolio: true },
    documentUploads: Object.fromEntries(docFiles),
  };
  assert.equal(areAllNecessaryDocumentsVerified(completeProfile), true);
});

test('collegesService performs state-sharded Map caching, acronym search (HIT), entire-state toggle, and top-50 virtualization', async () => {
  assert.equal(slugifyStateName('West Bengal'), 'west-bengal');
  assert.ok(buildInstitutionAcronyms('Haldia Institute of Technology').includes('hit'));

  // Build 6,200 simulated rows (like Maharashtra / UP AISHE scale)
  const largeShard = [
    ['C-6217', 'Haldia Institute of Technology', 'Purba Medinipur', 'Affiliated College'],
    ['U-0570', 'Jadavpur University', 'Kolkata', 'State Public University'],
  ];
  for (let i = 1; i <= 6200; i += 1) {
    largeShard.push([`C-${20000 + i}`, `Engineering Institute Branch ${i}`, i % 2 === 0 ? 'Kolkata' : 'Howrah', 'Private College']);
  }

  // Acronym "HIT" finds Haldia Institute of Technology immediately even across state
  const hitScoped = filterStateColleges({
    rows: largeShard,
    district: 'Purba Medinipur',
    searchEntireState: false,
    query: 'HIT',
  });
  assert.equal(hitScoped.items[0].name, 'Haldia Institute of Technology');
  assert.equal(hitScoped.items[0].aisheCode, 'C-6217');

  // Searching "HIT" scoped to Kolkata excludes Purba Medinipur unless searchEntireState is enabled
  const wrongDistrict = filterStateColleges({
    rows: largeShard,
    district: 'Kolkata',
    searchEntireState: false,
    query: 'HIT',
  });
  assert.equal(wrongDistrict.totalMatches, 0);

  const entireState = filterStateColleges({
    rows: largeShard,
    district: 'Kolkata',
    searchEntireState: true,
    query: 'HIT',
  });
  assert.equal(entireState.items[0].name, 'Haldia Institute of Technology');

  // Strictly caps rendered items at 50 even when 3,100+ rows match
  const capped = filterStateColleges({
    rows: largeShard,
    district: 'Kolkata',
    searchEntireState: false,
    query: 'Engineering',
    limit: 50,
  });
  assert.ok(capped.totalMatches >= 3000);
  assert.equal(capped.items.length, 50);

  // Verify single-fetch Map caching via mocked global fetch
  clearCollegesCacheForTests();
  let fetchCalls = [];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    fetchCalls.push(url);
    if (String(url).endsWith('states.json')) {
      return {
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({
          source: 'aishe-test',
          states: [{ name: 'West Bengal', slug: 'west-bengal', type: 'State', count: 2, districts: ['Purba Medinipur', 'Kolkata'] }],
        }),
      };
    }
    return {
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => largeShard.slice(0, 2),
    };
  };

  try {
    const states = await fetchCollegeStates();
    assert.equal(states.states[0].slug, 'west-bengal');
    const first = await fetchCollegesByState('West Bengal');
    const second = await fetchCollegesByState('West Bengal');
    assert.equal(first.length, 2);
    assert.equal(second.length, 2);
    assert.equal(fetchCalls.filter((u) => u.includes('west-bengal.json')).length, 1);

    const allIndia = await fetchAllCollegesDirectory();
    assert.equal(allIndia.length, 2);
    assert.equal(allIndia[0][4], 'West Bengal');
  } finally {
    globalThis.fetch = prevFetch;
    clearCollegesCacheForTests();
  }
});

test('llmRouter auto-detects providers from API key prefix, resolves endpoints internally, and isolates categories', async () => {
  assert.ok(AI_SERVICE_CATEGORIES.some((c) => c.id === 'chatbot'));
  assert.ok(AI_SERVICE_CATEGORIES.some((c) => c.id === 'voice'));
  assert.ok(AI_SERVICE_CATEGORIES.some((c) => c.id === 'resume-audit'));
  assert.ok(AI_SERVICE_CATEGORIES.some((c) => c.id === 'embeddings-search'));

  assert.equal(detectProviderFromKey('AIzaDUMMYKEY123456'), 'gemini');
  assert.equal(detectProviderFromKey('gsk_dummykey123456'), 'groq');
  assert.equal(detectProviderFromKey('sk-or-v1-dummykey123'), 'openrouter');
  assert.equal(detectProviderFromKey('sk_dummyvoicekey123', 'voice'), 'elevenlabs');
  assert.equal(detectProviderFromKey('sk-proj-dummykey123'), 'openai');

  const geminiMeta = resolveProviderConfig('gemini', 'chatbot');
  assert.ok(geminiMeta.endpoint.includes('generativelanguage.googleapis.com'));
  assert.ok(geminiMeta.model.includes('gemini'));

  const elevenMeta = resolveProviderConfig('elevenlabs', 'voice');
  assert.ok(elevenMeta.endpoint.includes('api.elevenlabs.io'));
  assert.equal(elevenMeta.category, 'voice');

  const mixedConfig = {
    providers: [
      { id: 'v1', category: 'voice', preset: 'elevenlabs', name: 'ElevenLabs Voice', apiKey: 'sk_dummyvoice', enabled: true },
    ],
  };
  assert.equal(getProvidersForCategory(mixedConfig, 'voice').length, 1);
  assert.equal(getProvidersForCategory(mixedConfig, 'chatbot').length, 0);
  assert.equal(getActiveProviderSummary(mixedConfig, 'chatbot').mode, 'local');
  assert.equal(getActiveProviderSummary(mixedConfig, 'voice').mode, 'custom');

  // Voice-only key does not intercept chatbot completions
  const chatRes = await routeChatCompletion({
    messages: [{ role: 'user', content: 'Hi' }],
    category: 'chatbot',
    configOverride: mixedConfig,
  });
  assert.equal(chatRes.usedFallback, true);
  assert.equal(chatRes.providerName, 'Local Rule Engine');
});

test('Sarvam AI model suite, key shape detection, potential tracking, and web-app agent actions work end-to-end', () => {
  // Expanded Sarvam model options
  assert.ok(SARVAM_MODEL_OPTIONS.chat.some((m) => m.id === 'sarvam-105b'));
  assert.ok(SARVAM_MODEL_OPTIONS.chat.some((m) => m.id === 'sarvam-105b-conversations'));
  assert.ok(SARVAM_MODEL_OPTIONS.chat.some((m) => m.id === 'glm5.3-flash'));
  assert.ok(SARVAM_MODEL_OPTIONS.tts.some((m) => m.id === 'bulbul:v4-flash'));
  assert.ok(SARVAM_MODEL_OPTIONS.tts.some((m) => m.id === 'bulbul:v3'));
  assert.ok(SARVAM_MODEL_OPTIONS.stt.some((m) => m.id === 'saaras:v4'));

  // Sarvam shape (`sk_<id>_<secret>`) vs ElevenLabs (`sk_<hex>`)
  assert.equal(detectProviderFromKey('sk_test1234_FAKEKEYabcdefghij1234', 'chatbot'), 'sarvam');
  assert.equal(detectProviderFromKey('sk_test1234_FAKEKEYabcdefghij1234', 'voice'), 'sarvam-voice');
  assert.equal(detectProviderFromKey('sk_dummyvoicekey123', 'voice'), 'elevenlabs');

  // Potential, strength & target role tracking + feed re-ranking
  const signals = extractChatSignals(
    'I have built React and AWS serverless apps, am strong in Python, love leading hackathon teams, and target Cloud Engineer roles.',
    {}
  );
  assert.ok(signals.potentialSignals.includes('Systems Builder'));
  assert.ok(signals.potentialSignals.includes('Leadership & Initiative'));
  assert.ok(signals.strengthAreas.some((s) => s.toLowerCase().includes('python')));
  assert.ok(signals.targetRoles.includes('Cloud / DevOps Engineer'));

  const snap = computeStudentPotentialSnapshot(sampleUserContext.profile, signals);
  assert.ok(snap.tuningScore >= 60);
  assert.ok(snap.signalCount >= 4);

  const cloudIntern = challenges.find((c) => c.id === 'coding-vacancy-sde-intern-2027');
  const drawingContest = challenges.find((c) => c.id === 'art-drawing-national-open-2026');
  const cloudWithPotential = scoreChallengeOrVacancy(
    cloudIntern,
    { profile: {}, interaction: {}, chatState: signals },
    new Date('2026-11-29T12:00:00Z')
  );
  const artWithoutPotential = scoreChallengeOrVacancy(
    drawingContest,
    { profile: {}, interaction: {}, chatState: signals },
    new Date('2026-11-29T12:00:00Z')
  );
  assert.ok(cloudWithPotential.matchScore > artWithoutPotential.matchScore);

  // Safe deterministic agent action parsing
  const todoAction = detectAgentActionFromText('Add a todo to polish my SIH pitch deck tomorrow');
  assert.equal(todoAction?.type, 'add_todo');
  assert.match(todoAction?.params?.title || '', /polish my sih pitch deck/i);
  assert.match(todoAction?.params?.dueDate || '', /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(getAgentActionLabel(todoAction).includes('Added To-Do:'));

  assert.deepEqual(detectAgentActionFromText('Switch to dark mode'), {
    type: 'toggle_theme',
    params: { theme: 'dark' },
  });
  assert.deepEqual(detectAgentActionFromText('Open scholarships'), {
    type: 'navigate',
    params: { page: 'scholarships' },
  });
  assert.equal(sanitizeAgentAction({ type: 'eval_script', params: { code: 'alert(1)' } }), null);
  assert.equal(sanitizeAgentAction({ type: 'navigate', params: { page: 'admin-root' } }), null);

  // Parses both <signals> and <action> tags cleanly and strips tags from TTS text
  const ranked = rankRecommendations({
    scholarships,
    challenges,
    courses,
    userContext: sampleUserContext,
    referenceDate: new Date('2026-11-29T12:00:00Z'),
  });
  const parsedLlm = parseAdvisorLlmResponse({
    rawText:
      'Done! I switched you to **Dark Mode**.\n<signals>{"potential":["Systems Builder"],"interests":["Cloud & AWS"]}</signals>\n<action>{"type":"toggle_theme","params":{"theme":"dark"}}</action>',
    userMessage: 'Switch to dark mode',
    currentChatState: {},
    rankedFeeds: ranked,
  });
  assert.equal(parsedLlm.action?.type, 'toggle_theme');
  assert.equal(parsedLlm.action?.params?.theme, 'dark');
  assert.ok(parsedLlm.nextChatState.potentialSignals.includes('Systems Builder'));
  assert.equal(cleanTextForSpeech('Done! **Dark Mode** <action>{"type":"x"}</action>'), 'Done! Dark Mode');
});
