import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty } from './helpers/harness.js';
import ActivityLog from '../models/ActivityLog.js';
import Notification from '../models/Notification.js';
import User from '../models/User.js';

let server;
let admin;
let client;
let owner;
let tenant;
before(async () => {
  server = await startTestServer();
  admin = await createUser({ role: 'admin', name: 'Main Admin' });
  client = new Client(server.url, admin);
  owner = await createUser({ role: 'owner', name: 'Omar Owner' });
  tenant = await createUser({ name: 'Tania Tenant' });
});
after(() => server.close());

const activity = async () => (await client.get('/api/admin/activity')).body.data.activity;

test('an account can be switched off and on again from the admin lists', async () => {
  const set = (user, isActive) => client.put(`/api/users/${user._id}/status`, { isActive });
  assert.equal((await set(owner, false)).status, 200);
  const listed = (await client.get('/api/admin/owners')).body.data.owners.find((o) => o._id === String(owner._id));
  assert.equal(listed.isActive, false, 'still listed, so it can be switched on again');
  assert.equal((await new Client(server.url, owner).get('/api/auth/me')).status, 401);
  assert.equal((await set(owner, true)).status, 200);
  assert.equal((await new Client(server.url, owner).get('/api/auth/me')).status, 200);

  const log = await activity();
  assert.deepEqual(log.slice(0, 2).map((e) => [e.action, e.actorName, e.targetName]), [
    ['user_on', 'Main Admin', 'Omar Owner'], ['user_off', 'Main Admin', 'Omar Owner']
  ]);
});

test('administrators cannot switch off themselves or each other', async () => {
  const other = await createUser({ role: 'admin' });
  for (const user of [admin, other]) {
    assert.equal((await client.put(`/api/users/${user._id}/status`, { isActive: false })).status, 403);
    assert.equal((await User.findById(user._id)).isActive, true);
  }
});

test('an announcement reaches its audience and is stored encrypted', async () => {
  const gone = await createUser({ isActive: false });
  const send = (body) => client.post('/api/admin/announcements', { audience: 'tenants', title: 'Holiday hours', message: 'We answer from Monday', link: '/properties', ...body });
  const res = await send();
  assert.equal(res.status, 201);
  assert.equal(res.body.data.people, 1);

  const [mine] = (await new Client(server.url, tenant).get('/api/notifications/my')).body.data.notifications;
  assert.deepEqual([mine.title, mine.message, mine.link, mine.read], ['Holiday hours', 'We answer from Monday', '/properties', false]);
  assert.equal(await Notification.countDocuments({ user: { $in: [owner._id, gone._id] } }), 0);
  const raw = JSON.stringify([await Notification.collection.find().toArray(), await ActivityLog.collection.find().toArray()]);
  for (const text of ['Holiday', 'Monday', 'Tania', 'Omar', 'Main Admin']) assert.ok(!raw.includes(text), text);

  assert.equal((await send({ audience: 'everyone' })).body.data.people, 2, 'not to administrators');
  for (const wrong of [{ audience: 'strangers' }, { title: '' }, { message: 'x'.repeat(1001) }, { link: 'https://evil.example.net' }, { link: '//evil.example.net' }, { link: 'javascript:alert(1)' }, { title: { a: 1 } }]) {
    assert.equal((await send(wrong)).status, 400, JSON.stringify(wrong).slice(0, 60));
  }
});

test('only administrators can do this', async () => {
  const stranger = new Client(server.url, owner);
  assert.equal((await stranger.post('/api/admin/announcements', { audience: 'everyone', title: 'Hello', message: 'Hello' })).status, 403);
  assert.equal((await stranger.get('/api/admin/activity')).status, 403);
  assert.equal((await stranger.put(`/api/users/${tenant._id}/status`, { isActive: false })).status, 403);
});

test('deletions by an administrator are logged without the deleted person', async () => {
  const property = await createProperty(owner);
  const leaving = await createUser({ name: 'Lea Leaving' });
  await client.put(`/api/users/${leaving._id}/status`, { isActive: false });
  await client.delete(`/api/properties/${property._id}`);
  await client.delete(`/api/users/${leaving._id}`);
  assert.deepEqual((await activity()).slice(0, 3).map((e) => [e.action, e.targetName]), [['user_deleted', null], ['listing_deleted', null], ['user_off', null]]);
  const raw = JSON.stringify(await ActivityLog.collection.find().toArray());
  assert.ok(!raw.includes(String(leaving._id)));
  assert.ok(!raw.includes(String(property._id)));
});

test('what members delete themselves is not logged', async () => {
  const count = await ActivityLog.countDocuments();
  const property = await createProperty(owner);
  await new Client(server.url, owner).delete(`/api/properties/${property._id}`);
  assert.equal(await ActivityLog.countDocuments(), count);
});
