import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, PASSWORD } from './helpers/harness.js';
import User from '../models/User.js';

let server;
before(async () => { server = await startTestServer(); });
after(() => server.close());

const login = (email, password) => new Client(server.url).post('/api/auth/login', { email, password });
const lockState = (user) => User.findById(user._id).select('+failedLoginAttempts +lockUntil');

test('parallel wrong passwords lock the account', async () => {
  const user = await createUser({ email: 'parallel@example.com' });
  await Promise.all(Array.from({ length: 20 }, () => login('parallel@example.com', 'wrong')));
  assert.equal((await lockState(user)).isLocked(), true);
  assert.equal((await login('parallel@example.com', PASSWORD)).status, 401);
});

test('four wrong passwords do not lock, and a correct one clears the count', async () => {
  const user = await createUser({ email: 'typo@example.com' });
  for (let i = 0; i < 4; i++) await login('typo@example.com', 'wrong');
  assert.equal((await login('typo@example.com', PASSWORD)).status, 200);
  const state = await lockState(user);
  assert.equal(state.failedLoginAttempts, 0);
  assert.ok(!state.isLocked());
});

test('the count starts again after the lock has expired', async () => {
  const user = await createUser({ email: 'expired@example.com' });
  await User.updateOne({ _id: user._id }, { failedLoginAttempts: 5, lockUntil: new Date(Date.now() - 1000) });
  assert.equal((await login('expired@example.com', 'wrong')).status, 401);
  assert.equal((await lockState(user)).failedLoginAttempts, 1);
  assert.equal((await login('expired@example.com', PASSWORD)).status, 200);
});

test('a locked account looks the same as an unknown one', async () => {
  await createUser({ email: 'known@example.com' });
  for (let i = 0; i < 5; i++) await login('known@example.com', 'wrong');

  const locked = await login('known@example.com', 'wrong');
  const lockedButRight = await login('known@example.com', PASSWORD);
  const unknown = await login('nobody@example.com', 'wrong');
  for (const res of [locked, lockedButRight]) {
    assert.equal(res.status, unknown.status);
    assert.deepEqual(res.body, unknown.body);
  }
});
