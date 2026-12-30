import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { initials } from '../src/utils/initials.js';

test('names become one or two initials', () => {
  assert.equal(initials('Amina Rahman'), 'AR');
  assert.equal(initials('  amina  binte  rahman '), 'AR');
  assert.equal(initials('Amina'), 'A');
  assert.equal(initials('রহিম উদ্দিন').length > 0, true);
  assert.equal(initials(''), '?');
  assert.equal(initials(undefined), '?');
});

test('no page sends data to the outside avatar service', () => {
  const src = new URL('../src/', import.meta.url);
  const files = readdirSync(src, { recursive: true }).filter((file) => /\.jsx?$/.test(file));
  assert.ok(files.length > 20);
  for (const file of files) {
    const text = readFileSync(new URL(file.replaceAll('\\', '/'), src), 'utf8');
    assert.ok(!text.includes('ui-avatars.com'), file);
  }
});
