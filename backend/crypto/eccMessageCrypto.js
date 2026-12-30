/**
 * ECC Message Encryption for Chat (ECIES scheme)
 * Uses the project's hand-rolled secp256k1 implementation (ecc.js)
 * and SHA-512 KDF (sha512.js) — both implemented from scratch.
 * Random nonces come from random.js.
 *
 * Scheme: ECIES
 *   - Key agreement:  ECDH via secp256k1 scalarMult (ecc.js)
 *   - KDF:            SHA-512 (sha512.js) — first 32 bytes = AES key
 *   - Symmetric enc:  AES-256-GCM (aesGcm.js, also implemented from scratch)
 *   - Ephemeral keys: fresh pair per message for forward secrecy
 */

import { aesGcmEncrypt, aesGcmDecrypt } from './aesGcm.js';
import { randomBytes } from './random.js';
import { generateECCKeyPair, deriveSharedSecret } from './ecc.js';
import { sha512Hex } from './sha512.js';

// ─── Helper: bytes → hex string ──────────────────────────────────────────────
const toHex = (bytes) => Buffer.from(bytes).toString('hex');

// ─── KDF: derive 32-byte AES key from ECDH shared secret ─────────────────────
// shared is the x-coordinate of the shared point as a hex string (from deriveSharedSecret)
function deriveAesKey(sharedHex) {
  // sha512Hex returns a 128-character hex string (64 bytes)
  // We take the first 64 hex chars = 32 bytes = 256-bit AES key
  const digest = sha512Hex(sharedHex);
  return Buffer.from(digest.slice(0, 64), 'hex');
}

/**
 * Encrypt a plaintext string using ECIES with the conversation's ECC public key.
 *
 * @param {string} plaintext  - The message text to encrypt
 * @param {{ x: string, y: string }} recipientPublicKey - The conversation ECC public key
 * @returns {{ ephemeralPublicKey: { x: string, y: string }, iv: string, ciphertext: string, authTag: string }}
 */
export function encryptMessage(plaintext, recipientPublicKey) {
  // 1. Generate fresh ephemeral ECC key pair for this message
  const ephemeral = generateECCKeyPair();
  // ephemeral.privateKey: BigInt string
  // ephemeral.publicKey:  { x: string, y: string }

  // 2. ECDH: ephemeral_private × recipient_public → shared secret (x-coordinate, hex)
  const sharedHex = deriveSharedSecret(ephemeral.privateKey, recipientPublicKey);

  // 3. KDF: SHA-512(shared_x) → first 32 bytes = AES-256 key
  const aesKey = deriveAesKey(sharedHex);

  // 4. AES-256-GCM encrypt
  const iv = randomBytes(12); // 96-bit IV for GCM
  const { ciphertext, tag } = aesGcmEncrypt(aesKey, iv, Buffer.from(plaintext, 'utf8'));

  // 5. Return envelope — all values are hex strings for safe MongoDB storage
  return {
    ephemeralPublicKey: ephemeral.publicKey,         // { x: string, y: string }
    iv:         toHex(iv),                           // 24 hex chars
    ciphertext: toHex(ciphertext),                   // variable length hex
    authTag:    toHex(tag)                           // 32 hex chars
  };
}

/**
 * Decrypt a message envelope using the conversation's ECC private key.
 *
 * @param {{ ephemeralPublicKey: { x: string, y: string }, iv: string, ciphertext: string, authTag: string }} envelope
 * @param {string} conversationPrivateKey - The conversation ECC private key (BigInt string)
 * @returns {string} - Decrypted plaintext
 */
export function decryptMessage(envelope, conversationPrivateKey) {
  const { ephemeralPublicKey, iv, ciphertext, authTag } = envelope;

  // 1. ECDH: conversation_private × ephemeral_public → same shared secret
  const sharedHex = deriveSharedSecret(conversationPrivateKey, ephemeralPublicKey);

  // 2. KDF: same SHA-512 → same AES key
  const aesKey = deriveAesKey(sharedHex);

  // 3. AES-256-GCM decrypt — throws if the tag does not match (tamper detection)
  const decrypted = aesGcmDecrypt(
    aesKey,
    Buffer.from(iv, 'hex'),
    Buffer.from(ciphertext, 'hex'),
    Buffer.from(authTag, 'hex')
  );

  return Buffer.from(decrypted).toString('utf8');
}
