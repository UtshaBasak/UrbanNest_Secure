import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canViewTenantContact } from '../src/utils/api.js';

// The exact bodies sent by GET /api/users/:id/can-view-contact
const answerWith = (body) => { globalThis.fetch = async () => new Response(JSON.stringify(body)); };

test('an owner with a booking may see the phone number', async () => {
  answerWith({ canView: true });
  assert.equal(await canViewTenantContact('1'), true);
});

test('others may not', async () => {
  answerWith({ canView: false });
  assert.equal(await canViewTenantContact('1'), false);
});
