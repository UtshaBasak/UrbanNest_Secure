import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, PASSWORD, DAY } from './helpers/harness.js';
import User from '../models/User.js';

let server;
before(async () => { server = await startTestServer(); });
after(() => server.close());

const listing = { title: 'Quiet flat', description: 'A quiet flat near the park', location: 'Springfield', price: 1000, type: 'Apartment' };

test('an expired password blocks changes until it is replaced', async () => {
  const owner = await createUser({ role: 'owner', email: 'late@example.com' });
  await User.updateOne({ _id: owner._id }, { passwordChangedAt: new Date(Date.now() - 200 * DAY) });
  const client = new Client(server.url);
  const login = await client.post('/api/auth/login', { email: 'late@example.com', password: PASSWORD });
  assert.equal(login.body.passwordExpired, true);

  const blocked = await client.post('/api/properties', listing);
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.passwordExpired, true);
  assert.equal((await client.get('/api/auth/me')).status, 200, 'reading still works');

  const changed = await client.post('/api/users/change-password', { currentPassword: PASSWORD, newPassword: `${PASSWORD}2` });
  assert.equal(changed.status, 200);
  assert.equal((await client.post('/api/properties', listing)).status, 201);
});

test('an expired user can still sign out', async () => {
  const user = await createUser();
  await User.updateOne({ _id: user._id }, { passwordChangedAt: new Date(Date.now() - 200 * DAY) });
  assert.equal((await new Client(server.url, user).post('/api/auth/logout')).status, 200);
});

test('a recent password is not affected', async () => {
  const owner = await createUser({ role: 'owner' });
  await User.updateOne({ _id: owner._id }, { passwordChangedAt: new Date(Date.now() - 89 * DAY) });
  assert.equal((await new Client(server.url, owner).post('/api/properties', listing)).status, 201);
});
