/**
 * Password hashes: scrypt over the salted SHA-512 digest.
 *
 * Earlier versions stored only that digest. Because scrypt takes it as its
 * input, old hashes can be strengthened without knowing anybody's password.
 */
import { scrypt } from './scrypt.js';
import { bytesToHex } from './seal.js';
import { sha512Hex } from './sha512.js';

/** 2^14 blocks of 1 KB: 16 MB of memory for each guess. Tests use less. */
export const passwordCost = { logN: 14 };
const R = 8;
const P = 1;

/** What earlier versions stored. */
export const OLD_HASH = /^[0-9a-f]{128}$/;

const bytes = (text) => new TextEncoder().encode(text);
const derive = async (digest, salt, { logN, r, p }) => (
  bytesToHex(await scrypt(bytes(digest), bytes(salt), { logN, r, p, length: 32 }))
);

// Comparison time does not depend on where the strings differ
function sameText(a, b) {
  let difference = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

/** Returns "scrypt:<logN>:<r>:<p>:<hash>". */
export async function strengthenHash(digest, salt) {
  const { logN } = passwordCost;
  return ['scrypt', logN, R, P, await derive(digest, salt, { logN, r: R, p: P })].join(':');
}

export const hashPassword = (password, salt) => strengthenHash(sha512Hex(password + salt), salt);

export async function checkPassword(password, salt, stored) {
  const digest = sha512Hex(password + salt);
  if (OLD_HASH.test(stored)) return sameText(digest, stored);
  const [kind, logN, r, p, hash] = String(stored).split(':');
  if (kind !== 'scrypt' || !hash) return false;
  return sameText(await derive(digest, salt, { logN: Number(logN), r: Number(r), p: Number(p) }), hash);
}
