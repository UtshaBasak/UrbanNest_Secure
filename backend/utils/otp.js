import Otp from '../models/Otp.js';
import { sha512Hex } from '../crypto/sha512.js';
import { randomDigits } from '../crypto/random.js';
import { sendOtpEmail } from '../config/emailService.js';

export const MAX_OTP_ATTEMPTS = 5;

export const generateOtp = () => randomDigits(6);

// OTPs are stored only as a SHA-512 digest. The purpose and account are part of
// the input, but there is no random salt.
const hashOtp = (otp, emailFingerprint, purpose) => sha512Hex(`${purpose}|${emailFingerprint}|${String(otp)}`);

/**
 * Replace any pending code for this email + purpose with a new one and email it.
 * If the email cannot be sent the code is removed again, so the user can retry
 * at once instead of waiting for a code that never arrives.
 * `userId` binds the code to an account (used for email changes).
 */
export async function sendOtp({ email, emailFingerprint, purpose, userId = null }) {
  const otp = generateOtp();
  await Otp.deleteMany({ emailFingerprint: { $eq: emailFingerprint }, purpose: { $eq: purpose } });
  const record = await Otp.create({ emailFingerprint, purpose, userId, otp: hashOtp(otp, emailFingerprint, purpose) });
  try {
    await sendOtpEmail(email, otp, purpose);
  } catch (error) {
    await Otp.deleteOne({ _id: record._id });
    throw error;
  }
}

/**
 * Check a submitted code. Returns { ok: true, record } or { ok: false, message }.
 * Wrong guesses are counted and the code is destroyed after MAX_OTP_ATTEMPTS,
 * so a 6-digit code cannot be brute-forced. A successful check consumes it.
 */
export async function consumeOtp({ emailFingerprint, purpose, otp, userId }) {
  const filter = { emailFingerprint: { $eq: String(emailFingerprint) }, purpose: { $eq: String(purpose) } };
  if (userId) filter.userId = { $eq: userId };
  if (typeof otp !== 'string' && typeof otp !== 'number') {
    return { ok: false, message: 'Invalid verification code' };
  }
  // Count the guess before looking at it, in one database step. Requests that
  // arrive together would otherwise all read the same count.
  const record = await Otp.findOneAndUpdate(
    { ...filter, attempts: { $lt: MAX_OTP_ATTEMPTS } },
    { $inc: { attempts: 1 } },
    { returnDocument: 'after' }
  );
  if (!record) return { ok: false, message: 'No verification code found. Please request a new one.' };
  if (record.expiresAt < new Date()) {
    await Otp.deleteOne({ _id: record._id });
    return { ok: false, message: 'Code has expired. Please request a new one.' };
  }
  if (record.otp !== hashOtp(otp, emailFingerprint, purpose)) {
    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      await Otp.deleteOne({ _id: record._id });
      return { ok: false, message: 'Too many incorrect attempts. Please request a new code.' };
    }
    return { ok: false, message: 'Invalid verification code' };
  }
  // Only the request that really removes the code may use it
  const { deletedCount } = await Otp.deleteOne({ _id: record._id });
  if (deletedCount !== 1) return { ok: false, message: 'No verification code found. Please request a new one.' };
  return { ok: true, record };
}
