import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty, createBooking } from './helpers/harness.js';
import Property from '../models/Property.js';

let server;
let hidden;
let visible;
const people = {};
before(async () => {
  server = await startTestServer();
  people.owner = await createUser({ role: 'owner' });
  people.otherOwner = await createUser({ role: 'owner' });
  people.admin = await createUser({ role: 'admin' });
  people.stranger = await createUser();
  people.tenant = await createUser();
  people.rejected = await createUser();
  visible = await createProperty(people.owner, { propertyId: 'VISIBLE1' });
  hidden = await createProperty(people.owner, { propertyId: 'HIDDEN01' });
  await createBooking(people.tenant, hidden, { status: 'approved' });
  await createBooking(people.rejected, hidden, { status: 'rejected' });
  await Property.updateOne({ _id: hidden._id }, { isActive: false });
});
after(() => server.close());

const routes = (property) => [`/api/properties/${property._id}`, `/api/properties/property-id/${property.propertyId}`];

test('a hidden listing is only shown to people connected to it', async () => {
  const expected = { owner: 200, admin: 200, tenant: 200, anonymous: 404, stranger: 404, otherOwner: 404, rejected: 404 };
  for (const [who, status] of Object.entries(expected)) {
    for (const route of routes(hidden)) {
      const res = await new Client(server.url, people[who]).get(route);
      assert.equal(res.status, status, `${who} ${route}`);
      if (status === 404) assert.ok(!res.text.includes('Springfield'));
    }
  }
});

test('a visible listing is still public', async () => {
  for (const route of routes(visible)) assert.equal((await new Client(server.url).get(route)).status, 200);
});
