import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty, createBooking } from './helpers/harness.js';

let server;
before(async () => { server = await startTestServer(); });
after(() => server.close());

test('the contact check answers { canView } and matches the profile', async () => {
  const [owner, stranger] = [await createUser({ role: 'owner' }), await createUser({ role: 'owner' })];
  const tenant = await createUser();
  await createBooking(tenant, await createProperty(owner), { status: 'approved' });

  for (const [viewer, expected] of [[owner, true], [stranger, false]]) {
    const client = new Client(server.url, viewer);
    assert.deepEqual((await client.get(`/api/users/${tenant._id}/can-view-contact`)).body, { canView: expected });
    assert.equal(Boolean((await client.get(`/api/users/${tenant._id}`)).body.data.user.phone), expected);
  }
});
