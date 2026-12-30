import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty } from './helpers/harness.js';
import Review from '../models/Review.js';
import UserRating from '../models/UserRating.js';

let server;
let client;
const REVIEWS = 14;
const RATINGS = 6;
before(async () => {
  server = await startTestServer();
  client = new Client(server.url, await createUser({ role: 'admin' }));
  const owner = await createUser({ role: 'owner' });
  const property = await createProperty(owner);
  for (let i = 0; i < REVIEWS; i++) {
    const tenant = await createUser();
    await Review.create({ tenant: tenant._id, property: property._id, rating: 4, comment: `Review comment ${i}` });
    if (i < RATINGS) await UserRating.create({ rater: tenant._id, ratee: owner._id, context: 'owner', rating: 5, comment: `Rating comment ${i}` });
  }
});
after(() => server.close());

const page = async (number, extra = '') => (await client.get(`/api/admin/reviews?limit=10&page=${number}${extra}`)).body.data;

test('every review and rating appears exactly once, newest first', async () => {
  const [first, second, third] = [await page(1), await page(2), await page(3)];
  assert.deepEqual([first.reviews.length, second.reviews.length, third.reviews.length], [10, 10, 0]);
  const all = [...first.reviews, ...second.reviews];
  assert.equal(new Set(all.map((r) => r._id)).size, REVIEWS + RATINGS);
  assert.deepEqual(first.pagination, { total: 20, page: 1, pages: 2, limit: 10 });
  const dates = all.map((r) => r.createdAt);
  assert.deepEqual(dates, [...dates].sort().reverse());
  assert.ok(all.every((r) => r.reviewer?.name && (r.target?.name || r.target?.title)));
});

test('searching still works across both kinds', async () => {
  const result = await page(1, '&search=comment+3');
  assert.deepEqual(result.reviews.map((r) => r.comment).sort(), ['Rating comment 3', 'Review comment 3']);
  assert.equal(result.pagination.total, 2);
});
