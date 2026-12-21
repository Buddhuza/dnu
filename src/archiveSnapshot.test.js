import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveSnapshotFromPayload } from './archiveSnapshot.js';

test('manual archive stores a readable edition in the same shape as sent archives', () => {
  const edition = { articles: [{ id: 'story' }] };
  const snapshot = archiveSnapshotFromPayload({ update: edition, settings: { showUpdate: true }, excluded_story_ids: [], compiled_at: '2026-12-21T06:40:00Z' }, true);
  assert.equal(snapshot.edition, edition);
  assert.equal(snapshot.update, undefined);
  assert.equal(snapshot.headline_only, true);
  assert.throws(() => archiveSnapshotFromPayload({ update: {}, compiled_at: '2026-12-21T06:40:00Z' }, false), /not ready/);
});
