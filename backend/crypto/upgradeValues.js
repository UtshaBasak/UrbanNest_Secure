/**
 * Moves values from before to the current key: those encrypted with the old RSA
 * key directly, notifications and conversation keys that are still plain, and
 * password hashes from before scrypt.
 *
 * Every record is changed in one step, and only if nobody changed it meanwhile.
 * So this can be interrupted and repeated at any time. A value that cannot be
 * read stays as it is.
 */
import mongoose from 'mongoose';
import { encrypt, decrypt, fingerprint, textOfFingerprint } from './rsa.js';
import { getLegacyKeys, getPublicKey } from './keyManager.js';
import { encryptField } from './fieldCrypto.js';
import { isSealed } from './seal.js';
import { OLD_HASH, strengthenHash } from './passwords.js';

const RSA_PREFIX = 'rsa:'; // old keys of conversations
const encrypted = (...names) => names.map((name) => `${name}Encrypted`);
const FIELDS = {
  users: encrypted('name', 'email', 'phone'),
  notifications: encrypted('title', 'message'),
  properties: encrypted('title', 'description', 'location', 'latitude', 'longitude', 'price', 'bedrooms',
    'bathrooms', 'area', 'size', 'propertyType', 'type', 'amenities'),
};
const NOT_SEALED = { $type: 'string', $nin: [''], $not: /^v2:/ };

function readOld(ciphertext, legacy) {
  const text = decrypt(ciphertext, legacy.privateKey);
  // Encrypting again gives the same result only if it was read with the right key
  if (encrypt(text, legacy.publicKey) !== ciphertext) throw new Error('not encrypted with the old key');
  return text;
}

/** The new fingerprints of a user whose details are being changed. */
function newFingerprints(user, email, legacy) {
  const changes = {};
  if (email && user.emailFingerprint) changes.emailFingerprint = fingerprint(email.toLowerCase(), getPublicKey('user-data'));
  if (user.googleFingerprint) {
    const google = textOfFingerprint(user.googleFingerprint, legacy.privateKey);
    if (/^google:\d+$/.test(google)) changes.googleFingerprint = fingerprint(google, getPublicKey('user-data'));
  }
  return changes;
}

function changesFor(name, doc, legacy) {
  const changes = {};
  let email;
  for (const field of FIELDS[name]) {
    if (!doc[field] || isSealed(doc[field])) continue;
    const text = readOld(doc[field], legacy);
    if (field === 'emailEncrypted') email = text;
    changes[field] = encryptField(text);
  }
  return name === 'users' ? { ...changes, ...newFingerprints(doc, email, legacy) } : changes;
}

/** Applies `change(doc)` to each record that `filter` finds, and counts the results. */
async function upgrade(collection, filter, change, result) {
  for await (const doc of collection.find(filter)) {
    try {
      const { set, unset = {} } = await change(doc);
      const asRead = Object.fromEntries([...Object.keys(set), ...Object.keys(unset)].map((key) => [key, doc[key] ?? null]));
      const update = Object.keys(unset).length ? { $set: set, $unset: unset } : { $set: set };
      const { modifiedCount } = await collection.updateOne({ _id: doc._id, ...asRead }, update);
      result.changed += modifiedCount;
    } catch (error) {
      result.failed += 1;
      console.error(`[KeyManager] ${collection.collectionName} ${doc._id}: ${error.message}`);
    }
  }
}

export async function reencryptOldValues() {
  const result = { changed: 0, failed: 0 };
  const collection = (name) => mongoose.connection.collection(name);
  const legacy = getLegacyKeys();

  if (legacy) {
    for (const [name, fields] of Object.entries(FIELDS)) {
      const filter = { $or: fields.map((field) => ({ [field]: NOT_SEALED })) };
      await upgrade(collection(name), filter, (doc) => ({ set: changesFor(name, doc, legacy) }), result);
    }
    await upgrade(collection('conversations'), { eccPrivateKey: /^rsa:/ }, ({ eccPrivateKey }) => (
      { set: { eccPrivateKey: encryptField(readOld(eccPrivateKey.slice(RSA_PREFIX.length), legacy)) } }
    ), result);
  }

  await upgrade(collection('users'), { password: OLD_HASH }, async ({ password, passwordSalt }) => (
    { set: { password: await strengthenHash(password, passwordSalt || '') } }
  ), result);

  // The oldest conversations have their key as a plain number
  await upgrade(collection('conversations'), { eccPrivateKey: /^\d+$/ }, ({ eccPrivateKey }) => (
    { set: { eccPrivateKey: encryptField(eccPrivateKey) } }
  ), result);

  for (const field of ['title', 'message']) {
    // Some old notifications have true or false where the encrypted text belongs
    const filter = { [field]: { $type: 'string', $ne: '' }, [`${field}Encrypted`]: { $not: { $type: 'string' } } };
    await upgrade(collection('notifications'), filter, (doc) => (
      { set: { [`${field}Encrypted`]: encryptField(doc[field]) }, unset: { [field]: '' } }
    ), result);
  }
  return result;
}
