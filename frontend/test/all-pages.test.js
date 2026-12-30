import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadAllPages } from '../src/utils/allPages.js';
import { getAllPropertiesByOwner, getAllMyNotifications, getAllUserRatings } from '../src/utils/api.js';

/** A stand-in for the API that pages `total` records like the real one. */
function serve(total, wrap) {
  const requests = [];
  globalThis.fetch = async (url) => {
    const query = new URL(url, 'http://localhost').searchParams;
    const [page, limit] = [Number(query.get('page') || 1), Number(query.get('limit') || 12)];
    requests.push(url);
    const records = Array.from({ length: total }, (_, i) => ({ _id: `id${i}` })).slice((page - 1) * limit, page * limit);
    return new Response(JSON.stringify({ data: wrap(records, { total, page, limit, pages: Math.ceil(total / limit) }) }));
  };
  return requests;
}

test('all listings of an owner are loaded', async () => {
  const requests = serve(230, (properties, pagination) => ({ properties, pagination }));
  assert.equal((await getAllPropertiesByOwner('1')).length, 230);
  assert.equal(requests.length, 3);
});

test('all notifications are loaded, also with the unread filter', async () => {
  const requests = serve(120, (notifications, p) => ({ notifications, total: p.total, page: p.page, limit: p.limit }));
  assert.equal((await getAllMyNotifications({ unreadOnly: true })).length, 120);
  assert.ok(requests.every((url) => url.includes('unreadOnly=true')));
});

test('all ratings are loaded', async () => {
  serve(25, (ratings, pagination) => ({ ratings, pagination }));
  assert.equal((await getAllUserRatings('1')).length, 25);
});

test('a short list needs one request, and a record that moves between pages appears once', async () => {
  let calls = 0;
  assert.deepEqual(await loadAllPages(async () => { calls += 1; return { items: [], total: 0 }; }), []);
  assert.equal(calls, 1);

  const pages = [[{ _id: 'a' }, { _id: 'b' }], [{ _id: 'b' }, { _id: 'c' }]];
  const items = await loadAllPages(async (page, limit) => ({ items: pages[page - 1], total: limit + 2 }));
  assert.deepEqual(items.map((i) => i._id), ['a', 'b', 'c']);
});
