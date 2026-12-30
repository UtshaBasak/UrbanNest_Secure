import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restoreSession, renewSession } from '../src/utils/session.js';

const fail = async () => { throw new Error('401'); };
const user = { data: { user: { id: '1' } } };
const wait = async () => {};

test('a valid session needs no refresh', async () => {
  assert.equal(await restoreSession({ getCurrentUser: async () => user, refresh: fail, wait }), user);
});

test('an expired session is refreshed', async () => {
  assert.equal(await restoreSession({ getCurrentUser: fail, refresh: async () => user, wait }), user);
});

test('a refresh lost to another tab uses the session that tab renewed', async () => {
  let calls = 0;
  const getCurrentUser = async () => {
    calls += 1;
    if (calls === 1) throw new Error('401');
    return user;
  };
  assert.equal(await restoreSession({ getCurrentUser, refresh: fail, wait }), user);
  assert.equal(await renewSession({ getCurrentUser: async () => user, refresh: fail, wait }), user);
});

test('without any valid session the user is signed out', async () => {
  await assert.rejects(restoreSession({ getCurrentUser: fail, refresh: fail, wait }));
  await assert.rejects(renewSession({ getCurrentUser: fail, refresh: fail, wait }));
});
