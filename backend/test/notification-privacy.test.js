import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty, DAY } from './helpers/harness.js';
import Notification from '../models/Notification.js';

let server;
let owner;
let tenant;
before(async () => {
  server = await startTestServer();
  owner = await createUser({ role: 'owner', name: 'Farhana Owner' });
  tenant = await createUser({ name: 'Tariq Tenant' });
});
after(() => server.close());

const mine = async (user) => (await new Client(server.url, user).get('/api/notifications/my')).body.data.notifications;
const stored = async () => JSON.stringify(await Notification.collection.find().toArray());

test('names and listing titles are not stored in plain text', async () => {
  const property = await createProperty(owner, { title: 'Secret Villa' });
  const client = new Client(server.url, tenant);
  const booking = await client.post('/api/bookings', {
    property: property._id, startDate: new Date(Date.now() + DAY), endDate: new Date(Date.now() + 31 * DAY)
  });
  const id = booking.body.data.booking._id;
  await new Client(server.url, owner).put(`/api/bookings/${id}/status`, { status: 'approved' });
  await client.post('/api/leave-requests', { bookingId: id });
  const chat = await client.post('/api/chat', { participantIds: [tenant._id, owner._id] });
  await client.post(`/api/chat/${chat.body.data.conversation._id}/messages`, { text: 'Hello' });

  const raw = await stored();
  for (const secret of ['Tariq', 'Secret Villa', 'New booking request']) assert.ok(!raw.includes(secret), secret);

  const forOwner = await mine(owner);
  assert.equal(forOwner.length, 3);
  assert.ok(forOwner.some((n) => n.title === 'New booking request' && n.message.startsWith('Tariq Tenant requested to book Secret Villa')));
  assert.ok(forOwner.some((n) => n.message === 'Tariq Tenant sent you a message.'));
  assert.ok((await mine(tenant)).some((n) => n.message === 'Your booking for Secret Villa was approved.'));
  assert.ok(!JSON.stringify(forOwner).includes('Encrypted'), 'no ciphertext is sent to the browser');
});

test('marking as read returns readable text', async () => {
  const [first] = await mine(owner);
  const res = await new Client(server.url, owner).put(`/api/notifications/${first._id}/read`);
  assert.equal(res.body.data.notification.message, first.message);
  assert.equal(res.body.data.notification.read, true);
});

test('notifications from before this change stay readable', async () => {
  const user = await createUser();
  await Notification.collection.insertOne({ user: user._id, title: 'Old title', message: 'Old message', read: false, createdAt: new Date() });
  const [old] = await mine(user);
  assert.deepEqual([old.title, old.message], ['Old title', 'Old message']);
});
