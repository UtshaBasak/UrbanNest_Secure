import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import Property from '../models/Property.js';
import UserRating from '../models/UserRating.js';
import { logAdminAction } from '../utils/activity.js';
import { isValidId, parsePagination } from '../utils/validation.js';

// Helper: verify rater is allowed to rate ratee under context.
// context 'owner' = tenant rating an owner; 'tenant' = owner rating a tenant.
// Requires an approved or completed booking that connects the two users.
async function canRate(raterId, rateeId, context) {
  if (!raterId || !isValidId(String(rateeId)) || raterId.toString() === rateeId.toString()) return false;
  const ownerId = context === 'owner' ? rateeId : raterId;
  const tenantId = context === 'tenant' ? rateeId : raterId;
  const ownerProperties = await Property.find({ owner: { $eq: ownerId } }).distinct('_id');
  if (!ownerProperties.length) return false;
  const booking = await Booking.exists({
    tenant: { $eq: tenantId },
    property: { $in: ownerProperties },
    status: { $in: ['approved', 'completed'] }
  });
  return !!booking;
}

// @desc Create or update a user rating (allows updating an existing rating)
// @route POST /api/ratings
// @access Private
export const createRating = async (req, res) => {
  try {
    const { rateeId, rating, comment = '', context } = req.body;
    if (!rateeId || rating === undefined || !context) {
      return res.status(400).json({ message: 'rateeId, rating, and context are required' });
    }
    if (!isValidId(rateeId)) {
      return res.status(400).json({ message: 'Invalid rateeId' });
    }
    if (!['owner', 'tenant'].includes(context)) {
      return res.status(400).json({ message: 'Invalid context' });
    }
    const ratingValue = Number(rating);
    if (!Number.isInteger(ratingValue) || ratingValue < 1 || ratingValue > 5) {
      return res.status(400).json({ message: 'Rating must be a whole number from 1 to 5' });
    }
    if (typeof comment !== 'string' || comment.length > 500) {
      return res.status(400).json({ message: 'Comment must be at most 500 characters' });
    }
    const raterId = req.user._id;

    // Validate allowed relation (must have an approved booking linking rater and ratee)
    const ok = await canRate(raterId, rateeId, context);
    if (!ok) return res.status(403).json({ message: 'Not allowed to rate this user' });

    // Create or update existing rating by this rater for this ratee/context
    const ratingFilter = { ratee: { $eq: rateeId }, rater: raterId, context: { $eq: context } };
    const existing = await UserRating.exists(ratingFilter);
    const updated = await UserRating.findOneAndUpdate(
      ratingFilter,
      { $set: { rating: ratingValue, comment: comment.trim() } },
      { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, runValidators: true }
    );
    const status = existing ? 200 : 201;
    res.status(status).json({ data: { rating: updated, updated: !!existing } });
  } catch (error) {
    console.error('Create rating error:', error);
    res.status(500).json({ message: 'Server error while creating rating' });
  }
};

// @desc Check if current user can rate target user for a context
// @route GET /api/ratings/can-rate?rateeId=&context=
// @access Private
export const canRateCheck = async (req, res) => {
  try {
    const { rateeId, context } = req.query;
    if (!rateeId || !context) {
      return res.status(400).json({ message: 'rateeId and context are required' });
    }
    if (!['owner', 'tenant'].includes(context)) {
      return res.status(400).json({ message: 'Invalid context' });
    }
    const raterId = req.user.id || req.user._id;
    const ok = await canRate(raterId, rateeId, context);
    return res.json({ data: { canRate: !!ok } });
  } catch (error) {
    console.error('canRateCheck error:', error);
    res.status(500).json({ message: 'Server error while checking rating permission' });
  }
};

// @desc Get rating summary for a user
// @route GET /api/ratings/:userId/summary
// @access Public
export const getRatingSummary = async (req, res) => {
  try {
    const userId = req.params.userId;
    const groups = await UserRating.aggregate([
      { $match: { ratee: new mongoose.Types.ObjectId(userId) } },
      { $group: { _id: '$context', avg: { $avg: '$rating' }, count: { $sum: 1 } } }
    ]);
    const summary = { owner: { avg: 0, count: 0 }, tenant: { avg: 0, count: 0 } };
    for (const g of groups) {
      if (g._id === 'owner') { summary.owner = { avg: g.avg || 0, count: g.count || 0 }; }
      if (g._id === 'tenant') { summary.tenant = { avg: g.avg || 0, count: g.count || 0 }; }
    }
    res.json({ data: { summary } });
  } catch (error) {
    console.error('Get rating summary error:', error);
    res.status(500).json({ message: 'Server error while fetching rating summary' });
  }
};

// @desc List ratings for a user (optional)
// @route GET /api/ratings/:userId
// @access Public
export const listRatings = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 20 });
    const userId = req.params.userId;
    const ratings = await UserRating.find({ ratee: userId })
      .populate('rater', 'nameEncrypted profileImage role isEncrypted')
      .sort({ createdAt: -1 })
      .limit(limit)
      .skip(skip);
    const total = await UserRating.countDocuments({ ratee: userId });
    res.json({ data: { ratings, pagination: { total, page, pages: Math.ceil(total / limit) } } });
  } catch (error) {
    console.error('List ratings error:', error);
    res.status(500).json({ message: 'Server error while listing ratings' });
  }
};

// @desc Delete user rating
// @route DELETE /api/ratings/:id
// @access Private (Rating author, Admin)
export const deleteRating = async (req, res) => {
  try {
    const rating = await UserRating.findById(req.params.id);

    if (!rating) {
      return res.status(404).json({ message: 'Rating not found' });
    }

    // Check permissions: rating author or admin
    const isAuthor = rating.rater.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isAuthor && !isAdmin) {
      return res.status(403).json({ message: 'Access denied' });
    }

    await UserRating.findByIdAndDelete(req.params.id);
    await logAdminAction(req, 'review_deleted');

    res.json({ message: 'Rating deleted successfully', data: { id: req.params.id } });

  } catch (error) {
    console.error('Delete rating error:', error);
    res.status(500).json({ message: 'Server error while deleting rating' });
  }
};
