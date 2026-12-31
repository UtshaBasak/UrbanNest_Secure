import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty, createBooking, DAY } from './helpers/harness.js';
import Booking from '../models/Booking.js';
import Notification from '../models/Notification.js';

let server;
let owner;
let fan;
before(async () => {
  server = await startTestServer();
  owner = await createUser({ role: 'owner' });
  fan = await createUser();
});
after(() => server.close());

const as = (user) => new Client(server.url, user);
const news = async (user = fan) => (await as(user).get('/api/notifications/my')).body.data.notifications.map((n) => n.title);
async function saved(fields) {
  await Notification.deleteMany({});
  const property = await createProperty(owner, { title: 'Lake House', ...fields });
  await as(fan).post('/api/users/me/favourites', { itemId: property._id, itemType: 'property' });
  return property;
}
const edit = (property, fields) => as(owner).put(`/api/properties/${property._id}`, fields);

test('people hear when a listing they saved costs less', async () => {
  const property = await saved({ price: 3000 });
  await edit(property, { price: 3500 });
  await edit(property, { title: 'Lake House' });
  assert.deepEqual(await news(), []);
  await edit(property, { price: 2500 });
  assert.deepEqual(await news(), ['A home you saved costs less']);
  const { message, link } = (await as(fan).get('/api/notifications/my')).body.data.notifications[0];
  assert.match(message, /Lake House.*2,500.*3,500/);
  assert.equal(link, `/properties/${property._id}`);

  await edit(property, { price: 3500 });
  await edit(property, { price: 2500 });
  assert.equal((await news()).length, 1, 'no second message while the first is unread');
  assert.deepEqual(await news(owner), []);
});

test('people hear when it is free again, whoever freed it', async () => {
  const byOwner = await saved({ availabilityStatus: 'Under Construction' });
  await edit(byOwner, { availabilityStatus: 'Available' });
  assert.deepEqual(await news(), ['A home you saved is free']);

  const afterStay = await saved();
  const booking = await createBooking(await createUser(), afterStay, { startDate: new Date(), endDate: new Date(Date.now() + DAY) });
  await as(owner).put(`/api/bookings/${booking._id}/status`, { status: 'approved' });
  assert.deepEqual(await news(), []);
  await Booking.collection.updateOne({ _id: booking._id }, { $set: { startDate: new Date(Date.now() - 9 * DAY), endDate: new Date(Date.now() - DAY) } });
  await Promise.all([1, 2, 3].map(() => as(null).get('/api/properties')));
  assert.deepEqual(await news(), ['A home you saved is free'], 'exactly once');
});

test('hidden listings bring no news', async () => {
  const property = await saved({ price: 3000 });
  await edit(property, { isActive: false, price: 1000 });
  assert.deepEqual(await news(), []);
});
