import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty, createBooking, DAY } from './helpers/harness.js';
import Booking from '../models/Booking.js';
import Conversation from '../models/Conversation.js';
import LeaveRequest from '../models/LeaveRequest.js';
import Review from '../models/Review.js';
import { createIndexes } from '../config/db.js';

let server;
let owner;
let tenant;
let property;
let client;
before(async () => {
  server = await startTestServer();
  owner = await createUser({ role: 'owner' });
  tenant = await createUser();
  property = await createProperty(owner);
  client = new Client(server.url, tenant);
});
after(() => server.close());

const threeTimes = (request) => Promise.all([request(), request(), request()]);
const statuses = (results) => results.map((r) => r.status).sort();

test('booking requests', async () => {
  const request = () => client.post('/api/bookings', {
    property: property._id, startDate: new Date(Date.now() + 40 * DAY), endDate: new Date(Date.now() + 70 * DAY)
  });
  assert.deepEqual(statuses(await threeTimes(request)), [201, 400, 400]);
  assert.equal(await Booking.countDocuments({ status: 'pending' }), 1);

  await Booking.updateMany({}, { status: 'rejected' });
  assert.equal((await request()).status, 201, 'a new request is possible once the old one is decided');
  await Booking.deleteMany({});
});

test('conversations, also when the other person starts the same one', async () => {
  const start = (user, ids, propertyId) => new Client(server.url, user).post('/api/chat', { participantIds: ids, propertyId });
  const results = await Promise.all([
    start(tenant, [tenant._id, owner._id], property._id),
    start(tenant, [tenant._id, owner._id], property._id),
    start(owner, [owner._id, tenant._id], property._id)
  ]);
  assert.ok(results.every((r) => r.status < 300));
  assert.equal(new Set(results.map((r) => r.body.data.conversation._id)).size, 1);
  assert.equal(await Conversation.countDocuments(), 1);

  assert.equal((await start(tenant, [tenant._id, owner._id])).status, 201, 'a chat without a listing is separate');
  const other = await createUser();
  assert.equal((await start(other, [other._id, owner._id], property._id)).status, 201, 'an owner can chat with several tenants');
});

test('a conversation from before this change is found again', async () => {
  const other = await createUser();
  const old = await Conversation.create({ participants: [other._id, owner._id] });
  const res = await new Client(server.url, other).post('/api/chat', { participantIds: [other._id, owner._id] });
  assert.equal(res.body.data.conversation._id, String(old._id));
});

test('reviews and leave requests', async () => {
  const booking = await createBooking(tenant, property, { startDate: new Date(), status: 'approved' });
  const review = () => client.post('/api/reviews', { property: property._id, rating: 5, comment: 'A very pleasant stay' });
  assert.deepEqual(statuses(await threeTimes(review)), [201, 400, 400]);
  assert.equal(await Review.countDocuments(), 1);

  const leave = () => client.post('/api/leave-requests', { bookingId: String(booking._id) });
  assert.deepEqual(statuses(await threeTimes(leave)), [201, 400, 400]);
  assert.equal(await LeaveRequest.countDocuments(), 1);
});

test('existing duplicates are reported at start-up', async () => {
  assert.deepEqual(await createIndexes(), []);
  await Booking.collection.dropIndexes();
  const twice = { tenant: tenant._id, property: property._id, status: 'pending' };
  await Booking.collection.insertMany([{ ...twice }, { ...twice }]);
  const problems = await createIndexes();
  assert.equal(problems.length, 1);
  assert.match(problems[0], /Booking.*duplicate/i);
});
