import { siteUrl } from './site.js';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const PROFILE_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
const TIMEOUT_MS = 10 * 1000;

export const isGoogleOn = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

// Where Google sends people back to. It has to be listed at Google, character for character.
const redirectUri = () => `${siteUrl()}/api/auth/google/callback`;

/** The address of Google's own sign-in page. */
export function googleAuthUrl(state) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account'
  });
  return `${AUTH_URL}?${params}`;
}

async function ask(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Google answered with ${response.status}`);
  return response.json();
}

/**
 * Swap the one-time code for who this is. The profile is fetched from Google
 * itself over HTTPS, so there is no signed token to check here. Only this
 * server knows the client secret that the code is worthless without.
 */
export async function fetchGoogleProfile(code) {
  const { access_token: accessToken } = await ask(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri(),
      grant_type: 'authorization_code'
    })
  });
  const profile = await ask(PROFILE_URL, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!profile.sub || !profile.email) throw new Error('Google sent no address');
  return {
    googleId: String(profile.sub),
    email: String(profile.email).toLowerCase(),
    emailVerified: profile.email_verified === true || profile.email_verified === 'true',
    name: String(profile.name || '').slice(0, 100)
  };
}
