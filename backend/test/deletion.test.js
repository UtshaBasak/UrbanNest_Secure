import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { startTestServer, Client, createUser, createProperty, PASSWORD, DAY } from './helpers/harness.js';
import Conversation from '../models/Conversation.js';
import Property from '../models/Property.js';

let server;
let admin;
before(async () => {
  server = await startTestServer();
  admin = await createUser({ role: 'admin' });
});
after(() => server.close());

const as = (user) => new Client(server.url, user);

/** An owner with a listing, a tenant living there, and everything they left behind. */
async function household() {
  const owner = await createUser({ role: 'owner' });
  const tenant = await createUser();
  const property = await createProperty(owner);
  const booking = (await as(tenant).post('/api/bookings', {
    property: property._id, startDate: new Date(Date.now() + 60_000), endDate: new Date(Date.now() + 31 * DAY)
  })).body.data.booking;
  await mongoose.model('Booking').collection.updateOne({ _id: new mongoose.Types.ObjectId(booking._id) }, { $set: { startDate: new Date(Date.now() - DAY) } });
  const expectOk = (res) => assert.ok(res.status < 300, res.text);
  expectOk(await as(owner).put(`/api/bookings/${booking._id}/status`, { status: 'approved' }));
  expectOk(await as(tenant).post('/api/leave-requests', { bookingId: booking._id }));
  expectOk(await as(tenant).post('/api/reviews', { property: property._id, rating: 4, comment: 'A very pleasant stay' }));
  expectOk(await as(tenant).post('/api/ratings', { rateeId: owner._id, rating: 5, context: 'owner' }));
  expectOk(await as(tenant).post('/api/users/me/favourites', { itemId: property._id, itemType: 'property' }));
  expectOk(await as(tenant).post('/api/users/me/favourites', { itemId: owner._id, itemType: 'owner' }));
  const chat = (await as(tenant).post('/api/chat', { participantIds: [tenant._id, owner._id], propertyId: property._id })).body.data.conversation;
  expectOk(await as(tenant).post(`/api/chat/${chat._id}/messages`, { text: 'Hello' }));
  expectOk(await as(owner).post(`/api/chat/${chat._id}/messages`, { text: 'Hello back' }));
  await as(tenant).post('/api/auth/login', { email: tenant.getDecryptedData().email, password: PASSWORD });
  return { owner, tenant, property, chat };
}

/** Names of the collections that still mention any of the ids. */
async function mentions(...ids) {
  const found = [];
  for (const [name, model] of Object.entries(mongoose.models)) {
    const text = JSON.stringify(await model.collection.find().toArray());
    if (ids.some((id) => text.includes(String(id)))) found.push(name);
  }
  return found;
}

const deleteUserRoutes = {
  'a tenant deleting their own account': (user) => as(user).delete('/api/auth/me', { password: PASSWORD }),
  'an admin deleting a user': (user) => as(admin).delete(`/api/users/${user._id}`),
  'an admin deleting a user from the admin area': (user) => as(admin).delete(`/api/admin/users/${user._id}`)
};

for (const [name, remove] of Object.entries(deleteUserRoutes)) {
  test(`${name} leaves nothing behind`, async () => {
    const first = await household();
    assert.equal((await remove(first.tenant)).status, 200);
    assert.deepEqual(await mentions(first.tenant._id, first.chat._id), []);
    assert.equal((await Property.findById(first.property._id)).availabilityStatus, 'Available', 'the listing is free again');

    const second = await household();
    assert.equal((await remove(second.owner)).status, 200);
    assert.deepEqual(await mentions(second.owner._id, second.property._id, second.chat._id), []);
    assert.ok(await mongoose.model('User').exists({ _id: second.tenant._id }), 'the tenant is kept');
  });
}

const deletePropertyRoutes = {
  'an owner deleting a listing': (h) => as(h.owner).delete(`/api/properties/${h.property._id}`),
  'an admin deleting a listing': (h) => as(admin).delete(`/api/admin/properties/${h.property._id}`)
};

for (const [name, remove] of Object.entries(deletePropertyRoutes)) {
  test(`${name} leaves nothing behind but keeps the chat`, async () => {
    const h = await household();
    assert.equal((await remove(h)).status, 200);
    assert.deepEqual(await mentions(h.property._id), []);
    assert.ok(await Conversation.exists({ _id: h.chat._id }));
    assert.equal((await as(h.tenant).get(`/api/chat/${h.chat._id}/messages`)).body.data.messages.length, 2);
  });
}
