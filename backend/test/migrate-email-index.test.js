import './helpers/env.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { connectTestDatabase, dropTestDatabase, runScript, createUser } from './helpers/harness.js';
import User from '../models/User.js';

const SCRIPT = 'scripts/migrations/fixIndexesForEmailFingerprint.js';

before(connectTestDatabase);
after(dropTestDatabase);

const fingerprintIndex = async () => (await User.collection.indexes()).find((i) => i.key.emailFingerprint === 1);

beforeEach(async () => {
  await User.collection.deleteMany({});
  if (await fingerprintIndex()) await User.collection.dropIndex('emailFingerprint_1');
  await User.collection.createIndex({ emailFingerprint: 1 }); // an old, non-unique index
});

test('a plain index is replaced with a unique one', async () => {
  await createUser();
  const { code, output } = await runScript(SCRIPT);
  assert.equal(code, 0, output);
  assert.equal((await fingerprintIndex()).unique, true);
});

test('blank or repeated values stop the script before anything is changed', async () => {
  for (const emailFingerprint of ['', 'same']) {
    await User.collection.deleteMany({});
    await User.collection.insertMany([{ emailFingerprint }, { emailFingerprint }]);
    const { code, output } = await runScript(SCRIPT);
    assert.notEqual(code, 0, output);
    assert.ok(await fingerprintIndex(), 'the old index is still there');
  }
});
