import '../../config/env.js';
import mongoose from 'mongoose';
import connectDB from '../../config/db.js';
import User from '../../models/User.js';
import Otp from '../../models/Otp.js';
import { initializeAllKeys, getPublicKey } from '../../crypto/keyManager.js';
import { fingerprint } from '../../crypto/rsa.js';
import { decryptField } from '../../crypto/fieldCrypto.js';

const PII_FIELDS = ['name', 'email', 'phone'];

async function migrate() {
  let failures = 0;
  try {
    await connectDB();
    console.log('[migratePlaintext] Connected to DB');

    // Ensure RSA keys are available
    await initializeAllKeys();
    const pubKey = getPublicKey('user-data');

    const userColl = mongoose.connection.collection('users');
    // Drop any index that references the plaintext `email` field
    const userIndexes = await userColl.indexes();
    for (const idx of userIndexes) {
      if (idx.key && (idx.key.email === 1 || idx.key.email === -1)) {
        try {
          console.log('[migratePlaintext] Dropping index on `email`:', idx.name);
          await userColl.dropIndex(idx.name);
        } catch (e) {
          console.error('[migratePlaintext] Failed to drop index', idx.name, e.message || e);
        }
      }
    }

    // Ensure unique index on emailFingerprint exists
    try {
      await userColl.createIndex({ emailFingerprint: 1 }, { unique: true, sparse: true });
      console.log('[migratePlaintext] Ensured unique index on emailFingerprint');
    } catch (e) {
      failures++;
      console.error('[migratePlaintext] Could not create emailFingerprint index:', e.message || e);
    }

    // Find users that still have plaintext name/email/phone stored. These
    // fields are hidden from queries by default, so ask for them by name.
    const cursor = User.find({ $or: PII_FIELDS.map((field) => ({ [field]: { $exists: true, $nin: ['', null] } })) })
      .select(PII_FIELDS.map((field) => `+${field}`).join(' '))
      .cursor();

    let count = 0;
    for await (const user of cursor) {
      try {
        // Encrypt every field that has no encrypted copy yet. Marking it as
        // changed is what makes the pre-save hook pick it up. A field that is
        // already encrypted keeps its newer encrypted value.
        if (user.email) user.email = user.email.toLowerCase();
        for (const field of PII_FIELDS) {
          if (!user[field]) continue;
          if (user[`${field}Encrypted`]) user[field] = undefined;
          else user.markModified(field);
        }
        if (user.emailEncrypted && !user.emailFingerprint) {
          user.emailFingerprint = fingerprint(decryptField(user.emailEncrypted), pubKey);
        }
        // Old records may break newer validation rules; keep their data anyway
        await user.save({ validateBeforeSave: false });
        console.log('[migratePlaintext] Encrypted & wiped plaintext for', String(user._id));
        count++;
      } catch (err) {
        failures++;
        console.error('[migratePlaintext] Failed processing user', String(user._id), err.message || err);
      }
    }

    console.log('[migratePlaintext] Processed users:', count);

    // Migrate OTP documents: convert `email` -> `emailFingerprint`
    const otpColl = mongoose.connection.collection('otps');
    const otpsWithEmail = await otpColl.find({ email: { $exists: true } }).toArray();
    let otpCount = 0;
    for (const doc of otpsWithEmail) {
      try {
        if (!doc.email) continue;
        const fp = fingerprint(doc.email.toLowerCase(), pubKey);
        await otpColl.updateOne({ _id: doc._id }, { $set: { emailFingerprint: fp }, $unset: { email: '' } });
        otpCount++;
      } catch (err) {
        failures++;
        console.error('[migratePlaintext] Failed OTP doc', String(doc._id), err.message || err);
      }
    }
    console.log('[migratePlaintext] Migrated OTP docs:', otpCount);

    // Ensure OTP index
    try {
      await otpColl.createIndex({ emailFingerprint: 1, purpose: 1 });
      console.log('[migratePlaintext] Ensured OTP index on emailFingerprint+purpose');
    } catch (e) {
      console.error('[migratePlaintext] Could not create OTP index:', e.message || e);
    }

    if (failures > 0) {
      console.error(`[migratePlaintext] Finished with ${failures} failure(s). Failed records keep their plaintext.`);
      process.exitCode = 1;
    } else {
      console.log('[migratePlaintext] Migration complete. Verify data in MongoDB.');
    }
  } catch (err) {
    console.error('[migratePlaintext] Migration failed:', err.message || err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

void migrate();
