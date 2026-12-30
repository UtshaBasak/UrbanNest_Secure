import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generateECCKeyPair } from '../crypto/ecc.js';
import { aesGcmEncrypt, aesGcmDecrypt } from '../crypto/aesGcm.js';
import { encryptMessage, decryptMessage } from '../crypto/eccMessageCrypto.js';

const root = fileURLToPath(new URL('../../', import.meta.url));

// Saved before the hand-written cipher existed; stored chats look like this
const OLD_CONVERSATION_SCALAR = '1234567890123456789';
const OLD_ENVELOPE = {
  ephemeralPublicKey: {
    x: '67609023932579740445453804250477974568162375547638235594144082435457474161123',
    y: '95121271819702263386563493236813640466375141964728906659478702245480326838754'
  },
  iv: '1028cff4646d1b71e62ad4fa',
  ciphertext: 'dd5c0d5f4bc52dd5eee44dce1bcc2b854113a0dce7114e291cb8e2b66a622724f795c54bb78ef151e9441dfa966552f116155c82138bf82fe3',
  authTag: 'f9dee1a684ffc8f378bd2a771fcba52e'
};

function sourceFiles(dir) {
  return readdirSync(root + dir, { withFileTypes: true }).flatMap((entry) => {
    if (['node_modules', 'dist', 'test'].includes(entry.name)) return [];
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.jsx?$/.test(entry.name) ? [path] : [];
  });
}

test('no source file uses a built-in or library cipher, hash or signature', () => {
  const forbidden = /(from|import|require)\s*\(?\s*['"](node:)?crypto['"]|crypto\.subtle|createCipheriv|createDecipheriv|createHash|createHmac|bcrypt|crypto-js|jsonwebtoken/;
  const offenders = [...sourceFiles('backend'), ...sourceFiles('frontend/src')]
    .filter((file) => forbidden.test(readFileSync(root + file, 'utf8')));
  assert.deepEqual(offenders, []);
});

// Published examples (GCM specification, test cases 13 and 14)
test('AES-256-GCM matches the published test cases', () => {
  const zeros = (n) => new Uint8Array(n);
  const hex = (bytes) => Buffer.from(bytes).toString('hex');
  const empty = aesGcmEncrypt(zeros(32), zeros(12), zeros(0));
  assert.equal(hex(empty.tag), '530f8afbc74536b9a963b4f1c4cb738b');
  const one = aesGcmEncrypt(zeros(32), zeros(12), zeros(16));
  assert.equal(hex(one.ciphertext), 'cea7403d4d606b6e074ec5d3baf39d18');
  assert.equal(hex(one.tag), 'd0d1c8a799996bf0265b98b5d48ab919');
  assert.deepEqual(aesGcmDecrypt(zeros(32), zeros(12), one.ciphertext, one.tag), zeros(16));
});

test('messages stored before this change still decrypt', () => {
  assert.equal(decryptMessage(OLD_ENVELOPE, OLD_CONVERSATION_SCALAR), 'Is the flat still free in May? ধন্যবাদ 🏠');
});

test('new messages round-trip and keep the stored format', () => {
  const pair = generateECCKeyPair();
  for (const text of ['a', 'exactly sixteen!', 'Hello 🏠 '.repeat(200)]) {
    const envelope = encryptMessage(text, pair.publicKey);
    assert.match(envelope.iv, /^[0-9a-f]{24}$/);
    assert.match(envelope.authTag, /^[0-9a-f]{32}$/);
    assert.equal(envelope.ciphertext.length, Buffer.byteLength(text) * 2);
    assert.equal(decryptMessage(envelope, pair.privateKey), text);
  }
});

test('a changed message, tag or nonce is rejected', () => {
  const pair = generateECCKeyPair();
  const envelope = encryptMessage('Rent is due on the first', pair.publicKey);
  const flip = (hex) => (hex[0] === '0' ? '1' : '0') + hex.slice(1);
  for (const field of ['ciphertext', 'authTag', 'iv']) {
    assert.throws(() => decryptMessage({ ...envelope, [field]: flip(envelope[field]) }, pair.privateKey));
  }
  assert.throws(() => decryptMessage({ ...envelope, authTag: envelope.authTag.slice(0, 8) }, pair.privateKey));
});
