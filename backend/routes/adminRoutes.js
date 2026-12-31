import express from 'express';
import {
  getOwners,
  getTenants,
  getProperties,
  deleteUserById,
  deletePropertyById,
  getAdminStats,
  getAllReviews,
  deleteReviewById
} from '../controllers/adminController.js';
import { sendAnnouncement, getActivity } from '../controllers/announcementController.js';
import { authenticateToken, authorize } from '../middleware/auth.js';
import { withCurrentAvailability } from '../utils/bookings.js';
import { validateIds } from '../utils/validation.js';

const router = express.Router();

// All admin routes require authentication and admin role
router.use(authenticateToken, authorize('admin'));

// Admin statistics
router.get('/stats', getAdminStats);

// Owner management
router.get('/owners', getOwners);

// Tenant management
router.get('/tenants', getTenants);

// Property management
router.get('/properties', withCurrentAvailability, getProperties);
router.delete('/properties/:id', validateIds('id'), deletePropertyById);

// User management
router.delete('/users/:id', validateIds('id'), deleteUserById);

// Announcements, and the log of what administrators did
router.post('/announcements', sendAnnouncement);
router.get('/activity', getActivity);

// Review management
router.get('/reviews', getAllReviews);
router.delete('/reviews/:id', validateIds('id'), deleteReviewById);

export default router;
