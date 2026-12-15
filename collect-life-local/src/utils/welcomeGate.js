/**
 * First-Visit Welcome Gate helpers.
 * Checks and persists both localStorage (`collect_life_welcomed`) and a Path=/ cookie
 * inside try/catch so clearing either storage or cookies cleanly re-triggers the gate.
 */

export const WELCOME_KEY = 'collect_life_welcomed';

export function hasWelcomeCookie(cookieString = typeof document !== 'undefined' ? document.cookie : '') {
  try {
    if (!cookieString) return false;
    return cookieString
      .split(';')
      .some((part) => part.trim().startsWith(`${WELCOME_KEY}=1`));
  } catch {
    return false;
  }
}

export function hasWelcomeStorage(storage = typeof window !== 'undefined' ? window.localStorage : null) {
  try {
    if (!storage) return false;
    return storage.getItem(WELCOME_KEY) === '1';
  } catch {
    return false;
  }
}

export function shouldShowWelcomeGate() {
  return !(hasWelcomeStorage() && hasWelcomeCookie());
}

export function markWelcomeAccepted() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(WELCOME_KEY, '1');
    }
  } catch {
    // Ignore storage restriction errors gracefully
  }

  try {
    if (typeof document !== 'undefined') {
      document.cookie = `${WELCOME_KEY}=1; Path=/; Max-Age=31536000; SameSite=Lax`;
    }
  } catch {
    // Ignore cookie errors gracefully
  }
}
