import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, PASSWORD, DAY } from './helpers/harness.js';
import RefreshToken from '../models/RefreshToken.js';

let server;
before(async () => { server = await startTestServer(); });
after(() => server.close());

const cleared = (res) => res.setCookies.filter((line) => /^(accessToken|refreshToken|token)=;/.test(line));
const signIn = async (email) => {
  await createUser({ email });
  const client = new Client(server.url);
  await client.post('/api/auth/login', { email, password: PASSWORD });
  return client;
};

test('losing a refresh race does not sign the browser out', async () => {
  const tab = await signIn('tabs@example.com');
  const otherTab = new Client(server.url);
  otherTab.cookies = new Map(tab.cookies);

  const results = await Promise.all([tab.post('/api/auth/refresh'), otherTab.post('/api/auth/refresh')]);
  const loser = results.find((res) => res.status !== 200);
  assert.equal(results.filter((res) => res.status === 200).length, 1, 'a refresh token still works only once');
  assert.equal(loser.status, 401);
  assert.deepEqual(cleared(loser), []);
});

test('an expired refresh token does clear the cookies', async () => {
  const client = await signIn('old@example.com');
  await RefreshToken.updateMany({}, { expiresAt: new Date(Date.now() - DAY) });
  const res = await client.post('/api/auth/refresh');
  assert.equal(res.status, 401);
  assert.equal(cleared(res).length, 3);
});
