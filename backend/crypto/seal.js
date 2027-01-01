/**
 * Texts sealed with the hand-written AES-256-GCM: "v2:<nonce>:<ciphertext>:<tag>"
 * in hex. Every sealed text has its own random nonce, so equal texts look
 * different, and a changed one is refused.
 */
import { aesGcmEncrypt, aesGcmDecrypt } from './aesGcm.js';
import { randomBytes } from './random.js';

const PREFIX = 'v2:';
const NONCE_BYTES = 12;

export const bytesToHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
export const hexToBytes = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (byte) => parseInt(byte, 16));

export const isSealed = (value) => typeof value === 'string' && value.startsWith(PREFIX);

export function seal(text, key) {
  const nonce = randomBytes(NONCE_BYTES);
  const { ciphertext, tag } = aesGcmEncrypt(key, nonce, new TextEncoder().encode(text));
  return PREFIX + [nonce, ciphertext, tag].map(bytesToHex).join(':');
}

export function unseal(sealed, key) {
  const [nonce, ciphertext, tag] = sealed.slice(PREFIX.length).split(':').map(hexToBytes);
  return new TextDecoder().decode(aesGcmDecrypt(key, nonce, ciphertext, tag));
}
