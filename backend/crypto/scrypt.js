/**
 * scrypt (RFC 7914) with HMAC-SHA-256, implemented from scratch.
 *
 * A password hash has to be slow and need much memory, so that somebody with a
 * copy of the database can try only few guesses. It pauses regularly, so the
 * server answers other requests in between.
 */

// ─── SHA-256 (FIPS 180-4) ────────────────────────────────────────────────────

const isPrime = (n) => {
  for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
  return true;
};
const PRIMES = [];
for (let n = 2; PRIMES.length < 64; n++) if (isPrime(n)) PRIMES.push(n);
/** The first 32 bits of the fractional part, which is how the standard picks its constants. */
const fraction = (x) => ((x - Math.floor(x)) * 2 ** 32) | 0;
const ROUND_CONSTANTS = Int32Array.from(PRIMES, (p) => fraction(Math.cbrt(p)));
const START = PRIMES.slice(0, 8).map((p) => fraction(Math.sqrt(p)));

const rotr = (x, n) => (x >>> n) | (x << (32 - n));

export function sha256(message) {
  const padded = new Uint8Array(Math.ceil((message.length + 9) / 64) * 64);
  padded.set(message);
  padded[message.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setBigUint64(padded.length - 8, BigInt(message.length) * 8n);

  const state = Int32Array.from(START);
  const w = new Int32Array(64);
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let t = 0; t < 16; t++) w[t] = view.getInt32(offset + t * 4);
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = w[t - 16] + s0 + w[t - 7] + s1;
    }
    let [a, b, c, d, e, f, g, h] = state;
    for (let t = 0; t < 64; t++) {
      const sum1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const choice = (e & f) ^ (~e & g);
      const t1 = (h + sum1 + choice + ROUND_CONSTANTS[t] + w[t]) | 0;
      const sum0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      h = g; g = f; f = e; e = (d + t1) | 0;
      d = c; c = b; b = a; a = (t1 + sum0 + majority) | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((value, i) => { state[i] += value; });
  }

  const digest = new Uint8Array(32);
  const out = new DataView(digest.buffer);
  state.forEach((word, i) => out.setInt32(i * 4, word));
  return digest;
}

// ─── HMAC and PBKDF2 with one iteration (RFC 2104, RFC 8018) ─────────────────

const concat = (...parts) => {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) { all.set(part, offset); offset += part.length; }
  return all;
};

function hmac(key, message) {
  const block = new Uint8Array(64);
  block.set(key.length > 64 ? sha256(key) : key);
  const inner = sha256(concat(block.map((b) => b ^ 0x36), message));
  return sha256(concat(block.map((b) => b ^ 0x5c), inner));
}

function pbkdf2Once(password, salt, length) {
  const blocks = [];
  for (let i = 1; (i - 1) * 32 < length; i++) {
    blocks.push(hmac(password, concat(salt, Uint8Array.of(i >>> 24, i >>> 16, i >>> 8, i))));
  }
  return concat(...blocks).slice(0, length);
}

// ─── The slow, memory-hard part ──────────────────────────────────────────────

const rotl = (x, n) => (x << n) | (x >>> (32 - n));

/** Salsa20/8 in place. Sixteen variables are several times faster than an array. */
function salsa8(x) {
  let [x0, x1, x2, x3, x4, x5, x6, x7] = [x[0], x[1], x[2], x[3], x[4], x[5], x[6], x[7]];
  let [x8, x9, x10, x11, x12, x13, x14, x15] = [x[8], x[9], x[10], x[11], x[12], x[13], x[14], x[15]];
  for (let round = 0; round < 4; round++) {
    // Columns
    x4 ^= rotl(x0 + x12, 7); x8 ^= rotl(x4 + x0, 9); x12 ^= rotl(x8 + x4, 13); x0 ^= rotl(x12 + x8, 18);
    x9 ^= rotl(x5 + x1, 7); x13 ^= rotl(x9 + x5, 9); x1 ^= rotl(x13 + x9, 13); x5 ^= rotl(x1 + x13, 18);
    x14 ^= rotl(x10 + x6, 7); x2 ^= rotl(x14 + x10, 9); x6 ^= rotl(x2 + x14, 13); x10 ^= rotl(x6 + x2, 18);
    x3 ^= rotl(x15 + x11, 7); x7 ^= rotl(x3 + x15, 9); x11 ^= rotl(x7 + x3, 13); x15 ^= rotl(x11 + x7, 18);
    // Rows
    x1 ^= rotl(x0 + x3, 7); x2 ^= rotl(x1 + x0, 9); x3 ^= rotl(x2 + x1, 13); x0 ^= rotl(x3 + x2, 18);
    x6 ^= rotl(x5 + x4, 7); x7 ^= rotl(x6 + x5, 9); x4 ^= rotl(x7 + x6, 13); x5 ^= rotl(x4 + x7, 18);
    x11 ^= rotl(x10 + x9, 7); x8 ^= rotl(x11 + x10, 9); x9 ^= rotl(x8 + x11, 13); x10 ^= rotl(x9 + x8, 18);
    x12 ^= rotl(x15 + x14, 7); x13 ^= rotl(x12 + x15, 9); x14 ^= rotl(x13 + x12, 13); x15 ^= rotl(x14 + x13, 18);
  }
  x[0] += x0; x[1] += x1; x[2] += x2; x[3] += x3;
  x[4] += x4; x[5] += x5; x[6] += x6; x[7] += x7;
  x[8] += x8; x[9] += x9; x[10] += x10; x[11] += x11;
  x[12] += x12; x[13] += x13; x[14] += x14; x[15] += x15;
}

/** Mixes `block` (2r parts of 16 words) in place, using `spare` of the same size. */
function blockMix(block, spare, x) {
  const parts = block.length / 16;
  x.set(block.subarray(block.length - 16));
  for (let part = 0; part < parts; part++) {
    for (let i = 0; i < 16; i++) x[i] ^= block[part * 16 + i];
    salsa8(x);
    // Even parts go to the first half, odd ones to the second
    spare.set(x, ((part >> 1) + (part & 1) * (parts / 2)) * 16);
  }
  block.set(spare);
}

const SLICE_MS = 15;
const pause = () => new Promise((resolve) => { setImmediate(resolve); });

async function romix(block, n) {
  const size = block.length;
  const memory = new Int32Array(n * size);
  const spare = new Int32Array(size);
  const x = new Int32Array(16);
  let sliceEnd = Date.now() + SLICE_MS;
  for (let i = 0; i < 2 * n; i++) {
    if (i < n) {
      memory.set(block, i * size);
    } else {
      const from = (block[size - 16] & (n - 1)) * size;
      for (let k = 0; k < size; k++) block[k] ^= memory[from + k];
    }
    blockMix(block, spare, x);
    if (i % 64 === 0 && Date.now() >= sliceEnd) {
      await pause();
      sliceEnd = Date.now() + SLICE_MS;
    }
  }
}

/**
 * @param {Uint8Array} password
 * @param {Uint8Array} salt
 * @param {{ logN: number, r: number, p: number, length: number }} cost
 *   needs 128 * r * 2^logN bytes of memory
 */
export async function scrypt(password, salt, { logN, r, p, length }) {
  const blocks = pbkdf2Once(password, salt, p * 128 * r);
  const view = new DataView(blocks.buffer);
  const words = new Int32Array(32 * r);
  for (let part = 0; part < p; part++) {
    const offset = part * 128 * r;
    for (let i = 0; i < words.length; i++) words[i] = view.getInt32(offset + i * 4, true);
    await romix(words, 2 ** logN);
    words.forEach((word, i) => view.setInt32(offset + i * 4, word, true));
  }
  return pbkdf2Once(password, blocks, length);
}
