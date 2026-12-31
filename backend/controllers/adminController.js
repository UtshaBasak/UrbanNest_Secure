import User from '../models/User.js';
import Property from '../models/Property.js';
import UserRating from '../models/UserRating.js';
import mongoose from 'mongoose';
import { logAdminAction } from '../utils/activity.js';
import { deleteUserCompletely, deletePropertyCompletely } from '../utils/deleteData.js';
import { parsePagination, asString } from '../utils/validation.js';
import { mapWithoutBlocking } from '../utils/mapWithoutBlocking.js';

/**
 * One page of decrypted documents, newest first. Names, titles and the like are
 * encrypted, so only a search has to load everything and filter in memory;
 * otherwise the database picks the page.
 */
async function decryptedPage(find, Model, query, { skip, limit }, matches) {
  const newestFirst = find().sort({ createdAt: -1, _id: -1 });
  const decryptAll = (docs) => mapWithoutBlocking(docs, (doc) => doc.toJSON());
  if (!matches) {
    const [docs, total] = await Promise.all([newestFirst.skip(skip).limit(limit), Model.countDocuments(query)]);
    return { paged: await decryptAll(docs), total };
  }
  const found = (await decryptAll(await newestFirst)).filter((item) => matches(item));
  return { paged: found.slice(skip, skip + limit), total: found.length };
}

const textMatcher = (search, values) => {
  const wanted = search.toLowerCase();
  return wanted ? (item) => values(item).some((v) => typeof v === 'string' && v.toLowerCase().includes(wanted)) : null;
};

// @desc Get all owners with search functionality
// @route GET /api/admin/owners
// @access Private (Admin only)
export const getOwners = async (req, res) => {
  try {
    const { page: pageNum, limit: limitNum, skip } = parsePagination(req.query, { defaultLimit: 20 });
    const search = asString(req.query.search).trim();
    // Switched-off accounts are included, so they can be switched on again
    const query = { role: 'owner' };

    // Name, email and phone are encrypted, so a search runs after decryption
    const { paged, total } = await decryptedPage(
      () => User.find(query), User, query, { skip, limit: limitNum },
      textMatcher(search, (u) => [u.name, u.email, u.phone])
    );
    const ownerIds = paged.map(o => o._id);

    // Get rating summaries for owners
    let ratings = [];
    if (ownerIds.length) {
      ratings = await UserRating.aggregate([
        { $match: { ratee: { $in: ownerIds.map(id => new mongoose.Types.ObjectId(String(id))) }, context: 'owner' } },
        { $group: { _id: '$ratee', avgRating: { $avg: '$rating' }, ratingCount: { $sum: 1 } } }
      ]);
    }
    const ratingsMap = new Map(ratings.map(r => [r._id.toString(), r]));

    // Get property counts for each owner
    const propertyCounts = await Property.aggregate([
      { $match: { owner: { $in: ownerIds.map(id => new mongoose.Types.ObjectId(String(id))) }, isActive: true } },
      { $group: { _id: '$owner', propertyCount: { $sum: 1 } } }
    ]);
    const propertyCountsMap = new Map(propertyCounts.map(p => [p._id.toString(), p.propertyCount]));

    const ownersWithDetails = paged.map(owner => ({
      ...owner,
      avgRating:     ratingsMap.get(String(owner._id))?.avgRating     || 0,
      ratingCount:   ratingsMap.get(String(owner._id))?.ratingCount   || 0,
      propertyCount: propertyCountsMap.get(String(owner._id))         || 0,
    }));

    res.json({
      data: {
        owners: ownersWithDetails,
        pagination: { total, page: pageNum, pages: Math.ceil(total / limitNum), limit: limitNum }
      }
    });

  } catch (error) {
    console.error('Get owners error:', error);
    res.status(500).json({ message: 'Server error while fetching owners' });
  }
};

// @desc Get all tenants with search functionality
// @route GET /api/admin/tenants
// @access Private (Admin only)
export const getTenants = async (req, res) => {
  try {
    const { page: pageNum, limit: limitNum, skip } = parsePagination(req.query, { defaultLimit: 20 });
    const search = asString(req.query.search).trim();
    const query = { role: 'tenant' };

    // Name, email and phone are encrypted, so a search runs after decryption
    const { paged, total } = await decryptedPage(
      () => User.find(query), User, query, { skip, limit: limitNum },
      textMatcher(search, (u) => [u.name, u.email, u.phone])
    );
    const tenantIds = paged.map(t => t._id);

    // Get rating summaries for tenants
    let ratings = [];
    if (tenantIds.length) {
      ratings = await UserRating.aggregate([
        { $match: { ratee: { $in: tenantIds.map(id => new mongoose.Types.ObjectId(String(id))) }, context: 'tenant' } },
        { $group: { _id: '$ratee', avgRating: { $avg: '$rating' }, ratingCount: { $sum: 1 } } }
      ]);
    }
    const ratingsMap = new Map(ratings.map(r => [r._id.toString(), r]));

    const tenantsWithDetails = paged.map(tenant => ({
      ...tenant,
      avgRating:   ratingsMap.get(String(tenant._id))?.avgRating   || 0,
      ratingCount: ratingsMap.get(String(tenant._id))?.ratingCount || 0,
    }));

    res.json({
      data: {
        tenants: tenantsWithDetails,
        pagination: { total, page: pageNum, pages: Math.ceil(total / limitNum), limit: limitNum }
      }
    });

  } catch (error) {
    console.error('Get tenants error:', error);
    res.status(500).json({ message: 'Server error while fetching tenants' });
  }
};

// @desc Get all properties with search functionality
// @route GET /api/admin/properties
// @access Private (Admin only)
export const getProperties = async (req, res) => {
  try {
    const { page: pageNum, limit: limitNum, skip } = parsePagination(req.query, { defaultLimit: 20 });
    const search = asString(req.query.search).trim();
    const query = { isActive: true };

    // Title, description and location are encrypted, so a search runs after
    // decryption (a database regex could never match)
    const { paged: properties, total } = await decryptedPage(
      () => Property.find(query)
        .slice('images', 1)
        .populate('owner', 'nameEncrypted emailEncrypted phoneEncrypted profileImage isEncrypted'),
      Property, query, { skip, limit: limitNum },
      textMatcher(search, (p) => [p.title, p.description, p.location, p.propertyId, p.owner?.name, p.owner?.email])
    );

    res.json({
      data: {
        properties,
        pagination: {
          total,
          page: pageNum,
          pages: Math.ceil(total / limitNum),
          limit: limitNum
        }
      }
    });

  } catch (error) {
    console.error('Get properties error:', error);
    res.status(500).json({ message: 'Server error while fetching properties' });
  }
};

// @desc Delete a user (admin only)
// @route DELETE /api/admin/users/:id
// @access Private (Admin only)
export const deleteUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('role');
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user._id.equals(req.user._id)) {
      return res.status(403).json({ message: 'Cannot delete your own admin account' });
    }
    if (user.role === 'admin') {
      return res.status(403).json({ message: 'Cannot delete admin accounts' });
    }

    await deleteUserCompletely(user._id);
    await logAdminAction(req, 'user_deleted');
    res.json({ message: 'User and related data deleted successfully' });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ message: 'Server error during user deletion' });
  }
};

// @desc Delete a property (admin only)
// @route DELETE /api/admin/properties/:id
// @access Private (Admin only)
export const deletePropertyById = async (req, res) => {
  try {
    const property = await Property.findById(req.params.id).select('_id');
    if (!property) return res.status(404).json({ message: 'Property not found' });

    await deletePropertyCompletely(property._id);
    await logAdminAction(req, 'listing_deleted');
    res.json({ message: 'Property and related data deleted successfully' });
  } catch (error) {
    console.error('Delete property error:', error);
    res.status(500).json({ message: 'Server error during property deletion' });
  }
};

// @desc Get admin dashboard statistics
// @route GET /api/admin/stats
// @access Private (Admin only)
export const getAdminStats = async (req, res) => {
  try {
    const [
      totalUsers,
      totalOwners,
      totalTenants,
      totalProperties,
      totalBookings,
      propertyReviews,
      userRatings
    ] = await Promise.all([
      User.countDocuments({ isActive: true, role: { $ne: 'admin' } }),
      User.countDocuments({ role: 'owner', isActive: true }),
      User.countDocuments({ role: 'tenant', isActive: true }),
      Property.countDocuments({ isActive: true }),
      mongoose.model('Booking').countDocuments({ status: 'approved' }),
      mongoose.model('Review').countDocuments(),
      mongoose.model('UserRating').countDocuments()
    ]);

    const totalReviews = propertyReviews + userRatings;

    res.json({
      data: {
        stats: {
          totalUsers,
          totalOwners,
          totalTenants,
          totalProperties,
          totalBookings,
          totalReviews
        }
      }
    });

  } catch (error) {
    console.error('Get admin stats error:', error);
    res.status(500).json({ message: 'Server error while fetching admin statistics' });
  }
};

// @desc Get all reviews (property reviews and user ratings)
// @route GET /api/admin/reviews
// @access Private (Admin only)
export const getAllReviews = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = asString(req.query.search);


    // Build search query for property reviews
    const searchQuery = search.trim();
    let propertyReviewQuery = {};
    let userRatingQuery = {};

    // Without a search, find out which entries of the combined list belong on
    // this page before loading and decrypting them. Entries on this page are
    // among the newest `skip + limit` of their own collection.
    if (!searchQuery) {
      const newest = (name) => mongoose.model(name).find().select('createdAt')
        .sort({ createdAt: -1, _id: -1 }).limit(skip + limit).lean();
      const [reviews, ratings] = await Promise.all([newest('Review'), newest('UserRating')]);
      const ids = new Set([...reviews, ...ratings]
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(skip, skip + limit)
        .map((entry) => entry._id));
      const onPage = (entries) => ({ _id: { $in: entries.map((e) => e._id).filter((id) => ids.has(id)) } });
      propertyReviewQuery = onPage(reviews);
      userRatingQuery = onPage(ratings);
    }

    // Names, emails and titles are encrypted, so a search loads everything
    // and filters after decryption (comment, reviewer, target)

    // Get property reviews and filter by reviewer email or property title if needed
    let propertyReviewsDocs = await mongoose.model('Review').find(propertyReviewQuery)
      .populate('tenant', 'nameEncrypted emailEncrypted isEncrypted')
      .populate('property', 'titleEncrypted locationEncrypted isEncrypted')
      .sort({ createdAt: -1 });

    let propertyReviews = propertyReviewsDocs.map(r => {
      const rObj = r.toJSON();
      if (r.property && typeof r.property.getDecryptedData === 'function') {
        rObj.property = r.property.getDecryptedData();
      }
      return rObj;
    });

    if (searchQuery) {
      propertyReviews = propertyReviews.filter(r =>
        (r.tenant?.email && r.tenant.email.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (r.property?.title && r.property.title.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (r.comment && r.comment.toLowerCase().includes(searchQuery.toLowerCase()))
      );
    }

    // Get user ratings and filter by reviewer/target email if needed
    let userRatings = await mongoose.model('UserRating').find(userRatingQuery)
      // name/email are stored encrypted, so populate the encrypted fields and
      // let User.toJSON() decrypt them
      .populate('ratee', 'nameEncrypted emailEncrypted isEncrypted')
      .populate('rater', 'nameEncrypted emailEncrypted isEncrypted')
      .sort({ createdAt: -1 });
    userRatings = userRatings.map(r => r.toJSON());

    if (searchQuery) {
      userRatings = userRatings.filter(r =>
        (r.rater?.email && r.rater.email.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (r.ratee?.email && r.ratee.email.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (r.comment && r.comment.toLowerCase().includes(searchQuery.toLowerCase()))
      );
    }

    // Combine and format all reviews
    const allReviews = [
      ...propertyReviews.map(review => ({
        _id: review._id,
        type: 'property',
        rating: review.rating,
        comment: review.comment,
        createdAt: review.createdAt,
        reviewer: review.tenant,
        target: review.property,
        targetType: 'Property'
      })),
      ...userRatings.map(rating => ({
        _id: rating._id,
        type: 'user',
        rating: rating.rating,
        comment: rating.comment,
        createdAt: rating.createdAt,
        context: rating.context,
        reviewer: rating.rater,
        target: rating.ratee,
        targetType: rating.context === 'owner' ? 'Owner' : 'Tenant'
      }))
    ];

    // Sort combined results by date
    allReviews.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    // Without a search only this page was loaded
    const paginatedReviews = searchQuery ? allReviews.slice(skip, skip + limit) : allReviews;

    // Get total counts for pagination
    const [totalPropertyReviews, totalUserRatings] = searchQuery
      ? [propertyReviews.length, userRatings.length]
      : await Promise.all([
        mongoose.model('Review').countDocuments(),
        mongoose.model('UserRating').countDocuments()
      ]);

    const total = totalPropertyReviews + totalUserRatings;

    res.json({
      data: {
        reviews: paginatedReviews,
        pagination: {
          total,
          page,
          pages: Math.ceil(total / limit),
          limit
        }
      }
    });

  } catch (error) {
    console.error('Get all reviews error:', error);
    res.status(500).json({ message: 'Server error while fetching reviews' });
  }
};

// @desc Delete review (property review or user rating)
// @route DELETE /api/admin/reviews/:id
// @access Private (Admin only)
export const deleteReviewById = async (req, res) => {
  try {
    const { id } = req.params;
    const { type } = req.query; // 'property' or 'user'

    let deletedReview;

    if (type === 'property') {
      deletedReview = await mongoose.model('Review').findByIdAndDelete(id);
    } else if (type === 'user') {
      deletedReview = await mongoose.model('UserRating').findByIdAndDelete(id);
    } else {
      // Try to find in both collections if type not specified
      deletedReview = await mongoose.model('Review').findByIdAndDelete(id);
      if (!deletedReview) {
        deletedReview = await mongoose.model('UserRating').findByIdAndDelete(id);
      }
    }

    if (!deletedReview) {
      return res.status(404).json({ message: 'Review not found' });
    }
    await logAdminAction(req, 'review_deleted');

    res.json({
      message: 'Review deleted successfully',
      data: { id }
    });

  } catch (error) {
    console.error('Delete review error:', error);
    res.status(500).json({ message: 'Server error while deleting review' });
  }
};
