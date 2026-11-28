import scholarshipsData from '../data/scholarships.json';

/**
 * Loads all available scholarships.
 *
 * Currently reads from the local seed file (src/data/scholarships.json).
 * When deploying to AWS, replace this function body with:
 *   const res = await fetch('https://YOUR-API-ID.execute-api.REGION.amazonaws.com/scholarships');
 *   if (!res.ok) throw new Error('Failed to load scholarships');
 *   return res.json();
 */
export async function fetchScholarships() {
  return scholarshipsData;
}
