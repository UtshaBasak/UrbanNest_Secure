import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, mails, mailer, createUser, PASSWORD } from './helpers/harness.js';
import Otp from '../models/Otp.js';

let server;
before(async () => { server = await startTestServer(); });
after(() => server.close());

// Send once while the mail server is down, then again straight away
async function failThenRetry(request) {
  mailer.fail = true;
  const failed = await request();
  mailer.fail = false;
  assert.equal(await Otp.countDocuments(), 0, 'no unusable code is kept');
  const sent = mails.length;
  const retry = await request();
  assert.equal(mails.length, sent + 1, 'the retry sends a code at once');
  await Otp.deleteMany({});
  return { failed, retry };
}

test('sign-up', async () => {
  const client = new Client(server.url);
  const { failed, retry } = await failThenRetry(() => client.post('/api/auth/send-otp', { email: 'new@example.com', purpose: 'signup' }));
  assert.deepEqual([failed.status, retry.status], [500, 200]);
});

test('forgotten password', async () => {
  await createUser({ email: 'forgot@example.com' });
  const client = new Client(server.url);
  const { retry } = await failThenRetry(() => client.post('/api/auth/forgot-password', { email: 'forgot@example.com' }));
  assert.equal(retry.status, 200);
});

test('email change', async () => {
  const client = new Client(server.url, await createUser());
  const { retry } = await failThenRetry(() => client.post('/api/users/change-email', { password: PASSWORD, newEmail: 'changed@example.com' }));
  assert.equal(retry.status, 200);
});

test('two-factor login', async () => {
  await createUser({ email: 'twofactor@example.com', twoFactorEnabled: true });
  const client = new Client(server.url);
  const { retry } = await failThenRetry(() => client.post('/api/auth/login', { email: 'twofactor@example.com', password: PASSWORD }));
  assert.equal(retry.body.requires2FA, true);
});

test('the one-minute wait still applies after a code was sent', async () => {
  const client = new Client(server.url);
  await client.post('/api/auth/send-otp', { email: 'wait@example.com', purpose: 'signup' });
  assert.equal((await client.post('/api/auth/send-otp', { email: 'wait@example.com', purpose: 'signup' })).status, 429);
});
