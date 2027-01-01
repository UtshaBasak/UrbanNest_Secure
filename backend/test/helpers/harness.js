import './env.js';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import nodemailer from 'nodemailer';
import { testDatabaseUri } from './env.js';
import { createApp } from '../../app.js';
import { randomString } from '../../crypto/random.js';
import { initializeAllKeys } from '../../crypto/keyManager.js';
import { passwordCost } from '../../crypto/passwords.js';
import { generateSessionToken } from '../../crypto/sessionToken.js';
import User from '../../models/User.js';
import Property from '../../models/Property.js';
import Booking from '../../models/Booking.js';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Made up for each run; meets the password rules. */
export const PASSWORD = `Aa1!${randomString(16, 'abcdefghijklmnopqrstuvwxyz')}`;
export const DAY = 24 * 60 * 60 * 1000;

/** Every email the app tried to send. No test ever contacts a mail server. */
export const mails = [];
/** Set `mailer.fail = true` to simulate a mail outage. */
export const mailer = { fail: false };
nodemailer.createTransport = () => ({
  sendMail: async (mail) => {
    if (mailer.fail) throw new Error('mail server unavailable');
    mails.push(mail);
    return { accepted: [mail.to] };
  }
});

/** The newest one-time code; other emails may have been sent since. */
export const lastCode = () => mails.map((mail) => mail.html?.match(/>(\d{6})</)?.[1]).filter(Boolean).at(-1);

passwordCost.logN = 4; // a slow hash would only slow the tests down

let databaseUri;

/** Connect to a fresh database, create keys and build all indexes. */
export async function connectTestDatabase() {
  databaseUri = testDatabaseUri();
  await mongoose.connect(databaseUri, { serverSelectionTimeoutMS: 5000 });
  await initializeAllKeys({ keyBits: 512 }); // small keys are quick to make
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

export async function dropTestDatabase() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

/** Start the real app on a free local port, optionally in production mode. */
export async function startTestServer({ production = false } = {}) {
  await connectTestDatabase();
  if (production) process.env.NODE_ENV = 'production';
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: async () => {
      process.env.NODE_ENV = 'test';
      await new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      });
      await dropTestDatabase();
    }
  };
}

/** Minimal browser stand-in: keeps cookies and sends the CSRF header. */
export class Client {
  constructor(url, user = null) {
    this.url = url;
    this.headers = {};
    this.cookies = new Map([['XSRF-TOKEN', 'a'.repeat(64)]]);
    if (user) this.cookies.set('accessToken', generateSessionToken({ userId: String(user._id) }, 'session', 900));
  }

  async request(method, route, body) {
    const response = await fetch(this.url + route, {
      method,
      redirect: 'manual',
      headers: {
        ...this.headers,
        'Content-Type': 'application/json',
        'X-XSRF-TOKEN': this.cookies.get('XSRF-TOKEN') || '',
        Cookie: [...this.cookies].map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join('; ')
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const setCookies = response.headers.getSetCookie();
    for (const line of setCookies) {
      const [pair] = line.split(';');
      const at = pair.indexOf('=');
      const value = decodeURIComponent(pair.slice(at + 1));
      if (value) this.cookies.set(pair.slice(0, at), value);
      else this.cookies.delete(pair.slice(0, at));
    }
    const text = await response.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not a JSON response */ }
    return { status: response.status, headers: response.headers, setCookies, text, body: json };
  }

  get(route) { return this.request('GET', route); }
  post(route, body = {}) { return this.request('POST', route, body); }
  put(route, body = {}) { return this.request('PUT', route, body); }
  patch(route, body = {}) { return this.request('PATCH', route, body); }
  delete(route, body) { return this.request('DELETE', route, body); }
}

let counter = 0;

export async function createUser(fields = {}) {
  counter += 1;
  return User.create({
    name: `Test User ${counter}`,
    email: `user${counter}@example.com`,
    phone: `+1555000${String(counter).padStart(4, '0')}`,
    password: PASSWORD,
    role: 'tenant',
    isEmailVerified: true,
    ...fields
  });
}

export async function createProperty(owner, fields = {}) {
  counter += 1;
  return Property.create({
    owner: owner._id,
    title: `Test Home ${counter}`,
    description: 'A quiet home used only by the tests',
    location: 'Example Street, Springfield',
    price: 3000,
    type: 'Apartment',
    ...fields
  });
}

export async function createBooking(tenant, property, fields = {}) {
  return Booking.create({
    tenant: tenant._id,
    property: property._id,
    startDate: new Date(Date.now() + DAY),
    endDate: new Date(Date.now() + 31 * DAY),
    totalAmount: 3000,
    ...fields
  });
}

/** The document exactly as MongoDB stores it, without Mongoose. */
export const rawDocument = (model, id) => model.collection.findOne({ _id: id });

/** Run a backend script against the current test database. */
export function runScript(script, env = {}, args = []) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(backendDir, script), ...args], {
      cwd: backendDir,
      env: { ...process.env, NODE_ENV: 'test', MONGO_URI: databaseUri, ...env }
    });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.on('close', (code) => resolve({ code, output }));
  });
}
