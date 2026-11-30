import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_STATES_LIST,
  ALL_UTS_LIST,
  getCitiesForState,
  searchIndianColleges,
} from '../utils/indiaGeo.js';
import { IconCheck, IconMapPin, IconSearch } from './Icons.jsx';

export default function CollegeLocationPicker({
  state = '',
  city = '',
  college = '',
  onChangeState,
  onChangeCity,
  onChangeCollege,
  compact = false,
  idPrefix = 'loc',
}) {
  const [collegeQuery, setCollegeQuery] = useState(college || '');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [manualMode, setManualMode] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    setCollegeQuery(college || '');
  }, [college]);

  useEffect(() => {
    function handleDocClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleDocClick);
    return () => document.removeEventListener('mousedown', handleDocClick);
  }, []);

  const citiesForSelectedState = useMemo(() => getCitiesForState(state), [state]);

  const matchingColleges = useMemo(
    () =>
      searchIndianColleges({
        state,
        city,
        query: manualMode ? '' : collegeQuery,
      }).slice(0, 14),
    [state, city, collegeQuery, manualMode]
  );

  function handleStateSelect(nextState) {
    onChangeState?.(nextState);
    const nextCities = getCitiesForState(nextState);
    if (city && nextCities.length > 0 && !nextCities.includes(city)) {
      onChangeCity?.('');
    }
  }

  function handlePickCollege(colObj) {
    setManualMode(false);
    setCollegeQuery(colObj.name);
    onChangeCollege?.(colObj.name);
    if (colObj.state && !state) {
      onChangeState?.(colObj.state);
    }
    if (colObj.city && !city) {
      onChangeCity?.(colObj.city);
    }
    setDropdownOpen(false);
  }

  return (
    <div className={`college-picker-grid ${compact ? 'is-compact' : ''}`}>
      <label className="ob-label" htmlFor={`${idPrefix}-state`}>
        <span>State / Union Territory</span>
        <select
          id={`${idPrefix}-state`}
          value={state}
          onChange={(e) => handleStateSelect(e.target.value)}
        >
          <option value="">Select Indian State or UT...</option>
          <optgroup label="Indian States (28)">
            {ALL_STATES_LIST.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </optgroup>
          <optgroup label="Union Territories (8)">
            {ALL_UTS_LIST.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </optgroup>
        </select>
      </label>

      <label className="ob-label" htmlFor={`${idPrefix}-city`}>
        <span>City / District</span>
        <div className="picker-city-wrap">
          <input
            id={`${idPrefix}-city`}
            list={`${idPrefix}-city-options`}
            value={city}
            onChange={(e) => onChangeCity?.(e.target.value)}
            placeholder={
              state
                ? `Choose or type city in ${state}...`
                : 'Type city (e.g. Haldia, Bengaluru, Pune)'
            }
          />
          <datalist id={`${idPrefix}-city-options`}>
            {citiesForSelectedState.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
      </label>

      <div className="ob-label ob-span-2 college-autocomplete-field" ref={wrapRef}>
        <div className="college-label-row">
          <label htmlFor={`${idPrefix}-college`}>College / Institution</label>
          <button
            type="button"
            className="text-toggle-btn"
            onClick={() => {
              const nextManual = !manualMode;
              setManualMode(nextManual);
              setDropdownOpen(!nextManual);
            }}
          >
            {manualMode ? 'Search verified list' : "My college isn't listed — add manually"}
          </button>
        </div>

        <div className="college-input-wrap">
          <span className="college-input-icon" aria-hidden="true">
            <IconSearch size={14} />
          </span>
          <input
            id={`${idPrefix}-college`}
            type="text"
            value={collegeQuery}
            onFocus={() => {
              if (!manualMode) setDropdownOpen(true);
            }}
            onChange={(e) => {
              const val = e.target.value;
              setCollegeQuery(val);
              onChangeCollege?.(val);
              if (!manualMode) setDropdownOpen(true);
            }}
            placeholder={
              manualMode
                ? 'Type your exact college or school name...'
                : 'Search college (e.g. Haldia Institute of Technology, IIT, NIT, DU...)'
            }
            autoComplete="off"
          />
        </div>

        {!manualMode && dropdownOpen && (
          <div className="college-dropdown" role="listbox" aria-label="Indian Colleges Suggestions">
            {matchingColleges.length > 0 ? (
              matchingColleges.map((item) => {
                const isSelected =
                  college && college.toLowerCase() === item.name.toLowerCase();
                return (
                  <button
                    key={`${item.state}-${item.name}`}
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
                        <IconMapPin size={12} /> {item.city}, {item.state}
                      </span>
                    </div>
                    <div className="college-option-meta">
                      <span className="college-type-badge">{item.type}</span>
                      {isSelected && <IconCheck size={14} />}
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="college-empty">
                <p>No exact match found in directory.</p>
                <button
                  type="button"
                  className="text-btn small"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setManualMode(true);
                    setDropdownOpen(false);
                    onChangeCollege?.(collegeQuery);
                  }}
                >
                  Use "{collegeQuery || 'typed college'}" manually
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
