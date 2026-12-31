import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readGoogleOutcome, insidePath } from '../src/utils/googleReturn.js';

test('the outcome is read from the part after the #', () => {
  assert.equal(readGoogleOutcome(''), null);
  assert.equal(readGoogleOutcome('#section'), null);
  assert.deepEqual(readGoogleOutcome('#google=done'), { done: true });
  assert.deepEqual(readGoogleOutcome('#google=code&token=a%7C%7C%7Cb'), { tempToken: 'a|||b' });
  assert.match(readGoogleOutcome('#google=inactive').error, /switched off/);
  assert.match(readGoogleOutcome('#google=something-new').error, /try again/);
});

test('only pages of this site are opened afterwards', () => {
  assert.equal(insidePath('/properties/1?tab=a'), '/properties/1?tab=a');
  for (const path of [null, '', 'https://evil.example.net', '//evil.example.net', '/\\evil.example.net', '/login']) {
    assert.equal(insidePath(path), '/dashboard', String(path));
  }
});
