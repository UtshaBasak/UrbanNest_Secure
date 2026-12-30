/**
 * Remembers recent RSA decryptions.
 *
 * Decrypting in pure BigInt takes milliseconds per value and blocks the whole
 * server, and lists need the same values again and again. The ciphertext is
 * part of the key, so a changed value is a new entry and nothing ever has to
 * be invalidated.
 *
 * This keeps some decrypted text in server memory. The private keys are there
 * already, so it reveals nothing new to somebody who can read that memory. The
 * oldest unused entries are dropped once the limit is reached.
 */
import { decrypt } from './rsa.js';

const DEFAULT_LIMIT = 20_000_000; // characters, about 20-40 MB

const cache = new Map(); // the least recently used entry comes first
let limit = DEFAULT_LIMIT;

/** `count`: real decryptions so far. `size`: characters held in the cache. */
export const decryptStats = { count: 0, size: 0 };

export function cachedDecrypt(ciphertext, privateKey) {
  const key = `${privateKey.n}|${ciphertext}`;
  let plaintext = cache.get(key);
  if (plaintext === undefined) {
    decryptStats.count += 1;
    plaintext = decrypt(ciphertext, privateKey);
    decryptStats.size += key.length + plaintext.length;
  } else {
    cache.delete(key); // added again below, as the most recently used
  }
  cache.set(key, plaintext);

  for (const [oldKey, oldText] of cache) {
    if (decryptStats.size <= limit) break;
    cache.delete(oldKey);
    decryptStats.size -= oldKey.length + oldText.length;
  }
  return plaintext;
}

export function clearDecryptCache({ limit: newLimit = DEFAULT_LIMIT } = {}) {
  cache.clear();
  decryptStats.size = 0;
  limit = newLimit;
}
