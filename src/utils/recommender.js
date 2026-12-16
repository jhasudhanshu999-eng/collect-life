import { FIELD_LABELS } from '../config/challengeCategories.js';
import { evaluateEligibility, formatRupees, getDaysLeft, isExpired } from '../logic/matcher.js';

/**
 * Normalizes income bracket or numeric income into a comparable annual rupee number.
 */
export function resolveAnnualIncome(profile) {
  if (!profile) return 0;
  if (Number.isFinite(Number(profile.income)) && profile.income !== '' && profile.income !== null) {
    return Number(profile.income);
  }
  const bracketMap = {
    'under-2.5l': 200000,
    '2.5l-5l': 400000,
    '5l-8l': 650000,
    'above-8l': 1000000,
  };
  return bracketMap[profile.incomeBracket] ?? 400000;
}

/**
 * Maps onboarding academic profile into the 6-rule matcher profile shape.
 */
export function toMatcherProfile(profile) {
  if (!profile) return null;

  const yearStr = String(profile.yearSemester || '').toLowerCase();
  let inferredCourse = profile.course || 'UG';
  if (!profile.course) {
    if (yearStr.includes('school') || yearStr.includes('11') || yearStr.includes('12')) {
      inferredCourse = 'School';
    } else if (yearStr.includes('diploma')) {
      inferredCourse = 'Diploma';
    } else if (yearStr.includes('phd') || yearStr.includes('doctoral')) {
      inferredCourse = 'PhD';
    } else if (yearStr.includes('pg') || yearStr.includes('m.tech') || yearStr.includes('mba') || yearStr.includes('master')) {
      inferredCourse = 'PG';
    } else {
      inferredCourse = 'UG';
    }
  }

  let marks = Number(profile.marksPercent ?? profile.marks);
  if (!Number.isFinite(marks) && Number.isFinite(Number(profile.cgpa))) {
    marks = Math.min(100, Math.round(Number(profile.cgpa) * 9.5 * 10) / 10);
  }

  return {
    name: profile.fullName || profile.name || '',
    state: profile.state || 'Maharashtra',
    category: profile.category || 'General',
    income: resolveAnnualIncome(profile),
    course: inferredCourse,
    marks: Number.isFinite(marks) ? marks : 75,
    gender: profile.gender || 'Other',
  };
}

function normalizeTokens(values) {
  if (!Array.isArray(values)) return [];
  return values
    .map((v) => String(v || '').trim().toLowerCase())
    .filter(Boolean);
}

function getPipelineStatus(interaction, itemId) {
  return interaction?.applicationStatuses?.[itemId] || '';
}

/**
 * Deterministic scoring engine for Challenges, Hackathons, Contests & Company Vacancies.
 */
export function scoreChallengeOrVacancy(item, userContext = {}, referenceDate = new Date()) {
  const profile = userContext.profile || {};
  const chatState = userContext.chatState || {};
  const interaction = userContext.interaction || {};

  const savedIds = new Set(interaction.savedIds || []);
  const favoriteIds = new Set(interaction.favoriteIds || []);
  const dismissedIds = new Set(interaction.dismissedIds || []);
  const recentCategories = normalizeTokens(interaction.recentCategories);

  const searchable = [
    item.title,
    item.organizer,
    item.categoryId,
    item.subcategory,
    item.summary,
    item.fullDetails,
    item.eligibility,
    item.location,
    ...(Array.isArray(item.tags) ? item.tags : []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  let score = 34;
  const reasonCandidates = [];

  const primaryField = String(profile.field || '').trim().toLowerCase();
  if (primaryField && item.categoryId === primaryField) {
    score += 26;
    reasonCandidates.push({
      weight: 26,
      text: `Aligned with your ${formatFieldName(primaryField)} track`,
    });
  }

  const profileSkills = normalizeTokens(profile.skills);
  const matchedSkills = profileSkills.filter((skill) => searchable.includes(skill));
  if (matchedSkills.length > 0) {
    const skillBoost = Math.min(18, matchedSkills.length * 7);
    score += skillBoost;
    reasonCandidates.push({
      weight: skillBoost,
      text: `Matches your ${matchedSkills.slice(0, 2).map(capitalizeWord).join(' & ')} skills`,
    });
  }

  const careerGoals = normalizeTokens(profile.careerGoals);
  const goalMatch = careerGoals.find((goal) => {
    if (goal.includes('intern') || goal.includes('placement') || goal.includes('job')) {
      return item.kind === 'vacancy';
    }
    if (goal.includes('hackathon') || goal.includes('competition') || goal.includes('contest') || goal.includes('startup')) {
      return item.kind === 'competition';
    }
    return searchable.includes(goal);
  });
  if (goalMatch) {
    score += 8;
    reasonCandidates.push({
      weight: 8,
      text: `Fits your "${capitalizePhrase(goalMatch)}" career goal`,
    });
  }

  const prefMode = String(profile.preferredMode || 'Any').toLowerCase();
  if (prefMode !== 'any' && String(item.mode || '').toLowerCase() === prefMode) {
    score += 6;
  }

  const prefLocation = String(profile.preferredLocation || '').trim().toLowerCase();
  if (
    prefLocation &&
    (String(item.location || '').toLowerCase().includes(prefLocation) ||
      String(item.mode || '').toLowerCase() === 'online')
  ) {
    score += 5;
  }

  // Chat-Tracked Signals: interests, potential traits, strengths, target roles & active needs
  const chatInterests = normalizeTokens(chatState.trackedInterests);
  const chatNeeds = normalizeTokens(chatState.currentNeeds);
  const chatPotential = normalizeTokens(chatState.potentialSignals);
  const chatStrengths = normalizeTokens(chatState.strengthAreas);
  const chatRoles = normalizeTokens(chatState.targetRoles);
  const matchedInterests = chatInterests.filter((interest) => searchable.includes(interest));

  if (matchedInterests.length > 0) {
    const chatBoost = Math.min(26, 12 + matchedInterests.length * 7);
    score += chatBoost;
    reasonCandidates.unshift({
      weight: chatBoost + 10,
      text: `Boosted from your chat interest in ${capitalizePhrase(matchedInterests[0])}`,
    });
  }

  const matchedStrength = chatStrengths.find((st) => searchable.includes(st));
  if (matchedStrength) {
    score += 10;
    reasonCandidates.push({
      weight: 18,
      text: `Plays to your strength in ${capitalizePhrase(matchedStrength)}`,
    });
  }

  const matchedRole = chatRoles.find((role) =>
    role
      .split(/[^a-z0-9]+/)
      .filter((tok) => tok.length >= 3)
      .some((tok) => searchable.includes(tok))
  );
  if (matchedRole) {
    score += 11;
    reasonCandidates.push({
      weight: 19,
      text: `Tuned for your ${capitalizePhrase(matchedRole)} goal`,
    });
  }

  const potentialHit = findPotentialAlignment(chatPotential, item, searchable);
  if (potentialHit) {
    score += 9;
    reasonCandidates.push({
      weight: 16,
      text: `Matches your ${potentialHit} potential`,
    });
  }

  if (chatState.preferredKind && chatState.preferredKind === item.kind) {
    score += 10;
    if (matchedInterests.length === 0) {
      reasonCandidates.push({
        weight: 14,
        text: `Prioritized for your recent ${item.kind === 'vacancy' ? 'vacancy / internship' : 'competition'} request`,
      });
    }
  }

  const matchedNeed = chatNeeds.find((need) => searchable.includes(need));
  if (matchedNeed) {
    score += 8;
    reasonCandidates.push({
      weight: 11,
      text: `Matches your active need: ${capitalizePhrase(matchedNeed)}`,
    });
  }

  if (recentCategories.includes(String(item.categoryId || '').toLowerCase())) {
    score += 5;
  }

  if (favoriteIds.has(item.id) || savedIds.has(item.id)) {
    score += 4;
  }

  const daysLeft = getDaysLeft(item.deadline, referenceDate);
  if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 14) {
    const urgencyWeight = chatState.urgencyFocus ? 12 : 6;
    score += urgencyWeight;
    if (chatState.urgencyFocus) {
      reasonCandidates.push({
        weight: 12,
        text: `Closing soon (${daysLeft === 0 ? 'today' : `${daysLeft}d left`}) as requested`,
      });
    }
  } else if (daysLeft !== null && daysLeft < 0) {
    score -= 35;
  }

  const isDismissed = dismissedIds.has(item.id);
  if (isDismissed) {
    score -= 45;
  }

  const clampedScore = Math.max(10, Math.min(99, Math.round(score)));
  reasonCandidates.sort((a, b) => b.weight - a.weight);
  const matchReason =
    reasonCandidates[0]?.text ||
    `Open ${item.subcategory || 'opportunity'} for ${profile.yearSemester || 'students'}`;

  return {
    ...item,
    itemType: 'challenge',
    matchScore: clampedScore,
    matchReason,
    isSaved: savedIds.has(item.id),
    isFavorite: favoriteIds.has(item.id),
    pipelineStatus: getPipelineStatus(interaction, item.id),
    isDismissed,
    daysLeft,
  };
}

/**
 * Deterministic scoring engine for Scholarships.
 */
export function scoreScholarship(scholarship, userContext = {}, referenceDate = new Date()) {
  const profile = userContext.profile || {};
  const chatState = userContext.chatState || {};
  const interaction = userContext.interaction || {};

  const savedIds = new Set(interaction.savedIds || []);
  const favoriteIds = new Set(interaction.favoriteIds || []);
  const dismissedIds = new Set(interaction.dismissedIds || []);

  const matcherProfile = toMatcherProfile(profile);
  const { passedChecks, failedChecks } = evaluateEligibility(matcherProfile, scholarship);

  const expired = isExpired(scholarship.deadline, referenceDate);
  const daysLeft = getDaysLeft(scholarship.deadline, referenceDate);
  const searchable = `${scholarship.name} ${scholarship.provider} ${scholarship.description} ${(scholarship.branches || []).join(' ')}`.toLowerCase();

  let score = 0;
  let eligibilityStatus = 'ineligible';
  let matchReason = '';

  if (failedChecks.length === 0) {
    eligibilityStatus = 'eligible';
    score = 78;

    const income = resolveAnnualIncome(profile);
    if (Number.isFinite(scholarship.maxIncome) && scholarship.maxIncome > 0) {
      const ratio = income / scholarship.maxIncome;
      if (ratio <= 0.6) score += 8;
      else if (ratio <= 0.85) score += 5;
    }

    const fieldName = formatFieldName(profile.field || '').toLowerCase();
    if (fieldName && searchable.includes(fieldName)) {
      score += 4;
    }

    const chatInterests = normalizeTokens(chatState.trackedInterests);
    const hitInterest = chatInterests.find((kw) => searchable.includes(kw));
    if (chatState.preferredKind === 'scholarship' || hitInterest) {
      score += 8;
      matchReason = hitInterest
        ? `Matches your eligibility & chat interest in ${capitalizePhrase(hitInterest)}`
        : 'Prioritized for your Financial Aid & Scholarship request';
    } else {
      matchReason = `Matches ${matcherProfile.course}, ${matcherProfile.category} & ₹${formatRupees(income)} income criteria`;
    }

    if (daysLeft !== null && daysLeft >= 0 && daysLeft <= 14) {
      score += 5;
    }
  } else if (failedChecks.length === 1) {
    eligibilityStatus = 'almost';
    score = 54;
    matchReason = `Almost eligible — ${failedChecks[0].failReason}`;
  } else {
    eligibilityStatus = 'ineligible';
    score = Math.max(12, 42 - failedChecks.length * 7);
    matchReason = `Misses ${failedChecks.length} criteria (${failedChecks[0].key})`;
  }

  if (expired) {
    score -= 35;
  }

  const isDismissed = dismissedIds.has(scholarship.id);
  if (isDismissed) {
    score -= 40;
  }

  return {
    ...scholarship,
    itemType: 'scholarship',
    matchScore: Math.max(8, Math.min(99, Math.round(score))),
    matchReason,
    eligibilityStatus,
    reasons: passedChecks.map((c) => c.passReason),
    failedChecks: failedChecks.map((c) => c.failReason),
    failedReason: failedChecks[0]?.failReason || '',
    passedChecks: passedChecks.map((c) => c.passReason),
    isSaved: savedIds.has(scholarship.id),
    isFavorite: favoriteIds.has(scholarship.id),
    pipelineStatus: getPipelineStatus(interaction, scholarship.id),
    isDismissed,
    isExpired: expired,
    daysLeft,
  };
}

/**
 * Deterministic scoring engine for 100% Free Skill Courses (NPTEL, Coursera, freeCodeCamp, MIT OCW, CS50).
 * Ranks courses by user's branch/field, existing skills vs skill gaps, career goals, and chat-tracked interests.
 */
export function scoreCourse(course, userContext = {}) {
  const profile = userContext.profile || {};
  const chatState = userContext.chatState || {};
  const interaction = userContext.interaction || {};

  const savedIds = new Set(interaction.savedIds || []);
  const favoriteIds = new Set(interaction.favoriteIds || []);
  const dismissedIds = new Set(interaction.dismissedIds || []);

  const courseSkills = normalizeTokens(course.skills);
  const profileSkills = normalizeTokens(profile.skills);
  const searchable = [
    course.title,
    course.platform,
    course.provider,
    course.categoryId,
    course.difficulty,
    course.summary,
    course.fullDetails,
    ...(course.skills || []),
    ...(course.tags || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  let score = 40;
  const reasons = [];

  const primaryField = String(profile.field || '').trim().toLowerCase();
  if (primaryField && course.categoryId === primaryField) {
    score += 24;
    reasons.push({
      weight: 24,
      text: `Core free course for ${formatFieldName(primaryField)}`,
    });
  }

  // Branch keyword boost (e.g., B.Tech CSE / ECE / BBA)
  const branchTokens = String(profile.degreeBranch || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
  const branchHits = branchTokens.filter((t) => searchable.includes(t));
  if (branchHits.length > 0) {
    score += Math.min(10, branchHits.length * 4);
  }

  // Skill synergy & complementary skill-gap detection
  const overlappingSkills = courseSkills.filter((sk) =>
    profileSkills.some((ps) => ps.includes(sk) || sk.includes(ps))
  );
  if (overlappingSkills.length > 0) {
    score += Math.min(14, overlappingSkills.length * 6);
    reasons.push({
      weight: 14,
      text: `Builds on your ${overlappingSkills.slice(0, 2).map(capitalizeWord).join(' & ')} foundation`,
    });
  }

  // Year/difficulty appropriateness
  const yearLower = String(profile.yearSemester || '').toLowerCase();
  if (
    (yearLower.includes('1st') || yearLower.includes('2nd') || yearLower.includes('school')) &&
    course.difficulty === 'Beginner'
  ) {
    score += 6;
  } else if (
    (yearLower.includes('3rd') || yearLower.includes('4th') || yearLower.includes('final')) &&
    course.difficulty === 'Intermediate'
  ) {
    score += 6;
  } else if ((yearLower.includes('pg') || yearLower.includes('phd')) && course.difficulty === 'Advanced') {
    score += 6;
  }

  // Chat-tracked skill gaps, potential traits, strengths & course intent
  const chatInterests = normalizeTokens(chatState.trackedInterests);
  const chatSkillGaps = normalizeTokens(chatState.skillGaps);
  const chatPotential = normalizeTokens(chatState.potentialSignals);
  const chatStrengths = normalizeTokens(chatState.strengthAreas);
  const chatMatches = [...chatInterests, ...chatSkillGaps].filter((kw) => searchable.includes(kw));

  if (chatMatches.length > 0) {
    const boost = Math.min(26, 14 + chatMatches.length * 6);
    score += boost;
    reasons.unshift({
      weight: boost + 12,
      text: `Recommended from your chat goal: ${capitalizePhrase(chatMatches[0])}`,
    });
  }

  const strengthHit = chatStrengths.find((st) => searchable.includes(st));
  if (strengthHit) {
    score += 7;
    reasons.push({
      weight: 13,
      text: `Extends your strength in ${capitalizePhrase(strengthHit)}`,
    });
  }

  const coursePotentialHit = findPotentialAlignment(chatPotential, course, searchable);
  if (coursePotentialHit) {
    score += 8;
    reasons.push({
      weight: 15,
      text: `Matches your ${coursePotentialHit} potential`,
    });
  }

  if (chatState.preferredKind === 'course') {
    score += 10;
  }

  if (course.certificateFree) {
    score += 4;
  }

  const isDismissed = dismissedIds.has(course.id);
  if (isDismissed) {
    score -= 45;
  }

  reasons.sort((a, b) => b.weight - a.weight);
  const matchReason =
    reasons[0]?.text || `${course.platform} · ${course.difficulty} free track`;

  return {
    ...course,
    itemType: 'course',
    organizer: course.provider || course.platform,
    matchScore: Math.max(15, Math.min(99, Math.round(score))),
    matchReason,
    isSaved: savedIds.has(course.id),
    isFavorite: favoriteIds.has(course.id),
    pipelineStatus: getPipelineStatus(interaction, course.id),
    isDismissed,
    daysLeft: null,
  };
}

/**
 * Generates ranked Scholarships, Challenges/Vacancies, Free Courses, and a unified Recommended For You feed.
 */
export function rankRecommendations({
  scholarships = [],
  challenges = [],
  courses = [],
  userContext = {},
  referenceDate = new Date(),
}) {
  const scoredScholarships = scholarships
    .map((item) => scoreScholarship(item, userContext, referenceDate))
    .filter((item) => !item.isExpired)
    .sort((a, b) => b.matchScore - a.matchScore || (a.daysLeft ?? 999) - (b.daysLeft ?? 999));

  const scoredChallenges = challenges
    .map((item) => scoreChallengeOrVacancy(item, userContext, referenceDate))
    .filter((item) => item.daysLeft === null || item.daysLeft >= 0)
    .sort((a, b) => b.matchScore - a.matchScore || (a.daysLeft ?? 999) - (b.daysLeft ?? 999));

  const scoredCourses = courses
    .map((item) => scoreCourse(item, userContext))
    .sort((a, b) => b.matchScore - a.matchScore);

  const combinedForYou = [
    ...scoredScholarships.filter((s) => s.eligibilityStatus === 'eligible' && !s.isDismissed),
    ...scoredChallenges.filter((c) => !c.isDismissed),
    ...scoredCourses.filter((c) => !c.isDismissed).slice(0, 4),
  ].sort((a, b) => b.matchScore - a.matchScore);

  return {
    scholarships: scoredScholarships,
    challenges: scoredChallenges,
    courses: scoredCourses,
    forYou: combinedForYou,
  };
}

function findPotentialAlignment(potentialTokens, item, searchable) {
  if (!Array.isArray(potentialTokens) || potentialTokens.length === 0) return '';
  const mapping = [
    { match: 'systems builder', kw: /cloud|aws|react|full[- ]?stack|software|backend|hackathon|api|build|sde|devops/i },
    { match: 'research aptitude', kw: /research|ml|ai|data|science|fellowship|analytics|paper|model|mit/i },
    { match: 'leadership & initiative', kw: /pitch|startup|founder|lead|hackathon|case study|fellowship|team/i },
    { match: 'product & design thinking', kw: /ui|ux|design|figma|drawing|illustration|creative|product|brand/i },
    { match: 'analytical problem solver', kw: /dsa|algorithm|competitive|coding|icpc|python|analytics|sql/i },
    { match: 'hardware & deep-tech', kw: /robot|iot|embedded|vlsi|hardware|electrical|mechanical|core|drone|ev/i },
    { match: 'business & strategy acumen', kw: /case study|business|strategy|finance|analyst|pitch|consulting|management/i },
  ];
  for (const entry of mapping) {
    if (
      potentialTokens.some((t) => t.includes(entry.match.split(' ')[0])) &&
      (entry.kw.test(searchable) || (entry.match === 'leadership & initiative' && item?.kind === 'competition'))
    ) {
      return capitalizePhrase(entry.match);
    }
  }
  return '';
}

function formatFieldName(id) {
  return FIELD_LABELS[id] || id;
}

function capitalizeWord(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}

function capitalizePhrase(str) {
  return String(str || '')
    .split(/\s+/)
    .map(capitalizeWord)
    .join(' ');
}
