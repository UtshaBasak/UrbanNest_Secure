/**
 * RSA Encryption - Implemented from scratch using BigInt.
 * No built-in encryption functions or crypto libraries are used.
 */

import { randomBytes } from './random.js';

import { sha512Hex } from './sha512.js';

// Prime generation needs unpredictable randomness
const getRandomBytes = randomBytes;

const WINDOW_BITS = 5;
const LONG_EXPONENT = 1n << 64n;

/** modPow for long exponents: takes five bits at a time, which saves multiplications. */
function modPowWindow(base, exp, mod) {
  const powers = [1n, base];
  while (powers.length < 2 ** WINDOW_BITS) powers.push((powers.at(-1) * base) % mod);
  const bits = exp.toString(2);
  const padded = bits.padStart(Math.ceil(bits.length / WINDOW_BITS) * WINDOW_BITS, '0');
  let result = 1n;
  for (let i = 0; i < padded.length; i += WINDOW_BITS) {
    for (let j = 0; j < WINDOW_BITS; j++) result = (result * result) % mod;
    const window = parseInt(padded.slice(i, i + WINDOW_BITS), 2);
    if (window) result = (result * powers[window]) % mod;
  }
  return result;
}

export function modPow(base, exp, mod) {
  base = BigInt(base); exp = BigInt(exp); mod = BigInt(mod);
  if (mod === 1n) return 0n;
  let result = 1n;
  base = ((base % mod) + mod) % mod;
  if (exp >= LONG_EXPONENT) return modPowWindow(base, exp, mod);
  while (exp > 0n) {
    if (exp & 1n) result = (result * base) % mod;
    exp >>= 1n;
    base = (base * base) % mod;
  }
  return result;
}

export function gcd(a, b) {
  a = BigInt(a); b = BigInt(b);
  if (a < 0n) a = -a;
  if (b < 0n) b = -b;
  while (b !== 0n) { [a, b] = [b, a % b]; }
  return a;
}

export function extGcd(a, b) {
  a = BigInt(a); b = BigInt(b);
  if (a === 0n) return { gcd: b, x: 0n, y: 1n };
  const r = extGcd(b % a, a);
  return { gcd: r.gcd, x: r.y - (b / a) * r.x, y: r.x };
}

export function modInverse(a, m) {
  a = BigInt(a); m = BigInt(m);
  a = ((a % m) + m) % m;
  const { gcd: g, x } = extGcd(a, m);
  if (g !== 1n) throw new Error('Modular inverse does not exist');
  return ((x % m) + m) % m;
}

export function randomBigInt(bits) {
  const byteCount = Math.ceil(bits / 8);
  const raw = getRandomBytes(byteCount);
  raw[0] |= 0x80;
  raw[byteCount - 1] |= 0x01;
  let n = 0n;
  for (let i = 0; i < byteCount; i++) n = (n << 8n) | BigInt(raw[i]);
  const mask = (1n << BigInt(bits)) - 1n;
  n = n & mask;
  n = n | (1n << BigInt(bits - 1));
  n = n | 1n;
  return n;
}

export function randomBigIntRange(lo, hi) {
  lo = BigInt(lo); hi = BigInt(hi);
  const range = hi - lo + 1n;
  const bits = range.toString(2).length;
  let r;
  do { r = randomBigInt(bits); r = r % range; } while (r < 0n);
  return lo + r;
}

export function isProbablePrime(n, k = 20) {
  n = BigInt(n);
  if (n < 2n) return false;
  if (n === 2n || n === 3n) return true;
  if (n % 2n === 0n) return false;
  let r = 0n, d = n - 1n;
  while (d % 2n === 0n) { r++; d >>= 1n; }
  for (let i = 0; i < k; i++) {
    const a = randomBigIntRange(2n, n - 2n);
    let x = modPow(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    let composite = true;
    for (let j = 0n; j < r - 1n; j++) {
      x = modPow(x, 2n, n);
      if (x === n - 1n) { composite = false; break; }
    }
    if (composite) return false;
  }
  return true;
}

// Most candidates have a small factor, which is much quicker to find than the
// full test
const SMALL_PRIMES = [];
for (let n = 3; n < 2000; n += 2) {
  if (SMALL_PRIMES.every((prime) => n % prime !== 0)) SMALL_PRIMES.push(n);
}
const SMALL_BIG_PRIMES = SMALL_PRIMES.map(BigInt);
const hasSmallFactor = (n) => SMALL_BIG_PRIMES.some((prime) => n !== prime && n % prime === 0n);

export function generatePrime(bits) {
  // With the two highest bits set, the product of two such primes has exactly
  // twice as many bits
  const highBits = 3n << BigInt(bits - 2);
  let candidate;
  do { candidate = randomBigInt(bits) | highBits; } while (hasSmallFactor(candidate) || !isProbablePrime(candidate, 20));
  return candidate;
}

export function generateKeyPair(keyBits = 1024) {
  const halfBits = Math.floor(keyBits / 2);
  let p, q, n, phi, e, d;
  do {
    p = generatePrime(halfBits);
    q = generatePrime(halfBits);
    while (q === p) q = generatePrime(halfBits);
    n = p * q;
    phi = (p - 1n) * (q - 1n);
    e = 65537n;
  } while (gcd(e, phi) !== 1n);
  d = modInverse(e, phi);
  return {
    publicKey: { n: n.toString(), e: e.toString() },
    privateKey: { n: n.toString(), d: d.toString(), p: p.toString(), q: q.toString() },
  };
}

export function stringToBigInt(str) {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(str);
  let num = 0n;
  for (const b of bytes) num = (num << 8n) | BigInt(b);
  return num;
}

export function bigIntToString(num) {
  num = BigInt(num);
  const bytes = [];
  while (num > 0n) { bytes.unshift(Number(num & 0xffn)); num >>= 8n; }
  const decoder = new TextDecoder();
  return decoder.decode(new Uint8Array(bytes));
}

export function encrypt(plaintext, publicKey) {
  const n = BigInt(publicKey.n);
  const e = BigInt(publicKey.e);
  const maxBytes = Math.floor(n.toString(16).length / 2) - 1;
  const encoder = new TextEncoder();
  const data = encoder.encode(plaintext);
  const chunks = [];
  for (let offset = 0; offset < data.length; offset += maxBytes) {
    const slice = data.slice(offset, offset + maxBytes);
    let m = 0n;
    for (const b of slice) m = (m << 8n) | BigInt(b);
    chunks.push(modPow(m, e, n).toString(16));
  }
  return chunks.join(':');
}

// The numbers that privatePower needs, worked out once for each key
const crtCache = new WeakMap();

function crtOf(privateKey) {
  let crt = crtCache.get(privateKey);
  if (!crt) {
    const p = BigInt(privateKey.p);
    const q = BigInt(privateKey.q);
    const d = BigInt(privateKey.d);
    crt = { p, q, dp: d % (p - 1n), dq: d % (q - 1n), qInverse: modInverse(q, p) };
    crtCache.set(privateKey, crt);
  }
  return crt;
}

/**
 * c^d mod n. With the two primes this is done modulo each of them and put
 * together again (Chinese remainder theorem), about four times as fast.
 */
function privatePower(c, privateKey) {
  if (!privateKey.p || !privateKey.q) return modPow(c, privateKey.d, privateKey.n);
  const { p, q, dp, dq, qInverse } = crtOf(privateKey);
  const mp = modPow(c, dp, p);
  const mq = modPow(c, dq, q);
  const h = ((((mp - mq) % p) + p) * qInverse) % p;
  return mq + h * q;
}

export function decrypt(ciphertext, privateKey) {
  const chunks = ciphertext.split(':');
  let allBytes = [];
  for (const hexChunk of chunks) {
    const c = BigInt('0x' + hexChunk);
    const m = privatePower(c, privateKey);
    const bytes = [];
    let tmp = m;
    while (tmp > 0n) { bytes.unshift(Number(tmp & 0xffn)); tmp >>= 8n; }
    allBytes = allBytes.concat(bytes);
  }
  const decoder = new TextDecoder();
  return decoder.decode(new Uint8Array(allBytes));
}

export function fingerprint(plaintext, publicKey) {
  const n = BigInt(publicKey.n);
  const e = BigInt(publicKey.e);
  const m = stringToBigInt(plaintext.toLowerCase().trim());
  if (m >= n) {
    // Input too long for one RSA block: compress it with SHA-512 first.
    // (A simple polynomial hash here let different long emails collide.)
    const h = BigInt('0x' + sha512Hex(plaintext.toLowerCase().trim())) % n;
    return modPow(h, e, n).toString(16);
  }
  return modPow(m, e, n).toString(16);
}

/**
 * A new 256-bit key that only the owner of the private key can work out again
 * (RSA-KEM). RSA encrypts a random number as large as its modulus, and the key
 * is the hash of that number. This needs no padding, because nobody can guess
 * the number.
 */
export function encapsulateKey(publicKey) {
  const n = BigInt(publicKey.n);
  const secret = randomBigIntRange(2n, n - 2n);
  return { key: kemHash(secret), encapsulated: modPow(secret, publicKey.e, n).toString(16) };
}

export const decapsulateKey = (encapsulated, privateKey) =>
  kemHash(privatePower(BigInt(`0x${encapsulated}`), privateKey));

function kemHash(secret) {
  const hex = sha512Hex(`urbannest-data-key|${secret.toString(16)}`).slice(0, 64);
  return Uint8Array.from(hex.match(/../g), (byte) => parseInt(byte, 16));
}

/** Undoes fingerprint() for a short text. A long one was hashed and is lost. */
export const textOfFingerprint = (value, privateKey) =>
  bigIntToString(privatePower(BigInt(`0x${value}`), privateKey));

export const keySize = (key) => BigInt(key.n).toString(2).length;

export function serializeKey(key) { return JSON.stringify(key); }
export function deserializeKey(str) { return JSON.parse(str); }
