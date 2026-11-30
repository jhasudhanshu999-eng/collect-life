import {
  clearSession,
  createDefaultUserRecord,
  createLocalOtpChallenge,
  findLocalUserByEmail,
  getLocalUserRecord,
  getSession,
  saveLocalUserRecord,
  saveSession,
  verifyLocalOtpChallenge,
} from '../utils/storage.js';

const COGNITO_REGION = (import.meta?.env?.VITE_COGNITO_REGION || 'ap-south-1').trim();
const COGNITO_CLIENT_ID = (import.meta?.env?.VITE_COGNITO_CLIENT_ID || '').trim();
const DEV_PASSCODE = (import.meta?.env?.VITE_DEV_PASSCODE || 'collect-dev-2026').trim();

export function isCognitoConfigured() {
  return Boolean(COGNITO_CLIENT_ID);
}

function getCognitoEndpoint() {
  return `https://cognito-idp.${COGNITO_REGION}.amazonaws.com/`;
}

async function callCognito(action, payload) {
  const response = await fetch(getCognitoEndpoint(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': `AWSCognitoIdentityProviderService.${action}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || data.__type || 'Cognito request failed');
  }
  return data;
}

function decodeJwtPayload(token) {
  try {
    const part = token.split('.')[1];
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64));
  } catch {
    return {};
  }
}

function normalizeIndiaPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  if (String(raw || '').trim().startsWith('+')) return `+${digits}`;
  return digits.length >= 10 ? `+${digits}` : '';
}

export async function signUpWithAuth({
  role = 'student',
  fullName,
  email,
  handle,
  password,
  mobile = '',
  state = '',
  district = '',
  city = '',
  collegeName = '',
  college = '',
  aisheCode = '',
  degree = '',
  branch = '',
  yearSemester = '',
  cgpa = '',
  incomeBracket = '2.5l-5l',
  income = 380000,
  skills = [],
  companyProfile = {},
  onboardingComplete = false,
  requireOtp = true,
}) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !password || password.length < 6) {
    throw new Error('Please enter a valid email and a password of at least 6 characters.');
  }

  const normalizedRole = role === 'company' ? 'company' : 'student';
  const e164Phone = normalizeIndiaPhone(mobile);
  const degreeBranch = [degree, branch].filter(Boolean).join(' · ') || branch || degree || '';
  const resolvedDistrict = String(district || city || '').trim();
  const resolvedCollege = String(collegeName || college || '').trim();
  const initialProfile = {
    fullName: String(fullName || '').trim(),
    mobile: e164Phone || String(mobile || '').trim(),
    state: String(state || '').trim(),
    district: resolvedDistrict,
    city: resolvedDistrict,
    college: resolvedCollege,
    collegeName: resolvedCollege,
    aisheCode: String(aisheCode || '').trim(),
    degree: String(degree || '').trim(),
    branch: String(branch || '').trim(),
    degreeBranch,
    yearSemester: String(yearSemester || '').trim(),
    cgpa: cgpa ?? '',
    marksPercent: cgpa && Number(cgpa) <= 10 ? Math.round(Number(cgpa) * 9.5) : cgpa || '',
    incomeBracket,
    income,
    skills: Array.isArray(skills) ? skills : [],
  };

  if (isCognitoConfigured()) {
    const attributes = [
      { Name: 'email', Value: cleanEmail },
      ...(fullName ? [{ Name: 'name', Value: fullName.trim() }] : []),
      ...(e164Phone ? [{ Name: 'phone_number', Value: e164Phone }] : []),
    ];

    const result = await callCognito('SignUp', {
      ClientId: COGNITO_CLIENT_ID,
      Username: cleanEmail,
      Password: password,
      UserAttributes: attributes,
    });

    const userId = result.UserSub || `cognito-${cleanEmail}`;
    const existing = getLocalUserRecord(userId);
    if (!existing) {
      const created = createDefaultUserRecord({
        userId,
        email: cleanEmail,
        fullName,
        handle,
        role: normalizedRole,
        emailVerified: Boolean(result.UserConfirmed),
        profile: initialProfile,
        companyProfile,
      });
      created.onboardingComplete = normalizedRole === 'company' ? true : Boolean(onboardingComplete);
      saveLocalUserRecord(created);
    }

    return {
      needsConfirmation: !result.UserConfirmed,
      email: cleanEmail,
      userId,
      role: normalizedRole,
    };
  }

  // Local Dev / Demo Mode fallback
  const existing = findLocalUserByEmail(cleanEmail);
  if (existing) {
    throw new Error('An account with this email already exists locally. Please sign in.');
  }

  const userId = `local-${normalizedRole}-${cleanEmail.replace(/[^a-z0-9]/g, '-')}`;
  const newUser = createDefaultUserRecord({
    userId,
    email: cleanEmail,
    fullName,
    handle,
    role: normalizedRole,
    emailVerified: !requireOtp,
    profile: initialProfile,
    companyProfile,
  });
  newUser.onboardingComplete = normalizedRole === 'company' ? true : Boolean(onboardingComplete);
  newUser._localPasswordHash = btoa(password);
  saveLocalUserRecord(newUser);

  if (requireOtp) {
    const demoOtp = createLocalOtpChallenge(cleanEmail);
    return {
      needsConfirmation: true,
      email: cleanEmail,
      userId,
      role: normalizedRole,
      demoOtp,
    };
  }

  const session = {
    userId,
    email: cleanEmail,
    role: normalizedRole,
    mode: 'local',
    accessToken: `local-token-${userId}`,
    signedInAt: new Date().toISOString(),
  };
  saveSession(session);

  return {
    needsConfirmation: false,
    session,
    user: newUser,
  };
}

export async function confirmSignUpCode({ email, code }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanCode = String(code || '').trim();
  if (!cleanCode) {
    throw new Error('Please enter the 6-digit verification code.');
  }

  if (isCognitoConfigured()) {
    await callCognito('ConfirmSignUp', {
      ClientId: COGNITO_CLIENT_ID,
      Username: cleanEmail,
      ConfirmationCode: cleanCode,
    });
    const localUser = findLocalUserByEmail(cleanEmail);
    if (localUser) {
      saveLocalUserRecord({ ...localUser, emailVerified: true });
    }
    return { confirmed: true };
  }

  const ok = verifyLocalOtpChallenge(cleanEmail, cleanCode);
  if (!ok) {
    throw new Error('Invalid verification code. Enter the demo code shown above (or 123456).');
  }

  const localUser = findLocalUserByEmail(cleanEmail);
  if (localUser) {
    const verifiedUser = saveLocalUserRecord({ ...localUser, emailVerified: true });
    const session = {
      userId: verifiedUser.userId,
      email: verifiedUser.email,
      role: verifiedUser.role || 'student',
      mode: 'local',
      accessToken: `local-token-${verifiedUser.userId}`,
      signedInAt: new Date().toISOString(),
    };
    saveSession(session);
    return { confirmed: true, session, user: verifiedUser };
  }

  return { confirmed: true };
}

export async function signInWithAuth({ email, password, expectedRole = '' }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new Error('Please enter both email and password.');
  }

  if (isCognitoConfigured()) {
    const authRes = await callCognito('InitiateAuth', {
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: COGNITO_CLIENT_ID,
      AuthParameters: {
        USERNAME: cleanEmail,
        PASSWORD: password,
      },
    });
    const tokens = authRes.AuthenticationResult || {};
    const claims = decodeJwtPayload(tokens.IdToken || tokens.AccessToken || '');
    const userId = claims.sub || `cognito-${cleanEmail}`;

    let localUser = getLocalUserRecord(userId);
    const activeRole = localUser?.role || (expectedRole === 'company' ? 'company' : 'student');
    if (!localUser) {
      localUser = saveLocalUserRecord(
        createDefaultUserRecord({
          userId,
          email: claims.email || cleanEmail,
          fullName: claims.name || '',
          role: activeRole,
          emailVerified: true,
        })
      );
    }

    const session = {
      userId,
      email: claims.email || cleanEmail,
      role: localUser.role || activeRole,
      mode: 'cognito',
      accessToken: tokens.AccessToken || '',
      idToken: tokens.IdToken || '',
      refreshToken: tokens.RefreshToken || '',
      signedInAt: new Date().toISOString(),
    };
    saveSession(session);

    return { session, user: localUser };
  }

  // Local Dev / Demo Mode fallback
  const existing = findLocalUserByEmail(cleanEmail);
  if (!existing) {
    throw new Error('No local account found for this email. Switch to Create Account or use Quick Demo Sign In.');
  }
  if (expectedRole && existing.role && existing.role !== expectedRole) {
    const label = existing.role === 'company' ? 'Company' : 'Student';
    throw new Error(`This email is registered as a ${label} account. Switch to the ${label} tab to sign in.`);
  }
  if (existing._localPasswordHash && existing._localPasswordHash !== btoa(password)) {
    throw new Error('Incorrect password for this local account.');
  }

  const session = {
    userId: existing.userId,
    email: existing.email,
    role: existing.role || 'student',
    mode: 'local',
    accessToken: `local-token-${existing.userId}`,
    signedInAt: new Date().toISOString(),
  };
  saveSession(session);
  return { session, user: existing };
}

export function signInDeveloper({ email = 'developer@collectlife.internal', passcode }) {
  const entered = String(passcode || '').trim();
  if (!entered || entered !== DEV_PASSCODE) {
    throw new Error('Invalid developer passcode.');
  }

  const devId = 'local-developer-console';
  let user = getLocalUserRecord(devId);
  if (!user) {
    user = createDefaultUserRecord({
      userId: devId,
      email: String(email || 'developer@collectlife.internal').trim().toLowerCase(),
      fullName: 'Collect-Life Developer',
      handle: 'dev_console',
      role: 'developer',
      emailVerified: true,
    });
    user.onboardingComplete = true;
    saveLocalUserRecord(user);
  }
  const session = {
    userId: user.userId,
    email: user.email,
    role: 'developer',
    mode: 'developer',
    accessToken: `dev-token-${user.userId}`,
    signedInAt: new Date().toISOString(),
  };
  saveSession(session);
  return { session, user };
}

export function signInAsDemoCompany() {
  const companyId = 'local-demo-company';
  let user = getLocalUserRecord(companyId);
  if (!user) {
    user = createDefaultUserRecord({
      userId: companyId,
      email: 'campus@nova-cloud.example',
      fullName: 'Riya Sen',
      handle: 'nova_cloud_hr',
      role: 'company',
      emailVerified: true,
      companyProfile: {
        companyName: 'NovaCloud Engineering',
        workEmail: 'campus@nova-cloud.example',
        website: 'https://novacloud.example',
        industry: 'Cloud Infrastructure & AI',
        recruiterName: 'Riya Sen',
        recruiterRole: 'University Talent Lead',
      },
    });
    user.onboardingComplete = true;
    saveLocalUserRecord(user);
  }
  const session = {
    userId: user.userId,
    email: user.email,
    role: 'company',
    mode: 'local-demo',
    accessToken: `local-token-${user.userId}`,
    signedInAt: new Date().toISOString(),
  };
  saveSession(session);
  return { session, user };
}

export function signInAsDemoStudent() {
  const demoId = 'local-demo-student';
  let user = getLocalUserRecord(demoId);
  if (!user) {
    user = createDefaultUserRecord({
      userId: demoId,
      email: 'aarav.demo@collectlife.edu',
      fullName: 'Aarav Sharma',
      handle: 'aarav_dev',
    });
    saveLocalUserRecord(user);
  }
  const session = {
    userId: user.userId,
    email: user.email,
    mode: 'local-demo',
    accessToken: `local-token-${user.userId}`,
    signedInAt: new Date().toISOString(),
  };
  saveSession(session);
  return { session, user };
}

export function restoreActiveSession() {
  const session = getSession();
  if (!session?.userId) return null;
  const user = getLocalUserRecord(session.userId);
  if (!user) {
    clearSession();
    return null;
  }
  return { session, user };
}

export function signOutSession() {
  clearSession();
}
