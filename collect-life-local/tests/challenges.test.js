import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  CHALLENGE_CATEGORIES,
  COURSE_PLATFORMS,
  buildCategoryList,
} from '../src/config/challengeCategories.js';
import {
  countByCategory,
  filterChallenges,
  getChallengeDeadlineMeta,
  sanitizeExternalUrl,
} from '../src/logic/challengesFilter.js';
import {
  getAlmostEligibleScholarships,
  getDaysLeft,
  isExpired,
  matchScholarships,
  sortByNearestDeadline,
} from '../src/logic/matcher.js';

const challengesPath = path.resolve(process.cwd(), 'public/data/challenges.json');
const challengesData = JSON.parse(fs.readFileSync(challengesPath, 'utf-8'));
const coursesPath = path.resolve(process.cwd(), 'public/data/courses.json');
const coursesData = JSON.parse(fs.readFileSync(coursesPath, 'utf-8'));

test('public/data/challenges.json complies with the JSON schema contract', () => {
  assert.ok(typeof challengesData.lastUpdated === 'string' && challengesData.lastUpdated.length > 0);
  assert.ok(Array.isArray(challengesData.categories) && challengesData.categories.length >= 4);
  assert.ok(Array.isArray(challengesData.events) && challengesData.events.length >= 12);

  const ids = new Set();
  const countPerCat = {};

  for (const event of challengesData.events) {
    assert.ok(event.id && !ids.has(event.id), `Duplicate or missing event id: ${event.id}`);
    ids.add(event.id);
    assert.ok(['competition', 'vacancy'].includes(event.kind), `Invalid kind: ${event.kind}`);
    assert.ok(['Online', 'Offline', 'Hybrid'].includes(event.mode), `Invalid mode: ${event.mode}`);
    assert.ok(event.title && event.organizer && event.summary && event.fullDetails);
    assert.ok(Array.isArray(event.tags) && event.tags.length > 0);
    assert.ok(sanitizeExternalUrl(event.applyUrl), `Unsafe or invalid URL: ${event.applyUrl}`);
    assert.ok(event.source && event.publishedAt);
    countPerCat[event.categoryId] = (countPerCat[event.categoryId] || 0) + 1;
  }

  for (const cat of CHALLENGE_CATEGORIES) {
    assert.ok(
      (countPerCat[cat.id] || 0) >= 3,
      `Expected at least 3 seed events for ${cat.id}, found ${countPerCat[cat.id] || 0}`
    );
  }
});

test('public/data/courses.json curates 100% free courses across key platforms & fields', () => {
  assert.ok(Array.isArray(coursesData.courses) && coursesData.courses.length >= 10);
  const platforms = new Set();
  for (const c of coursesData.courses) {
    assert.ok(c.id && c.title && c.platform && c.categoryId);
    assert.ok(['Beginner', 'Intermediate', 'Advanced'].includes(c.difficulty));
    assert.ok(Array.isArray(c.skills) && c.skills.length > 0);
    assert.ok(sanitizeExternalUrl(c.applyUrl), `Invalid course URL: ${c.applyUrl}`);
    platforms.add(c.platform);
  }
  for (const requiredPlatform of COURSE_PLATFORMS) {
    assert.ok(platforms.has(requiredPlatform), `Missing curated courses for ${requiredPlatform}`);
  }
});

test('filterChallenges filters by category, subcategory, kind, mode, and keyword query', () => {
  const events = challengesData.events;

  const codingOnly = filterChallenges(events, { categoryId: 'coding-programming' });
  assert.equal(codingOnly.length, 4);

  const vacanciesOnly = filterChallenges(events, { kind: 'vacancy' });
  assert.ok(vacanciesOnly.length >= 4);
  assert.ok(vacanciesOnly.every((item) => item.kind === 'vacancy'));

  const drawingOnly = filterChallenges(events, {
    categoryId: 'art-craft',
    subcategory: 'Drawing',
  });
  assert.equal(drawingOnly.length, 1);

  const searchRobotics = filterChallenges(events, { query: 'robotics embedded' });
  assert.ok(searchRobotics.length >= 1);
  assert.ok(searchRobotics.some((item) => item.categoryId === 'engineering-core'));
});

test('buildCategoryList merges static config and feed categories without duplicates', () => {
  const merged = buildCategoryList([
    ...challengesData.categories,
    { id: 'science-research', name: 'Science & Research', subcategories: ['Olympiad'] },
  ]);
  assert.equal(merged.length, 5);
  assert.ok(merged.some((c) => c.id === 'science-research'));
});

test('countByCategory, sanitizeExternalUrl, and getChallengeDeadlineMeta handle edge cases', () => {
  const counts = countByCategory(challengesData.events);
  assert.equal(counts.all, challengesData.events.length);

  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalUrl('https://example.org/apply'), 'https://example.org/apply');

  const ref = new Date('2026-11-29T12:00:00Z');
  const urgentMeta = getChallengeDeadlineMeta('2026-12-06', ref);
  assert.equal(urgentMeta.isUrgent, true);
  assert.equal(urgentMeta.daysLeft, 7);

  const soon3Days = getChallengeDeadlineMeta('2026-12-01', ref);
  assert.equal(soon3Days.isSoonThreeDays, true);

  const checkLinkMeta = getChallengeDeadlineMeta('Check official link', ref);
  assert.equal(checkLinkMeta.text, 'Check official link');
  assert.equal(checkLinkMeta.isUrgent, false);
});

test('existing scholarship matcher functions continue working cleanly', () => {
  const sampleScholarships = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public/data/scholarships.json'), 'utf-8')
  );
  const profile = {
    name: 'Test Student',
    state: 'Maharashtra',
    category: 'OBC',
    income: 350000,
    course: 'UG',
    marks: 78,
    gender: 'Female',
  };

  const matches = matchScholarships(profile, sampleScholarships);
  assert.ok(matches.length >= 2);
  const active = sortByNearestDeadline(
    matches.filter((s) => !isExpired(s.deadline, new Date('2026-11-29T12:00:00Z'))),
    new Date('2026-11-29T12:00:00Z')
  );
  assert.ok(active.every((s) => s.id !== 'sample-10'));
  assert.equal(getDaysLeft('2026-12-06', new Date('2026-11-29T12:00:00Z')), 7);

  const almost = getAlmostEligibleScholarships(profile, sampleScholarships);
  assert.ok(almost.some((s) => s.id === 'sample-09' && s.failedCondition === 'income'));
  assert.ok(!almost.some((s) => s.id === 'sample-04'));
});
