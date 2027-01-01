import './helpers/env.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withSiteVerification } from '../utils/siteVerification.js';

const PAGE = '<html><head><title>UrbanNest</title></head><body></body></html>';

test('the page carries the code of Google Search Console', () => {
  const page = withSiteVerification(PAGE, ' made-up_Code-1 ');
  assert.match(page, /<meta name="google-site-verification" content="made-up_Code-1" \/>\s*<\/head>/);
});

test('the page stays as it is without a usable code', () => {
  for (const code of [undefined, '', '<meta name="google-site-verification" content="x" />', '"><script>']) {
    assert.equal(withSiteVerification(PAGE, code), PAGE);
  }
});
