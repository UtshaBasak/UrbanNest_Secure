import mongoose from 'mongoose';
import { encrypt } from '../crypto/rsa.js';
import { cachedDecrypt } from '../crypto/decryptCache.js';
import { getPublicKey, getPrivateKey } from '../crypto/keyManager.js';

// Both texts can contain names and listing titles, so only their encrypted
// copies are stored. Notifications from before that still hold plain text.
const TEXT_FIELDS = ['title', 'message'];
const requiredText = (field) => ({ type: String, required() { return !this[`${field}Encrypted`]; } });

const NotificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: requiredText('title'),
    message: requiredText('message'),
    titleEncrypted: String,
    messageEncrypted: String,
    link: { type: String },
    read: { type: Boolean, default: false },
    meta: { type: Object },
  },
  { timestamps: true }
);

NotificationSchema.pre('save', function () {
  for (const field of TEXT_FIELDS) {
    if (!this.isModified(field) || !this[field]) continue;
    this[`${field}Encrypted`] = encrypt(this[field], getPublicKey('user-data'));
    this[field] = undefined;
  }
});

/**
 * The same notification for many people. insertMany() skips the save hook above,
 * so the text is encrypted here, and only once.
 */
NotificationSchema.statics.sendToAll = function (users, { title, message, link = '', meta = {} }) {
  const key = getPublicKey('user-data');
  const texts = { titleEncrypted: encrypt(title, key), messageEncrypted: encrypt(message, key) };
  return this.insertMany(users.map((user) => ({ user, link, meta, ...texts })));
};

/** Decrypts the texts, so every JSON response is readable. */
NotificationSchema.methods.toJSON = function () {
  const obj = this.toObject();
  for (const field of TEXT_FIELDS) {
    const ciphertext = obj[`${field}Encrypted`];
    if (ciphertext) obj[field] = cachedDecrypt(ciphertext, getPrivateKey('user-data'));
    delete obj[`${field}Encrypted`];
  }
  return obj;
};

// Every open page asks for these twice a minute
NotificationSchema.index({ user: 1, createdAt: -1 });
NotificationSchema.index({ user: 1, read: 1, createdAt: -1 });

export default mongoose.model('Notification', NotificationSchema);
