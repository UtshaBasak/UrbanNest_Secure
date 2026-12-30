import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty, createBooking, rawDocument, DAY } from './helpers/harness.js';
import Booking from '../models/Booking.js';
import Property from '../models/Property.js';

let server;
let owner;
before(async () => {
  server = await startTestServer();
  owner = await createUser({ role: 'owner' });
});
after(() => server.close());

const approve = (booking) => new Client(server.url, owner).put(`/api/bookings/${booking._id}/status`, { status: 'approved' });
const from = (day, length = 30) => ({ startDate: new Date(Date.now() + day * DAY), endDate: new Date(Date.now() + (day + length) * DAY) });

test('of two overlapping requests approved together only one succeeds', async () => {
  for (let round = 0; round < 5; round++) {
    const property = await createProperty(owner);
    const first = await createBooking(await createUser(), property, from(1));
    const second = await createBooking(await createUser(), property, from(10));
    const results = await Promise.all([approve(first), approve(second)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
    assert.equal(await Booking.countDocuments({ property: property._id, status: 'approved' }), 1);
  }
});

test('requests that do not overlap can both be approved together', async () => {
  const property = await createProperty(owner);
  const first = await createBooking(await createUser(), property, from(1, 10));
  const second = await createBooking(await createUser(), property, from(20, 10));
  const results = await Promise.all([approve(first), approve(second)]);
  assert.deepEqual(results.map((r) => r.status), [200, 200]);
});

test('a lock left behind by a crash expires, and no lock is left after use', async () => {
  const property = await createProperty(owner);
  await Property.collection.updateOne({ _id: property._id }, { $set: { bookingLock: { token: 'crashed', expiresAt: new Date(Date.now() - 1) } } });
  const booking = await createBooking(await createUser(), property);
  const res = await approve(booking);
  assert.equal(res.status, 200);
  assert.equal((await rawDocument(Property, property._id)).bookingLock, undefined);
  assert.ok(!res.text.includes('bookingLock'));
});
