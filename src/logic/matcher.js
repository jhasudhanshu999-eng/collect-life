/**
 * Pure scholarship matching logic.
 *
 * IMPORTANT: Keep this file 100% pure JavaScript (no React, no DOM, no localStorage)
 * so it can be reused directly inside an AWS Lambda function later.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Formats a number using Indian rupee comma grouping (e.g., 500000 -> "5,00,000").
 * Implemented without browser/locale dependencies so it runs identically in AWS Lambda.
 */
export function formatRupees(amount) {
  const rounded = Math.round(Number(amount));
  if (!Number.isFinite(rounded)) {
    return '0';
  }
  const sign = rounded < 0 ? '-' : '';
  const digits = String(Math.abs(rounded));
  if (digits.length <= 3) {
    return sign + digits;
  }
  const lastThree = digits.slice(-3);
  const remaining = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${sign}${remaining},${lastThree}`;
}

/**
 * Normalizes a string for case-insensitive comparison.
 */
function normalize(value) {
  return String(value ?? '').trim().toLowerCase();
}

/**
 * Checks whether an array of allowed values contains a wildcard (like "ALL" or "ANY")
 * or matches the student's value (case-insensitive).
 */
function listMatches(allowedList, studentValue, wildcard) {
  if (!Array.isArray(allowedList) || allowedList.length === 0) {
    return { matched: false, isWildcard: false };
  }
  const normalizedTarget = normalize(studentValue);
  const normalizedWildcard = normalize(wildcard);

  const isWildcard = allowedList.some((item) => normalize(item) === normalizedWildcard);
  if (isWildcard) {
    return { matched: true, isWildcard: true };
  }

  const matched = allowedList.some((item) => normalize(item) === normalizedTarget);
  return { matched, isWildcard: false };
}

/**
 * Evaluates all 6 eligibility rules for one student profile against one scholarship.
 * Returns { passedChecks, failedChecks }.
 */
export function evaluateEligibility(profile, scholarship) {
  const income = Number(profile?.income);
  const marks = Number(profile?.marks);
  const maxIncome = Number(scholarship?.maxIncome);
  const minMarks = Number(scholarship?.minMarks);

  const stateCheck = listMatches(scholarship?.states, profile?.state, 'ALL');
  const categoryCheck = listMatches(scholarship?.categories, profile?.category, 'ANY');
  const courseCheck = listMatches(scholarship?.courses, profile?.course, '');
  const genderIsAny = normalize(scholarship?.gender) === 'any';
  const genderMatched = genderIsAny || normalize(scholarship?.gender) === normalize(profile?.gender);

  const incomeMatched = Number.isFinite(income) && Number.isFinite(maxIncome) && income <= maxIncome;
  const marksMatched = Number.isFinite(marks) && Number.isFinite(minMarks) && marks >= minMarks;

  const checks = [
    {
      key: 'state',
      passed: stateCheck.matched,
      passReason: stateCheck.isWildcard
        ? 'Open to all Indian states and UTs'
        : `Available for students from ${profile.state}`,
      failReason: `Only for ${(scholarship?.states || []).join(', ')} (your state: ${profile?.state || 'Not set'})`,
    },
    {
      key: 'category',
      passed: categoryCheck.matched,
      passReason: categoryCheck.isWildcard
        ? 'Open to all categories'
        : `Covers ${profile.category} category`,
      failReason: `Only for ${(scholarship?.categories || []).join(', ')} category (yours: ${profile?.category || 'Not set'})`,
    },
    {
      key: 'income',
      passed: incomeMatched,
      passReason: `Family income (₹${formatRupees(income)}) is within the ₹${formatRupees(maxIncome)} limit`,
      failReason: `Income limit is ₹${formatRupees(maxIncome)} (yours: ₹${formatRupees(income)})`,
    },
    {
      key: 'course',
      passed: courseCheck.matched,
      passReason: `Eligible for ${profile.course} level students`,
      failReason: `Only for ${(scholarship?.courses || []).join(', ')} courses (yours: ${profile?.course || 'Not set'})`,
    },
    {
      key: 'marks',
      passed: marksMatched,
      passReason: `Your ${marks}% marks meet the ${minMarks}% minimum`,
      failReason: `Needs at least ${minMarks}% marks (yours: ${marks}%)`,
    },
    {
      key: 'gender',
      passed: genderMatched,
      passReason: genderIsAny
        ? 'Open to all genders'
        : `Available for ${profile.gender} applicants`,
      failReason: `Only for ${scholarship?.gender || 'specified'} applicants (yours: ${profile?.gender || 'Not set'})`,
    },
  ];

  return {
    passedChecks: checks.filter((check) => check.passed),
    failedChecks: checks.filter((check) => !check.passed),
  };
}

/**
 * Pure matching function: returns all scholarships where ALL 6 conditions hold.
 * Each returned scholarship includes a `reasons` array explaining why it matched.
 *
 * @param {object} profile - Student profile { name, state, category, income, course, marks, gender }
 * @param {Array} scholarships - List of scholarship objects
 * @returns {Array} Matched scholarships with `reasons`
 */
export function matchScholarships(profile, scholarships) {
  if (!profile || !Array.isArray(scholarships)) {
    return [];
  }

  const results = [];
  for (const scholarship of scholarships) {
    const { passedChecks, failedChecks } = evaluateEligibility(profile, scholarship);
    if (failedChecks.length === 0) {
      results.push({
        ...scholarship,
        reasons: passedChecks.map((check) => check.passReason),
      });
    }
  }
  return results;
}

/**
 * Pure function for "almost eligible" scholarships:
 * returns scholarships that fail ONLY ONE eligibility condition, along with `failedReason`.
 *
 * @param {object} profile - Student profile
 * @param {Array} scholarships - List of scholarship objects
 * @returns {Array} Almost eligible scholarships with `failedCondition`, `failedReason`, and `reasons`
 */
export function getAlmostEligibleScholarships(profile, scholarships) {
  if (!profile || !Array.isArray(scholarships)) {
    return [];
  }

  const results = [];
  for (const scholarship of scholarships) {
    const { passedChecks, failedChecks } = evaluateEligibility(profile, scholarship);
    if (failedChecks.length === 1) {
      results.push({
        ...scholarship,
        failedCondition: failedChecks[0].key,
        failedReason: failedChecks[0].failReason,
        reasons: passedChecks.map((check) => check.passReason),
      });
    }
  }
  return results;
}

/**
 * Calculates calendar days left until a YYYY-MM-DD deadline.
 * Uses UTC calendar midnights so local timezones never cause off-by-one errors.
 * Returns null if deadlineStr is invalid.
 */
export function getDaysLeft(deadlineStr, referenceDate = new Date()) {
  if (typeof deadlineStr !== 'string') {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(deadlineStr.trim());
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const deadlineUtc = Date.UTC(year, month - 1, day);

  // Verify calendar rollover didn't happen (e.g., 2026-02-31)
  const checkDate = new Date(deadlineUtc);
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    return null;
  }

  const todayUtc = Date.UTC(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  return Math.round((deadlineUtc - todayUtc) / MS_PER_DAY);
}

/**
 * Returns true if the scholarship's deadline is strictly before today.
 */
export function isExpired(deadlineStr, referenceDate = new Date()) {
  const daysLeft = getDaysLeft(deadlineStr, referenceDate);
  return daysLeft !== null && daysLeft < 0;
}

/**
 * Returns a new array sorted by nearest deadline first.
 */
export function sortByNearestDeadline(scholarships, referenceDate = new Date()) {
  if (!Array.isArray(scholarships)) {
    return [];
  }
  return [...scholarships].sort((a, b) => {
    const daysA = getDaysLeft(a.deadline, referenceDate);
    const daysB = getDaysLeft(b.deadline, referenceDate);
    if (daysA === null && daysB === null) return 0;
    if (daysA === null) return 1;
    if (daysB === null) return -1;
    return daysA - daysB;
  });
}