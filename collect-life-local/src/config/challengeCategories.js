/**
 * Extensible category configuration for Challenges, Vacancies, Courses,
 * Document Readiness Checklist, and Application Pipeline stages.
 */
export const CHALLENGE_CATEGORIES = [
  {
    id: 'coding-programming',
    name: 'Coding & Programming',
    shortLabel: 'Coding & Tech',
    accent: 'indigo',
    description: 'Hackathons, algorithmic contests, software engineering internships, and tech roles.',
    subcategories: [
      'Hackathon',
      'Competitive Coding',
      'Tech Vacancies & Internships',
    ],
  },
  {
    id: 'art-craft',
    name: 'Art & Craft',
    shortLabel: 'Art & Design',
    accent: 'rose',
    description: 'Drawing opens, illustration & design sprints, and creative studio roles.',
    subcategories: [
      'Drawing',
      'Illustration & Design Contests',
      'Creative Roles & Internships',
    ],
  },
  {
    id: 'engineering-core',
    name: 'Engineering & Core',
    shortLabel: 'Core Engineering',
    accent: 'emerald',
    description: 'Hardware, robotics, EV buildathons, and core mechanical/electrical/VLSI roles.',
    subcategories: [
      'Hardware & Robotics Competitions',
      'Core Engineering Vacancies',
    ],
  },
  {
    id: 'business-management',
    name: 'Business & Management',
    shortLabel: 'Business & Mgmt',
    accent: 'violet',
    description: 'Case study competitions, venture pitch cups, and analyst/management roles.',
    subcategories: [
      'Case Study Competitions',
      'Pitch Contests',
      'Business & Analyst Vacancies',
    ],
  },
];

export const OPPORTUNITY_KINDS = [
  { id: 'all', label: 'All Opportunities' },
  { id: 'competition', label: 'Hackathons & Competitions' },
  { id: 'vacancy', label: 'Company Vacancies' },
];

export const DOCUMENT_READINESS_ITEMS = [
  'College ID',
  'Income Certificate',
  'Bonafide',
  'Resume',
  'Portfolio',
];

export const PIPELINE_STAGES = [
  { id: 'saved', label: 'Saved', tone: 'neutral' },
  { id: 'in_progress', label: 'In Progress', tone: 'indigo' },
  { id: 'applied', label: 'Applied', tone: 'amber' },
  { id: 'result', label: 'Result', tone: 'emerald' },
];

export const COURSE_PLATFORMS = [
  'NPTEL / SWAYAM',
  'Coursera',
  'freeCodeCamp',
  'MIT OpenCourseWare',
  'Harvard CS50',
];

export const COURSE_DIFFICULTIES = ['Beginner', 'Intermediate', 'Advanced'];

export const FIELD_LABELS = {
  'coding-programming': 'Coding & Programming',
  'art-craft': 'Art & Craft',
  'engineering-core': 'Engineering & Core',
  'business-management': 'Business & Management',
};

/**
 * Merges static UI category config with any dynamic categories discovered in the JSON feed.
 */
export function buildCategoryList(feedCategories) {
  const map = new Map();

  for (const cat of CHALLENGE_CATEGORIES) {
    map.set(cat.id, { ...cat });
  }

  if (Array.isArray(feedCategories)) {
    for (const feedCat of feedCategories) {
      if (!feedCat?.id) continue;
      const existing = map.get(feedCat.id);
      if (existing) {
        const mergedSubcategories = Array.from(
          new Set([...(existing.subcategories || []), ...(feedCat.subcategories || [])])
        );
        map.set(feedCat.id, {
          ...existing,
          name: feedCat.name || existing.name,
          subcategories: mergedSubcategories,
        });
      } else {
        map.set(feedCat.id, {
          id: feedCat.id,
          name: feedCat.name || feedCat.id,
          shortLabel: feedCat.name || feedCat.id,
          accent: 'indigo',
          description: '',
          subcategories: Array.isArray(feedCat.subcategories) ? feedCat.subcategories : [],
        });
      }
    }
  }

  return Array.from(map.values());
}
