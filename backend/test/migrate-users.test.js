import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectTestDatabase, dropTestDatabase, rawDocument, runScript } from './helpers/harness.js';
import { fingerprint } from '../crypto/rsa.js';
import { getPublicKey } from '../crypto/keyManager.js';
import User from '../models/User.js';

const SCRIPT = 'scripts/migrations/migratePlaintext.js';

before(connectTestDatabase);
after(dropTestDatabase);

const oldUser = async (fields) => {
  const _id = new mongoose.Types.ObjectId();
  await User.collection.insertOne({ _id, password: 'x', role: 'tenant', isActive: true, ...fields });
  return _id;
};
const details = async (id) => {
  const { name, email, phone } = (await User.findById(id)).getDecryptedData();
  return { name, email, phone };
};

test('old users keep their details and can be found by email', async () => {
  const first = await oldUser({ name: 'Karim', email: 'Karim@Example.com', phone: '+15550001' });
  const second = await oldUser({ name: 'Salma', email: 'salma@example.com', phone: '+15550002' });

  const { code, output } = await runScript(SCRIPT);
  assert.equal(code, 0, output);
  assert.deepEqual(await details(first), { name: 'Karim', email: 'karim@example.com', phone: '+15550001' });
  assert.deepEqual(await details(second), { name: 'Salma', email: 'salma@example.com', phone: '+15550002' });

  const raw = await rawDocument(User, first);
  assert.deepEqual([raw.name, raw.email, raw.phone], [undefined, undefined, undefined]);
  assert.equal(raw.emailFingerprint, fingerprint('karim@example.com', getPublicKey('user-data')));
});

test('a user edited before the migration keeps both old and new values', async () => {
  const id = await oldUser({ name: 'Nadia', email: 'nadia@example.com', phone: '+15550003' });
  const user = await User.findById(id);
  user.phone = '+15559999';
  await user.save();
  // An old plain copy next to a newer encrypted value must not win
  await User.collection.updateOne({ _id: id }, { $set: { phone: '+15550003' } });

  assert.equal((await runScript(SCRIPT)).code, 0);
  assert.deepEqual(await details(id), { name: 'Nadia', email: 'nadia@example.com', phone: '+15559999' });
  assert.equal((await rawDocument(User, id)).phone, undefined);
});

test('a user that cannot be migrated is reported and keeps its data', async () => {
  const first = await oldUser({ name: 'Same Email', email: 'same@example.com' });
  const second = await oldUser({ name: 'Same Email Too', email: 'same@example.com' });

  const { code } = await runScript(SCRIPT);
  assert.equal(code, 1);
  const kept = await Promise.all([first, second].map(async (id) => (await rawDocument(User, id)).email));
  assert.deepEqual(kept.filter(Boolean), ['same@example.com']);
});
