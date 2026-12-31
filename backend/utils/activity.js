import ActivityLog from '../models/ActivityLog.js';

/** Note what an administrator did. What members do themselves is not logged. */
export async function logAdminAction(req, action, { target, count } = {}) {
  if (req.user?.role !== 'admin') return;
  try {
    await ActivityLog.create({ actor: req.user._id, action, target, count });
  } catch (error) {
    // The action itself has worked, so do not report a failure
    console.error('Could not write to the activity log:', error.message);
  }
}
