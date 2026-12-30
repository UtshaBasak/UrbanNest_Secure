import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty, createBooking, DAY } from './helpers/harness.js';
import Booking from '../models/Booking.js';

let server;
let owner;
let tenant;
before(async () => {
  server = await startTestServer();
  owner = await createUser({ role: 'owner' });
  tenant = await createUser();
});
after(() => server.close());

const decide = (booking, status = 'approved') => new Client(server.url, owner).put(`/api/bookings/${booking._id}/status`, { status });
const cancel = (booking) => new Client(server.url, tenant).put(`/api/bookings/${booking._id}/cancel`);
const current = () => ({ startDate: new Date(), endDate: new Date(Date.now() + 30 * DAY) });

test('a booking that was cancelled never ends up approved', async () => {
  for (let round = 0; round < 40; round++) {
    const property = await createProperty(owner);
    const booking = await createBooking(tenant, property, current());
    // Start the cancellation a little later each round to hit every moment
    const later = new Promise((resolve) => { setTimeout(resolve, round); });
    const [, cancelled] = await Promise.all([decide(booking), later.then(() => cancel(booking))]);
    assert.equal(cancelled.status, 200);
    assert.equal((await Booking.findById(booking._id)).status, 'cancelled', `round ${round}`);
  }
});

test('pending and approved bookings can be cancelled, others cannot', async () => {
  const property = await createProperty(owner);
  const approved = await createBooking(tenant, property, current());
  await decide(approved);
  assert.equal((await cancel(approved)).status, 200);
  assert.equal((await cancel(approved)).status, 400);

  const rejected = await createBooking(tenant, property, current());
  await decide(rejected, 'rejected');
  assert.equal((await cancel(rejected)).status, 400);
});
