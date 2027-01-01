import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { testDatabaseUri } from './helpers/env.js';
import { startTestServer, Client, createUser } from './helpers/harness.js';

test('importing the app does not connect to a database', async () => {
  const { createApp } = await import('../app.js');
  assert.equal(typeof createApp().handle, 'function');
  assert.equal(mongoose.connection.readyState, 0);
});

test('the .env file is never read during tests', async () => {
  const before = { ...process.env };
  await import('../config/env.js');
  assert.deepEqual({ ...process.env }, before);
});

test('tests refuse a missing or remote database', () => {
  assert.throws(() => testDatabaseUri(''), /MONGO_TEST_URI/);
  assert.throws(() => testDatabaseUri('mongodb://db.example.com:27017/app'), /on this machine/);
  assert.throws(() => testDatabaseUri('mongodb+srv://cluster.example.com/app'), /on this machine/);
  assert.match(testDatabaseUri('mongodb://127.0.0.1:27017/production'), /\/urbannest_test_/);
});

test('the running API', async (t) => {
  let server;
  before(async () => { server = await startTestServer(); });
  after(() => server.close());

  await t.test('answers the health check', async () => {
    const res = await new Client(server.url).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.commit, null);
  });

  await t.test('names the commit it runs on Render', async () => {
    process.env.RENDER_GIT_COMMIT = 'abc123';
    const res = await new Client(server.url).get('/api/health');
    delete process.env.RENDER_GIT_COMMIT;
    assert.equal(res.body.commit, 'abc123');
  });

  await t.test('rejects a write without a CSRF token', async () => {
    const client = new Client(server.url);
    client.cookies.clear();
    assert.equal((await client.post('/api/auth/logout')).status, 403);
  });

  await t.test('returns decrypted details only to the signed-in user', async () => {
    const user = await createUser({ name: 'Amina Rahman' });
    const own = await new Client(server.url, user).get('/api/auth/me');
    assert.equal(own.body.data.user.name, 'Amina Rahman');
    assert.equal((await new Client(server.url).get('/api/auth/me')).status, 401);
  });
});
