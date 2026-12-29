import test from 'node:test';
import assert from 'node:assert/strict';
import { isUnresolvedJamNewsLink } from './jamNewsLinks.js';

test('JAMnews Google discovery links are withheld while direct articles remain', () => {
  assert.equal(isUnresolvedJamNewsLink({ sourceId: 'source-66', url: 'https://news.google.com/rss/articles/CBMi?oc=5' }), true);
  assert.equal(isUnresolvedJamNewsLink({ sourceDomain: 'jam-news.net', link: 'https://jam-news.net/georgia-agrees-to-osce-leadership-rotation/' }), false);
  assert.equal(isUnresolvedJamNewsLink({ sourceName: 'Reuters', url: 'https://news.google.com/rss/articles/CBMi?oc=5' }), false);
});
