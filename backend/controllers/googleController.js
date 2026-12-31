import User from '../models/User.js';
import RefreshToken from '../models/RefreshToken.js';
import { fetchGoogleProfile, googleAuthUrl, isGoogleOn } from '../config/google.js';
import { fingerprint } from '../crypto/rsa.js';
import { getPublicKey } from '../crypto/keyManager.js';
import { generateSessionToken, verifySessionToken } from '../crypto/sessionToken.js';
import { randomString } from '../crypto/random.js';
import { generateSalt } from '../crypto/sha512.js';
import { asString, isDuplicateError } from '../utils/validation.js';
import { finishFirstStep, safeUserResponse, setAuthCookies } from './authController.js';

// Two signed notes that the browser carries: one for the trip to Google, one
// for a new member who still has to give a phone number and a role.
const TRIP = { cookie: 'googleTrip', purpose: 'google-trip', seconds: 10 * 60 };
const JOIN = { cookie: 'googleJoin', purpose: 'google-join', seconds: 30 * 60 };

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  // The trip ends with a click on Google's page. The browser would hold back
  // a "strict" cookie then.
  sameSite: 'lax',
  path: '/api/auth/google'
});

function leaveNote(res, note, content) {
  const token = generateSessionToken({ ...content, purpose: note.purpose }, 'otp', note.seconds);
  res.cookie(note.cookie, token, { ...cookieOptions(), maxAge: note.seconds * 1000 });
}

function readNote(req, note) {
  try {
    const content = verifySessionToken(req.cookies[note.cookie], 'otp');
    return content.purpose === note.purpose ? content : null;
  } catch {
    return null;
  }
}

const removeNote = (res, note) => res.clearCookie(note.cookie, cookieOptions());

// The page reads the outcome after the #, which no server or log sees
const backToSignIn = (res, outcome, extra = '') => res.redirect(303, `/login#google=${outcome}${extra}`);

// Only a fingerprint of Google's id is stored, like the one for emails
const googleFingerprintOf = (googleId) => fingerprint(`google:${googleId}`, getPublicKey('user-data'));

const findMember = async ({ googleId, email }) =>
  (await User.findOne({ googleFingerprint: { $eq: googleFingerprintOf(googleId) } }))
  || (await User.findOne({ emailFingerprint: { $eq: fingerprint(email, getPublicKey('user-data')) } }));

// Meets the password rules, and nobody ever sees it
const unknownPassword = () => `Aa1!${randomString(40, 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789')}`;

/**
 * Tie an account to Google. If its email was never confirmed, somebody else may
 * have made it and may know its password. Google has just shown whose address
 * it is, so the old password and every session stop working.
 */
async function linkAccount(user, googleId) {
  user.googleFingerprint = googleFingerprintOf(googleId);
  const takeOver = !user.isEmailVerified;
  if (takeOver) {
    user.password = unknownPassword();
    user.passwordSet = false;
    user.isEmailVerified = true;
  }
  await user.save();
  if (takeOver) await RefreshToken.deleteMany({ userId: user._id });
}

// GET /api/auth/google (public): off to Google
export const startGoogle = (req, res) => {
  if (!isGoogleOn()) return backToSignIn(res, 'off');
  const state = generateSalt(24);
  leaveNote(res, TRIP, { state });
  res.redirect(303, googleAuthUrl(state));
};

// GET /api/auth/google/callback (public): back from Google
export const finishGoogle = async (req, res) => {
  const trip = readNote(req, TRIP);
  removeNote(res, TRIP);
  if (!isGoogleOn()) return backToSignIn(res, 'off');
  if (!trip || asString(req.query.state) !== trip.state) return backToSignIn(res, 'expired');
  const code = asString(req.query.code);
  if (!code) return backToSignIn(res, 'cancelled');

  try {
    const profile = await fetchGoogleProfile(code);
    if (!profile.emailVerified) return backToSignIn(res, 'unverified');

    const user = await findMember(profile);
    if (!user) {
      leaveNote(res, JOIN, { googleId: profile.googleId, email: profile.email, name: profile.name });
      return res.redirect(303, '/register/google');
    }
    if (!user.isActive) return backToSignIn(res, 'inactive');
    // The address belongs to another Google account now, so maybe to somebody else
    if (user.googleFingerprint && user.googleFingerprint !== googleFingerprintOf(profile.googleId)) {
      return backToSignIn(res, 'other');
    }
    if (!user.googleFingerprint) await linkAccount(user, profile.googleId);

    const tempToken = await finishFirstStep(req, res, user);
    return tempToken ? backToSignIn(res, 'code', `&token=${encodeURIComponent(tempToken)}`) : backToSignIn(res, 'done');
  } catch (error) {
    console.error('Google sign-in failed:', error.message);
    return backToSignIn(res, 'failed');
  }
};

const TOO_LATE = 'This took too long. Please continue with Google again.';

// GET /api/auth/google/new (public): what Google said about the person who is joining
export const getGoogleJoin = (req, res) => {
  const join = readNote(req, JOIN);
  if (!join) return res.status(400).json({ message: TOO_LATE });
  res.set('Cache-Control', 'no-store').json({ data: { name: join.name, email: join.email } });
};

// POST /api/auth/google/new (public)
export const joinWithGoogle = async (req, res) => {
  try {
    const join = readNote(req, JOIN);
    if (!join) return res.status(400).json({ message: TOO_LATE });
    const name = asString(req.body.name).trim();
    const phone = asString(req.body.phone).trim();
    if (name.length < 2 || name.length > 100) return res.status(400).json({ message: 'Name must be 2-100 characters' });
    if (!phone || phone.length > 30) return res.status(400).json({ message: 'Phone number is required' });
    if (await findMember(join)) return res.status(400).json({ message: 'User already exists with this email' });

    const user = await User.create({
      name,
      phone,
      email: join.email,
      googleFingerprint: googleFingerprintOf(join.googleId),
      role: req.body.role === 'owner' ? 'owner' : 'tenant',
      isEmailVerified: true,
      password: unknownPassword(),
      passwordSet: false
    });
    removeNote(res, JOIN);
    await setAuthCookies(res, user._id, req.ip || '', req.headers['user-agent'] || '');
    res.status(201).json({ message: 'User registered successfully', data: { user: safeUserResponse(user) } });
  } catch (error) {
    if (isDuplicateError(error)) return res.status(400).json({ message: 'User already exists with this email' });
    console.error('Joining with Google failed:', error.message);
    res.status(500).json({ message: 'Server error during registration' });
  }
};
