import mongoose from 'mongoose';
import { encrypt, fingerprint } from '../crypto/rsa.js';
import { cachedDecrypt as decrypt } from '../crypto/decryptCache.js';
import { getPublicKey, getPrivateKey } from '../crypto/keyManager.js';
import { sha512Hex, generateSalt } from '../crypto/sha512.js';
import { isEmailLike } from '../utils/validation.js';
import { wipeEncryptedPlaintext } from '../utils/plaintext.js';

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_MS = 30 * 60 * 1000;

const userSchema = new mongoose.Schema({
  // ── Plaintext PII fields ──────────────────────────────────────────────────
  // These are NEVER returned in DB queries (select:false) and are immediately
  // $unset from MongoDB by the post('save') hook. They exist in Mongoose only
  // long enough for the pre('save') encryption hook to run.
  name: {
    type: String,
    trim: true,
    minlength: [2, 'Name must be at least 2 characters long'],
    select: false   // never returned from DB queries
  },
  email: {
    type: String,
    lowercase: true,
    validate: { validator: (v) => !v || isEmailLike(v), message: 'Please enter a valid email' },
    select: false   // never returned from DB queries; lookup via emailFingerprint
  },
  phone: {
    type: String,
    select: false   // never returned from DB queries
  },

  // ── Encrypted PII fields (the only PII persisted in MongoDB) ─────────────
  nameEncrypted:     { type: String, default: '' },
  emailEncrypted:    { type: String, default: '' },
  // emailFingerprint is a deterministic RSA token used for safe equality-lookup
  emailFingerprint:  { type: String, default: '', index: true, unique: true, sparse: true },
  phoneEncrypted:    { type: String, default: '' },

  // ── Auth fields ───────────────────────────────────────────────────────────
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters long'],
    select: false
  },
  passwordSalt: { type: String, default: '', select: false },
  // False while nobody knows the password (joined with Google)
  passwordSet: { type: Boolean, default: true },
  // RSA fingerprint of the id at Google. Missing without Google sign-in.
  googleFingerprint: { type: String },

  // ── Profile & role ────────────────────────────────────────────────────────
  role: {
    type: String,
    enum: ['admin', 'owner', 'tenant'],
    default: 'tenant'
  },
  profileImage: { type: String, default: '' },
  favourites: [
    {
      itemId:   { type: mongoose.Schema.Types.ObjectId, required: true },
      itemType: { type: String, enum: ['owner', 'property'], required: true },
      addedAt:  { type: Date, default: Date.now }
    }
  ],

  // ── Status flags ──────────────────────────────────────────────────────────
  isActive:          { type: Boolean, default: true },
  isEmailVerified:   { type: Boolean, default: false },
  emailUpdates:      { type: Boolean, default: true }, // news about bookings by email
  twoFactorEnabled:  { type: Boolean, default: false },
  passwordChangedAt: { type: Date,    default: null },
  failedLoginAttempts: { type: Number, default: 0, select: false },
  lockUntil:         { type: Date,    default: null, select: false },
  isEncrypted:       { type: Boolean, default: false },
}, { timestamps: true });

// ─── Pre-save: Password hashing ───────────────────────────────────────────────
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  const salt = generateSalt(16); // fixed-length hex salt
  this.passwordSalt = salt;
  const digest = sha512Hex(this.password + salt);
  this.password = digest;
  this.passwordChangedAt = new Date();
});

// ─── Pre-save: RSA encryption of PII ─────────────────────────────────────────
userSchema.pre('save', async function () {
  const piiChanged = this.isModified('name') || this.isModified('email') || this.isModified('phone');
  if (!piiChanged) return;

  let pubKey;
  try {
    pubKey = getPublicKey('user-data');
  } catch (e) {
    // Fail fast: do NOT allow plaintext PII to be persisted when keys are unavailable
    throw new Error('Encryption keys unavailable; cannot save PII at this time');
  }

  try {
    if (this.isModified('name') && this.name) {
      this.nameEncrypted = encrypt(this.name, pubKey);
      // Remove plaintext before the document is written to the database
      this.name = undefined;
    }
    if (this.isModified('email') && this.email) {
      this.emailEncrypted = encrypt(this.email, pubKey);
      this.emailFingerprint = fingerprint(this.email.toLowerCase(), pubKey);
      this.email = undefined;
    }
    if (this.isModified('phone') && this.phone) {
      this.phoneEncrypted = encrypt(this.phone, pubKey);
      this.phone = undefined;
    } else if (this.phone === '' || this.phone === null) {
      // Cleared by the user: the encrypted copy has to go as well
      this.phoneEncrypted = '';
      this.phone = undefined;
    }
    this.isEncrypted = true;
  } catch (err) {
    console.error('[User] RSA encryption error during save:', err.message);
    throw err;
  }
});

// ─── Post-save: Wipe plaintext PII from MongoDB immediately ──────────────────
// After every save the plaintext name/email/phone are removed from the
// database document so that only the encrypted ciphertext remains on disk.
// A field that was never encrypted (old records) is left for the migration.
userSchema.post('save', async function () {
  try {
    await wipeEncryptedPlaintext(this.constructor.collection, this._id, ['name', 'email', 'phone']);
  } catch (err) {
    console.error('[User] Failed to wipe plaintext PII after save:', err.message);
  }
});

// ─── Instance methods ─────────────────────────────────────────────────────────

userSchema.methods.comparePassword = async function (candidatePassword) {
  const salt = this.passwordSalt || '';
  const combined = salt ? candidatePassword + salt : candidatePassword;
  const digest = sha512Hex(combined);
  return digest === this.password;
};

userSchema.methods.isLocked = function () {
  return this.lockUntil && this.lockUntil > new Date();
};

/**
 * Count a login attempt before its password is checked, in one database step,
 * so attempts that arrive together cannot overwrite each other's count. The
 * fifth attempt sets the lock; a correct password then clears it again.
 * Returns false when the account is already locked.
 */
userSchema.methods.countLoginAttempt = async function () {
  const now = new Date();
  const attempts = {
    // An expired lock starts a new count
    $cond: [{ $ne: [{ $ifNull: ['$lockUntil', null] }, null] }, 1, { $add: [{ $ifNull: ['$failedLoginAttempts', 0] }, 1] }]
  };
  const { modifiedCount } = await this.constructor.updateOne(
    { _id: this._id, $or: [{ lockUntil: null }, { lockUntil: { $lte: now } }] },
    [
      { $set: { failedLoginAttempts: attempts } },
      {
        $set: {
          lockUntil: {
            $cond: [
              { $gte: ['$failedLoginAttempts', MAX_LOGIN_ATTEMPTS] },
              new Date(now.getTime() + LOCK_MS),
              null
            ]
          }
        }
      }
    ],
    { updatePipeline: true }
  );
  return modifiedCount === 1;
};

userSchema.methods.resetLoginAttempts = async function () {
  await this.constructor.updateOne({ _id: this._id }, { failedLoginAttempts: 0, lockUntil: null });
};

userSchema.methods.isPasswordExpired = function () {
  if (!this.passwordChangedAt || this.passwordSet === false) return false;
  return (Date.now() - this.passwordChangedAt.getTime()) > 90 * 24 * 60 * 60 * 1000;
};

/**
 * Decrypt PII from the encrypted fields and return a sanitised plain object.
 * Sensitive auth fields and raw encrypted blobs are stripped from the result.
 * Pass `{ contact: false }` where the email and phone are not shown, so they
 * are not decrypted for nothing.
 */
userSchema.methods.getDecryptedData = function ({ contact = true } = {}) {
  const obj = this.toObject();
  if (this.isEncrypted) {
    try {
      const privKey = getPrivateKey('user-data');
      if (this.nameEncrypted)  obj.name  = decrypt(this.nameEncrypted,  privKey);
      if (contact && this.emailEncrypted) obj.email = decrypt(this.emailEncrypted, privKey);
      if (contact && this.phoneEncrypted) obj.phone = decrypt(this.phoneEncrypted, privKey);
    } catch (e) {
      console.error('[User] Decryption error:', e.message);
    }
  }
  // Strip fields that must never leave the server
  delete obj.password;
  delete obj.passwordSalt;
  delete obj.nameEncrypted;
  delete obj.emailEncrypted;
  delete obj.emailFingerprint;
  delete obj.googleFingerprint;
  delete obj.phoneEncrypted;
  delete obj.lockUntil;
  delete obj.failedLoginAttempts;
  return obj;
};

/**
 * toJSON — automatically decrypts PII so that every JSON response (including
 * nested populate results) returns readable name / email / phone.
 */
userSchema.methods.toJSON = function () {
  return this.getDecryptedData();
};

userSchema.index(
  { googleFingerprint: 1 },
  { unique: true, partialFilterExpression: { googleFingerprint: { $type: 'string' } } }
);
userSchema.index({ role: 1, isActive: 1, createdAt: -1, _id: -1 });

export default mongoose.model('User', userSchema);