import express from 'express';
import { body } from 'express-validator';
import {
  register,
  login,
  logout,
  getCurrentUser,
  updateCurrentUser,
  deleteCurrentUser,
  sendOtp,
  verifyOtp,
  verify2FA,
  refreshAccessToken,
  forgotPassword,
  resetPassword,
} from '../controllers/authController.js';
import { startGoogle, finishGoogle, getGoogleJoin, joinWithGoogle } from '../controllers/googleController.js';
import { isGoogleOn } from '../config/google.js';
import { botCheck, turnstileSiteKey } from '../config/turnstile.js';
import { authenticateToken } from '../middleware/auth.js';
import { sensitiveLimiter } from '../middleware/rateLimit.js';
import { requireStrings } from '../utils/validation.js';

const router = express.Router();
router.use(requireStrings('email', 'password', 'newPassword', 'purpose'));

// Validation rules
const registerValidation = [
  body('name').trim().isLength({ min: 2 }).withMessage('Name must be at least 2 characters'),
  body('email')
    .isEmail().withMessage('Please enter a valid email')
    .customSanitizer(v => v?.toLowerCase().trim()),
  body('password').isLength({ min: 12 }).withMessage('Password must be at least 12 characters'),
  body('phone').notEmpty().withMessage('Phone number is required'),
  body('role').optional().isIn(['owner', 'tenant']).withMessage('Invalid role'),
];

const loginValidation = [
  body('email')
    .isEmail().withMessage('Please enter a valid email')
    .customSanitizer(v => v?.toLowerCase().trim()),
  body('password').notEmpty().withMessage('Password is required'),
];

const updateProfileValidation = [
  body('name').optional().trim().isLength({ min: 2 }).withMessage('Name must be at least 2 characters'),
  body('phone').optional().notEmpty().withMessage('Phone number is required'),
  body('profileImage').optional().isString().withMessage('Profile image must be a string'),
];

// Public routes
router.post('/send-otp', botCheck, sendOtp);
router.post('/verify-otp', verifyOtp);
router.post('/register', registerValidation, register);
router.post('/login', loginValidation, botCheck, login);
router.post('/verify-2fa', verify2FA);
router.post('/refresh', refreshAccessToken);
router.post('/forgot-password', botCheck, forgotPassword);
router.post('/reset-password', resetPassword);
router.post('/logout', logout);

// The optional ways to sign in that this site has switched on
router.get('/options', (req, res) => res.json({ data: { google: isGoogleOn(), turnstile: turnstileSiteKey() } }));
router.get('/google', startGoogle);
router.get('/google/callback', finishGoogle);
router.get('/google/new', getGoogleJoin);
router.post('/google/new', joinWithGoogle);

// Protected routes
router.get('/me', authenticateToken, getCurrentUser);
router.put('/me', authenticateToken, updateProfileValidation, updateCurrentUser);
router.delete('/me', sensitiveLimiter, authenticateToken, deleteCurrentUser);

export default router;
