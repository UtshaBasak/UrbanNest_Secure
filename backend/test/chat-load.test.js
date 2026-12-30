import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser } from './helpers/harness.js';
import { clearDecryptCache, decryptStats } from '../crypto/decryptCache.js';

let server;
let alice;
let bob;
let route;
before(async () => {
  server = await startTestServer();
  const photo = `data:image/png;base64,${'A'.repeat(50000)}`;
  alice = await createUser({ name: 'Alice', profileImage: photo });
  bob = await createUser({ name: 'Bob', role: 'owner', profileImage: photo });
  const { body } = await new Client(server.url, alice).post('/api/chat', { participantIds: [alice._id, bob._id] });
  route = `/api/chat/${body.data.conversation._id}/messages`;
  for (let i = 0; i < 12; i++) await new Client(server.url, i % 2 ? alice : bob).post(route, { text: `Message ${i}` });
});
after(() => server.close());

test('opening the same chat again decrypts nothing new', async () => {
  clearDecryptCache();
  const first = await new Client(server.url, alice).get(route);
  assert.deepEqual(first.body.data.messages.map((m) => m.text), Array.from({ length: 12 }, (_, i) => `Message ${i}`));

  decryptStats.count = 0;
  const second = await new Client(server.url, alice).get(route);
  assert.deepEqual(second.body.data.messages, first.body.data.messages);
  assert.equal(decryptStats.count, 0);

  await new Client(server.url, bob).post(route, { text: 'One more' });
  decryptStats.count = 0;
  assert.equal((await new Client(server.url, alice).get(route)).body.data.messages.at(-1).text, 'One more');
  assert.equal(decryptStats.count, 1);
});

test('chat responses do not carry profile photos', async () => {
  const client = new Client(server.url, alice);
  for (const res of [await client.get(route), await client.get('/api/chat'), await client.post(route, { text: 'Hi' })]) {
    assert.ok(!res.text.includes('data:image'));
  }
  const { conversation } = (await client.get(route)).body.data;
  assert.equal(conversation.otherParticipant.name, 'Bob');
});

test('opening a long chat lets other requests through', async () => {
  clearDecryptCache();
  const opening = new Client(server.url, alice).get(route).then(() => 'chat');
  await new Promise((resolve) => { setTimeout(resolve, 40); });
  const health = new Client(server.url).get('/api/health').then(() => 'health');
  assert.equal(await Promise.race([opening, health]), 'health');
  await opening;
});
