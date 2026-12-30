import './helpers/env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, rawDocument } from './helpers/harness.js';
import Conversation from '../models/Conversation.js';
import { generateECCKeyPair } from '../crypto/ecc.js';
import { encryptMessage } from '../crypto/eccMessageCrypto.js';
import Message from '../models/Message.js';

let server;
let alice;
let bob;
before(async () => {
  server = await startTestServer();
  alice = await createUser();
  bob = await createUser({ role: 'owner' });
});
after(() => server.close());

const texts = async (id) => (await new Client(server.url, alice).get(`/api/chat/${id}/messages`)).body.data.messages.map((m) => m.text);

test('two first messages sent together are both readable', async () => {
  for (let round = 0; round < 5; round++) {
    const { _id } = await Conversation.create({ participants: [alice._id, bob._id] });
    const send = (user, text) => new Client(server.url, user).post(`/api/chat/${_id}/messages`, { text });
    const sent = await Promise.all([send(alice, 'from Alice'), send(bob, 'from Bob')]);
    assert.deepEqual(sent.map((r) => r.status), [201, 201]);
    assert.deepEqual((await texts(_id)).sort(), ['from Alice', 'from Bob']);
  }
});

test('an old conversation key is wrapped and its messages stay readable', async () => {
  const pair = generateECCKeyPair();
  const { _id } = await Conversation.create({ participants: [alice._id, bob._id], eccPublicKey: pair.publicKey, eccPrivateKey: pair.privateKey });
  await Message.create({ conversation: _id, sender: bob._id, text: '[encrypted]', isEncrypted: true, encryptedEnvelope: encryptMessage('old message', pair.publicKey) });
  await new Client(server.url, alice).post(`/api/chat/${_id}/messages`, { text: 'new message' });
  assert.deepEqual(await texts(_id), ['old message', 'new message']);
  assert.match((await rawDocument(Conversation, _id)).eccPrivateKey, /^rsa:/);
});
