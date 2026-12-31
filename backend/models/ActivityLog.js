import mongoose from 'mongoose';

const KEEP_DAYS = 365;

export const ACTIONS = [
  'user_on', 'user_off', 'user_deleted', 'listing_deleted', 'review_deleted', 'announcement_sent'
];

// What administrators did, for a year. It holds ids and no names, so nothing in
// it has to be encrypted; the names are looked up when the log is shown.
const activityLogSchema = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  action: { type: String, enum: ACTIONS, required: true },
  // The member it was about. Removed when that account is deleted.
  target: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  // How many people an announcement reached
  count: { type: Number }
}, { timestamps: { createdAt: true, updatedAt: false } });

activityLogSchema.index({ createdAt: -1 }, { expireAfterSeconds: KEEP_DAYS * 24 * 60 * 60 });

export default mongoose.model('ActivityLog', activityLogSchema);
