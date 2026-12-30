import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty, createBooking, DAY } from './helpers/harness.js';
import Booking from '../models/Booking.js';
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
const status = async (property) => (await client().get(`/api/properties/${property._id}`)).body.data.property.availabilityStatus;
const request = (property, user = tenant) => client(user).post('/api/bookings', {
  property: property._id, startDate: new Date(Date.now() + 40 * DAY), endDate: new Date(Date.now() + 70 * DAY)
});

async function occupied() {
  const property = await createProperty(owner);
  const booking = await createBooking(tenant, property, { startDate: new Date(), endDate: new Date(Date.now() + DAY) });
  assert.equal((await client(owner).put(`/api/bookings/${booking._id}/status`, { status: 'approved' })).status, 200);
  assert.equal(await status(property), 'Booked');
  return { property, booking };
}
const endStay = (booking) => Booking.collection.updateOne(
  { _id: booking._id }, { $set: { startDate: new Date(Date.now() - 9 * DAY), endDate: new Date(Date.now() - DAY) } }
);

test('a listing can be booked again after the stay has ended', async () => {
  const { property, booking } = await occupied();
  await endStay(booking);
  assert.equal((await request(property)).status, 201);
});

test('pages show the listing as available after the stay has ended', async () => {
  const { property, booking } = await occupied();
  const find = async (route) => (await client().get(route)).body.data.properties.find((p) => p._id === String(property._id));
  assert.equal((await find('/api/properties?limit=100')).availabilityStatus, 'Booked');
  await endStay(booking);
  assert.equal((await find('/api/properties?limit=100')).availabilityStatus, 'Available');
  assert.equal((await find(`/api/properties/owner/${owner._id}?limit=100`)).availabilityStatus, 'Available');
  assert.equal(await status(property), 'Available');
});

test('a listing is free again when its bookings are gone', async () => {
  const { property } = await occupied();
  await Booking.deleteMany({ property: property._id }); // what deleting the tenant does
  assert.equal((await request(property, await createUser())).status, 201);
});

test('"Booked" set by the owner stays, also when the form is saved again', async () => {
  const property = await createProperty(owner);
  const save = (availabilityStatus) => client(owner).put(`/api/properties/${property._id}`, { availabilityStatus });
  await save('Booked');
  assert.equal(await status(property), 'Booked');
  await save('Booked');
  assert.equal(await status(property), 'Booked');
  assert.equal((await request(property)).status, 400);

  const created = await client(owner).post('/api/properties', {
    title: 'Booked elsewhere', description: 'Rented through somebody else', location: 'Springfield', price: 10, type: 'House', availabilityStatus: 'Booked'
  });
  assert.equal(await status(created.body.data.property), 'Booked');
});

test('another status chosen by the owner is not replaced by a stay', async () => {
  const property = await createProperty(owner);
  const booking = await createBooking(tenant, property, { startDate: new Date(), endDate: new Date(Date.now() + DAY) });
  await client(owner).put(`/api/properties/${property._id}`, { availabilityStatus: 'Under Construction' });
  await client(owner).put(`/api/bookings/${booking._id}/status`, { status: 'approved' });
  await endStay(booking);
  assert.equal(await status(property), 'Under Construction');
});

test('saving the form during a stay does not make "Booked" permanent', async () => {
  const { property, booking } = await occupied();
  await client(owner).put(`/api/properties/${property._id}`, { price: 10, availabilityStatus: 'Booked' });
  await endStay(booking);
  assert.equal(await status(property), 'Available');
});

test('listings marked "Booked" before this was recorded', async () => {
  const stuck = await createProperty(owner, { availabilityStatus: 'Booked' });
  const booking = await createBooking(tenant, stuck, { status: 'approved' });
  await endStay(booking);
  const byHand = await createProperty(owner, { availabilityStatus: 'Booked' });
  assert.equal(await status(stuck), 'Available', 'its approved stay is over');
  assert.equal(await status(byHand), 'Booked', 'it never had an approved booking');
});
