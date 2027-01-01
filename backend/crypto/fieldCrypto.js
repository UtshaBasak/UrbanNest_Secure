/**
 * Encryption of the single values in the database: names, contact details,
 * listing details, notification texts and the keys of conversations.
 *
 * RSA-2048 protects one AES-256 key, and that key seals the values. RSA alone
 * would need about 100 times as long for each value.
 */
import { getDataKey, getLegacyKeys } from './keyManager.js';
import { cachedDecrypt, remember } from './decryptCache.js';
import { isSealed, seal, unseal } from './seal.js';

export const encryptField = (text) => seal(String(text), getDataKey());

/** Also reads values from before, which were encrypted with the old RSA key directly. */
export function decryptField(stored) {
  if (isSealed(stored)) return remember(stored, () => unseal(stored, getDataKey()));
  const legacy = getLegacyKeys();
  if (!legacy) throw new Error('This value was encrypted with a key that no longer exists');
  return cachedDecrypt(stored, legacy.privateKey);
}
