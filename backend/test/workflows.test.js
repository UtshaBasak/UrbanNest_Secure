import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const folder = new URL('../../.github/workflows/', import.meta.url);

test('every action is pinned to a full commit', () => {
  const loose = [];
  for (const file of readdirSync(folder)) {
    for (const [, action] of readFileSync(new URL(file, folder), 'utf8').matchAll(/^\s*(?:-\s*)?uses:\s*(\S+)/gm)) {
      if (!/@[0-9a-f]{40}$/.test(action)) loose.push(`${file}: ${action}`);
    }
  }
  assert.deepEqual(loose, []);
});
