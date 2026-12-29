import test from 'node:test';
import assert from 'node:assert/strict';
import { isTemporarilyIgnoredSource } from './temporarySourceFilter.js';

test('temporarily hides Ukrainian sources on non-UA domains and older rejected rows', () => {
  assert.equal(isTemporarilyIgnoredSource({ sourceId: 'source-39', url: 'https://kyivindependent.com/story' }), true);
  assert.equal(isTemporarilyIgnoredSource({ sourceName: 'Ukrinform', url: 'https://news.google.com/rss/articles/story' }), true);
  assert.equal(isTemporarilyIgnoredSource({ sourceDomain: 'liga.net', link: 'https://liga.net/story' }), true);
  assert.equal(isTemporarilyIgnoredSource({ url: 'https://example.ua/story' }), true);
});

test('keeps international coverage of Ukraine eligible', () => {
  assert.equal(isTemporarilyIgnoredSource({ sourceName: 'Reuters', sourceDomain: 'reuters.com', url: 'https://reuters.com/ukraine-story' }), false);
});
