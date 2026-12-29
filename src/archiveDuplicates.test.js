import test from 'node:test';
import assert from 'node:assert/strict';
import { findArchivedDuplicate, archivedEditionDate } from './archiveDuplicates.js';

const previous = { title: 'Ukraine and France agree on new air defence plan', url: 'https://example.com/story',
  publishedAt: '2026-12-28T07:00:00Z', editionDate: '2026-12-29' };

test('an archived article URL matches even with tracking parameters', () => {
  assert.equal(findArchivedDuplicate({ title: 'Different syndication headline', url: 'https://example.com/story?utm_source=rss' }, [previous]), previous);
  assert.equal(archivedEditionDate(previous.editionDate), '29 December 2026');
});

test('a closely reprinted headline matches, while a later different development does not', () => {
  assert.equal(findArchivedDuplicate({ title: 'Ukraine and France agree on new air-defence plan', url: 'https://another.com/reprint',
    publishedAt: '2026-12-28T08:00:00Z' }, [previous]), previous);
  assert.equal(findArchivedDuplicate({ title: 'France announces another Ukraine defence package after new talks', url: 'https://another.com/new',
    publishedAt: '2026-12-29T08:00:00Z' }, [previous]), null);
});
