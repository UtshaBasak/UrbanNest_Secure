const KEY = 'signInReturn';

const ERRORS = {
  off: 'Signing in with Google is not available right now.',
  expired: 'This took too long. Please try again.',
  cancelled: 'You did not finish signing in with Google.',
  unverified: 'Google has not confirmed this email address.',
  inactive: 'This account has been switched off.',
  other: 'This email address belongs to an account with another Google sign-in. Please use your password.',
  failed: 'Signing in with Google did not work. Please try again.'
};

/** What the server put after the # when it sent the browser back to the sign-in page. */
export function readGoogleOutcome(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const outcome = params.get('google');
  if (!outcome) return null;
  if (outcome === 'done') return { done: true };
  if (outcome === 'code') return { tempToken: params.get('token') };
  return { error: ERRORS[outcome] || ERRORS.failed };
}

/** The path if it is a page of this site, otherwise the dashboard. */
export const insidePath = (path) =>
  (typeof path === 'string' && /^\/(?![/\\])/.test(path) && !path.startsWith('/login') ? path : '/dashboard');

// The browser leaves for Google, so the page to go back to has to be kept
export function rememberReturn(path) {
  try { sessionStorage.setItem(KEY, path || ''); } catch { /* storage may be blocked */ }
}

export function takeReturn() {
  try {
    const path = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return insidePath(path);
  } catch {
    return insidePath(null);
  }
}
