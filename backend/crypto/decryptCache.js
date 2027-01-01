/**
 * Remembers recent decryptions (database fields and chat messages).
 *
 * Decrypting by hand-written code takes time and blocks the whole
 * server, and lists need the same values again and again. The ciphertext is
 * part of the key, so a changed value is a new entry and nothing ever has to
 * be invalidated.
 *
 * This keeps some decrypted text in server memory. The private keys are there
 * already, so it reveals nothing new to somebody who can read that memory. The
 * oldest unused entries are dropped once the limit is reached.
 */
import { decrypt } from './rsa.js';
import { decryptMessage } from './eccMessageCrypto.js';

const DEFAULT_LIMIT = 20_000_000; // characters, about 20-40 MB

const cache = new Map(); // the least recently used entry comes first
let limit = DEFAULT_LIMIT;

/** `count`: real decryptions so far. `size`: characters held in the cache. */
export const decryptStats = { count: 0, size: 0 };

export function remember(key, compute) {
  let plaintext = cache.get(key);
  if (plaintext === undefined) {
    decryptStats.count += 1;
    plaintext = compute();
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

/** Same result as decrypt() in rsa.js. */
export const cachedDecrypt = (ciphertext, privateKey) =>
  remember(`${privateKey.n}|${ciphertext}`, () => decrypt(ciphertext, privateKey));

/** Same result as decryptMessage() in eccMessageCrypto.js. A failure is not remembered. */
export const cachedDecryptMessage = (envelope, conversationPrivateKey) =>
  remember(`${conversationPrivateKey}|${JSON.stringify(envelope)}`, () => decryptMessage(envelope, conversationPrivateKey));

export function clearDecryptCache({ limit: newLimit = DEFAULT_LIMIT } = {}) {
  cache.clear();
  decryptStats.size = 0;
  limit = newLimit;
}
