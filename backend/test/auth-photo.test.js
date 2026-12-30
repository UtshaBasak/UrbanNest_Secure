import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, PASSWORD } from './helpers/harness.js';
import { authenticateToken, optionalAuth } from '../middleware/auth.js';
import { generateSessionToken } from '../crypto/sessionToken.js';

const PHOTO = `data:image/png;base64,${'A'.repeat(1000)}`;

let server;
let user;
before(async () => {
  server = await startTestServer();
  user = await createUser({ email: 'photo@example.com', profileImage: PHOTO });
});
after(() => server.close());

test('the login check does not load the photo', async () => {
  for (const middleware of [authenticateToken, optionalAuth]) {
    const token = generateSessionToken({ userId: String(user._id) }, 'session', 60);
    const req = { cookies: { accessToken: token }, method: 'GET', baseUrl: '', path: '/' };
    await new Promise((resolve) => { middleware(req, {}, resolve); });
    assert.equal(req.user.getDecryptedData().name, user.getDecryptedData().name);
    assert.equal(req.user.profileImage, undefined, middleware.name);
  }
});

test('the photo is still returned wherever the page needs it', async () => {
  const client = new Client(server.url);
  const login = await client.post('/api/auth/login', { email: 'photo@example.com', password: PASSWORD });
  const me = await client.get('/api/auth/me');
  const refreshed = await client.post('/api/auth/refresh');
  const updated = await client.put('/api/auth/me', { name: 'New Name' });
  for (const res of [login, me, refreshed, updated]) {
    assert.equal(res.status, 200);
    assert.equal(res.body.data.user.profileImage, PHOTO);
  }
  assert.equal(me.body.data.user.email, 'photo@example.com');
});
