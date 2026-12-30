import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { connectTestDatabase, dropTestDatabase, lastCode } from './helpers/harness.js';
import { sendOtp, consumeOtp, MAX_OTP_ATTEMPTS } from '../utils/otp.js';
import Otp from '../models/Otp.js';

before(connectTestDatabase);
after(dropTestDatabase);

const account = (name) => ({ emailFingerprint: `fingerprint-${name}`, purpose: 'signup' });
const issue = async (name) => {
  await sendOtp({ email: `${name}@example.com`, ...account(name) });
  return lastCode();
};
const wrong = (code) => (code === '000000' ? '111111' : '000000');

test('parallel wrong guesses use up the code', async () => {
  const code = await issue('guess');
  await Promise.all(Array.from({ length: 30 }, () => consumeOtp({ ...account('guess'), otp: wrong(code) })));
  assert.equal((await consumeOtp({ ...account('guess'), otp: code })).ok, false);
});

test('a code works only once, even in parallel', async () => {
  const code = await issue('once');
  const results = await Promise.all(Array.from({ length: 8 }, () => consumeOtp({ ...account('once'), otp: code })));
  assert.equal(results.filter((r) => r.ok).length, 1);
});

test('the last allowed guess may still be right, the one after may not', async () => {
  const code = await issue('last');
  for (let i = 1; i < MAX_OTP_ATTEMPTS; i++) {
    assert.equal((await consumeOtp({ ...account('last'), otp: wrong(code) })).message, 'Invalid verification code');
  }
  assert.equal((await consumeOtp({ ...account('last'), otp: code })).ok, true);

  const next = await issue('last');
  for (let i = 1; i < MAX_OTP_ATTEMPTS; i++) await consumeOtp({ ...account('last'), otp: wrong(next) });
  assert.match((await consumeOtp({ ...account('last'), otp: wrong(next) })).message, /Too many/);
  assert.equal((await consumeOtp({ ...account('last'), otp: next })).ok, false);
});

test('an expired code is refused', async () => {
  const code = await issue('expired');
  await Otp.updateOne(account('expired'), { expiresAt: new Date(Date.now() - 1000) });
  assert.match((await consumeOtp({ ...account('expired'), otp: code })).message, /expired/);
});
