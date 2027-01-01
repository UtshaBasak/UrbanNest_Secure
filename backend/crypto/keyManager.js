/**
 * Key management: creates the keys, stores them in MongoDB and replaces old ones.
 *
 * - 'user-data': RSA-2048 key pair that protects the AES-256 data key, which
 *   seals the values in the database (see fieldCrypto.js). Its public key also
 *   makes the fingerprints for look-ups.
 * - 'otp' and 'session': their private keys are the secret behind the tokens.
 * - 'server-ecc': protects the three private keys above, together with MASTER_KEY
 *   from the environment if that is set. Only then is a copy of the database not
 *   enough to read it.
 */
import mongoose from 'mongoose';
import { generateKeyPair, serializeKey, deserializeKey, encapsulateKey, decapsulateKey } from './rsa.js';
import { generateECCKeyPair, deriveSharedSecret } from './ecc.js';
import { sha512Hex } from './sha512.js';
import { hexToBytes, isSealed, seal, unseal } from './seal.js';
import { reencryptOldValues } from './upgradeValues.js';

const KEY_BITS = 2048;
// Records without this number are from before: 512-bit keys without a data key
const SCHEME = 2;
const PURPOSES = ['user-data', 'otp', 'session'];

const keySchema = new mongoose.Schema({
  purpose: { type: String, required: true, enum: [...PURPOSES, 'server-ecc'], unique: true },
  publicKey: { type: String, required: true },
  privateKey: { type: String, required: true }, // sealed, except that of 'server-ecc'
  ecc: { type: Object, required: true }, // public ECC point that unwraps the private key
  dataKey: String, // 'user-data' only: the AES key, encrypted with RSA
  scheme: Number,
  version: { type: Number, default: 1 },
  rotatedAt: { type: Date, default: Date.now },
  createdAt: { type: Date, default: Date.now },
});
const KeyStore = mongoose.model('KeyStore', keySchema);

const keyHistorySchema = new mongoose.Schema({
  purpose: String,
  publicKey: String,
  privateKey: String,
  ecc: Object,
  version: Number,
  rotatedAt: Date,
  archivedAt: { type: Date, default: Date.now },
}, { timestamps: true });
const KeyHistory = mongoose.model('KeyHistory', keyHistorySchema);

const keyCache = new Map();
let legacyKeys = null;
let serverECC = null;

// ─── Protection of the stored private keys ───────────────────────────────────

/** Creates a record unless another process has just done so. */
async function createOnce(record) {
  try {
    return await KeyStore.create(record);
  } catch (error) {
    if (error.code !== 11000) throw error;
    return KeyStore.findOne({ purpose: record.purpose });
  }
}

async function ensureServerECC() {
  if (serverECC) return serverECC;
  let record = await KeyStore.findOne({ purpose: 'server-ecc' });
  if (!record) {
    const pair = generateECCKeyPair();
    record = await createOnce({
      purpose: 'server-ecc',
      publicKey: JSON.stringify(pair.publicKey),
      privateKey: pair.privateKey.toString(),
      ecc: { server: true },
    });
  }
  serverECC = { private: record.privateKey };
  return serverECC;
}

const MIN_MASTER_KEY = 32;

/** The secret that is never stored in the database, or '' when it is not used. */
function masterKey() {
  const value = (process.env.MASTER_KEY || '').trim();
  if (value && value.length < MIN_MASTER_KEY) {
    throw new Error(`MASTER_KEY needs at least ${MIN_MASTER_KEY} characters. "npm run new-master-key" makes one.`);
  }
  return value;
}

const wrapKeyOf = (shared, master) => (
  hexToBytes(sha512Hex(['urbannest-key-wrap', shared, ...(master ? [master] : [])].join('|')).slice(0, 64))
);

/** The private key, sealed with the master key and a secret shared by the server key and a new ECC key. */
async function wrapPrivateKey(privateKey) {
  const server = await ensureServerECC();
  const once = generateECCKeyPair();
  const shared = deriveSharedSecret(server.private, once.publicKey);
  const master = masterKey();
  return {
    privateKey: seal(serializeKey(privateKey), wrapKeyOf(shared, master)),
    ecc: { public: once.publicKey, privateWrapped: true, masterKey: Boolean(master) },
  };
}

/** How old records are wrapped: XOR with the first half of a hash. */
function unwrapOldFormat(wrappedHex, shared) {
  const key = hexToBytes(sha512Hex(shared).slice(0, 64));
  return new TextDecoder().decode(hexToBytes(wrappedHex).map((byte, i) => byte ^ key[i % key.length]));
}

async function unwrapPrivateKey(record) {
  if (!record.ecc?.privateWrapped) return deserializeKey(record.privateKey);
  const server = await ensureServerECC();
  const shared = deriveSharedSecret(server.private, record.ecc.public);
  if (!isSealed(record.privateKey)) return deserializeKey(unwrapOldFormat(record.privateKey, shared));

  const master = record.ecc.masterKey ? masterKey() : '';
  if (record.ecc.masterKey && !master) throw new Error('The stored keys are protected by MASTER_KEY, which is not set');
  try {
    return deserializeKey(unseal(record.privateKey, wrapKeyOf(shared, master)));
  } catch {
    throw new Error(master ? 'MASTER_KEY is not the one that protects the stored keys' : 'The stored keys are damaged');
  }
}

/** Protects keys that were stored before MASTER_KEY was set. */
async function addMasterKey() {
  if (!masterKey()) return;
  for (const model of [KeyStore, KeyHistory]) {
    for (const record of await model.find({ purpose: { $in: PURPOSES }, 'ecc.masterKey': { $ne: true } })) {
      const fields = await wrapPrivateKey(await unwrapPrivateKey(record));
      await model.updateOne({ _id: record._id, privateKey: record.privateKey }, { $set: fields });
    }
  }
}

// ─── Creating and replacing keys ─────────────────────────────────────────────

async function newKeyFields(purpose, keyBits) {
  console.log(`[KeyManager] Generating ${keyBits}-bit RSA keys for "${purpose}"...`);
  const pair = generateKeyPair(keyBits);
  return {
    publicKey: serializeKey(pair.publicKey),
    ...(await wrapPrivateKey(pair.privateKey)),
    ...(purpose === 'user-data' && { dataKey: encapsulateKey(pair.publicKey).encapsulated }),
    scheme: SCHEME,
  };
}

/**
 * Replaces keys from before. The old ones are archived first, so every value
 * stays readable whenever this is interrupted.
 */
async function replaceOldKeys(old, keyBits) {
  const { purpose, publicKey, privateKey, ecc, version, rotatedAt } = old;
  const fields = await newKeyFields(purpose, keyBits);
  await KeyHistory.updateOne(
    { purpose, publicKey },
    { $setOnInsert: { privateKey, ecc, version, rotatedAt, archivedAt: new Date() } },
    { upsert: true }
  );
  // Applies only while the old keys are still there: another process may be faster
  const replaced = await KeyStore.findOneAndUpdate(
    { _id: old._id, publicKey },
    { $set: { ...fields, version: version + 1, rotatedAt: new Date() } },
    { returnDocument: 'after' }
  );
  return replaced || KeyStore.findById(old._id);
}

async function initializeKeys(purpose, keyBits) {
  let record = await KeyStore.findOne({ purpose });
  if (!record) record = await createOnce({ purpose, ...(await newKeyFields(purpose, keyBits)) });
  else if (record.scheme !== SCHEME) record = await replaceOldKeys(record, keyBits);

  const privateKey = await unwrapPrivateKey(record);
  keyCache.set(purpose, {
    publicKey: deserializeKey(record.publicKey),
    privateKey,
    dataKey: record.dataKey && decapsulateKey(record.dataKey, privateKey),
  });
  console.log(`[KeyManager] Keys loaded for "${purpose}" (v${record.version})`);
}

async function loadLegacyKeys() {
  const record = await KeyHistory.findOne({ purpose: 'user-data' }).sort({ version: -1 });
  legacyKeys = record && { publicKey: deserializeKey(record.publicKey), privateKey: await unwrapPrivateKey(record) };
}

/**
 * Loads all keys, creating or replacing them where needed, and then encrypts
 * values from before with the new key. Returns what reencryptOldValues() says.
 */
export async function initializeAllKeys({ keyBits = KEY_BITS } = {}) {
  serverECC = null;
  for (const purpose of PURPOSES) await initializeKeys(purpose, keyBits);
  await loadLegacyKeys();
  await addMasterKey();
  return upgradeValues();
}

/** Encrypts what is left from before the current key. Safe to repeat. */
export async function upgradeValues() {
  const result = await reencryptOldValues();
  if (result.changed) console.log(`[KeyManager] Encrypted ${result.changed} old records with the new key`);
  if (result.failed) console.error(`[KeyManager] ${result.failed} old records could not be read and were left as they are`);
  return result;
}

// ─── Access ──────────────────────────────────────────────────────────────────

function cachedKeys(purpose) {
  const cached = keyCache.get(purpose);
  if (!cached) throw new Error(`Keys not initialized for purpose: ${purpose}`);
  return cached;
}

export const getPublicKey = (purpose = 'user-data') => cachedKeys(purpose).publicKey;
export const getPrivateKey = (purpose = 'user-data') => cachedKeys(purpose).privateKey;

/** The AES-256 key that seals the values in the database. */
export const getDataKey = () => cachedKeys('user-data').dataKey;

/** The RSA keys used before the data key, or null where there never were any. */
export const getLegacyKeys = () => legacyKeys;
