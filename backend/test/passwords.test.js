import './helpers/env.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPassword, hashPassword, passwordCost, strengthenHash } from '../crypto/passwords.js';
import { randomString } from '../crypto/random.js';
import { scrypt, sha256 } from '../crypto/scrypt.js';
import { bytesToHex } from '../crypto/seal.js';
import { sha512Hex } from '../crypto/sha512.js';

// Made up for each run
const [RIGHT, WRONG] = [1, 2].map(() => randomString(20, 'abcdefghijklmnopqrstuvwxyz'));

const bytes = (text) => new TextEncoder().encode(text);

test('SHA-256 gives the results of the standard', () => {
  assert.equal(bytesToHex(sha256(bytes('abc'))), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(bytesToHex(sha256(bytes('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'))),
    '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
});

test('scrypt gives the results of RFC 7914', async () => {
  const run = async (password, salt, logN, r, p) => bytesToHex(await scrypt(bytes(password), bytes(salt), { logN, r, p, length: 64 }));
  assert.equal(await run('', '', 4, 1, 1),
    '77d6576238657b203b19ca42c18a0497f16b4844e3074ae8dfdffa3fede21442fcd0069ded0948f8326a753a0fc81f17e8d3e0fb2e0d3628cf35e20c38d18906');
  assert.equal(await run('password', 'NaCl', 10, 8, 16),
    'fdbabe1c9d3472007856e7190d01e9fe7c6ad7cbc8237830e77376634b3731622eaf30d92e22a3886ff109279d9830dac727afb94a83ee6d8360cbdfa2cc0640');
});

test('a password hash needs 16 MB, and only the right password fits', async () => {
  assert.equal(passwordCost.logN, 14);
  const hash = await hashPassword(RIGHT, 'salt');
  assert.match(hash, /^scrypt:14:8:1:[0-9a-f]{64}$/);
  assert.equal(await checkPassword(RIGHT, 'salt', hash), true);
  assert.equal(await checkPassword(WRONG, 'salt', hash), false);
  assert.equal(await checkPassword(RIGHT, 'other', hash), false);
  assert.equal(await checkPassword(RIGHT, 'salt', 'x'), false);
});

test('an old hash works before and after it is strengthened', async () => {
  const old = sha512Hex(`${RIGHT}salt`);
  assert.equal(await checkPassword(RIGHT, 'salt', old), true);
  assert.equal(await checkPassword(RIGHT, 'salt', await strengthenHash(old, 'salt')), true);
});
