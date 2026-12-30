import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, PASSWORD } from './helpers/harness.js';
import RefreshToken from '../models/RefreshToken.js';

let server;
let user;
before(async () => {
  server = await startTestServer();
  user = await createUser({ email: 'session@example.com' });
});
after(() => server.close());

const signIn = async () => {
  const client = new Client(server.url);
  assert.equal((await client.post('/api/auth/login', { email: 'session@example.com', password: PASSWORD })).status, 200);
  return client;
};

test('a crafted cookie cannot end the session of someone else', async () => {
  await signIn();
  const stranger = new Client(server.url);
  // cookie-parser turns "j:{...}" into an object, i.e. a query operator
  stranger.cookies.set('refreshToken', 'j:{"$ne":null}');
  stranger.cookies.set('accessToken', 'j:{"$ne":null}');
  assert.equal((await stranger.post('/api/auth/logout')).status, 200);
  assert.equal((await stranger.get('/api/auth/me')).status, 401);
  assert.equal(await RefreshToken.countDocuments({ userId: user._id }), 1);
});

test('signing out still ends your own session', async () => {
  await RefreshToken.deleteMany({});
  const client = await signIn();
  const accessToken = client.cookies.get('accessToken');
  await client.post('/api/auth/logout');
  assert.equal(await RefreshToken.countDocuments({ userId: user._id }), 0);
  client.cookies.set('accessToken', accessToken);
  assert.equal((await client.get('/api/auth/me')).status, 401, 'the old access token is revoked');
});
