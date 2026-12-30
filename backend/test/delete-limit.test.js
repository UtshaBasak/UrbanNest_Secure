import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser } from './helpers/harness.js';

let server;
before(async () => { server = await startTestServer(); });
after(() => server.close());

test('account deletion allows at most 20 password guesses', async () => {
  const client = new Client(server.url, await createUser());
  for (let i = 1; i <= 20; i++) {
    assert.equal((await client.delete('/api/auth/me', { password: 'wrong' })).status, 401, `guess ${i}`);
  }
  assert.equal((await client.delete('/api/auth/me', { password: 'wrong' })).status, 429);
  assert.equal((await client.get('/api/auth/me')).status, 200, 'other requests are not limited');
});
