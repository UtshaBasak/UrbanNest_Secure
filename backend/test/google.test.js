import './helpers/env.js';
import { outside } from './helpers/env.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, rawDocument, lastCode, PASSWORD, DAY } from './helpers/harness.js';
import { randomString } from '../crypto/random.js';
import User from '../models/User.js';

let server;
let profile;
before(async () => { server = await startTestServer(); });
after(() => server.close());
beforeEach(() => {
  process.env.GOOGLE_CLIENT_ID = 'client';
  process.env.GOOGLE_CLIENT_SECRET = randomString(20, 'abcdefghijklmnopqrstuvwxyz');
  outside.set('oauth2.googleapis.com', () => Response.json({ access_token: 'token' }));
  outside.set('openidconnect.googleapis.com', () => Response.json(profile));
});

const google = (id, email, extra = {}) => ({ sub: id, email, email_verified: true, name: 'Google Person', ...extra });
const outcome = (res) => new URL(res.headers.get('location'), server.url).hash.replace('#google=', '').split('&')[0];

/** Walk to Google and back as `person`. */
async function visit(client, person, changeState = (state) => state) {
  profile = person;
  const away = await client.get('/api/auth/google');
  assert.equal(away.status, 303);
  const target = new URL(away.headers.get('location'));
  assert.equal(target.host, 'accounts.google.com');
  return client.get(`/api/auth/google/callback?code=abc&state=${changeState(target.searchParams.get('state'))}`);
}
const me = async (client) => (await client.get('/api/auth/me')).body?.data?.user;

test('a new person gives a phone number and a role, and is signed in', async () => {
  const client = new Client(server.url);
  const back = await visit(client, google('g-new', 'New.Person@example.com'));
  assert.equal(back.headers.get('location'), '/register/google');
  assert.equal(await User.countDocuments(), 0, 'no account yet');
  assert.deepEqual((await client.get('/api/auth/google/new')).body.data, { name: 'Google Person', email: 'new.person@example.com' });

  assert.equal((await client.post('/api/auth/google/new', { name: 'New Person', phone: '' })).status, 400);
  const joined = await client.post('/api/auth/google/new', { name: 'New Person', phone: '+15550100', role: 'admin' });
  assert.equal(joined.status, 201);
  const user = await me(client);
  assert.deepEqual([user.email, user.role, user.passwordSet], ['new.person@example.com', 'tenant', false]);

  const raw = JSON.stringify(await User.collection.findOne());
  for (const secret of ['g-new', 'New Person', 'new.person', '+15550100']) assert.ok(!raw.includes(secret), secret);
  assert.ok(!JSON.stringify(joined.body).includes('Fingerprint'));

  const again = new Client(server.url);
  assert.equal(outcome(await visit(again, google('g-new', 'changed@example.com'))), 'done', 'recognised by the Google account');
  assert.equal((await me(again)).email, 'new.person@example.com');
});

test('somebody without a password is never locked out by its expiry, and can choose one', async () => {
  const user = await User.findOne({ passwordSet: false });
  await User.updateOne({ _id: user._id }, { passwordChangedAt: new Date(Date.now() - 200 * DAY) });
  const client = new Client(server.url, user);
  assert.equal((await client.put('/api/auth/me', { name: 'Still Works' })).status, 200);

  const email = 'new.person@example.com';
  await client.post('/api/auth/forgot-password', { email });
  assert.equal((await client.post('/api/auth/reset-password', { email, otp: lastCode(), newPassword: PASSWORD })).status, 200);
  const login = await new Client(server.url).post('/api/auth/login', { email, password: PASSWORD });
  assert.equal(login.body.data.user.passwordSet, true);
});

test('an existing confirmed account is linked and keeps its password', async () => {
  const user = await createUser({ email: 'known@example.com' });
  assert.equal(outcome(await visit(new Client(server.url), google('g-known', 'known@example.com'))), 'done');
  assert.ok((await rawDocument(User, user._id)).googleFingerprint);
  assert.equal((await new Client(server.url).post('/api/auth/login', { email: 'known@example.com', password: PASSWORD })).status, 200);
  assert.equal(outcome(await visit(new Client(server.url), google('g-somebody-else', 'known@example.com'))), 'other');
});

test('an account whose email was never confirmed goes to its real owner', async () => {
  await createUser({ email: 'squatted@example.com', isEmailVerified: false });
  const squatter = new Client(server.url);
  await squatter.post('/api/auth/login', { email: 'squatted@example.com', password: PASSWORD });
  assert.equal(outcome(await visit(new Client(server.url), google('g-owner', 'squatted@example.com'))), 'done');
  assert.equal((await new Client(server.url).post('/api/auth/login', { email: 'squatted@example.com', password: PASSWORD })).status, 401);
  assert.equal((await squatter.post('/api/auth/refresh')).status, 401);
});

test('two-factor login still asks for the code', async () => {
  await createUser({ email: 'two@example.com', twoFactorEnabled: true });
  const client = new Client(server.url);
  const back = await visit(client, google('g-two', 'two@example.com'));
  assert.equal(outcome(back), 'code');
  assert.equal(await me(client), undefined);
  const tempToken = decodeURIComponent(back.headers.get('location').split('&token=')[1]);
  assert.equal((await client.post('/api/auth/verify-2fa', { tempToken, otp: lastCode() })).status, 200);
  assert.ok(await me(client));
});

test('refusals', async () => {
  const count = await User.countDocuments();
  await createUser({ email: 'off@example.com', isActive: false });
  const fresh = () => new Client(server.url);
  assert.equal(outcome(await visit(fresh(), google('g-off', 'off@example.com'))), 'inactive');
  assert.equal(outcome(await visit(fresh(), google('g-x', 'x@example.com', { email_verified: false }))), 'unverified');
  assert.equal(outcome(await visit(fresh(), google('g-x', 'x@example.com'), () => 'forged')), 'expired');
  assert.equal(outcome(await fresh().get('/api/auth/google/callback?code=abc&state=')), 'expired', 'without a trip');
  outside.set('oauth2.googleapis.com', () => new Response('{}', { status: 400 }));
  assert.equal(outcome(await visit(fresh(), google('g-x', 'x@example.com'))), 'failed');
  assert.equal((await fresh().post('/api/auth/google/new', { name: 'No Note', phone: '1' })).status, 400);
  assert.equal(await User.countDocuments(), count + 1);
});

test('the notes cannot be used as another kind of token', async () => {
  const client = new Client(server.url);
  await visit(client, google('g-token', 'token@example.com'));
  const note = client.cookies.get('googleJoin');
  assert.ok(note);
  const thief = new Client(server.url);
  thief.cookies.set('accessToken', note);
  assert.equal((await thief.get('/api/auth/me')).status, 401);
  thief.cookies.set('googleTrip', note);
  assert.equal(outcome(await thief.get('/api/auth/google/callback?code=a&state=undefined')), 'expired');
  const register = await thief.post('/api/auth/register', { name: 'Thief', email: 'token@example.com', password: PASSWORD, phone: '1', verificationToken: note });
  assert.equal(register.status, 400);
});

test('without the settings the site does not offer it', async () => {
  const client = new Client(server.url);
  assert.equal((await client.get('/api/auth/options')).body.data.google, true);
  delete process.env.GOOGLE_CLIENT_ID;
  assert.equal((await client.get('/api/auth/options')).body.data.google, false);
  assert.equal(outcome(await client.get('/api/auth/google')), 'off');
});
