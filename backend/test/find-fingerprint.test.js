import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { connectTestDatabase, dropTestDatabase, runScript, createUser } from './helpers/harness.js';
import User from '../models/User.js';

before(connectTestDatabase);
after(dropTestDatabase);

test('empty emails and fingerprints are not counted as filled in', async () => {
  await createUser({ email: 'known@example.com' });
  await User.collection.insertMany([
    { email: null, emailFingerprint: 'made-up-1' },
    { email: '', emailFingerprint: 'made-up-2' },
    { email: 'old@example.com', emailFingerprint: null }
  ]);
  const { output } = await runScript('scripts/maintenance/findFingerprint.js', {}, ['known@example.com']);
  assert.match(output, /with email field present: 1$/m);
  assert.match(output, /emailFingerprint present and not empty: 3$/m);
});
