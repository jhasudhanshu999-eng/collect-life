/**
 * Curated local-asset Pinterest-style visual inspiration cards.
 * Zero external hotlinking — uses bundled /assets/inspiration/ visuals + editorial quote cards.
 */
export const INSPIRATION_ITEMS = [
  {
    id: 'insp-notebook',
    type: 'image',
    image: '/assets/inspiration/insp-1.png',
    kicker: 'Deep Study',
    title: 'Small daily pages compound into major breakthroughs.',
    subtitle: 'Quiet planning · Focused preparation',
    aspect: 'tall',
  },
  {
    id: 'insp-quote-clarity',
    type: 'quote',
    kicker: 'Editorial Note',
    quote: 'Opportunities favor the prepared portfolio, not the loudest feed.',
    author: 'collect-life Journal',
    tone: 'warm',
  },
  {
    id: 'insp-arch',
    type: 'image',
    image: '/assets/inspiration/insp-2.png',
    kicker: 'Perspective',
    title: 'Build foundations strong enough to outlast any semester.',
    subtitle: 'Structure · Discipline · Craft',
    aspect: 'tall',
  },
  {
    id: 'insp-desk',
    type: 'image',
    image: '/assets/inspiration/insp-3.png',
    kicker: 'Builder Desk',
    title: 'Sketch before you ship. Clarity turns ideas into winning demos.',
    subtitle: 'Hackathons · Systems · Design',
    aspect: 'medium',
  },
  {
    id: 'insp-quote-craft',
    type: 'quote',
    kicker: 'Student Principle',
    quote: 'Apply before you feel 100% ready—every submission sharpens your edge.',
    author: 'Campus to Cloud',
    tone: 'indigo',
  },
  {
    id: 'insp-prism',
    type: 'image',
    image: '/assets/inspiration/insp-4.png',
    kicker: 'Refraction',
    title: 'One strong scholarship or internship can shift an entire trajectory.',
    subtitle: 'Accessible Education · Growth',
    aspect: 'medium',
  },
  {
    id: 'insp-quote-learn',
    type: 'quote',
    kicker: 'Open Learning',
    quote: 'Free world-class courses from IITs, MIT & Harvard sit one click away.',
    author: 'Learn Without Debt',
    tone: 'emerald',
  },
  {
    id: 'insp-quote-momentum',
    type: 'quote',
    kicker: 'Momentum',
    quote: 'Track 3 deadlines a week. Finish what you start. Let results speak.',
    author: 'Calm Productivity',
    tone: 'amber',
  },
];

export const PINTEREST_BOARD_URL =
  import.meta?.env?.VITE_PINTEREST_BOARD_URL ||
  'https://www.pinterest.com/search/pins/?q=minimal%20editorial%20study%20inspiration';

/**
 * Returns `count` randomized inspiration cards (Fisher-Yates shuffle) ensuring at least 2 visual cards.
 */
export function pickShuffledInspiration(count = 4) {
  const copy = [...INSPIRATION_ITEMS];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  const picked = copy.slice(0, count);
  // Ensure at least two image cards appear in every 4-card set for visual richness
  if (picked.filter((item) => item.type === 'image').length < 2) {
    const images = INSPIRATION_ITEMS.filter((item) => item.type === 'image');
    const quotes = INSPIRATION_ITEMS.filter((item) => item.type === 'quote');
    return [images[0], quotes[0], images[1], images[2]].slice(0, count);
  }
  return picked;
}
