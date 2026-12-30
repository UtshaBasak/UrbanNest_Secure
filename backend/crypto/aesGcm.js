/**
 * AES-256-GCM, implemented from scratch (FIPS 197 and NIST SP 800-38D).
 * No built-in cipher or crypto library is used.
 *
 * Limits of this version: 256-bit keys, 96-bit nonces, 128-bit tags and no
 * additional authenticated data, which is all the chat needs. The table
 * look-ups are not constant-time.
 */

const BLOCK = 16;
const ROUNDS = 14;

// ─── AES block cipher ────────────────────────────────────────────────────────

/** Multiply by x in GF(2^8) with the AES polynomial x^8 + x^4 + x^3 + x + 1. */
const xtime = (a) => ((a << 1) ^ (a & 0x80 ? 0x11b : 0)) & 0xff;

// The S-box is the inverse in GF(2^8) followed by an affine transform. Walking
// the powers of the generator 3 (p) and of its inverse (q) gives every pair.
const SBOX = new Uint8Array(256);
{
  const rotl8 = (x, n) => ((x << n) | (x >> (8 - n))) & 0xff;
  let p = 1;
  let q = 1;
  do {
    p ^= xtime(p);
    q ^= q << 1;
    q ^= q << 2;
    q ^= q << 4;
    q &= 0xff;
    if (q & 0x80) q ^= 0x09;
    SBOX[p] = q ^ rotl8(q, 1) ^ rotl8(q, 2) ^ rotl8(q, 3) ^ rotl8(q, 4) ^ 0x63;
  } while (p !== 1);
  SBOX[0] = 0x63; // zero has no inverse
}

/** Expand a 32-byte key into the 15 round keys (240 bytes). */
function expandKey(key) {
  const w = new Uint8Array(BLOCK * (ROUNDS + 1));
  w.set(key);
  let rcon = 1;
  for (let i = 32; i < w.length; i += 4) {
    let t = w.slice(i - 4, i);
    if (i % 32 === 0) {
      t = [SBOX[t[1]] ^ rcon, SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]];
      rcon = xtime(rcon);
    } else if (i % 32 === 16) {
      t = t.map((b) => SBOX[b]);
    }
    for (let j = 0; j < 4; j++) w[i + j] = w[i - 32 + j] ^ t[j];
  }
  return w;
}

/** Encrypt one 16-byte block. GCM never needs the inverse cipher. */
function encryptBlock(roundKeys, block) {
  let s = block.map((b, i) => b ^ roundKeys[i]);
  for (let round = 1; round <= ROUNDS; round++) {
    const next = new Uint8Array(BLOCK);
    for (let c = 0; c < 4; c++) {
      // SubBytes and ShiftRows: row r of column c comes from column c + r
      const a = [0, 1, 2, 3].map((r) => SBOX[s[4 * ((c + r) % 4) + r]]);
      const all = a[0] ^ a[1] ^ a[2] ^ a[3];
      for (let r = 0; r < 4; r++) {
        // MixColumns runs in every round except the last
        const mixed = round < ROUNDS ? a[r] ^ all ^ xtime(a[r] ^ a[(r + 1) % 4]) : a[r];
        next[4 * c + r] = mixed ^ roundKeys[BLOCK * round + 4 * c + r];
      }
    }
    s = next;
  }
  return s;
}

// ─── GCM mode ────────────────────────────────────────────────────────────────

const GHASH_POLYNOMIAL = 0xe1n << 120n;

function toBigInt(bytes) {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  return n;
}

function toBytes(n) {
  const out = new Uint8Array(BLOCK);
  for (let i = BLOCK - 1; i >= 0; i--) {
    out[i] = Number(n & 0xffn);
    n >>= 8n;
  }
  return out;
}

/** Multiply in GF(2^128). GCM numbers the bits from the most significant one. */
function gfMultiply(x, y) {
  let product = 0n;
  for (let bit = 127n; bit >= 0n; bit--) {
    if ((x >> bit) & 1n) product ^= y;
    y = y & 1n ? (y >> 1n) ^ GHASH_POLYNOMIAL : y >> 1n;
  }
  return product;
}

/** XOR the data with the key stream. Encrypting and decrypting are the same. */
function applyKeyStream(roundKeys, nonce, data) {
  const out = new Uint8Array(data.length);
  const counterBlock = new Uint8Array(BLOCK);
  counterBlock.set(nonce);
  const counter = new DataView(counterBlock.buffer);
  for (let offset = 0; offset < data.length; offset += BLOCK) {
    counter.setUint32(12, offset / BLOCK + 2); // counter 1 is reserved for the tag
    const stream = encryptBlock(roundKeys, counterBlock);
    const end = Math.min(offset + BLOCK, data.length);
    for (let i = offset; i < end; i++) out[i] = data[i] ^ stream[i - offset];
  }
  return out;
}

function computeTag(roundKeys, nonce, ciphertext) {
  const hashKey = toBigInt(encryptBlock(roundKeys, new Uint8Array(BLOCK)));
  let hash = 0n;
  for (let offset = 0; offset < ciphertext.length; offset += BLOCK) {
    const block = new Uint8Array(BLOCK); // the last block is padded with zeros
    block.set(ciphertext.subarray(offset, offset + BLOCK));
    hash = gfMultiply(hash ^ toBigInt(block), hashKey);
  }
  hash = gfMultiply(hash ^ BigInt(ciphertext.length * 8), hashKey);

  const firstCounter = new Uint8Array(BLOCK);
  firstCounter.set(nonce);
  firstCounter[BLOCK - 1] = 1;
  return toBytes(hash ^ toBigInt(encryptBlock(roundKeys, firstCounter)));
}

function checkKeyAndNonce(key, nonce) {
  if (key.length !== 32) throw new Error('AES-256 needs a 32-byte key');
  if (nonce.length !== 12) throw new Error('GCM needs a 12-byte nonce');
}

/**
 * Encrypt and authenticate. Never use the same nonce twice with one key.
 * @param {Uint8Array} key 32 bytes
 * @param {Uint8Array} nonce 12 bytes
 * @param {Uint8Array} plaintext
 * @returns {{ ciphertext: Uint8Array, tag: Uint8Array }}
 */
export function aesGcmEncrypt(key, nonce, plaintext) {
  checkKeyAndNonce(key, nonce);
  const roundKeys = expandKey(key);
  const ciphertext = applyKeyStream(roundKeys, nonce, plaintext);
  return { ciphertext, tag: computeTag(roundKeys, nonce, ciphertext) };
}

/** Check the tag, then decrypt. Throws if anything was changed. */
export function aesGcmDecrypt(key, nonce, ciphertext, tag) {
  checkKeyAndNonce(key, nonce);
  const roundKeys = expandKey(key);
  const expected = computeTag(roundKeys, nonce, ciphertext);
  let difference = tag.length ^ expected.length;
  for (let i = 0; i < expected.length; i++) difference |= expected[i] ^ tag[i];
  if (difference !== 0) throw new Error('Message authentication failed');
  return applyKeyStream(roundKeys, nonce, ciphertext);
}

export default { aesGcmEncrypt, aesGcmDecrypt };
