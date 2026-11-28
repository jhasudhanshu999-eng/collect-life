import { useState } from 'react';

// Complete list of 28 Indian States and 8 Union Territories
const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

const UNION_TERRITORIES = [
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];

const CATEGORIES = ['General', 'OBC', 'SC', 'ST', 'EWS'];
const COURSE_LEVELS = ['School', 'UG', 'PG', 'Diploma', 'PhD'];
const GENDERS = ['Male', 'Female', 'Other'];

const EMPTY_FORM = {
  name: '',
  state: '',
  category: '',
  income: '',
  course: '',
  marks: '',
  gender: '',
};

/**
 * Validates the student profile fields and returns an errors object.
 * An empty errors object means all inputs are valid.
 */
function validateProfile(values) {
  const errors = {};

  if (!values.state) {
    errors.state = 'Please select your state or union territory.';
  }

  if (!values.category) {
    errors.category = 'Please select your category.';
  }

  if (values.income === '' || values.income === null) {
    errors.income = 'Please enter your annual family income in ₹.';
  } else {
    const incomeNum = Number(values.income);
    if (!Number.isFinite(incomeNum) || incomeNum < 0) {
      errors.income = 'Family income must be 0 or greater.';
    }
  }

  if (!values.course) {
    errors.course = 'Please select your current course level.';
  }

  if (values.marks === '' || values.marks === null) {
    errors.marks = 'Please enter your latest marks percentage.';
  } else {
    const marksNum = Number(values.marks);
    if (!Number.isFinite(marksNum) || marksNum < 0 || marksNum > 100) {
      errors.marks = 'Marks percentage must be between 0 and 100.';
    }
  }

  if (!values.gender) {
    errors.gender = 'Please select your gender.';
  }

  return errors;
}

/**
 * Screen 1: Student profile form.
 * Collects eligibility details once and submits clean profile values to App.jsx.
 */
export default function ProfileForm({ initialProfile, isLoading, onSubmit, onReset }) {
  const [formValues, setFormValues] = useState(() =>
    initialProfile
      ? {
          name: initialProfile.name || '',
          state: initialProfile.state || '',
          category: initialProfile.category || '',
          income: initialProfile.income !== undefined ? String(initialProfile.income) : '',
          course: initialProfile.course || '',
          marks: initialProfile.marks !== undefined ? String(initialProfile.marks) : '',
          gender: initialProfile.gender || '',
        }
      : EMPTY_FORM
  );

  const [errors, setErrors] = useState({});

  function handleChange(event) {
    const { name, value } = event.target;
    setFormValues((prev) => ({ ...prev, [name]: value }));

    // Clear the error for this field as soon as the user edits it
    if (errors[name]) {
      setErrors((prev) => {
        const updated = { ...prev };
        delete updated[name];
        return updated;
      });
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    const validationErrors = validateProfile(formValues);

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    onSubmit({
      name: formValues.name.trim(),
      state: formValues.state,
      category: formValues.category,
      income: Number(formValues.income),
      course: formValues.course,
      marks: Number(formValues.marks),
      gender: formValues.gender,
    });
  }

  function handleClear() {
    setFormValues(EMPTY_FORM);
    setErrors({});
    if (onReset) {
      onReset();
    }
  }

  return (
    <section className="card form-card" aria-labelledby="profile-form-heading">
      <div className="section-header">
        <h2 id="profile-form-heading">Tell us about yourself</h2>
        <p className="muted-text">
          Enter your details once. We will match you with scholarships you qualify for.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="form-grid">
          <div className="form-field form-field-full">
            <label htmlFor="student-name">
              Full Name <span className="optional-tag">(Optional)</span>
            </label>
            <input
              id="student-name"
              name="name"
              type="text"
              placeholder="e.g., Aarav Sharma"
              value={formValues.name}
              onChange={handleChange}
              autoComplete="name"
            />
          </div>

          <div className="form-field">
            <label htmlFor="student-state">
              State / Union Territory <span className="required-star">*</span>
            </label>
            <select
              id="student-state"
              name="state"
              value={formValues.state}
              onChange={handleChange}
              aria-invalid={Boolean(errors.state)}
              aria-describedby={errors.state ? 'error-state' : undefined}
            >
              <option value="">-- Select State / UT --</option>
              <optgroup label="States">
                {INDIAN_STATES.map((stateName) => (
                  <option key={stateName} value={stateName}>
                    {stateName}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Union Territories">
                {UNION_TERRITORIES.map((utName) => (
                  <option key={utName} value={utName}>
                    {utName}
                  </option>
                ))}
              </optgroup>
            </select>
            {errors.state && (
              <p id="error-state" className="field-error" role="alert">
                {errors.state}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="student-category">
              Category <span className="required-star">*</span>
            </label>
            <select
              id="student-category"
              name="category"
              value={formValues.category}
              onChange={handleChange}
              aria-invalid={Boolean(errors.category)}
              aria-describedby={errors.category ? 'error-category' : undefined}
            >
              <option value="">-- Select Category --</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            {errors.category && (
              <p id="error-category" className="field-error" role="alert">
                {errors.category}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="student-income">
              Annual Family Income (₹) <span className="required-star">*</span>
            </label>
            <input
              id="student-income"
              name="income"
              type="number"
              min="0"
              inputMode="numeric"
              placeholder="e.g., 350000"
              value={formValues.income}
              onChange={handleChange}
              aria-invalid={Boolean(errors.income)}
              aria-describedby={errors.income ? 'error-income' : 'hint-income'}
            />
            {errors.income ? (
              <p id="error-income" className="field-error" role="alert">
                {errors.income}
              </p>
            ) : (
              <p id="hint-income" className="field-hint">
                Enter total yearly income in rupees (e.g., 250000 for 2.5 lakh)
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="student-course">
              Course Level <span className="required-star">*</span>
            </label>
            <select
              id="student-course"
              name="course"
              value={formValues.course}
              onChange={handleChange}
              aria-invalid={Boolean(errors.course)}
              aria-describedby={errors.course ? 'error-course' : undefined}
            >
              <option value="">-- Select Course Level --</option>
              {COURSE_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
            {errors.course && (
              <p id="error-course" className="field-error" role="alert">
                {errors.course}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="student-marks">
              Marks Percentage (%) <span className="required-star">*</span>
            </label>
            <input
              id="student-marks"
              name="marks"
              type="number"
              min="0"
              max="100"
              step="0.01"
              inputMode="decimal"
              placeholder="e.g., 78.5"
              value={formValues.marks}
              onChange={handleChange}
              aria-invalid={Boolean(errors.marks)}
              aria-describedby={errors.marks ? 'error-marks' : undefined}
            />
            {errors.marks && (
              <p id="error-marks" className="field-error" role="alert">
                {errors.marks}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="student-gender">
              Gender <span className="required-star">*</span>
            </label>
            <select
              id="student-gender"
              name="gender"
              value={formValues.gender}
              onChange={handleChange}
              aria-invalid={Boolean(errors.gender)}
              aria-describedby={errors.gender ? 'error-gender' : undefined}
            >
              <option value="">-- Select Gender --</option>
              {GENDERS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            {errors.gender && (
              <p id="error-gender" className="field-error" role="alert">
                {errors.gender}
              </p>
            )}
          </div>
        </div>

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={isLoading}>
            {isLoading ? 'Loading Scholarships...' : 'Find Scholarships'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleClear}>
            Reset
          </button>
        </div>
      </form>
    </section>
  );
}
