import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty } from './helpers/harness.js';
import { clearDecryptCache, decryptStats } from '../crypto/decryptCache.js';
import { invalidatePropertyCache, getCachedList, cachedListCount } from '../utils/propertyCache.js';

const TOTAL = 20;
const FIELDS = 5; // encrypted fields per test listing
const OWNER_FIELDS = 3;

let server;
let owner;
let admin;
const listings = [];
before(async () => {
  server = await startTestServer();
  admin = await createUser({ role: 'admin' });
  owner = await createUser({ role: 'owner' });
  for (let i = 0; i < TOTAL; i++) {
    listings.push(await createProperty(owner, { title: `Home number ${i}`, description: `Description of home ${i}`, location: `Street ${i}`, price: 1000 + i }));
  }
});
after(() => server.close());

const get = (route, user) => new Client(server.url, user).get(route);
async function decryptionsFor(request) {
  clearDecryptCache();
  invalidatePropertyCache();
  decryptStats.count = 0;
  const res = await request();
  assert.equal(res.status, 200);
  return { count: decryptStats.count, data: res.body.data };
}

test('one page of listings decrypts one page', async () => {
  for (const route of ['/api/properties', `/api/properties/owner/${owner._id}`, '/api/admin/properties']) {
    const { count, data } = await decryptionsFor(() => get(`${route}?limit=6&page=2`, admin));
    assert.equal(data.pagination.total, TOTAL, route);
    assert.equal(data.pagination.pages, 4, route);
    assert.deepEqual(data.properties.map((p) => p.title), [13, 12, 11, 10, 9, 8].map((i) => `Home number ${i}`), route);
    assert.ok(count <= 6 * FIELDS + OWNER_FIELDS + OWNER_FIELDS, `${route}: ${count} decryptions`);
  }
});

test('one page of owners or tenants decrypts one page', async () => {
  for (let i = 0; i < 8; i++) {
    await createUser({ role: 'owner', name: `Owner ${i}` });
    await createUser({ role: 'tenant', name: `Tenant ${i}` });
  }
  for (const [route, key, total] of [['/api/admin/owners', 'owners', 9], ['/api/admin/tenants', 'tenants', 8]]) {
    const { count, data } = await decryptionsFor(() => get(`${route}?limit=2`, admin));
    assert.equal(data.pagination.total, total);
    assert.equal(data[key].length, 2);
    assert.ok(count <= 2 * OWNER_FIELDS, `${route}: ${count} decryptions`);
  }
});

test('filters and searches still look at every listing', async () => {
  const cheap = await get('/api/properties?maxPrice=1002&limit=2');
  assert.equal(cheap.body.data.pagination.total, 3);
  assert.equal(cheap.body.data.properties.length, 2);
  assert.equal((await get('/api/properties?search=number+7')).body.data.pagination.total, 1);
  assert.equal((await get('/api/admin/properties?search=street+7', admin)).body.data.pagination.total, 1);
  assert.equal((await get('/api/admin/owners?search=owner+7', admin)).body.data.pagination.total, 1);
});

test('after one listing changes, loading all listings decrypts only that change', async () => {
  await decryptionsFor(() => get('/api/properties?limit=1000'));
  decryptStats.count = 0;
  await new Client(server.url, owner).put(`/api/properties/${listings[0]._id}`, { title: 'A changed title' });
  const res = await get('/api/properties?limit=1000');
  assert.ok(res.body.data.properties.some((p) => p.title === 'A changed title'));
  assert.equal(decryptStats.count, 1);
});

test('the number of cached lists is limited', async () => {
  for (let i = 0; i < 200; i++) await getCachedList(`page ${i}`, async () => []);
  assert.ok(cachedListCount() <= 50);
});
