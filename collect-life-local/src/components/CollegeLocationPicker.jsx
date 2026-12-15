import { useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchAllCollegesDirectory,
  fetchCollegesByState,
  fetchCollegeStates,
  filterStateColleges,
} from '../services/collegesService.js';
import { IconCheck, IconMapPin, IconSearch } from './Icons.jsx';

const TOP_RESULTS_LIMIT = 50;

export default function CollegeLocationPicker({
  state = '',
  district = '',
  city = '',
  collegeName = '',
  college = '',
  aisheCode = '',
  onChangeState,
  onChangeDistrict,
  onChangeCity,
  onChangeCollege,
  onChangeAisheCode,
  onChangeCollegeSelection,
  compact = false,
  idPrefix = 'loc',
}) {
  const effectiveDistrict = district || city || '';
  const effectiveCollege = collegeName || college || '';

  const [statesMeta, setStatesMeta] = useState([]);
  const [stateColleges, setStateColleges] = useState([]);
  const [loadingShard, setLoadingShard] = useState(false);

  const [collegeQuery, setCollegeQuery] = useState(effectiveCollege);
  const [debouncedQuery, setDebouncedQuery] = useState(effectiveCollege);
  const [searchEntireState, setSearchEntireState] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(TOP_RESULTS_LIMIT);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [manualMode, setManualMode] = useState(false);

  const wrapRef = useRef(null);

  useEffect(() => {
    setCollegeQuery(effectiveCollege);
    setDebouncedQuery(effectiveCollege);
  }, [effectiveCollege]);

  useEffect(() => {
    let active = true;
    fetchCollegeStates().then((payload) => {
      if (active && Array.isArray(payload?.states)) {
        setStatesMeta(payload.states);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Load either the chosen State's shard OR All-India sharded directory (zero bundle bloat)
  useEffect(() => {
    let active = true;
    setLoadingShard(true);
    setVisibleLimit(TOP_RESULTS_LIMIT);

    const loader = state ? fetchCollegesByState(state) : fetchAllCollegesDirectory();
    loader
      .then((rows) => {
        if (active) {
          setStateColleges(Array.isArray(rows) ? rows : []);
        }
      })
      .finally(() => {
        if (active) setLoadingShard(false);
      });

    return () => {
      active = false;
    };
  }, [state]);

  // Debounce typing cleanly (120ms) so 6,000+ row filtering stays locked at 60 FPS
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(collegeQuery);
      setVisibleLimit(TOP_RESULTS_LIMIT);
    }, 120);
    return () => clearTimeout(timer);
  }, [collegeQuery]);

  useEffect(() => {
    function handleDocClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleDocClick);
    return () => document.removeEventListener('mousedown', handleDocClick);
  }, []);

  const stateGroups = useMemo(() => {
    const statesOnly = statesMeta.filter((s) => s.type === 'State');
    const utsOnly = statesMeta.filter((s) => s.type === 'Union Territory');
    return { statesOnly, utsOnly };
  }, [statesMeta]);

  const districtsForSelectedState = useMemo(() => {
    if (!state) return [];
    const entry = statesMeta.find((s) => s.name.toLowerCase() === state.toLowerCase());
    if (entry && Array.isArray(entry.districts) && entry.districts.length > 0) {
      return entry.districts;
    }
    const set = new Set();
    for (const row of stateColleges) {
      const d = Array.isArray(row) ? row[2] : row?.district;
      if (d) set.add(d);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [state, statesMeta, stateColleges]);

  const filteredResult = useMemo(() => {
    if (manualMode) return { totalMatches: 0, items: [] };
    return filterStateColleges({
      rows: stateColleges,
      district: effectiveDistrict,
      searchEntireState: searchEntireState || !effectiveDistrict || !state,
      query: debouncedQuery,
      limit: visibleLimit,
    });
  }, [manualMode, stateColleges, effectiveDistrict, searchEntireState, state, debouncedQuery, visibleLimit]);

  function handleStateSelect(nextState) {
    onChangeState?.(nextState);
    onChangeDistrict?.('');
    onChangeCity?.('');
    onChangeAisheCode?.('');
    setSearchEntireState(false);
    if (onChangeCollegeSelection) {
      onChangeCollegeSelection({
        state: nextState,
        district: '',
        collegeName: effectiveCollege,
        aisheCode: '',
      });
    }
  }

  function handleDistrictSelect(nextDistrict) {
    onChangeDistrict?.(nextDistrict);
    onChangeCity?.(nextDistrict);
    if (onChangeCollegeSelection) {
      onChangeCollegeSelection({
        state,
        district: nextDistrict,
        collegeName: effectiveCollege,
        aisheCode,
      });
    }
  }

  function handlePickCollege(item) {
    const pickedState = item.state || state;
    const pickedDistrict = item.district || effectiveDistrict;
    setManualMode(false);
    setCollegeQuery(item.name);
    setDebouncedQuery(item.name);

    if (pickedState && pickedState !== state) {
      onChangeState?.(pickedState);
    }
    onChangeCollege?.(item.name);
    onChangeAisheCode?.(item.aisheCode || '');
    if (pickedDistrict) {
      onChangeDistrict?.(pickedDistrict);
      onChangeCity?.(pickedDistrict);
    }
    onChangeCollegeSelection?.({
      state: pickedState,
      district: pickedDistrict,
      collegeName: item.name,
      aisheCode: item.aisheCode || '',
    });

    setDropdownOpen(false);
  }

  function enterManualMode() {
    setManualMode(true);
    setDropdownOpen(false);
    onChangeAisheCode?.('');
    onChangeCollegeSelection?.({
      state,
      district: effectiveDistrict,
      collegeName: collegeQuery,
      aisheCode: '',
    });
  }

  return (
    <div className={`college-picker-grid ${compact ? 'is-compact' : ''}`}>
      {/* Step 1: State / Union Territory */}
      <label className="ob-label" htmlFor={`${idPrefix}-state`}>
        <span>1. State / Union Territory</span>
        <select
          id={`${idPrefix}-state`}
          value={state}
          onChange={(e) => handleStateSelect(e.target.value)}
        >
          <option value="">Select Indian State or UT...</option>
          <optgroup label={`Indian States (${stateGroups.statesOnly.length || 28})`}>
            {stateGroups.statesOnly.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}{s.count ? ` (${s.count.toLocaleString('en-IN')})` : ''}
              </option>
            ))}
          </optgroup>
          <optgroup label={`Union Territories (${stateGroups.utsOnly.length || 8})`}>
            {stateGroups.utsOnly.map((u) => (
              <option key={u.name} value={u.name}>
                {u.name}{u.count ? ` (${u.count.toLocaleString('en-IN')})` : ''}
              </option>
            ))}
          </optgroup>
        </select>
      </label>

      {/* Step 2: District / City Dropdown */}
      <label className="ob-label" htmlFor={`${idPrefix}-district`}>
        <span>2. District / City</span>
        <select
          id={`${idPrefix}-district`}
          value={effectiveDistrict}
          disabled={!state}
          onChange={(e) => handleDistrictSelect(e.target.value)}
        >
          <option value="">
            {state ? `All districts in ${state}` : 'Select a State first...'}
          </option>
          {districtsForSelectedState.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </label>

      {/* Step 3: Debounced Top-50 Virtualized College Search Combobox */}
      <div className="ob-label ob-span-2 college-autocomplete-field" ref={wrapRef}>
        <div className="college-label-row">
          <label htmlFor={`${idPrefix}-college`}>
            3. College / University {aisheCode && <span className="aishe-inline-chip mono-num">{aisheCode}</span>}
          </label>
          <div className="college-toolbar-right">
            {state && effectiveDistrict && !manualMode && (
              <label className="entire-state-toggle">
                <input
                  type="checkbox"
                  checked={searchEntireState}
                  onChange={(e) => setSearchEntireState(e.target.checked)}
                />
                <span>Search across entire state</span>
              </label>
            )}
            <button
              type="button"
              className="text-toggle-btn"
              onClick={() => {
                const nextManual = !manualMode;
                setManualMode(nextManual);
                if (nextManual) {
                  onChangeAisheCode?.('');
                  setDropdownOpen(false);
                } else {
                  setDropdownOpen(true);
                }
              }}
            >
              {manualMode ? 'Search AISHE directory' : 'Enter manually'}
            </button>
          </div>
        </div>

        <div className="college-input-wrap">
          <span className="college-input-icon" aria-hidden="true">
            <IconSearch size={14} />
          </span>
          <input
            id={`${idPrefix}-college`}
            type="text"
            role="combobox"
            aria-expanded={!manualMode && dropdownOpen}
            aria-autocomplete="list"
            value={collegeQuery}
            onFocus={() => {
              if (!manualMode) setDropdownOpen(true);
            }}
            onChange={(e) => {
              const val = e.target.value;
              setCollegeQuery(val);
              onChangeCollege?.(val);
              if (aisheCode) onChangeAisheCode?.('');
              if (!manualMode) setDropdownOpen(true);
            }}
            placeholder={
              manualMode
                ? 'Type your exact college or school name...'
                : !state
                  ? 'Search any Indian college (e.g. Haldia Institute of Technology, HIT, IIT, NIT) or pick State above...'
                  : loadingShard
                    ? `Loading colleges for ${state}...`
                    : `Search name, acronym (HIT, IIT, NIT) or AISHE code in ${searchEntireState || !effectiveDistrict ? state : effectiveDistrict}...`
            }
            autoComplete="off"
          />
        </div>

        {!manualMode && dropdownOpen && (
          <div className="college-dropdown" role="listbox" aria-label="AISHE College Directory Results">
            {loadingShard ? (
              <div className="college-empty">
                Loading {state ? `${state} directory` : 'All-India AISHE colleges'}...
              </div>
            ) : filteredResult.items.length > 0 ? (
              <>
                {filteredResult.totalMatches > visibleLimit && (
                  <div className="college-results-hint mono-num">
                    Showing {visibleLimit} of {filteredResult.totalMatches.toLocaleString('en-IN')} matches — type to filter or load more below
                  </div>
                )}
                {filteredResult.items.map((item) => {
                  const isSelected =
                    effectiveCollege &&
                    effectiveCollege.toLowerCase() === item.name.toLowerCase();
                  const locationSubtitle = [item.district, item.state].filter(Boolean).join(', ');
                  return (
                    <button
                      key={`${item.aisheCode}-${item.name}-${item.district}-${item.state || ''}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`college-option ${isSelected ? 'is-selected' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handlePickCollege(item)}
                    >
                      <div className="college-option-main">
                        <strong>{item.name}</strong>
                        <span>
                          <IconMapPin size={12} /> {locationSubtitle || state || 'India'}
                          {item.type ? ` · ${item.type}` : ''}
                        </span>
                      </div>
                      <div className="college-option-meta">
                        {item.aisheCode && (
                          <span className="aishe-code-badge mono-num">{item.aisheCode}</span>
                        )}
                        {isSelected && <IconCheck size={14} />}
                      </div>
                    </button>
                  );
                })}
                {filteredResult.totalMatches > visibleLimit && (
                  <button
                    type="button"
                    className="college-show-more-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setVisibleLimit((prev) => prev + 100)}
                  >
                    Show more colleges ({filteredResult.totalMatches - visibleLimit} remaining)
                  </button>
                )}
              </>
            ) : (
              <div className="college-empty">
                <p>No matching AISHE colleges in {state ? (searchEntireState || !effectiveDistrict ? state : effectiveDistrict) : 'India'}.</p>
                {state && effectiveDistrict && !searchEntireState && (
                  <button
                    type="button"
                    className="text-btn small"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setSearchEntireState(true)}
                  >
                    Try searching across all of {state}
                  </button>
                )}
              </div>
            )}

            {/* Always visible manual entry fallback at bottom of dropdown */}
            <div className="college-dropdown-footer">
              <button
                type="button"
                className="college-manual-footer-btn"
                onMouseDown={(e) => e.preventDefault()}
                onClick={enterManualMode}
              >
                My college isn&apos;t listed — enter manually
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
