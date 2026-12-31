import Booking from '../models/Booking.js';
import Property from '../models/Property.js';
import { randomString } from '../crypto/random.js';
import { invalidatePropertyCache } from './propertyCache.js';
import { announceFree } from './savedAlerts.js';

const LOCK_MS = 10 * 1000;
const WAIT_MS = 5 * 1000;
const RETRY_MS = 25;

/** Approved bookings of a property that share any time with the given period. */
export const findConflicts = (propertyId, startDate, endDate, exceptId = null) => Booking.find({
  property: { $eq: String(propertyId) },
  status: 'approved',
  _id: { $ne: exceptId },
  startDate: { $lt: endDate },
  endDate: { $gt: startDate }
});

/** "1/2/2026 - 3/4/2026, ..." for a list of bookings. */
export const describePeriods = (bookings) => bookings
  .map((b) => `${new Date(b.startDate).toLocaleDateString()} - ${new Date(b.endDate).toLocaleDateString()}`)
  .join(', ');

/**
 * Run `work` while no other request can decide on bookings of this property.
 *
 * The lock is one atomic update on the property, so it also works on a
 * standalone MongoDB, where transactions do not. It carries a token, so only
 * its owner can release it, and it expires in case the server stops half-way.
 */
export async function withPropertyLock(propertyId, work) {
  const token = randomString(16, 'abcdefghijklmnopqrstuvwxyz0123456789');
  const giveUpAt = Date.now() + WAIT_MS;
  const options = { timestamps: false };

  for (;;) {
    const now = new Date();
    const { modifiedCount } = await Property.updateOne(
      { _id: propertyId, $or: [{ bookingLock: null }, { 'bookingLock.expiresAt': { $lt: now } }] },
      { $set: { bookingLock: { token, expiresAt: new Date(now.getTime() + LOCK_MS) } } },
      options
    );
    if (modifiedCount === 1) break;
    if (Date.now() > giveUpAt) throw new Error('The property is busy. Please try again.');
    await new Promise((resolve) => { setTimeout(resolve, RETRY_MS); });
  }

  try {
    return await work();
  } finally {
    await Property.updateOne({ _id: propertyId, 'bookingLock.token': token }, { $unset: { bookingLock: 1 } }, options);
  }
}

const currentStays = (filter = {}) => {
  const now = new Date();
  return Booking.distinct('property', { ...filter, status: 'approved', startDate: { $lte: now }, endDate: { $gte: now } });
};

async function markBooked(propertyId) {
  const { modifiedCount } = await Property.updateOne(
    { _id: propertyId, availabilityStatus: 'Available' }, { availabilityStatus: 'Booked', bookedBySystem: true }
  );
  if (modifiedCount > 0) invalidatePropertyCache();
}

async function markFree(propertyId) {
  const { modifiedCount } = await Property.updateOne(
    { _id: propertyId, availabilityStatus: 'Booked', bookedBySystem: { $ne: false } },
    { availabilityStatus: 'Available', bookedBySystem: false }
  );
  // Of several requests at once, only the one that made the change tells people
  if (modifiedCount === 0) return;
  invalidatePropertyCache();
  await announceFree(propertyId);
}

/**
 * Update a property's availability after one of its approved bookings changed.
 * A status the owner chose by hand is left alone.
 */
export async function updatePropertyAvailability(propertyId) {
  const isOccupied = (await currentStays({ property: propertyId })).length > 0;
  if (isOccupied) await markBooked(propertyId);
  else await markFree(propertyId);
}

/**
 * Make listings available again whose stay has ended. Nothing happens in the
 * app at the moment a stay ends, so this runs before listings are read or
 * booked.
 *
 * Only a "Booked" that the app set itself is released. Listings from before
 * that was recorded are released if they ever had an approved booking.
 */
export async function releaseEndedStays() {
  const booked = await Property.find({ availabilityStatus: 'Booked', bookedBySystem: { $ne: false } })
    .select('bookedBySystem').lean();
  if (booked.length === 0) return;

  const ids = booked.map((p) => p._id);
  const occupied = new Set((await currentStays({ property: { $in: ids } })).map(String));
  const unrecorded = booked.filter((p) => p.bookedBySystem === undefined).map((p) => p._id);
  const hadStay = new Set((await Booking.distinct('property', {
    property: { $in: unrecorded }, status: { $in: ['approved', 'completed'] }
  })).map(String));

  const ended = booked
    .filter((p) => !occupied.has(String(p._id)) && (p.bookedBySystem || hadStay.has(String(p._id))))
    .map((p) => p._id);
  for (const propertyId of ended) await markFree(propertyId);
}

/** Route middleware for pages that show listings. */
export const withCurrentAvailability = async (req, res, next) => {
  try {
    await releaseEndedStays();
  } catch (error) {
    // Showing an outdated status is better than showing no listings
    console.error('Could not refresh availability:', error.message);
  }
  next();
};
