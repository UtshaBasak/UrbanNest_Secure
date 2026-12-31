import './helpers/env.js';
import { outside } from './helpers/env.js';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mailer } from '../config/mailer.js';
import { sendOtpEmail } from '../config/emailService.js';
import { siteUrl } from '../config/site.js';
import { randomString } from '../crypto/random.js';

const madeUp = () => randomString(20, 'abcdefghijklmnopqrstuvwxyz');
const requests = [];

beforeEach(() => {
  requests.length = 0;
  mailer.forgetToken();
  process.env.EMAIL_USER = 'sender@example.com';
  for (const name of ['CLIENT_ID', 'CLIENT_SECRET', 'REFRESH_TOKEN']) process.env[`GMAIL_${name}`] = madeUp();
  outside.set('oauth2.googleapis.com', (url, { body }) => {
    requests.push({ host: url.hostname, body: Object.fromEntries(body) });
    return Response.json({ access_token: 'short-lived', expires_in: 3600 });
  });
  outside.set('gmail.googleapis.com', (url, { headers, body }) => {
    requests.push({ host: url.hostname, authorization: headers.Authorization, raw: JSON.parse(body).raw });
    return Response.json({ id: '1' });
  });
});

test('with the Gmail settings a code is sent over HTTPS to one address', async () => {
  await sendOtpEmail("o'neil+flat@example.com", '123456', 'signup');
  assert.deepEqual(requests.map((r) => r.host), ['oauth2.googleapis.com', 'gmail.googleapis.com']);
  assert.equal(requests[0].body.grant_type, 'refresh_token');
  assert.equal(requests[1].authorization, 'Bearer short-lived');
  const message = Buffer.from(requests[1].raw, 'base64url').toString();
  assert.match(message, /^To: o'neil\+flat@example\.com$/m);
  assert.match(message, /123456/);
});

test('the access token is used again until it runs out', async () => {
  await sendOtpEmail('a@example.com', '111111', 'signup');
  await sendOtpEmail('b@example.com', '222222', 'signup');
  assert.equal(requests.filter((r) => r.host === 'oauth2.googleapis.com').length, 1);
});

test('a refused message is an error, and a refused token is asked for again', async () => {
  outside.set('gmail.googleapis.com', () => new Response('{}', { status: 401 }));
  await assert.rejects(sendOtpEmail('a@example.com', '111111', 'signup'), /Failed to send/);
  outside.set('gmail.googleapis.com', () => Response.json({ id: '1' }));
  await sendOtpEmail('a@example.com', '111111', 'signup');
  assert.equal(requests.filter((r) => r.host === 'oauth2.googleapis.com').length, 2);
});

test('the address of a recipient is never logged', async (t) => {
  const lines = [];
  t.mock.method(console, 'log', (...parts) => lines.push(parts.join(' ')));
  await sendOtpEmail('private@example.com', '123456', 'signup');
  assert.ok(!lines.join('\n').includes('private@example.com'));
});

test('mail is off without settings, and an app password is enough', () => {
  assert.equal(mailer.isOn(), true);
  for (const name of ['CLIENT_ID', 'CLIENT_SECRET', 'REFRESH_TOKEN']) delete process.env[`GMAIL_${name}`];
  assert.equal(mailer.isOn(), false);
  process.env.EMAIL_PASS = madeUp();
  assert.equal(mailer.isOn(), true);
  delete process.env.EMAIL_PASS;
});

test('links use the public address, or the dev server', () => {
  assert.equal(siteUrl(), 'http://localhost:5173');
  process.env.RENDER_EXTERNAL_HOSTNAME = 'nest.onrender.com';
  assert.equal(siteUrl(), 'https://nest.onrender.com');
  process.env.CLIENT_URL = 'https://rent.example.com/';
  assert.equal(siteUrl(), 'https://rent.example.com');
  delete process.env.CLIENT_URL;
  delete process.env.RENDER_EXTERNAL_HOSTNAME;
});
