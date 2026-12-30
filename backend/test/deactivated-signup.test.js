import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty, createBooking, lastCode, PASSWORD } from './helpers/harness.js';
import User from '../models/User.js';

let server;
before(async () => { server = await startTestServer(); });
after(() => server.close());

async function signUp(email) {
  const client = new Client(server.url);
  await client.post('/api/auth/send-otp', { email, purpose: 'signup' });
  const { body } = await client.post('/api/auth/verify-otp', { email, purpose: 'signup', otp: lastCode() });
  return client.post('/api/auth/register', {
    name: 'Second Try', email, password: PASSWORD, phone: '+15550100', role: 'tenant', verificationToken: body.verificationToken
  });
}

test('a deactivated account cannot be replaced by signing up again', async () => {
  const owner = await createUser({ role: 'owner' });
  const banned = await createUser({ email: 'banned@example.com', isActive: false });
  await createBooking(banned, await createProperty(owner));

  const res = await signUp('banned@example.com');
  assert.equal(res.status, 400);
  const kept = await User.findById(banned._id);
  assert.ok(kept, 'the original account is still there');
  assert.equal(kept.isActive, false);
});

test('a new email address can still sign up', async () => {
  const res = await signUp('fresh@example.com');
  assert.equal(res.status, 201);
  assert.equal(res.body.data.user.email, 'fresh@example.com');
});
