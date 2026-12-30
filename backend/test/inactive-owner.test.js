import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty, createBooking, DAY } from './helpers/harness.js';
import Booking from '../models/Booking.js';

let server;
before(async () => { server = await startTestServer(); });
after(() => server.close());

test('a listing of a deactivated owner takes no new bookings', async () => {
  const admin = await createUser({ role: 'admin' });
  const owner = await createUser({ role: 'owner' });
  const property = await createProperty(owner);
  const existing = await createBooking(await createUser(), property, { status: 'approved' });
  const request = async () => new Client(server.url, await createUser()).post('/api/bookings', {
    property: property._id, startDate: new Date(Date.now() + 60 * DAY), endDate: new Date(Date.now() + 90 * DAY)
  });
  assert.equal((await request()).status, 201);

  const setActive = (isActive) => new Client(server.url, admin).put(`/api/users/${owner._id}/status`, { isActive });
  assert.equal((await setActive(false)).status, 200);
  assert.equal((await request()).status, 400);
  assert.equal((await Booking.findById(existing._id)).status, 'approved', 'existing bookings are untouched');

  await setActive(true);
  assert.equal((await request()).status, 201);
});
