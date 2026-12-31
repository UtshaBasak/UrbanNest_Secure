import mongoose from 'mongoose';
import Notification from '../models/Notification.js';
import Property from '../models/Property.js';
import User from '../models/User.js';
import { sendUpdateEmail } from './updateEmails.js';

const asPrice = (value) => Number(value).toLocaleString('en-US');

/**
 * Tell the tenants who saved a listing about it. Somebody who has not read the
 * last message of this kind gets no second one, so changing a price back and
 * forth brings no flood. A failure is only logged: the change itself has worked.
 */
async function tellSavers(propertyId, kind, title, describe) {
  try {
    const id = new mongoose.Types.ObjectId(String(propertyId));
    const property = await Property.findOne({ _id: { $eq: id }, isActive: true }).select('-images');
    if (!property) return;
    const savers = await User.find({
      role: 'tenant', isActive: true, favourites: { $elemMatch: { itemType: 'property', itemId: { $eq: id } } }
    }).distinct('_id');
    if (savers.length === 0) return;

    const unread = new Set((await Notification.find({
      user: { $in: savers }, read: false, 'meta.kind': kind, 'meta.propertyId': { $eq: id }
    }).distinct('user')).map(String));
    const people = savers.filter((id) => !unread.has(String(id)));
    if (people.length === 0) return;

    const link = `/properties/${id}`;
    const name = property.getDecryptedData().title || 'A home';
    await Notification.sendToAll(people, { title, message: describe(name), link, meta: { kind, propertyId: id } });
    for (const person of people) void sendUpdateEmail(person, title, link);
  } catch (error) {
    console.error('Could not tell people about a saved listing:', error.message);
  }
}

export const announceLowerPrice = (propertyId, before, now) => tellSavers(
  propertyId, 'price', 'A home you saved costs less',
  (name) => `${name} now costs ${asPrice(now)} a month instead of ${asPrice(before)}.`
);

export const announceFree = (propertyId) => tellSavers(
  propertyId, 'free', 'A home you saved is free', (name) => `${name} is available again.`
);
