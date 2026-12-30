import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty } from './helpers/harness.js';

let server;
before(async () => { server = await startTestServer(); });
after(() => server.close());

test('a cleared phone number stays cleared', async () => {
  const user = await createUser();
  const client = new Client(server.url, user);
  const res = await client.put(`/api/users/${user._id}`, { phone: '' });
  assert.equal(res.status, 200);
  assert.ok(!res.body.data.user.phone);

  const me = (await client.get('/api/auth/me')).body.data.user;
  assert.ok(!me.phone);
  assert.equal(me.name, (await user.getDecryptedData()).name, 'other fields are untouched');
});

test('cleared listing fields stay cleared', async () => {
  const owner = await createUser({ role: 'owner' });
  const property = await createProperty(owner, { amenities: ['Lift', 'Parking'], size: 900, latitude: 23.7, longitude: 90.4 });
  const client = new Client(server.url, owner);
  const res = await client.put(`/api/properties/${property._id}`, { amenities: [], size: '', latitude: null, longitude: null });
  assert.equal(res.status, 200);

  const saved = (await client.get(`/api/properties/${property._id}`)).body.data.property;
  assert.deepEqual(saved.amenities, []);
  assert.equal(saved.size ?? null, null);
  assert.equal(saved.latitude ?? null, null);
  assert.equal(saved.price, 3000, 'other fields are untouched');
});

test('an update that does not mention a field keeps it', async () => {
  const owner = await createUser({ role: 'owner' });
  const property = await createProperty(owner, { amenities: ['Lift'], size: 900 });
  const client = new Client(server.url, owner);
  await client.put(`/api/properties/${property._id}`, { title: 'A new title' });
  const saved = (await client.get(`/api/properties/${property._id}`)).body.data.property;
  assert.deepEqual([saved.title, saved.size, saved.amenities], ['A new title', 900, ['Lift']]);
});
