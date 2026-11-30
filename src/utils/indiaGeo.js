import indiaData from '../data/indiaColleges.json' with { type: 'json' };

export const ALL_STATES_LIST = indiaData.states.filter((s) => s.type === 'State').map((s) => s.name);
export const ALL_UTS_LIST = indiaData.states.filter((s) => s.type === 'Union Territory').map((s) => s.name);

export function getStateEntry(stateName) {
  const target = String(stateName || '').trim().toLowerCase();
  return indiaData.states.find((s) => s.name.toLowerCase() === target) || null;
}

export function getCitiesForState(stateName) {
  const entry = getStateEntry(stateName);
  return entry ? [...entry.cities] : [];
}

/**
 * Searches colleges across India, prioritizing the selected state and city.
 */
export function searchIndianColleges({ state = '', city = '', query = '' } = {}) {
  const q = String(query || '').trim().toLowerCase();
  const normState = String(state || '').trim().toLowerCase();
  const normCity = String(city || '').trim().toLowerCase();

  let pool = [];
  const stateEntry = getStateEntry(state);
  if (stateEntry) {
    pool = stateEntry.colleges.map((c) => ({ ...c, state: stateEntry.name }));
  } else {
    for (const st of indiaData.states) {
      for (const col of st.colleges) {
        pool.push({ ...col, state: st.name });
      }
    }
  }

  return pool
    .filter((col) => {
      if (q) {
        const hay = `${col.name} ${col.city} ${col.state} ${col.type}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    })
    .sort((a, b) => {
      const aCityHit = normCity && a.city.toLowerCase() === normCity ? 1 : 0;
      const bCityHit = normCity && b.city.toLowerCase() === normCity ? 1 : 0;
      if (aCityHit !== bCityHit) return bCityHit - aCityHit;
      const aStateHit = normState && a.state.toLowerCase() === normState ? 1 : 0;
      const bStateHit = normState && b.state.toLowerCase() === normState ? 1 : 0;
      if (aStateHit !== bStateHit) return bStateHit - aStateHit;
      return a.name.localeCompare(b.name);
    });
}
