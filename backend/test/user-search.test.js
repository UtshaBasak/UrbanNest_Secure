import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, rawDocument } from './helpers/harness.js';
import User from '../models/User.js';

let server;
before(async () => { server = await startTestServer(); });
after(() => server.close());

test('the user search looks beyond the first 500 users', async () => {
  const sample = await rawDocument(User, (await createUser({ name: 'Somebody Else' }))._id);
  const { _id, ...fields } = sample;
  await User.collection.insertMany(Array.from({ length: 510 }, (_, i) => ({ ...fields, emailFingerprint: `copy${i}` })));
  await createUser({ name: 'Zubaida Last', profileImage: 'https://example.com/z.png' });

  const { users } = (await new Client(server.url).get('/api/users/search?q=zubaida')).body.data;
  assert.deepEqual(users.map((u) => u.name), ['Zubaida Last']);
  assert.equal(users[0].profileImage, 'https://example.com/z.png');
  assert.equal(users[0].email, undefined);
  assert.equal((await new Client(server.url).get('/api/users/search?q=somebody')).body.data.users.length, 20);
});
