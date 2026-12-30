import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startTestServer } from './helpers/harness.js';

let server;
before(async () => {
  process.env.CLIENT_URL = 'https://rent.example.com';
  server = await startTestServer({ production: true });
});
after(() => server.close());

// fetch() does not allow a custom Host header, so use http directly
const plainHttp = (path, host) => new Promise((resolve, reject) => {
  http.get(server.url + path, { headers: { host, 'x-forwarded-proto': 'http' } }, (res) => {
    res.resume();
    res.on('end', () => resolve(res));
  }).on('error', reject);
});

test('every API route redirects plain HTTP to HTTPS', async () => {
  for (const path of ['/api/csrf-token', '/api/health?a=1']) {
    const res = await plainHttp(path, 'rent.example.com');
    assert.equal(res.statusCode, 302, path);
    assert.equal(res.headers.location, `https://rent.example.com${path}`);
    assert.equal(res.headers['set-cookie'], undefined, 'no cookie is sent over plain HTTP');
  }
});

test('an unknown Host is never used as a redirect target', async () => {
  const res = await plainHttp('/api/health', 'evil.example.net');
  assert.equal(res.statusCode, 302);
  assert.equal(res.headers.location, 'https://rent.example.com/api/health');

  const doubleSlash = await plainHttp('//evil.example.net/x', 'rent.example.com');
  assert.equal(new URL(doubleSlash.headers.location).host, 'rent.example.com');
});

test('without a public address nobody is sent to localhost', async () => {
  const { createApp } = await import('../app.js');
  for (const clientUrl of [undefined, 'http://localhost:5173']) {
    if (clientUrl) process.env.CLIENT_URL = clientUrl;
    else delete process.env.CLIENT_URL;
    const local = createApp().listen(0, '127.0.0.1');
    await new Promise((resolve) => { local.once('listening', resolve); });
    const res = await fetch(`http://127.0.0.1:${local.address().port}/api/health`, { redirect: 'manual' });
    local.closeAllConnections();
    local.close();
    assert.equal(res.status, 400);
    assert.equal(res.headers.get('location'), null);
  }
});
