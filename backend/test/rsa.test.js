import './helpers/env.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decapsulateKey, decrypt, encapsulateKey, encrypt, fingerprint, generateKeyPair, keySize, modPow, textOfFingerprint
} from '../crypto/rsa.js';

const { publicKey, privateKey } = generateKeyPair(512);

test('a key has exactly the size asked for', () => {
  for (let i = 0; i < 5; i++) assert.equal(keySize(generateKeyPair(256).publicKey), 256);
});

test('the fast way with the two primes reads the same as the plain one', () => {
  const { n, d } = privateKey;
  for (const text of ['a', 'Gulshan, Dhaka', 'গুলশান '.repeat(30)]) {
    const ciphertext = encrypt(text, publicKey);
    assert.equal(decrypt(ciphertext, privateKey), text);
    assert.equal(decrypt(ciphertext, { n, d }), text);
  }
});

test('powers with a long exponent are right', () => {
  // Fermat: a^(p-1) = 1 mod p
  const p = BigInt(privateKey.p);
  assert.equal(modPow(12345n, p - 1n, p), 1n);
  assert.equal(modPow(3n, (1n << 64n) + 1n, 1000007n), (modPow(3n, 1n << 63n, 1000007n) ** 2n * 3n) % 1000007n);
});

test('only the private key gives back an encapsulated key', () => {
  const { key, encapsulated } = encapsulateKey(publicKey);
  assert.equal(key.length, 32);
  assert.deepEqual(decapsulateKey(encapsulated, privateKey), key);
  assert.notDeepEqual(decapsulateKey(encapsulated, generateKeyPair(512).privateKey), key);
  assert.notDeepEqual(encapsulateKey(publicKey).key, key);
});

test('the text of a short fingerprint can be read with the private key', () => {
  assert.equal(textOfFingerprint(fingerprint('google:123456789012345678901', publicKey), privateKey), 'google:123456789012345678901');
});
