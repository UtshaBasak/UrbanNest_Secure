import ActivityLog from '../models/ActivityLog.js';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import { logAdminAction } from '../utils/activity.js';
import { asString, parsePagination } from '../utils/validation.js';

const AUDIENCES = {
  everyone: ['owner', 'tenant'],
  owners: ['owner'],
  tenants: ['tenant']
};
const INSIDE_LINK = /^\/(?![/\\])\S*$/;

// @desc Send a notification to all owners, all tenants or both
// @route POST /api/admin/announcements
// @access Private (Admin only)
export const sendAnnouncement = async (req, res) => {
  try {
    const roles = Object.hasOwn(AUDIENCES, asString(req.body.audience)) ? AUDIENCES[req.body.audience] : null;
    const title = asString(req.body.title).trim();
    const message = asString(req.body.message).trim();
    const link = asString(req.body.link).trim();
    if (!roles) return res.status(400).json({ message: 'Please choose who should get this' });
    if (title.length < 3 || title.length > 100) return res.status(400).json({ message: 'Title must be 3-100 characters' });
    if (message.length < 3 || message.length > 1000) return res.status(400).json({ message: 'Message must be 3-1000 characters' });
    if (link && !INSIDE_LINK.test(link)) return res.status(400).json({ message: 'The link must be a page of this site, such as /properties' });

    const people = await User.find({ role: { $in: roles }, isActive: true }).distinct('_id');
    if (people.length === 0) return res.status(400).json({ message: 'There is nobody to send this to' });

    await Notification.sendToAll(people, { title, message, link });
    await logAdminAction(req, 'announcement_sent', { count: people.length });
    res.status(201).json({ message: 'Announcement sent', data: { people: people.length } });
  } catch (error) {
    console.error('Announcement error:', error);
    res.status(500).json({ message: 'Server error while sending the announcement' });
  }
};

// @desc What administrators did, newest first
// @route GET /api/admin/activity
// @access Private (Admin only)
export const getActivity = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 50 });
    const [entries, total] = await Promise.all([
      ActivityLog.find().sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit)
        .populate('actor target', 'nameEncrypted isEncrypted'),
      ActivityLog.countDocuments()
    ]);
    const nameOf = (user) => user?.getDecryptedData().name || null;
    const activity = entries.map((entry) => ({
      _id: entry._id,
      action: entry.action,
      actorName: nameOf(entry.actor),
      targetName: nameOf(entry.target),
      count: entry.count,
      createdAt: entry.createdAt
    }));
    res.json({ data: { activity, pagination: { total, page, pages: Math.ceil(total / limit), limit } } });
  } catch (error) {
    console.error('Activity log error:', error);
    res.status(500).json({ message: 'Server error while loading the activity log' });
  }
};
