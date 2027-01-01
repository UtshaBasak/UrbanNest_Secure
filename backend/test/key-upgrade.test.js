import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { testDatabaseUri } from './helpers/env.js';
import { encrypt, fingerprint, generateKeyPair, keySize, serializeKey } from '../crypto/rsa.js';
import { deriveSharedSecret, generateECCKeyPair } from '../crypto/ecc.js';
import { sha512Hex } from '../crypto/sha512.js';
import { decryptField, encryptField } from '../crypto/fieldCrypto.js';
import { bytesToHex, hexToBytes, isSealed } from '../crypto/seal.js';
import { getPublicKey, initializeAllKeys, upgradeValues } from '../crypto/keyManager.js';
import { randomString } from '../crypto/random.js';
import { passwordCost } from '../crypto/passwords.js';
import User from '../models/User.js';
import Property from '../models/Property.js';
import Notification from '../models/Notification.js';

const collection = (name) => mongoose.connection.collection(name);
const old = generateKeyPair(512);
passwordCost.logN = 4;
const known = randomString(20, 'abcdefghijklmnopqrstuvwxyz'); // made up for each run
const withOldKey = (text) => encrypt(text, old.publicKey);

/** Stores keys the way earlier versions did: 512 bits, wrapped with XOR. */
async function storeOldKeys() {
  const server = generateECCKeyPair();
  const store = (purpose, publicKey, privateKey, ecc) => (
    collection('keystores').insertOne({ purpose, publicKey, privateKey, ecc, version: 1, rotatedAt: new Date() })
  );
  await store('server-ecc', JSON.stringify(server.publicKey), server.privateKey.toString(), { server: true });
  for (const purpose of ['user-data', 'otp', 'session']) {
    const pair = purpose === 'user-data' ? old : generateKeyPair(512);
    const once = generateECCKeyPair();
    const key = hexToBytes(sha512Hex(deriveSharedSecret(server.privateKey, once.publicKey)).slice(0, 64));
    const text = new TextEncoder().encode(serializeKey(pair.privateKey));
    const wrapped = bytesToHex(text.map((byte, i) => byte ^ key[i % key.length]));
    await store(purpose, serializeKey(pair.publicKey), wrapped, { public: once.publicKey, privateWrapped: true });
  }
}

const userId = new mongoose.Types.ObjectId();
const oldUser = (fields) => ({
  nameEncrypted: withOldKey('Karim'),
  emailEncrypted: withOldKey('Karim@example.com'),
  emailFingerprint: fingerprint('karim@example.com', old.publicKey),
  phoneEncrypted: '',
  password: sha512Hex(`${known}salt`),
  passwordSalt: 'salt',
  isEncrypted: true,
  isActive: true,
  role: 'owner',
  ...fields
});

before(async () => {
  await mongoose.connect(testDatabaseUri(), { serverSelectionTimeoutMS: 5000 });
  await Promise.all([User.init(), Property.init(), Notification.init()]);
  await storeOldKeys();
  await collection('users').insertOne(oldUser({
    _id: userId, googleFingerprint: fingerprint('google:123456789012345678901', old.publicKey)
  }));
  await collection('properties').insertOne({
    owner: userId,
    isEncrypted: true,
    isActive: true,
    titleEncrypted: withOldKey('ফ্ল্যাট in Gulshan'),
    descriptionEncrypted: withOldKey('A long description. '.repeat(20)),
    priceEncrypted: withOldKey('40000'),
    amenitiesEncrypted: withOldKey('["Lift"]')
  });
  await collection('notifications').insertMany([
    { user: userId, title: 'Plain title', message: 'Plain message' },
    { user: userId, title: 'Flag title', message: 'Flag message', titleEncrypted: false, messageEncrypted: true },
    { user: userId, titleEncrypted: withOldKey('Old title'), messageEncrypted: withOldKey('Old message') }
  ]);
  await collection('conversations').insertMany([
    { participants: [userId], eccPrivateKey: `rsa:${withOldKey('12345')}` },
    { participants: [userId], eccPrivateKey: '67890' },
    { participants: [userId], eccPrivateKey: null }
  ]);
});
after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('old keys are replaced by 2048-bit ones and everything stays readable', async () => {
  const { changed, failed } = await initializeAllKeys();
  assert.equal(failed, 0);
  assert.ok(changed >= 5);

  for (const purpose of ['user-data', 'otp', 'session']) assert.equal(keySize(getPublicKey(purpose)), 2048);
  const user = (await User.findById(userId)).getDecryptedData();
  assert.deepEqual([user.name, user.email], ['Karim', 'Karim@example.com']);
  const [listing] = (await Property.find()).map((p) => p.toJSON());
  assert.deepEqual([listing.title, listing.price, listing.amenities], ['ফ্ল্যাট in Gulshan', 40000, ['Lift']]);
  assert.equal(listing.description, 'A long description. '.repeat(20));
  const texts = (await Notification.find()).map((n) => n.toJSON()).map((n) => `${n.title}/${n.message}`).sort();
  assert.deepEqual(texts, ['Flag title/Flag message', 'Old title/Old message', 'Plain title/Plain message']);
  const chatKeys = (await collection('conversations').find({}, { sort: { _id: 1 } }).toArray()).map((c) => c.eccPrivateKey);
  assert.deepEqual(chatKeys.map((key) => key && decryptField(key)), ['12345', '67890', null]);
});

test('people are still found by email and by their Google account', async () => {
  const key = getPublicKey('user-data');
  const { emailFingerprint, googleFingerprint } = await collection('users').findOne({ _id: userId });
  assert.equal(emailFingerprint, fingerprint('karim@example.com', key));
  assert.equal(googleFingerprint, fingerprint('google:123456789012345678901', key));
});

test('an old password still works, and its hash is a slow one now', async () => {
  const user = await User.findById(userId).select('+password +passwordSalt');
  assert.match(user.password, /^scrypt:/);
  assert.equal(await user.comparePassword(known), true);
  assert.equal(await user.comparePassword(`${known}x`), false);
});

test('nothing stays behind in the old form', async () => {
  for (const name of ['users', 'properties', 'notifications']) {
    for (const doc of await collection(name).find().toArray()) {
      const values = Object.entries(doc).filter(([field, value]) => field.endsWith('Encrypted') && typeof value === 'string' && value);
      assert.ok(values.length > 0);
      for (const [field, value] of values) assert.ok(isSealed(value), `${name}.${field}`);
      assert.equal(name === 'notifications' && 'title' in doc, false);
    }
  }
  assert.ok(isSealed((await collection('keystores').findOne({ purpose: 'user-data' })).privateKey));
  assert.deepEqual(await upgradeValues(), { changed: 0, failed: 0 });
});

test('a record that the previous version wrote during the change is picked up later', async () => {
  const { insertedId } = await collection('users').insertOne(oldUser({
    nameEncrypted: withOldKey('Late'),
    emailEncrypted: withOldKey('late@example.com'),
    emailFingerprint: fingerprint('late@example.com', old.publicKey)
  }));
  assert.equal((await User.findById(insertedId)).getDecryptedData().name, 'Late');
  // Its details and its password are two steps
  assert.deepEqual(await upgradeValues(), { changed: 2, failed: 0 });
  assert.equal((await collection('users').findOne({ _id: insertedId })).emailFingerprint,
    fingerprint('late@example.com', getPublicKey('user-data')));
});

test('a value of an unknown key is reported and left alone', async (t) => {
  t.mock.method(console, 'error', () => {});
  const nameEncrypted = encrypt('Lost', generateKeyPair(512).publicKey);
  const { insertedId } = await collection('users').insertOne({ nameEncrypted, emailFingerprint: 'made-up', isEncrypted: true });
  assert.deepEqual(await upgradeValues(), { changed: 0, failed: 1 });
  assert.equal((await collection('users').findOne({ _id: insertedId })).nameEncrypted, nameEncrypted);
});

test('equal texts look different, and a changed value is refused', () => {
  const sealed = encryptField('Gulshan');
  assert.notEqual(encryptField('Gulshan'), sealed);
  const changed = sealed.slice(0, -1) + (sealed.endsWith('0') ? '1' : '0');
  assert.throws(() => decryptField(changed), /authentication/);
});
