import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, mails, createUser, PASSWORD } from './helpers/harness.js';

let server;
before(async () => { server = await startTestServer(); });
after(() => server.close());

test('a sign-up code goes to exactly one address', async () => {
  const client = new Client(server.url);
  const tricks = [
    'a@example.com,victim@example.com',
    'a,victim@example.com',
    'a;victim@example.com',
    'Someone <victim@example.com>',
    '"a" victim@example.com',
    'group:victim@example.com',
    '(a)victim@example.com',
    12345,
    { $ne: null }
  ];
  for (const email of tricks) {
    const res = await client.post('/api/auth/send-otp', { email, purpose: 'signup' });
    assert.equal(res.status, 400, JSON.stringify(email));
  }
  assert.equal(mails.length, 0);
});

test('a normal address still gets its code, passed on as a single address', async () => {
  const res = await new Client(server.url).post('/api/auth/send-otp', { email: "o'neil+flat@mail.example.com", purpose: 'signup' });
  assert.equal(res.status, 200);
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to.address, "o'neil+flat@mail.example.com");
});

test('an email change follows the same rule', async () => {
  const user = await createUser();
  const res = await new Client(server.url, user).post('/api/users/change-email', { password: PASSWORD, newEmail: 'a,victim@example.com' });
  assert.equal(res.status, 400);
});
