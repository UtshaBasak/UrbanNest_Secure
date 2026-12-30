import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty } from './helpers/harness.js';

let server;
before(async () => { server = await startTestServer(); });
after(() => server.close());

test('a one-month booking totals one month of rent', async () => {
  const property = await createProperty(await createUser({ role: 'owner' }), { price: 3000 });
  const year = new Date().getUTCFullYear() + 1;
  const res = await new Client(server.url, await createUser()).post('/api/bookings', {
    property: property._id, startDate: `${year}-05-01`, endDate: `${year}-06-01`
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.data.booking.totalAmount, 3000);
});
