import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skipWhileRunning } from '../src/utils/skipWhileRunning.js';

test('calls are skipped while an earlier one is running', async () => {
  let calls = 0;
  let finish;
  const poll = skipWhileRunning(() => {
    calls += 1;
    return new Promise((resolve) => { finish = resolve; });
  });
  const first = poll();
  await poll();
  assert.equal(calls, 1);
  finish();
  await first;
  poll();
  assert.equal(calls, 2);
});

test('a failed call does not block the next one', async () => {
  let calls = 0;
  const poll = skipWhileRunning(async () => { calls += 1; throw new Error('offline'); });
  await assert.rejects(poll());
  await assert.rejects(poll());
  assert.equal(calls, 2);
});
