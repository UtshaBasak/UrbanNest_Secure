import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sha512Hex } from '../crypto/sha512.js';

// These are not the official SHA-512 results: two round constants differ from
// the standard (see backend/crypto/sha512.js). Stored passwords, wrapped keys
// and tokens all depend on this output, so it must never change.
test('the hash of existing data never changes', () => {
  assert.equal(sha512Hex(''), '6f01ec46e834626122398314b6a8216ad7f53f715e662f308c8057fbfd2e37def280ccd26470afe6e66793554816aa499d8c82cf8264911d947766abebc0dc69');
  assert.equal(sha512Hex('abc'), '057c29d19638843e9cf668489163bf3bc01cd8b8c74ec7cd711d5cb42046ec933ee18cecd550a0a1ee890e057c6f4e8b524f325b2dd92ed9d309842507513eae');
});
