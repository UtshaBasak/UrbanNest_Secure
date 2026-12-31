import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activityText } from '../src/utils/activityText.js';

test('each entry reads as a sentence', () => {
  assert.equal(activityText({ action: 'user_off', actorName: 'Ana', targetName: 'Bo' }), 'Ana switched off the account of Bo');
  assert.equal(activityText({ action: 'user_on', actorName: null, targetName: null }), 'A former administrator switched on the account of a deleted member');
  assert.equal(activityText({ action: 'announcement_sent', actorName: 'Ana', count: 1 }), 'Ana sent an announcement to 1 person');
  assert.equal(activityText({ action: 'announcement_sent', actorName: 'Ana', count: 12 }), 'Ana sent an announcement to 12 people');
  assert.equal(activityText({ action: 'listing_deleted', actorName: 'Ana' }), 'Ana deleted a listing');
  assert.equal(activityText({ action: 'something_new', actorName: 'Ana' }), 'Ana did something new');
});
