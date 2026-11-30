import { useEffect, useState } from 'react';
import {
  confirmSignUpCode,
  isCognitoConfigured,
  signInAsDemoCompany,
  signInAsDemoStudent,
  signInDeveloper,
  signInWithAuth,
  signUpWithAuth,
} from '../services/awsAuth.js';
import CollegeLocationPicker from './CollegeLocationPicker.jsx';
import { INCOME_BRACKETS } from './OnboardingWindow.jsx';
import {
  IconBookOpen,
  IconBriefcase,
  IconCheck,
  IconMoon,
  IconScholarship,
  IconSparkles,
  IconSun,
} from './Icons.jsx';

const DEGREE_OPTIONS = ['B.Tech', 'B.Sc', 'B.Com', 'BBA', 'B.Des', 'BA', 'M.Tech', 'MBA', 'Diploma', 'PhD', 'Other'];
const YEAR_OPTIONS = [
  'School (Class 9–12)',
  '1st Year UG',
  '2nd Year UG',
  '3rd Year UG',
  '4th Year / Final UG',
  'Postgraduate (PG)',
  'Diploma / Other',
];
const QUICK_SKILLS = ['Python', 'React', 'AWS Cloud', 'DSA', 'UI/UX', 'Robotics', 'Finance'];

/**
 * Window 1: Multi-Role Sign In / Sign Up & Verification Screen (Student | Company | Developer).
 * Wired for Amazon Cognito with a zero-config localStorage fallback for localhost.
 */
export default function AuthWindow({ theme, onToggleTheme, onAuthenticated }) {
  const [role, setRole] = useState('student'); // 'student' | 'company' | 'developer'
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup' | 'confirm'

  // Shared credentials
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [demoOtpHint, setDemoOtpHint] = useState('');

  // Student registration fields
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [stateName, setStateName] = useState('');
  const [district, setDistrict] = useState('');
  const [collegeName, setCollegeName] = useState('');
  const [aisheCode, setAisheCode] = useState('');
  const [degree, setDegree] = useState('B.Tech');
  const [branch, setBranch] = useState('');
  const [yearSemester, setYearSemester] = useState('3rd Year UG');
  const [cgpa, setCgpa] = useState('');
  const [incomeBracket, setIncomeBracket] = useState('2.5l-5l');
  const [skills, setSkills] = useState(['Python', 'React']);

  // Company registration fields
  const [companyName, setCompanyName] = useState('');
  const [website, setWebsite] = useState('');
  const [industry, setIndustry] = useState('Software & Cloud');
  const [recruiterName, setRecruiterName] = useState('');
  const [recruiterRole, setRecruiterRole] = useState('Campus Hiring Lead');

  // Developer auth fields
  const [devEmail, setDevEmail] = useState('developer@collectlife.internal');
  const [devPasscode, setDevPasscode] = useState('');

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const cognitoEnabled = isCognitoConfigured();

  // Ctrl+Shift+D opens Developer Login panel silently from Sign In screen
  useEffect(() => {
    function onKeyDown(e) {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setRole('developer');
        setMode('signin');
        setError('');
        setNotice('');
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function switchRole(nextRole) {
    setRole(nextRole);
    setMode('signin');
    setError('');
    setNotice('');
    setDemoOtpHint('');
  }

  function toggleSkill(skill) {
    setSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);

    try {
      if (role === 'developer') {
        const res = signInDeveloper({ email: devEmail, passcode: devPasscode });
        onAuthenticated(res);
        return;
      }

      if (mode === 'signup') {
        const bracketMeta = INCOME_BRACKETS.find((b) => b.id === incomeBracket);
        const res =
          role === 'company'
            ? await signUpWithAuth({
                role: 'company',
                fullName: recruiterName || companyName,
                email,
                password,
                onboardingComplete: true,
                companyProfile: {
                  companyName: companyName.trim(),
                  workEmail: email.trim().toLowerCase(),
                  website: website.trim(),
                  industry: industry.trim(),
                  recruiterName: recruiterName.trim(),
                  recruiterRole: recruiterRole.trim(),
                },
              })
            : await signUpWithAuth({
                role: 'student',
                fullName,
                email,
                password,
                mobile,
                state: stateName,
                district,
                city: district,
                collegeName,
                college: collegeName,
                aisheCode,
                degree,
                branch,
                yearSemester,
                cgpa,
                incomeBracket,
                income: bracketMeta?.approxIncome || 380000,
                skills,
                onboardingComplete: Boolean(collegeName.trim() && stateName),
              });

        if (res.needsConfirmation) {
          setDemoOtpHint(res.demoOtp || '');
          setNotice(
            res.demoOtp
              ? `Verification required for ${res.email}. Local Demo OTP: ${res.demoOtp} (or enter 123456).`
              : `Verification code sent to ${res.email}. Enter it below to verify your account.`
          );
          setMode('confirm');
        } else {
          onAuthenticated(res);
        }
        return;
      }

      if (mode === 'confirm') {
        const confirmRes = await confirmSignUpCode({ email, code });
        if (confirmRes.session && confirmRes.user) {
          onAuthenticated(confirmRes);
        } else {
          const loginRes = await signInWithAuth({ email, password, expectedRole: role });
          onAuthenticated(loginRes);
        }
        return;
      }

      // Sign In mode (Student or Company)
      const res = await signInWithAuth({ email, password, expectedRole: role });
      onAuthenticated(res);
    } catch (err) {
      setError(err?.message || 'Authentication error. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <header className="auth-topbar">
        <span className="brand-lockup">
          <span className="brand-mark">CL</span>
          <span>
            <span className="brand-name">collect-life</span>
            <span className="brand-sub">Editorial Opportunity Platform</span>
          </span>
        </span>

        <div className="auth-topbar-right">
          <button
            type="button"
            className={`dev-subtle-pill ${role === 'developer' ? 'is-active' : ''}`}
            onClick={() => switchRole(role === 'developer' ? 'student' : 'developer')}
            title="Developer Login (Ctrl+Shift+D)"
          >
            Developer
          </button>
          <span className="glass-pill">
            <span className="live-pulse-dot" aria-hidden="true" />
            {cognitoEnabled ? 'Cognito Connected' : 'Local Demo Ready · $0 AWS'}
          </span>
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label="Toggle color theme"
            title={theme === 'dark' ? 'Switch to Editorial Light' : 'Switch to Spatial Dark'}
          >
            {theme === 'dark' ? <IconSun /> : <IconMoon />}
          </button>
        </div>
      </header>

      <div className="auth-container auth-container-wide">
        <div className="auth-intro">
          <span className="glass-pill auth-eyebrow-pill">
            <IconSparkles size={13} />
            Hosted on S3 + CloudFront · Always-Free Tier
          </span>

          <h1 className="editorial-display auth-headline">
            A clearer path for <em>every</em> student move.
          </h1>

          <p className="auth-lead">
            Unify need-based scholarships, verified hackathons, campus company vacancies, and
            100% free IIT/MIT/Harvard courses in one calm, personalized workspace.
          </p>

          <div className="auth-floating-preview" aria-hidden="true">
            <div className="floating-glass-card floating-card-a">
              <span className="floating-icon floating-icon-sky">
                <IconScholarship size={15} />
              </span>
              <div>
                <strong>Scholarships &amp; Docs</strong>
                <small>All 28 States + 8 UTs supported</small>
              </div>
            </div>
            <div className="floating-glass-card floating-card-b">
              <span className="floating-icon floating-icon-cyan">
                <IconBookOpen size={15} />
              </span>
              <div>
                <strong>NPTEL, CS50 &amp; MIT OCW</strong>
                <small>100% free courses ranked live</small>
              </div>
            </div>
            <div className="floating-glass-card floating-card-c">
              <span className="floating-icon floating-icon-indigo">
                <IconBriefcase size={15} />
              </span>
              <div>
                <strong>Direct Company Portal</strong>
                <small>Verified internships &amp; hackathons</small>
              </div>
            </div>
          </div>
        </div>

        <section className="surface-card auth-card auth-card-multi" aria-labelledby="auth-heading">
          {/* Role Switcher */}
          <div className="role-switcher" role="tablist" aria-label="Account role">
            <button
              type="button"
              role="tab"
              aria-selected={role === 'student'}
              className={`role-pill ${role === 'student' ? 'is-active' : ''}`}
              onClick={() => switchRole('student')}
            >
              Student
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={role === 'company'}
              className={`role-pill ${role === 'company' ? 'is-active' : ''}`}
              onClick={() => switchRole('company')}
            >
              Company / Org
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={role === 'developer'}
              className={`role-pill ${role === 'developer' ? 'is-active' : ''}`}
              onClick={() => switchRole('developer')}
            >
              Developer
            </button>
          </div>

          {role !== 'developer' && mode !== 'confirm' && (
            <div className="auth-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                className={mode === 'signin' ? 'auth-tab auth-tab-active' : 'auth-tab'}
                onClick={() => {
                  setMode('signin');
                  setError('');
                }}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                className={mode === 'signup' ? 'auth-tab auth-tab-active' : 'auth-tab'}
                onClick={() => {
                  setMode('signup');
                  setError('');
                }}
              >
                Create {role === 'company' ? 'Company' : 'Student'} Account
              </button>
            </div>
          )}

          <h2 id="auth-heading" className="auth-card-title editorial-serif-sub">
            {role === 'developer'
              ? 'Developer API Console Access'
              : mode === 'confirm'
                ? 'Verify Your Email (OTP)'
                : mode === 'signup'
                  ? role === 'company'
                    ? 'Register Hiring Organization'
                    : 'Create Your Student Profile'
                  : role === 'company'
                    ? 'Company Portal Sign In'
                    : 'Welcome back'}
          </h2>

          {error && (
            <div className="alert-banner alert-error" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <div className="alert-banner alert-info" role="status">
              <IconCheck size={14} /> {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="auth-form">
            {role === 'developer' ? (
              <>
                <div className="field-group">
                  <label htmlFor="dev-email">Developer Identifier</label>
                  <input
                    id="dev-email"
                    type="email"
                    value={devEmail}
                    onChange={(e) => setDevEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="dev-passcode">Developer Passcode</label>
                  <input
                    id="dev-passcode"
                    type="password"
                    value={devPasscode}
                    onChange={(e) => setDevPasscode(e.target.value)}
                    placeholder="Enter developer passcode"
                    required
                  />
                  <small className="muted">
                    Local default: <code>collect-dev-2026</code> (override via <code>VITE_DEV_PASSCODE</code>).
                  </small>
                </div>
              </>
            ) : mode === 'confirm' ? (
              <div className="field-group">
                <label htmlFor="auth-code">6-Digit Verification Code</label>
                <input
                  id="auth-code"
                  type="text"
                  placeholder={demoOtpHint ? `Enter ${demoOtpHint} or 123456` : '6-digit code from email'}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="text-btn small"
                  onClick={() => setMode('signin')}
                >
                  &larr; Back to Sign In
                </button>
              </div>
            ) : (
              <>
                {mode === 'signup' && role === 'student' && (
                  <div className="signup-fields-grid">
                    <div className="field-group">
                      <label htmlFor="st-fullname">Full Name *</label>
                      <input
                        id="st-fullname"
                        type="text"
                        placeholder="e.g. Aarav Sharma"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="st-mobile">Mobile Number (+91)</label>
                      <input
                        id="st-mobile"
                        type="tel"
                        placeholder="+91 98765 43210"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                      />
                    </div>

                    <div className="field-group signup-span-2">
                      <CollegeLocationPicker
                        state={stateName}
                        district={district}
                        collegeName={collegeName}
                        aisheCode={aisheCode}
                        onChangeState={setStateName}
                        onChangeDistrict={setDistrict}
                        onChangeCollege={setCollegeName}
                        onChangeAisheCode={setAisheCode}
                        onChangeCollegeSelection={(sel) => {
                          setStateName(sel.state || '');
                          setDistrict(sel.district || '');
                          setCollegeName(sel.collegeName || '');
                          setAisheCode(sel.aisheCode || '');
                        }}
                        compact
                        idPrefix="signup-st"
                      />
                    </div>

                    <div className="field-group">
                      <label htmlFor="st-degree">Degree</label>
                      <select
                        id="st-degree"
                        value={degree}
                        onChange={(e) => setDegree(e.target.value)}
                      >
                        {DEGREE_OPTIONS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field-group">
                      <label htmlFor="st-branch">Branch / Stream</label>
                      <input
                        id="st-branch"
                        type="text"
                        placeholder="e.g. Computer Science / Design"
                        value={branch}
                        onChange={(e) => setBranch(e.target.value)}
                      />
                    </div>

                    <div className="field-group">
                      <label htmlFor="st-year">Current Year / Semester</label>
                      <select
                        id="st-year"
                        value={yearSemester}
                        onChange={(e) => setYearSemester(e.target.value)}
                      >
                        {YEAR_OPTIONS.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field-group">
                      <label htmlFor="st-cgpa">CGPA / Percentage</label>
                      <input
                        id="st-cgpa"
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        placeholder="e.g. 8.5 or 84"
                        value={cgpa}
                        onChange={(e) => setCgpa(e.target.value)}
                      />
                    </div>

                    <div className="field-group signup-span-2">
                      <label htmlFor="st-income">Annual Family Income Bracket</label>
                      <select
                        id="st-income"
                        value={incomeBracket}
                        onChange={(e) => setIncomeBracket(e.target.value)}
                      >
                        {INCOME_BRACKETS.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field-group signup-span-2">
                      <label>Core Skills</label>
                      <div className="chip-selector">
                        {QUICK_SKILLS.map((sk) => (
                          <button
                            key={sk}
                            type="button"
                            className={
                              skills.includes(sk) ? 'select-chip select-chip-active' : 'select-chip'
                            }
                            onClick={() => toggleSkill(sk)}
                          >
                            {sk}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {mode === 'signup' && role === 'company' && (
                  <div className="signup-fields-grid">
                    <div className="field-group signup-span-2">
                      <label htmlFor="cmp-name">Company / Organization Name *</label>
                      <input
                        id="cmp-name"
                        type="text"
                        placeholder="e.g. NovaCloud Engineering Pvt Ltd"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="cmp-recruiter">Recruiter Name *</label>
                      <input
                        id="cmp-recruiter"
                        type="text"
                        placeholder="e.g. Riya Sen"
                        value={recruiterName}
                        onChange={(e) => setRecruiterName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="cmp-role">Recruiter Role</label>
                      <input
                        id="cmp-role"
                        type="text"
                        placeholder="e.g. University Talent Lead"
                        value={recruiterRole}
                        onChange={(e) => setRecruiterRole(e.target.value)}
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="cmp-industry">Industry</label>
                      <input
                        id="cmp-industry"
                        type="text"
                        placeholder="e.g. Cloud, FinTech, Core"
                        value={industry}
                        onChange={(e) => setIndustry(e.target.value)}
                      />
                    </div>
                    <div className="field-group">
                      <label htmlFor="cmp-website">Website / LinkedIn URL</label>
                      <input
                        id="cmp-website"
                        type="url"
                        placeholder="https://company.com"
                        value={website}
                        onChange={(e) => setWebsite(e.target.value)}
                      />
                    </div>
                  </div>
                )}

                <div className="field-group">
                  <label htmlFor="auth-email">
                    {role === 'company' ? 'Official Work Email *' : 'Email Address *'}
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    placeholder={role === 'company' ? 'careers@company.com' : 'student@college.edu'}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="auth-password">Password *</label>
                  <input
                    id="auth-password"
                    type="password"
                    placeholder="Minimum 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                  />
                </div>
              </>
            )}

            <button type="submit" className="btn btn-primary btn-pill btn-full" disabled={busy}>
              {busy
                ? 'Please wait...'
                : role === 'developer'
                  ? 'Unlock Developer Console →'
                  : mode === 'signup'
                    ? 'Create Account & Send OTP →'
                    : mode === 'confirm'
                      ? 'Verify Code & Enter →'
                      : role === 'company'
                        ? 'Sign In to Company Portal →'
                        : 'Sign In →'}
            </button>
          </form>

          {!cognitoEnabled && role !== 'developer' && (
            <div className="demo-divider">
              <span>or explore locally on localhost right away</span>
              <div className="demo-btn-row">
                {role === 'company' ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-pill btn-full"
                    onClick={() => onAuthenticated(signInAsDemoCompany())}
                  >
                    Continue with Demo Company Account
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary btn-pill btn-full"
                    onClick={() => onAuthenticated(signInAsDemoStudent())}
                  >
                    Continue with Demo Student Account
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
