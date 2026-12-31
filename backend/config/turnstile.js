/**
 * Cloudflare Turnstile tells people from bots on the forms anyone can send. It
 * is on when both keys are set.
 */
export const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';
const CHECK_URL = `${TURNSTILE_ORIGIN}/turnstile/v0/siteverify`;
const TIMEOUT_MS = 8 * 1000;
const MAX_TOKEN_LENGTH = 2048; // Cloudflare's own limit
// Cloudflare's words for a fault in the settings or on its side
const NOT_THE_VISITOR = ['missing-input-secret', 'invalid-input-secret', 'internal-error'];

/** The public key the browser needs, or null when the check is off. */
export const turnstileSiteKey = () =>
  (process.env.TURNSTILE_SECRET_KEY && process.env.TURNSTILE_SITE_KEY) || null;

/**
 * Whether Cloudflare vouches for whoever sent this token. A wrong key or an
 * outage lets people in, because otherwise nobody could sign in. The rate
 * limits and the account lock still apply then.
 */
async function passesBotCheck(token) {
  if (!turnstileSiteKey()) return true;
  if (typeof token !== 'string' || !token || token.length > MAX_TOKEN_LENGTH) return false;
  try {
    const response = await fetch(CHECK_URL, {
      method: 'POST',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY, response: token })
    });
    const { success, 'error-codes': codes = [] } = await response.json();
    if (success === true) return true;
    if (!codes.some((code) => NOT_THE_VISITOR.includes(code))) return false;
    console.error('The bot check does not work, so everyone is let through:', codes.join(', '));
  } catch (error) {
    console.error('The bot check could not be reached, so everyone is let through:', error.message);
  }
  return true;
}

/** Middleware for the forms that anyone can send. */
export const botCheck = async (req, res, next) => {
  if (await passesBotCheck(req.body?.turnstileToken)) return next();
  res.status(400).json({ message: 'The security check did not finish. Please try again.' });
};
