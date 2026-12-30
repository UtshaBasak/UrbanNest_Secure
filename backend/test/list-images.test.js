import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty, createBooking } from './helpers/harness.js';
import Review from '../models/Review.js';

const image = (name) => `data:image/png;base64,${name}`;

let server;
let owner;
let tenant;
let property;
before(async () => {
  server = await startTestServer();
  owner = await createUser({ role: 'owner' });
  tenant = await createUser();
  property = await createProperty(owner, { images: [image('cover'), image('second'), image('third')] });
});
after(() => server.close());

const imagesOf = (item) => item.property.images ?? [];

test('booking and review responses carry at most the cover image', async () => {
  const [asTenant, asOwner] = [new Client(server.url, tenant), new Client(server.url, owner)];
  const created = await asTenant.post('/api/bookings', {
    property: property._id, startDate: new Date(Date.now() + 86400000), endDate: new Date(Date.now() + 9 * 86400000)
  });
  assert.deepEqual(imagesOf(created.body.data.booking), [image('cover')]);
  const decided = await asOwner.put(`/api/bookings/${created.body.data.booking._id}/status`, { status: 'approved' });
  assert.deepEqual(imagesOf(decided.body.data.booking), [image('cover')]);

  await createBooking(tenant, property);
  await Review.create({ tenant: tenant._id, property: property._id, rating: 5, comment: 'A very pleasant stay' });
  for (const [client, route, key] of [
    [asTenant, '/api/bookings/my', 'bookings'], [asOwner, '/api/bookings/my', 'bookings'],
    [asTenant, '/api/reviews/my', 'reviews'], [asOwner, '/api/reviews/my-properties', 'reviews']
  ]) {
    const items = (await client.get(route)).body.data[key];
    assert.ok(items.length > 0);
    for (const item of items) {
      assert.deepEqual(imagesOf(item), [image('cover')], route);
      assert.ok(item.property.title);
    }
  }
});

test('the listing itself still has every image', async () => {
  assert.equal((await new Client(server.url).get(`/api/properties/${property._id}`)).body.data.property.images.length, 3);
});
