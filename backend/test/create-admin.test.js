import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { connectTestDatabase, dropTestDatabase, runScript, createUser, PASSWORD } from './helpers/harness.js';
import User from '../models/User.js';

const SCRIPT = 'scripts/createAdmin.js';

before(connectTestDatabase);
after(dropTestDatabase);

test('nothing is created without both settings', async () => {
  for (const env of [
    { ADMIN_EMAIL: '', ADMIN_PASSWORD: '' },
    { ADMIN_EMAIL: 'boss@example.com', ADMIN_PASSWORD: '' },
    { ADMIN_EMAIL: '', ADMIN_PASSWORD: PASSWORD },
    { ADMIN_EMAIL: 'boss@example.com', ADMIN_PASSWORD: 'short' }
  ]) {
    const { code, output } = await runScript(SCRIPT, env);
    assert.equal(code, 1, output);
    assert.match(output, /ADMIN_(EMAIL|PASSWORD)/);
  }
  assert.equal(await User.countDocuments(), 0);
});

test('a complete configuration creates one admin', async () => {
  const env = { ADMIN_EMAIL: 'Boss@Example.com', ADMIN_PASSWORD: PASSWORD };
  assert.equal((await runScript(SCRIPT, env)).code, 0);
  assert.equal((await runScript(SCRIPT, env)).code, 0);
  const users = await User.find().select('+password +passwordSalt');
  assert.equal(users.length, 1);
  assert.equal(users[0].role, 'admin');
  assert.equal(users[0].getDecryptedData().email, 'boss@example.com');
  assert.equal(await users[0].comparePassword(PASSWORD), true);
});

test('an existing account is promoted', async () => {
  const user = await createUser({ email: 'later@example.com' });
  assert.equal((await runScript(SCRIPT, { ADMIN_EMAIL: 'later@example.com', ADMIN_PASSWORD: PASSWORD })).code, 0);
  assert.equal((await User.findById(user._id)).role, 'admin');
});
