import './helpers/env.js';
import { outside } from './helpers/env.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, mails, PASSWORD } from './helpers/harness.js';
import { createApp } from '../app.js';

const HOST = 'challenges.cloudflare.com';
let server;
let asked;
let answer;
before(async () => {
  server = await startTestServer();
  await createUser({ email: 'known@example.com' });
});
after(() => server.close());
beforeEach(() => {
  process.env.TURNSTILE_SITE_KEY = 'site';
  process.env.TURNSTILE_SECRET_KEY = 'made-up';
  asked = [];
  answer = () => Response.json({ success: asked.at(-1) === 'human', 'error-codes': ['invalid-input-response'] });
  outside.set(HOST, (url, { body }) => {
    asked.push(body.get('response'));
    return answer();
  });
});

const forms = (turnstileToken) => {
  const client = new Client(server.url);
  return {
    login: () => client.post('/api/auth/login', { email: 'known@example.com', password: PASSWORD, turnstileToken }),
    code: () => client.post('/api/auth/send-otp', { email: `${Math.random()}@example.com`, purpose: 'signup', turnstileToken }),
    forgotten: () => client.post('/api/auth/forgot-password', { email: 'known@example.com', turnstileToken })
  };
};

test('forms that anyone can send need the check', async () => {
  for (const token of [undefined, '', 'bot', 'x'.repeat(3000), { a: 1 }]) {
    for (const [name, send] of Object.entries(forms(token))) assert.equal((await send()).status, 400, `${name} ${token}`);
  }
  assert.equal(mails.length, 0);
  for (const [name, send] of Object.entries(forms('human'))) assert.equal((await send()).status, 200, name);
});

test('an outage or a wrong key at Cloudflare locks nobody out', async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const broken of [
    () => { throw new Error('offline'); },
    () => new Response('oops', { status: 500 }),
    () => Response.json({ success: false, 'error-codes': ['invalid-input-secret'] })
  ]) {
    answer = broken;
    assert.equal((await forms('anything').login()).status, 200);
  }
});

test('without both keys there is no check', async () => {
  delete process.env.TURNSTILE_SECRET_KEY;
  assert.equal((await forms().login()).status, 200);
  assert.equal(asked.length, 0);
  assert.equal((await new Client(server.url).get('/api/auth/options')).body.data.turnstile, null);
});

test('the browser may load the widget only where it is switched on', async () => {
  const policy = async () => {
    const app = createApp().listen(0, '127.0.0.1');
    await new Promise((resolve) => { app.once('listening', resolve); });
    const res = await fetch(`http://127.0.0.1:${app.address().port}/api/health`);
    app.closeAllConnections();
    app.close();
    const parts = res.headers.get('content-security-policy').split(';').map((part) => part.trim().split(' '));
    return Object.fromEntries(parts.map(([name, ...sources]) => [name, sources]));
  };
  const on = await policy();
  assert.deepEqual(on['script-src'], ["'self'", `https://${HOST}`]);
  assert.deepEqual(on['frame-src'], [`https://${HOST}`]);
  delete process.env.TURNSTILE_SITE_KEY;
  const off = await policy();
  assert.deepEqual([off['script-src'], off['frame-src']], [["'self'"], ["'none'"]]);
});
