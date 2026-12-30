import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTopRated } from '../src/utils/topRated.js';

const listing = (id, averageRating) => ({ _id: id, averageRating });
const respond = (properties) => async (params) => {
  respond.params = params;
  return { data: { properties } };
};

test('only the six listings that are shown are requested', async () => {
  await loadTopRated(respond([]));
  assert.equal(respond.params.limit, 6);
});

test('only listings that share the highest rating are shown', async () => {
  const shown = await loadTopRated(respond([listing('a', 5), listing('b', 5), listing('c', 4.5)]));
  assert.deepEqual(shown.map((p) => p._id), ['a', 'b']);
  assert.deepEqual(await loadTopRated(async () => ({})), []);
});
