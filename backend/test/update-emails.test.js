import './helpers/env.js';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, createUser, createProperty, mails, mailer, DAY } from './helpers/harness.js';
import { resetEmailLimits } from '../utils/updateEmails.js';

let server;
let owner;
let tenant;
before(async () => {
  server = await startTestServer();
  owner = await createUser({ role: 'owner', name: 'Omar Owner', email: 'omar@example.com' });
  tenant = await createUser({ name: 'Tania Tenant', email: 'tania@example.com' });
});
after(() => server.close());
beforeEach(() => {
  process.env.EMAIL_USER = 'sender@example.com';
  process.env.EMAIL_PASS = 'x';
  mails.length = 0;
  mailer.fail = false;
  resetEmailLimits();
});

const as = (user) => new Client(server.url, user);
const settle = () => new Promise((resolve) => { setTimeout(resolve, 150); });
async function request(from = tenant) {
  const property = await createProperty(owner, { title: 'Secret Villa' });
  const res = await as(from).post('/api/bookings', {
    property: property._id, startDate: new Date(Date.now() + DAY), endDate: new Date(Date.now() + 31 * DAY)
  });
  assert.equal(res.status, 201);
  await settle();
  return res.body.data.booking._id;
}

test('booking news is emailed without names or listing titles', async () => {
  const id = await request();
  await as(owner).put(`/api/bookings/${id}/status`, { status: 'approved' });
  await settle();
  assert.deepEqual(mails.map((m) => [m.to.address, m.subject]), [
    ['omar@example.com', 'New booking request'], ['tania@example.com', 'Booking approved']
  ]);
  for (const mail of mails) {
    const text = mail.subject + mail.html + mail.text;
    for (const secret of ['Tania', 'Omar', 'Secret Villa']) assert.ok(!text.includes(secret), secret);
    assert.ok(text.includes('http://localhost:5173/dashboard?tab=bookings'));
  }
});

test('the emails can be switched off, by the person alone', async () => {
  const change = (user, value) => as(user).put(`/api/users/${owner._id}`, { emailUpdates: value });
  assert.equal((await change(owner, 'no')).status, 400);
  assert.equal((await change(owner, false)).status, 200);
  assert.equal((await as(owner).get('/api/auth/me')).body.data.user.emailUpdates, false);
  await request();
  assert.equal(mails.length, 0);
  assert.equal((await as(owner).get('/api/notifications/my?unreadOnly=true')).body.data.total > 0, true, 'the notification still arrives');
  await change(owner, true);
});

test('no email goes to an unconfirmed address', async () => {
  const unsure = await createUser({ isEmailVerified: false });
  const id = await request(unsure);
  mails.length = 0;
  await as(owner).put(`/api/bookings/${id}/status`, { status: 'approved' });
  await settle();
  assert.equal(mails.length, 0);
});

test('a mail outage does not disturb the booking', async (t) => {
  t.mock.method(console, 'error', () => {});
  mailer.fail = true;
  await request();
});

test('one person gets at most ten of these emails a day', async () => {
  for (let i = 0; i < 12; i++) await request();
  assert.equal(mails.length, 10);
});

test('without mail settings nothing is sent', async () => {
  delete process.env.EMAIL_USER;
  await request();
  assert.equal(mails.length, 0);
});
