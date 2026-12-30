import './helpers/env.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser } from './helpers/harness.js';
import { cachedDecrypt, clearDecryptCache, decryptStats } from '../crypto/decryptCache.js';
import { mapWithoutBlocking } from '../utils/mapWithoutBlocking.js';
import { encrypt, generateKeyPair } from '../crypto/rsa.js';

let server;
let admin;
const TENANTS = 6;
before(async () => {
  server = await startTestServer();
  admin = await createUser({ role: 'admin' });
  for (let i = 0; i < TENANTS; i++) await createUser({ name: `Tenant ${i}`, email: `tenant${i}@example.com` });
});
after(() => server.close());
beforeEach(() => {
  clearDecryptCache();
  decryptStats.count = 0;
});

test('an anonymous user list decrypts names only', async () => {
  const res = await new Client(server.url).get('/api/users?role=tenant');
  assert.equal(res.body.data.users.length, TENANTS);
  assert.ok(res.body.data.users.every((u) => u.name && u.email === undefined && u.phone === undefined));
  assert.equal(decryptStats.count, TENANTS);
});

test('an anonymous search decrypts names only, and a repeat decrypts nothing', async () => {
  for (const route of ['/api/users?role=tenant&search=tenant', '/api/users/search?role=tenant&q=tenant']) {
    assert.equal((await new Client(server.url).get(route)).body.data.users.length, TENANTS);
  }
  assert.equal(decryptStats.count, TENANTS);
});

test('an administrator still sees and searches contact details', async () => {
  const res = await new Client(server.url, admin).get('/api/users?search=tenant3@');
  assert.deepEqual(res.body.data.users.map((u) => u.email), ['tenant3@example.com']);
  assert.ok(res.body.data.users[0].phone);
});

test('a profile hides contact details from visitors and shows them to the user', async () => {
  const user = await createUser({ name: 'Private Person', email: 'private@example.com' });
  clearDecryptCache();
  decryptStats.count = 0;
  const visitor = await new Client(server.url).get(`/api/users/${user._id}`);
  assert.equal(visitor.body.data.user.email, undefined);
  assert.equal(decryptStats.count, 1);
  const self = await new Client(server.url, user).get(`/api/users/${user._id}`);
  assert.equal(self.body.data.user.email, 'private@example.com');
});

test('the cache keeps values apart by key and stays within its limit', () => {
  const [one, two] = [generateKeyPair(512), generateKeyPair(512)];
  const text = encrypt('same text', one.publicKey);
  assert.equal(cachedDecrypt(text, one.privateKey), 'same text');
  assert.notEqual(cachedDecrypt(text, two.privateKey), 'same text');

  clearDecryptCache({ limit: 1000 });
  for (let i = 0; i < 20; i++) cachedDecrypt(encrypt(`value ${i}`, one.publicKey), one.privateKey);
  assert.ok(decryptStats.size <= 1000);
  clearDecryptCache();
  assert.equal(decryptStats.size, 0);
});

test('long lists let other work run in between', async () => {
  let ticks = 0;
  const timer = setInterval(() => { ticks += 1; }, 1);
  const busy = (n) => { const end = Date.now() + 8; while (Date.now() < end); return n * 2; };
  assert.deepEqual(await mapWithoutBlocking([1, 2, 3, 4, 5, 6], busy), [2, 4, 6, 8, 10, 12]);
  clearInterval(timer);
  assert.ok(ticks >= 2);
});
