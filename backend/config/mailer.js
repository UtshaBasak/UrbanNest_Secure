/**
 * Sends email from a Gmail account, one of two ways:
 * - Gmail's web API over HTTPS when the three GMAIL_ settings are present.
 *   Render's free plan blocks the mail ports, so a site there needs this way.
 * - Otherwise the mail ports with an app password (EMAIL_PASS).
 */
import nodemailer from 'nodemailer';
import MailComposer from 'nodemailer/lib/mail-composer';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const TIMEOUT_MS = 15 * 1000;

const usesGmailApi = () =>
  Boolean(process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET && process.env.GMAIL_REFRESH_TOKEN);

// An access token lasts an hour. It is used until a minute before that.
let access = { token: null, until: 0 };

async function getAccessToken() {
  if (access.token && access.until > Date.now() + 60 * 1000) return access.token;
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: new URLSearchParams({
      client_id: process.env.GMAIL_CLIENT_ID,
      client_secret: process.env.GMAIL_CLIENT_SECRET,
      refresh_token: process.env.GMAIL_REFRESH_TOKEN,
      grant_type: 'refresh_token'
    })
  });
  const body = await response.json().catch(() => ({}));
  // "invalid_grant" means that the refresh token was revoked or has run out
  if (!body.access_token) throw new Error(`Gmail gave no access token: ${response.status} ${body.error || ''}`);
  access = { token: body.access_token, until: Date.now() + (body.expires_in || 3600) * 1000 };
  return access.token;
}

async function sendWithGmailApi(mail) {
  const message = await new MailComposer(mail).compile().build();
  const response = await fetch(SEND_URL, {
    method: 'POST',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Authorization: `Bearer ${await getAccessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw: message.toString('base64url') })
  });
  if (!response.ok) {
    if (response.status === 401) mailer.forgetToken();
    throw new Error(`Gmail did not take the message: ${response.status}`);
  }
}

const sendWithAppPassword = (mail) => nodemailer.createTransport({
  service: 'gmail',
  requireTLS: true,
  auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
}).sendMail(mail);

export const mailer = {
  isOn: () => Boolean(process.env.EMAIL_USER && (usesGmailApi() || process.env.EMAIL_PASS)),
  /** `mail` has to, subject and html. */
  async send(mail) {
    const complete = { from: { name: 'UrbanNest', address: process.env.EMAIL_USER || '' }, ...mail };
    await (usesGmailApi() ? sendWithGmailApi(complete) : sendWithAppPassword(complete));
  },
  forgetToken() {
    access = { token: null, until: 0 };
  }
};
