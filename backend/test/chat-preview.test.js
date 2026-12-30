import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, rawDocument } from './helpers/harness.js';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';

let server;
before(async () => { server = await startTestServer(); });
after(() => server.close());

test('a message is encrypted once and the preview reuses it', async () => {
  const alice = await createUser();
  const bob = await createUser({ role: 'owner' });
  const conversation = await Conversation.create({ participants: [alice._id, bob._id] });
  const client = new Client(server.url, alice);
  await client.post(`/api/chat/${conversation._id}/messages`, { text: 'See you at noon' });

  const message = await Message.findOne({ conversation: conversation._id });
  const { lastMessage } = await rawDocument(Conversation, conversation._id);
  assert.deepEqual(JSON.parse(lastMessage), message.encryptedEnvelope);
  assert.ok(!lastMessage.includes('noon'));
  assert.equal((await client.get('/api/chat')).body.data.conversations[0].lastMessage, 'See you at noon');
});
