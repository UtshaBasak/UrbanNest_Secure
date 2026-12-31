import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, PASSWORD } from './helpers/harness.js';

let server;
const clients = {};
before(async () => {
  server = await startTestServer();
  clients.anonymous = new Client(server.url);
  for (const role of ['admin', 'tenant']) clients[role] = new Client(server.url, await createUser({ role }));
});
after(() => server.close());

const review = { property: '507f1f77bcf86cd799439011', rating: 5, comment: 'A very pleasant stay' };
const CASES = [
  ['tenant', 'put', '/api/reviews/nope', review],
  ['tenant', 'delete', '/api/reviews/nope'],
  ['admin', 'delete', '/api/admin/users/nope'],
  ['admin', 'delete', '/api/admin/properties/nope'],
  ['admin', 'delete', '/api/admin/reviews/nope'],
  ['tenant', 'put', '/api/notifications/nope/read'],
  ['tenant', 'put', '/api/notifications/nope/unread'],
  ['tenant', 'delete', '/api/notifications/nope'],
  ['tenant', 'get', '/api/chat/nope/messages'],
  ['anonymous', 'post', '/api/auth/send-otp', { email: 123, purpose: 'signup' }],
  ['anonymous', 'post', '/api/auth/verify-otp', { email: 123, purpose: 'signup', otp: '123456' }],
  ['anonymous', 'post', '/api/auth/forgot-password', { email: 123 }],
  ['anonymous', 'post', '/api/auth/forgot-password', { email: { $ne: null } }],
  ['anonymous', 'post', '/api/auth/reset-password', { email: 123, otp: '123456', newPassword: PASSWORD }],
  ['anonymous', 'post', '/api/auth/reset-password', { email: 'a@example.com', otp: '123456', newPassword: 123456789012 }],
  ['anonymous', 'post', '/api/auth/login', { email: 'a@example.com', password: { a: 1 } }],
  ['tenant', 'post', '/api/users/change-password', { currentPassword: PASSWORD, newPassword: ['x'] }]
];

for (const [who, method, route, body] of CASES) {
  test(`${method.toUpperCase()} ${route} ${body ? JSON.stringify(body).slice(0, 60).replaceAll(PASSWORD, '…') : ''}`, async () => {
    const res = await clients[who][method](route, body);
    assert.equal(res.status, 400, res.text);
    assert.doesNotMatch(res.text, /is not a function|Cast to|Cannot read/, 'no internal error text');
  });
}

test('routes with a fixed name are not mistaken for ids', async () => {
  assert.equal((await clients.tenant.put('/api/notifications/read-all')).status, 200);
  assert.equal((await clients.tenant.put('/api/notifications/unread-all')).status, 200);
});

test('login and sign-up without any details say what is missing', async () => {
  for (const route of ['/api/auth/login', '/api/auth/register']) {
    for (const body of [undefined, {}, { password: PASSWORD }]) {
      const res = await clients.anonymous.request('POST', route, body);
      assert.equal(res.status, 400, `${route} ${res.text}`);
      assert.match(res.text, /Please enter a valid email/);
    }
  }
});
