import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveSharedEdition, assertArchiveSlotFree, viennaEditionDate } from './archive-shared-edition.mjs';

test('a sent edition is archived under its Vienna date and cannot replace a different edition', async () => {
  assert.equal(viennaEditionDate('2026-12-19T23:30:00Z'), '2026-12-20');
  const stored = new Map();
  const client = { from(table) {
    assert.equal(table, 'dnu_archives');
    return {
      upsert: async (row) => { if (!stored.has(row.edition_date)) stored.set(row.edition_date, row); return {}; },
      select: () => ({ eq: (_, date) => ({ single: async () => ({ data: { snapshot: stored.get(date).snapshot } }) }) })
    };
  } };
  const state = { edition: { articles: [{ id: 'one' }] }, settings: { version: 1, gmailRecipients: ['private@example.org'] }, excluded_story_ids: [], compiled_at: '2026-12-19T23:30:00Z', headline_only: true };
  assert.equal(await archiveSharedEdition(client, state), true);
  assert.equal(stored.get('2026-12-20').source_compiled_at, state.compiled_at);
  assert.equal('gmailRecipients' in stored.get('2026-12-20').snapshot.settings, false);
  assert.equal(stored.get('2026-12-20').snapshot.headline_only, true);
  assert.equal(await archiveSharedEdition(client, state), true);
  await assert.rejects(archiveSharedEdition(client, { ...state, edition: { articles: [{ id: 'different' }] } }), /already archived/);
});

test('sending stops before delivery when that date already has an archive', async () => {
  const client = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { edition_date: '2026-12-20' } }) }) }) }) };
  await assert.rejects(assertArchiveSlotFree(client, '2026-12-19T23:30:00Z'), /already archived/);
});
