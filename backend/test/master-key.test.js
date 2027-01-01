import './helpers/env.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectTestDatabase, dropTestDatabase, runScript } from './helpers/harness.js';
import { decryptField, encryptField } from '../crypto/fieldCrypto.js';
import { initializeAllKeys } from '../crypto/keyManager.js';
import { randomString } from '../crypto/random.js';

const MASTER = randomString(64, '0123456789abcdef');
const load = () => initializeAllKeys({ keyBits: 512 });
const storedKeys = () => mongoose.connection.collection('keystores').find().sort({ purpose: 1 }).toArray();
let sealed;

before(async () => {
  await connectTestDatabase();
  sealed = encryptField('Gulshan');
});
after(async () => {
  delete process.env.MASTER_KEY;
  await dropTestDatabase();
});
beforeEach(() => { delete process.env.MASTER_KEY; });

test('keys from before are protected once MASTER_KEY is set', async () => {
  const before = await storedKeys();
  process.env.MASTER_KEY = MASTER;
  await load();
  assert.equal(decryptField(sealed), 'Gulshan');

  const now = await storedKeys();
  for (const [i, { purpose, ecc, privateKey, publicKey }] of now.entries()) {
    assert.equal(publicKey, before[i].publicKey, 'the keys themselves stay the same');
    if (purpose === 'server-ecc') continue;
    assert.equal(ecc.masterKey, true);
    assert.notEqual(privateKey, before[i].privateKey);
  }
  await load();
  assert.deepEqual(await storedKeys(), now, 'another start changes nothing');
});

test('without the right MASTER_KEY nothing starts and nothing changes', async () => {
  const before = await storedKeys();
  await assert.rejects(load, /MASTER_KEY, which is not set/);
  process.env.MASTER_KEY = randomString(64, '0123456789abcdef');
  await assert.rejects(load, /MASTER_KEY is not the one/);
  process.env.MASTER_KEY = 'short';
  await assert.rejects(load, /at least 32 characters/);
  assert.deepEqual(await storedKeys(), before);

  process.env.MASTER_KEY = ` ${MASTER}\n`;
  await load();
  assert.equal(decryptField(sealed), 'Gulshan');
});

test('the script prints a new value each time', async () => {
  const [one, two] = await Promise.all([1, 2].map(() => runScript('scripts/newMasterKey.js')));
  assert.match(one.output, /^[0-9a-f]{64}\n$/);
  assert.notEqual(one.output, two.output);
});
