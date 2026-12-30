import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectTestDatabase, dropTestDatabase } from './helpers/harness.js';
import '../app.js';

before(connectTestDatabase);
after(dropTestDatabase);

const id = new mongoose.Types.ObjectId();
const now = new Date();
const newest = { createdAt: -1 };
const model = (name) => mongoose.model(name);

// The queries behind the pages that are opened or polled most
const QUERIES = {
  'my notifications': () => model('Notification').find({ user: id }).sort(newest),
  'my unread notifications': () => model('Notification').find({ user: id, read: false }).sort(newest),
  'messages of a chat': () => model('Message').find({ conversation: id }).sort({ createdAt: 1 }),
  'my chats': () => model('Conversation').find({ participants: id }),
  'bookings of a tenant': () => model('Booking').find({ tenant: id }).sort(newest),
  'bookings for my listings': () => model('Booking').find({ property: { $in: [id] } }),
  'current stays': () => model('Booking').find({ property: id, status: 'approved', startDate: { $lte: now }, endDate: { $gte: now } }),
  'reviews of a listing': () => model('Review').find({ property: id, isPublic: true }).sort(newest),
  'reviews by a tenant': () => model('Review').find({ tenant: id }),
  'listings page': () => model('Property').find({ isActive: true }).sort({ createdAt: -1, _id: -1 }),
  'listings of an owner': () => model('Property').find({ owner: id, isActive: true }).sort({ createdAt: -1, _id: -1 }),
  'booked listings': () => model('Property').find({ availabilityStatus: 'Booked', bookedBySystem: { $ne: false } }),
  'users by role': () => model('User').find({ role: 'owner', isActive: true }).sort({ createdAt: -1, _id: -1 })
};

for (const [name, query] of Object.entries(QUERIES)) {
  test(`${name}: uses an index and needs no sort in memory`, async () => {
    const plan = JSON.stringify((await query().explain('queryPlanner')).queryPlanner.winningPlan);
    assert.ok(!plan.includes('COLLSCAN'), 'reads the whole collection');
    assert.ok(!/"stage":"SORT"/.test(plan), 'sorts in memory');
  });
}
