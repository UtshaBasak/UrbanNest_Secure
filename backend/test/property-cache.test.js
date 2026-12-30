import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getCachedList, invalidatePropertyCache, cachedListCount, LIST_TTL_MS } from '../utils/propertyCache.js';

const deferred = () => {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
};

test('a change while the list is loading is not hidden by the old list', async () => {
  const slow = deferred();
  const loading = getCachedList('race', () => slow.promise);
  invalidatePropertyCache();
  const during = getCachedList('race', async () => 'new');
  slow.resolve('old');
  await loading;
  assert.equal(await during, 'new', 'a request after the change does not join the old load');
  assert.equal(await getCachedList('race', async () => 'newer'), 'new', 'the old result did not replace the new one');
});

test('parallel requests share one load, and a failed load is not kept', async () => {
  invalidatePropertyCache();
  let loads = 0;
  const load = async () => { loads += 1; return loads; };
  assert.deepEqual(await Promise.all([getCachedList('shared', load), getCachedList('shared', load)]), [1, 1]);

  await assert.rejects(getCachedList('broken', async () => { throw new Error('down'); }));
  assert.equal(await getCachedList('broken', async () => 'up'), 'up');
});

test('expired lists are removed from memory', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  invalidatePropertyCache();
  await getCachedList('a', async () => 'list');
  assert.equal(cachedListCount(), 1);
  t.mock.timers.tick(LIST_TTL_MS + 1);
  assert.equal(cachedListCount(), 0);
});
