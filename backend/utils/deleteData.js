import mongoose from 'mongoose';
import ActivityLog from '../models/ActivityLog.js';
import Booking from '../models/Booking.js';
import Conversation from '../models/Conversation.js';
import LeaveRequest from '../models/LeaveRequest.js';
import Message from '../models/Message.js';
import Notification from '../models/Notification.js';
import Otp from '../models/Otp.js';
import Property from '../models/Property.js';
import RefreshToken from '../models/RefreshToken.js';
import Review from '../models/Review.js';
import User from '../models/User.js';
import UserRating from '../models/UserRating.js';
import { updatePropertyAvailability } from './bookings.js';
import { invalidatePropertyCache } from './propertyCache.js';

// Everything that belongs to a user or a listing is removed here, so all the
// deletion routes do the same. Add new collections that refer to either.
//
// The steps run one after another: a MongoDB transaction does not support
// parallel operations.

async function deleteBookings(filter, session) {
  const ids = await Booking.find(filter).session(session).distinct('_id');
  await LeaveRequest.deleteMany({ booking: { $in: ids } }).session(session);
  await Notification.deleteMany({ 'meta.bookingId': { $in: ids } }).session(session);
  await Booking.deleteMany({ _id: { $in: ids } }).session(session);
}

async function removeFavourites(itemIds, session) {
  await User.updateMany(
    { 'favourites.itemId': { $in: itemIds } },
    { $pull: { favourites: { itemId: { $in: itemIds } } } }
  ).session(session);
}

async function deleteProperties(ids, session) {
  if (ids.length === 0) return;
  await deleteBookings({ property: { $in: ids } }, session);
  await Review.deleteMany({ property: { $in: ids } }).session(session);
  await Notification.deleteMany({ 'meta.propertyId': { $in: ids } }).session(session);
  await removeFavourites(ids, session);
  // A chat about the listing belongs to two people, so only the link goes
  await Conversation.updateMany(
    { property: { $in: ids } }, { $set: { property: null }, $unset: { uniqueKey: 1 } }, { timestamps: false }
  ).session(session);
  await Property.deleteMany({ _id: { $in: ids } }).session(session);
}

async function deleteUserData(userId, session) {
  const ownProperties = await Property.find({ owner: userId }).session(session).distinct('_id');
  await deleteProperties(ownProperties, session);
  await deleteBookings({ tenant: userId }, session);

  const conversations = await Conversation.find({ participants: userId }).session(session).distinct('_id');
  await Message.deleteMany({ conversation: { $in: conversations } }).session(session);
  await Notification.deleteMany({ 'meta.conversationId': { $in: conversations } }).session(session);
  await Conversation.deleteMany({ _id: { $in: conversations } }).session(session);

  await LeaveRequest.deleteMany({ $or: [{ tenant: userId }, { owner: userId }] }).session(session);
  await Review.deleteMany({ tenant: userId }).session(session);
  await UserRating.deleteMany({ $or: [{ rater: userId }, { ratee: userId }] }).session(session);
  await Notification.deleteMany({ user: userId }).session(session);
  await removeFavourites([userId], session);
  await RefreshToken.deleteMany({ userId }).session(session);
  await Otp.deleteMany({ userId }).session(session);
  // The log keeps what was done, but no longer to whom or by whom
  await ActivityLog.updateMany({ target: userId }, { $unset: { target: 1 } }).session(session);
  await ActivityLog.updateMany({ actor: userId }, { $unset: { actor: 1 } }).session(session);
  await User.deleteOne({ _id: userId }).session(session);
}

async function supportsTransactions() {
  const { setName, msg } = await mongoose.connection.db.admin().command({ hello: 1 });
  return Boolean(setName) || msg === 'isdbgrid'; // replica set or sharded cluster
}

async function inTransaction(work) {
  // A standalone MongoDB has no transactions. The user or listing itself is
  // deleted last, so an interrupted deletion can simply be repeated.
  if (!(await supportsTransactions())) {
    await work(null);
    return;
  }
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(() => work(session));
  } finally {
    await session.endSession();
  }
}

/** Delete a user and everything that refers to them. All of it, or nothing (with a replica set). */
export async function deleteUserCompletely(userId) {
  // Their current stays end now, so those listings become available again
  const rented = await Booking.distinct('property', { tenant: userId, status: 'approved' });
  await inTransaction((session) => deleteUserData(userId, session));
  invalidatePropertyCache();
  for (const propertyId of rented) await updatePropertyAvailability(propertyId);
}

/** Delete a listing and everything that refers to it. All of it, or nothing (with a replica set). */
export async function deletePropertyCompletely(propertyId) {
  await inTransaction((session) => deleteProperties([propertyId], session));
  invalidatePropertyCache();
}
