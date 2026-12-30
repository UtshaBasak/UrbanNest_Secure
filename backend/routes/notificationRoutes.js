import express from 'express';
import { authenticateToken } from '../middleware/auth.js';
import { getMyNotifications, markAsRead, markAsUnread, markAllAsRead, markAllAsUnread, deleteNotification } from '../controllers/notificationController.js';

import { validateIds } from '../utils/validation.js';

const router = express.Router();

// All routes require auth
router.get('/my', authenticateToken, getMyNotifications);
router.put('/:id/read', authenticateToken, validateIds('id'), markAsRead);
router.put('/:id/unread', authenticateToken, validateIds('id'), markAsUnread);
router.put('/read-all', authenticateToken, markAllAsRead);
router.put('/unread-all', authenticateToken, markAllAsUnread);
router.delete('/:id', authenticateToken, validateIds('id'), deleteNotification);

export default router;
