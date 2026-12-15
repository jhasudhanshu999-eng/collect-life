import { useState } from 'react';
import { CHALLENGE_CATEGORIES, DOCUMENT_READINESS_ITEMS } from '../config/challengeCategories.js';
import {
  areAllNecessaryDocumentsVerified,
  getVerifiedDocumentsCount,
} from '../utils/documentVerifier.js';
import {
  createDefaultDocumentReadiness,
  createDefaultDocumentUploads,
} from '../utils/storage.js';
import CollegeLocationPicker from './CollegeLocationPicker.jsx';
import DocumentUploadChecklist from './DocumentUploadChecklist.jsx';
import { IconMoon, IconSun, IconX } from './Icons.jsx';

export const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa',
  'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland',
  'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana',
  'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

export const UNION_TERRITORIES = [
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
];

export const INCOME_BRACKETS = [
  { id: 'under-2.5l', label: 'Under ₹2,50,000 / year', approxIncome: 200000 },
  { id: '2.5l-5l', label: '₹2,50,000 – ₹5,00,000 / year', approxIncome: 380000 },
  { id: '5l-8l', label: '₹5,00,000 – ₹8,00,000 / year', approxIncome: 650000 },
  { id: 'above-8l', label: 'Above ₹8,00,000 / year', approxIncome: 1000000 },
];

const YEAR_OPTIONS = [
  'School (Class 9–12)',
  'Diploma',
  '1st Year UG',
  '2nd Year UG',
  '3rd Year UG',
  '4th Year / Final UG',
  'Postgraduate (PG)',
  'PhD / Research',
];
const COURSE_LEVELS = ['School', 'UG', 'PG', 'Diploma', 'PhD'];
const CATEGORIES = ['General', 'OBC', 'SC', 'ST', 'EWS'];
const GENDERS = ['Male', 'Female', 'Other'];
const MODES = ['Any', 'Online', 'Hybrid', 'Offline'];

const SUGGESTED_SKILLS = [
  'Python', 'React', 'AWS Cloud', 'DSA', 'UI/UX', 'Figma',
  'Illustration', 'Robotics', 'Embedded C', 'SQL', 'Excel', 'Strategy',
];
const SUGGESTED_GOALS = [
  'Summer Internship',
  'Hackathon Wins',
  'Full-Time Placement',
  'Scholarships & Aid',
  'Free Skill Certifications',
  'Startup Pitch',
];

/**
 * Reusable Credential Form used both in Window 2 (Mandatory Onboarding) and
 * inside Profile -> Edit Credentials.
 */
export function CredentialFieldsForm({
  initialProfile,
  initialHandle = '',
  onSave,
  onCancel,
  onAllDocumentsVerified,
  submitLabel = 'Save Credentials & Launch Workspace',
  showSampleFill = true,
}) {
  const [form, setForm] = useState(() => ({
    fullName: initialProfile?.fullName || '',
    handle: initialProfile?.handle || initialHandle || '',
    college: initialProfile?.collegeName || initialProfile?.college || '',
    collegeName: initialProfile?.collegeName || initialProfile?.college || '',
    aisheCode: initialProfile?.aisheCode || '',
    field: initialProfile?.field || 'coding-programming',
    degreeBranch: initialProfile?.degreeBranch || '',
    course: initialProfile?.course || 'UG',
    yearSemester: initialProfile?.yearSemester || '3rd Year UG',
    marksPercent:
      initialProfile?.marksPercent !== '' && initialProfile?.marksPercent != null
        ? String(initialProfile.marksPercent)
        : '',
    cgpa: initialProfile?.cgpa !== '' && initialProfile?.cgpa != null ? String(initialProfile.cgpa) : '',
    incomeBracket: initialProfile?.incomeBracket || '2.5l-5l',
    income:
      initialProfile?.income != null && initialProfile?.income !== ''
        ? String(initialProfile.income)
        : '380000',
    state: initialProfile?.state || '',
    district: initialProfile?.district || initialProfile?.city || '',
    city: initialProfile?.city || initialProfile?.district || '',
    mobile: initialProfile?.mobile || '',
    category: initialProfile?.category || '',
    gender: initialProfile?.gender || '',
    skills: Array.isArray(initialProfile?.skills) ? initialProfile.skills : [],
    careerGoals: Array.isArray(initialProfile?.careerGoals) ? initialProfile.careerGoals : [],
    preferredMode: initialProfile?.preferredMode || 'Any',
    preferredLocation: initialProfile?.preferredLocation || '',
    documentReadiness: createDefaultDocumentReadiness(initialProfile?.documentReadiness),
    documentUploads: createDefaultDocumentUploads(initialProfile?.documentUploads),
  }));

  const [skillInput, setSkillInput] = useState('');
  const [errors, setErrors] = useState({});

  function updateField(name, value) {
    setForm((prev) => {
      const next = { ...prev, [name]: value };
      if (name === 'incomeBracket') {
        const bracket = INCOME_BRACKETS.find((b) => b.id === value);
        if (bracket) {
          next.income = String(bracket.approxIncome);
        }
      }
      if (name === 'cgpa' && value !== '' && !prev.marksPercent) {
        const cgpaVal = Number(value);
        if (Number.isFinite(cgpaVal) && cgpaVal >= 0 && cgpaVal <= 10) {
          next.marksPercent = String(Math.min(100, Math.round(cgpaVal * 9.5 * 10) / 10));
        }
      }
      return next;
    });
    if (errors[name]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[name];
        return copy;
      });
    }
  }

  function toggleTag(listKey, value) {
    setForm((prev) => {
      const current = prev[listKey] || [];
      const exists = current.includes(value);
      return {
        ...prev,
        [listKey]: exists ? current.filter((item) => item !== value) : [...current, value],
      };
    });
  }

  function handleUploadVerifiedDocInForm(docName, record) {
    setForm((prev) => {
      const next = {
        ...prev,
        documentReadiness: {
          ...prev.documentReadiness,
          [docName]: true,
        },
        documentUploads: {
          ...(prev.documentUploads || {}),
          [docName]: record,
        },
      };
      if (areAllNecessaryDocumentsVerified(next)) {
        queueMicrotask(() => onAllDocumentsVerified?.(next));
      }
      return next;
    });
  }

  function handleRemoveDocInForm(docName) {
    setForm((prev) => {
      const nextUploads = { ...(prev.documentUploads || {}) };
      delete nextUploads[docName];
      return {
        ...prev,
        documentReadiness: {
          ...prev.documentReadiness,
          [docName]: false,
        },
        documentUploads: nextUploads,
      };
    });
  }

  function addCustomSkill() {
    const clean = skillInput.trim();
    if (!clean) return;
    if (!form.skills.includes(clean)) {
      setForm((prev) => ({ ...prev, skills: [...prev.skills, clean] }));
    }
    setSkillInput('');
  }

  function fillSampleProfile() {
    setForm({
      fullName: form.fullName || 'Aarav Sharma',
      handle: form.handle || 'aarav_dev',
      field: 'coding-programming',
      degreeBranch: 'B.Tech Computer Science & Engineering',
      course: 'UG',
      yearSemester: '3rd Year UG',
      marksPercent: '82.5',
      cgpa: '8.7',
      incomeBracket: '2.5l-5l',
      income: '380000',
      state: 'West Bengal',
      district: 'Haldia',
      city: 'Haldia',
      mobile: '+919876543210',
      college: 'Haldia Institute of Technology (HIT)',
      collegeName: 'Haldia Institute of Technology (HIT)',
      aisheCode: 'C-WB005',
      category: 'OBC',
      gender: 'Female',
      skills: ['React', 'Python', 'AWS Cloud', 'DSA'],
      careerGoals: ['Summer Internship', 'Hackathon Wins', 'Scholarships & Aid', 'Free Skill Certifications'],
      preferredMode: 'Hybrid',
      preferredLocation: 'Bengaluru / Haldia / Remote',
      documentReadiness: createDefaultDocumentReadiness({}),
      documentUploads: createDefaultDocumentUploads({}),
    });
    setErrors({});
  }

  function handleSubmit(e) {
    e.preventDefault();
    const nextErrors = {};
    if (!form.fullName.trim()) nextErrors.fullName = 'Full name is required.';
    if (!form.handle.trim()) nextErrors.handle = 'Choose a @handle.';
    if (!String(form.collegeName || form.college || '').trim()) {
      nextErrors.college = 'College or institution name is required.';
    }
    if (!form.degreeBranch.trim()) nextErrors.degreeBranch = 'Enter your degree and branch.';
    if (!form.state) nextErrors.state = 'Select your State / UT.';
    if (!form.category) nextErrors.category = 'Select your category.';
    if (!form.gender) nextErrors.gender = 'Select your gender.';

    const marksNum = Number(form.marksPercent);
    if (!form.marksPercent || !Number.isFinite(marksNum) || marksNum < 0 || marksNum > 100) {
      nextErrors.marksPercent = 'Enter valid percentage (0–100).';
    }

    const incomeNum = Number(form.income);
    if (form.income === '' || !Number.isFinite(incomeNum) || incomeNum < 0) {
      nextErrors.income = 'Enter valid annual family income.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const cleanHandle =
      form.handle
        .trim()
        .replace(/^@+/, '')
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '') || 'student';

    const trimmedCollege = String(form.collegeName || form.college || '').trim();
    const trimmedDistrict = String(form.district || form.city || '').trim();

    onSave({
      ...form,
      fullName: form.fullName.trim(),
      handle: cleanHandle,
      college: trimmedCollege,
      collegeName: trimmedCollege,
      district: trimmedDistrict,
      city: trimmedDistrict,
      aisheCode: String(form.aisheCode || '').trim(),
      degreeBranch: form.degreeBranch.trim(),
      marksPercent: Number(form.marksPercent),
      cgpa: form.cgpa ? Number(form.cgpa) : '',
      income: Number(form.income),
      preferredLocation: form.preferredLocation.trim(),
    });
  }

  const readyDocsCount = getVerifiedDocumentsCount(form);

  return (
    <form onSubmit={handleSubmit} className="onboarding-form" noValidate>
      {showSampleFill && (
        <div className="onboarding-helper-bar">
          <span>Exploring locally? Populate sample academic &amp; document credentials in one click.</span>
          <button type="button" className="btn btn-secondary btn-pill btn-sm" onClick={fillSampleProfile}>
            Auto-Fill Sample Credentials
          </button>
        </div>
      )}

      <div className="form-section-title">1. Identity &amp; Academic Profile</div>
      <div className="form-grid">
        <div className="field-group">
          <label htmlFor="cred-fullname">Full Name *</label>
          <input
            id="cred-fullname"
            type="text"
            value={form.fullName}
            onChange={(e) => updateField('fullName', e.target.value)}
            placeholder="e.g., Aarav Sharma"
            aria-invalid={Boolean(errors.fullName)}
          />
          {errors.fullName && <span className="field-error">{errors.fullName}</span>}
        </div>

        <div className="field-group">
          <label htmlFor="cred-handle">Student @handle *</label>
          <div className="handle-input-wrap">
            <span className="handle-at-prefix">@</span>
            <input
              id="cred-handle"
              type="text"
              value={form.handle}
              onChange={(e) => updateField('handle', e.target.value.replace(/^@+/, ''))}
              placeholder="aarav_dev"
              aria-invalid={Boolean(errors.handle)}
            />
          </div>
          {errors.handle && <span className="field-error">{errors.handle}</span>}
        </div>

        <div className="field-group form-span-2">
          <CollegeLocationPicker
            state={form.state}
            district={form.district || form.city}
            collegeName={form.collegeName || form.college}
            aisheCode={form.aisheCode}
            onChangeState={(val) => updateField('state', val)}
            onChangeDistrict={(val) => {
              updateField('district', val);
              updateField('city', val);
            }}
            onChangeCollege={(val) => {
              updateField('college', val);
              updateField('collegeName', val);
            }}
            onChangeAisheCode={(val) => updateField('aisheCode', val)}
            onChangeCollegeSelection={(sel) => {
              setForm((prev) => ({
                ...prev,
                state: sel.state || '',
                district: sel.district || '',
                city: sel.district || '',
                college: sel.collegeName || '',
                collegeName: sel.collegeName || '',
                aisheCode: sel.aisheCode || '',
              }));
            }}
            idPrefix="cred"
          />
          {errors.state && <span className="field-error">{errors.state}</span>}
          {errors.college && <span className="field-error">{errors.college}</span>}
        </div>

        <div className="field-group">
          <label htmlFor="cred-mobile">Mobile Number (Optional)</label>
          <input
            id="cred-mobile"
            type="tel"
            value={form.mobile || ''}
            onChange={(e) => updateField('mobile', e.target.value)}
            placeholder="+91 98765 43210"
          />
        </div>

        <div className="field-group">
          <label htmlFor="cred-field">Primary Field *</label>
          <select
            id="cred-field"
            value={form.field}
            onChange={(e) => updateField('field', e.target.value)}
          >
            {CHALLENGE_CATEGORIES.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="cred-degree">Degree &amp; Branch *</label>
          <input
            id="cred-degree"
            type="text"
            value={form.degreeBranch}
            onChange={(e) => updateField('degreeBranch', e.target.value)}
            placeholder="e.g., B.Tech Computer Science / BBA"
            aria-invalid={Boolean(errors.degreeBranch)}
          />
          {errors.degreeBranch && <span className="field-error">{errors.degreeBranch}</span>}
        </div>

        <div className="field-group">
          <label htmlFor="cred-course">Course Level (for Scholarships) *</label>
          <select
            id="cred-course"
            value={form.course}
            onChange={(e) => updateField('course', e.target.value)}
          >
            {COURSE_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>{lvl}</option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="cred-year">Current Year / Semester</label>
          <select
            id="cred-year"
            value={form.yearSemester}
            onChange={(e) => updateField('yearSemester', e.target.value)}
          >
            {YEAR_OPTIONS.map((yr) => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="cred-cgpa">CGPA (out of 10, optional)</label>
          <input
            id="cred-cgpa"
            type="number"
            min="0"
            max="10"
            step="0.01"
            value={form.cgpa}
            onChange={(e) => updateField('cgpa', e.target.value)}
            placeholder="e.g., 8.7"
          />
        </div>

        <div className="field-group">
          <label htmlFor="cred-marks">Academic Score / Marks (%) *</label>
          <input
            id="cred-marks"
            type="number"
            min="0"
            max="100"
            step="0.1"
            value={form.marksPercent}
            onChange={(e) => updateField('marksPercent', e.target.value)}
            placeholder="e.g., 82.5"
            aria-invalid={Boolean(errors.marksPercent)}
          />
          {errors.marksPercent && <span className="field-error">{errors.marksPercent}</span>}
        </div>
      </div>

      <div className="form-section-title">2. Eligibility &amp; Income Bracket</div>
      <div className="form-grid">
        <div className="field-group">
          <label htmlFor="cred-category">Category *</label>
          <select
            id="cred-category"
            value={form.category}
            onChange={(e) => updateField('category', e.target.value)}
            aria-invalid={Boolean(errors.category)}
          >
            <option value="">-- Select Category --</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          {errors.category && <span className="field-error">{errors.category}</span>}
        </div>

        <div className="field-group">
          <label htmlFor="cred-gender">Gender *</label>
          <select
            id="cred-gender"
            value={form.gender}
            onChange={(e) => updateField('gender', e.target.value)}
            aria-invalid={Boolean(errors.gender)}
          >
            <option value="">-- Select Gender --</option>
            {GENDERS.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
          {errors.gender && <span className="field-error">{errors.gender}</span>}
        </div>

        <div className="field-group">
          <label htmlFor="cred-bracket">Annual Family Income Bracket *</label>
          <select
            id="cred-bracket"
            value={form.incomeBracket}
            onChange={(e) => updateField('incomeBracket', e.target.value)}
          >
            {INCOME_BRACKETS.map((b) => (
              <option key={b.id} value={b.id}>{b.label}</option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="cred-income">Exact Annual Income (₹) *</label>
          <input
            id="cred-income"
            type="number"
            min="0"
            value={form.income}
            onChange={(e) => updateField('income', e.target.value)}
            aria-invalid={Boolean(errors.income)}
          />
          {errors.income && <span className="field-error">{errors.income}</span>}
        </div>

        <div className="field-group">
          <label htmlFor="cred-mode">Preferred Mode</label>
          <select
            id="cred-mode"
            value={form.preferredMode}
            onChange={(e) => updateField('preferredMode', e.target.value)}
          >
            {MODES.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
      </div>

      <div className="form-section-title">3. Skills, Career Goals &amp; Location</div>
      <div className="field-group">
        <label>Skills &amp; Interests</label>
        <div className="chip-selector">
          {SUGGESTED_SKILLS.map((skill) => (
            <button
              key={skill}
              type="button"
              className={form.skills.includes(skill) ? 'select-chip select-chip-active' : 'select-chip'}
              onClick={() => toggleTag('skills', skill)}
            >
              {skill}
            </button>
          ))}
        </div>
        <div className="custom-skill-row">
          <input
            type="text"
            placeholder="Add custom skill (e.g., Next.js, AutoCAD, Verilog)"
            value={skillInput}
            onChange={(e) => setSkillInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustomSkill();
              }
            }}
          />
          <button type="button" className="btn btn-secondary btn-pill btn-sm" onClick={addCustomSkill}>
            Add Skill
          </button>
        </div>
        {form.skills.length > 0 && (
          <div className="selected-chips-row">
            {form.skills.map((skill) => (
              <span key={skill} className="selected-pill">
                {skill}
                <button
                  type="button"
                  aria-label={`Remove ${skill}`}
                  onClick={() => toggleTag('skills', skill)}
                >
                  <IconX size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="field-group" style={{ marginTop: 14 }}>
        <label>Career Goals</label>
        <div className="chip-selector">
          {SUGGESTED_GOALS.map((goal) => (
            <button
              key={goal}
              type="button"
              className={form.careerGoals.includes(goal) ? 'select-chip select-chip-active' : 'select-chip'}
              onClick={() => toggleTag('careerGoals', goal)}
            >
              {goal}
            </button>
          ))}
        </div>
      </div>

      <div className="field-group" style={{ marginTop: 14 }}>
        <label htmlFor="cred-location">Preferred Location (Optional)</label>
        <input
          id="cred-location"
          type="text"
          value={form.preferredLocation}
          onChange={(e) => updateField('preferredLocation', e.target.value)}
          placeholder="e.g., Bengaluru, Mumbai, Remote"
        />
      </div>

      <div className="form-section-title">
        4. Verify &amp; Upload Necessary Certificates ({readyDocsCount}/{DOCUMENT_READINESS_ITEMS.length} Verified)
      </div>
      <DocumentUploadChecklist
        documentReadiness={form.documentReadiness}
        documentUploads={form.documentUploads}
        onUploadVerifiedDoc={handleUploadVerifiedDocInForm}
        onRemoveDoc={handleRemoveDocInForm}
      />

      <div className="form-footer-actions">
        {onCancel && (
          <button type="button" className="btn btn-secondary btn-pill" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn-primary btn-pill">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

/**
 * Window 2: Mandatory Credential & Onboarding Window (NOT in sidebar navigation).
 */
export default function OnboardingWindow({
  user,
  theme,
  onToggleTheme,
  onCompleteOnboarding,
  onAllDocumentsVerified,
  onSignOut,
}) {
  return (
    <div className="onboarding-page">
      <header className="onboarding-header">
        <span className="brand-lockup">
          <span className="brand-mark">CL</span>
          <span>
            <span className="brand-name">collect-life</span>
            <span className="brand-sub">Credential Setup</span>
          </span>
        </span>
        <div className="onboarding-header-actions">
          <span className="glass-pill mono-badge">Step 2 of 2 · Onboarding</span>
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label="Toggle color theme"
          >
            {theme === 'dark' ? <IconSun /> : <IconMoon />}
          </button>
          <button type="button" className="btn btn-secondary btn-pill btn-sm" onClick={onSignOut}>
            Sign Out
          </button>
        </div>
      </header>

      <main className="onboarding-main">
        <section className="surface-card onboarding-card">
          <div className="onboarding-card-head">
            <span className="kicker-text">One-Time Setup</span>
            <h1 className="editorial-display">Set your student credentials once.</h1>
            <p>
              Saved permanently to power scholarship eligibility checks, document readiness bars,
              free skill courses, and personalized career rankings.
            </p>
          </div>

          <CredentialFieldsForm
            initialProfile={user?.profile}
            initialHandle={user?.handle}
            onSave={onCompleteOnboarding}
            onAllDocumentsVerified={onAllDocumentsVerified}
            submitLabel="Complete Setup & Enter Dashboard →"
          />
        </section>
      </main>
    </div>
  );
}
