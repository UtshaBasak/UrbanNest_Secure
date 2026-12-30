import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty, createBooking, DAY } from './helpers/harness.js';
import Booking from '../models/Booking.js';
import LeaveRequest from '../models/LeaveRequest.js';
import Property from '../models/Property.js';

let server;
let owner;
let tenant;
before(async () => {
  server = await startTestServer();
  owner = await createUser({ role: 'owner' });
  tenant = await createUser();
});
after(() => server.close());

const client = (user) => new Client(server.url, user);

async function leaveRequest(days) {
  const property = await createProperty(owner);
  const booking = await createBooking(tenant, property, { startDate: new Date(), endDate: new Date(Date.now() + days * DAY) });
  await client(owner).put(`/api/bookings/${booking._id}/status`, { status: 'approved' });
  const res = await client(tenant).post('/api/leave-requests', { bookingId: String(booking._id) });
  assert.equal(res.status, 201);
  return { property, booking, id: res.body.data.leaveRequest._id };
}
const approve = (id, condition = 'immediate') => client(owner).put(`/api/leave-requests/${id}/decision`, { decision: 'approve', condition });

test('leave cannot be approved for a cancelled booking', async () => {
  const { booking, id } = await leaveRequest(30);
  await client(tenant).put(`/api/bookings/${booking._id}/cancel`);
  assert.equal((await approve(id)).status, 409);
  assert.equal((await Booking.findById(booking._id)).status, 'cancelled');
  assert.equal((await LeaveRequest.findById(id)).status, 'pending');
  assert.equal((await client(owner).put(`/api/leave-requests/${id}/decision`, { decision: 'reject' })).status, 200);
});

test('a status the owner chose is kept when the tenant leaves', async () => {
  const { property, id } = await leaveRequest(30);
  await client(owner).put(`/api/properties/${property._id}`, { availabilityStatus: 'Under Construction' });
  assert.equal((await approve(id)).status, 200);
  assert.equal((await Property.findById(property._id)).availabilityStatus, 'Under Construction');
});

test('leaving at once ends the stay and frees the listing', async () => {
  const { property, booking, id } = await leaveRequest(30);
  assert.equal((await approve(id)).status, 200);
  assert.equal((await Booking.findById(booking._id)).status, 'completed');
  assert.equal((await Property.findById(property._id)).availabilityStatus, 'Available');
});

test('the agreed end date is never after the real one', async () => {
  const { booking, id } = await leaveRequest(1);
  const res = await approve(id, 'end_of_next_month');
  assert.equal(res.body.data.leaveRequest.effectiveEndDate, booking.endDate.toISOString());
});
