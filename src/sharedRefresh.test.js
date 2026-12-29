import test from 'node:test';
import assert from 'node:assert/strict';
import { mayApplyRemoteEdition } from './sharedRefresh.js';

test('remote refresh cannot replace an edit session or an unsaved deletion', () => {
  const clean = { editing: false, saving: false, pendingBodies: false, localPayload: 'saved', savedPayload: 'saved' };
  assert.equal(mayApplyRemoteEdition(clean), true);
  assert.equal(mayApplyRemoteEdition({ ...clean, editing: true }), false);
  assert.equal(mayApplyRemoteEdition({ ...clean, localPayload: 'story removed' }), false);
  assert.equal(mayApplyRemoteEdition({ ...clean, saving: true }), false);
});
