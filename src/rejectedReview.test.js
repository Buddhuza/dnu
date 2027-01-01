import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultSiteConfig, normalizeSiteConfig } from './siteConfig.js';
import { dismissRejectedStory, displayRejectedReason, duplicateReference, pendingRejectedStories } from './rejectedReview.js';

test('duplicate reason links its retained source to the retained story', () => {
  const rejected = { title: 'Iran’s foreign minister says country is primed for more war in 2027',
    reason: 'Duplicate development; kept Sky News', url: 'https://washingtonpost.com/story' };
  const kept = { title: "Iran's foreign minister warns the country is 'ready for war'", sourceName: 'Sky News', url: 'https://news.sky.com/story/iran-war' };
  assert.deepEqual(duplicateReference(rejected, { articles: [kept] }), { sourceName: 'Sky News', url: kept.url });
  assert.deepEqual(duplicateReference({ ...rejected, preferredUrl: 'https://news.sky.com/story/direct' }, { articles: [kept] }),
    { sourceName: 'Sky News', url: 'https://news.sky.com/story/direct' });
});

test('older Ukraine source rejections display the current wording', () => {
  assert.equal(displayRejectedReason('Ukraine coverage requires an international or Western news source'),
    'Ukraine coverage requires an international news source');
});

test('an older NBC video rejection displays its format reason', () => {
  assert.equal(displayRejectedReason('Ukraine coverage requires an international news source', {
    url: 'https://www.nbcnews.com/video/russia-and-ukraine-exchange-prisoners-but-accuse-each-other-of-violating-ceasefire-276148805625'
  }), 'Video page rather than a written news article');
});

test('the older paywalled NBC article displays the corrected access reason', () => {
  assert.equal(displayRejectedReason('Ukraine coverage requires an international news source', {
    url: 'https://www.nbcnews.com/world/ukraine/russia-ukraine-ceasefire-violation-accusations-prisoner-exchange-rcna617205'
  }), 'Paywall, membership');
});

test('rejected decisions persist for the same draft and reset for a newer scrape', () => {
  const config = defaultSiteConfig();
  const draft = { checkedAt: '2026-11-21T07:00:00Z', editorialRejections: [
    { id: 'one', title: 'First story', url: 'https://example.com/first' },
    { id: 'two', title: 'Second story', url: 'https://example.com/second' }
  ] };
  const dismissed = normalizeSiteConfig(dismissRejectedStory(config, draft.checkedAt, 'one'));
  assert.deepEqual(pendingRejectedStories(draft, dismissed).map(item => item.id), ['two']);
  assert.deepEqual(pendingRejectedStories({ ...draft, checkedAt: '2026-11-22T07:00:00Z' }, dismissed).map(item => item.id), ['one', 'two']);
});

test('already published rejected stories are removed from review by original URL', () => {
  const draft = { checkedAt: '2026-11-21T07:00:00Z', editorialRejections: [
    { id: 'one', title: 'First story', url: 'https://example.com/first?utm_source=rss' },
    { id: 'two', title: 'Second story', url: 'https://example.com/second' }
  ] };
  assert.deepEqual(pendingRejectedStories(draft, defaultSiteConfig(), [{ url: 'https://example.com/first' }]).map(item => item.id), ['two']);
});

test('temporarily ignored .ua publisher stories are absent from review', () => {
  const draft = { checkedAt: '2026-11-21T07:00:00Z', editorialRejections: [
    { id: 'ua', title: 'Ukraine headline', url: 'https://news.example.ua/story' },
    { id: 'other', title: 'Other headline', url: 'https://example.com/story' }
  ] };
  assert.deepEqual(pendingRejectedStories(draft, defaultSiteConfig()).map(item => item.id), ['other']);
});

test('archive duplicates found when a scrape is published appear in the current review list', () => {
  const draft = { checkedAt: '2026-12-29T07:00:00Z', editorialRejections: [] };
  const config = { ...defaultSiteConfig(), rejectedReview: { checkedAt: draft.checkedAt, deletedIds: [], archiveDuplicates: [
    { id: 'archived-repeat', title: 'Reported development', url: 'https://example.com/reported', reason: 'Duplicate. Reported on 28 December 2026' }
  ] } };
  assert.deepEqual(pendingRejectedStories(draft, config).map(item => item.id), ['archived-repeat']);
  assert.deepEqual(pendingRejectedStories(draft, normalizeSiteConfig(config)).map(item => item.id), ['archived-repeat']);
  const dismissed = dismissRejectedStory(config, draft.checkedAt, 'archived-repeat');
  assert.deepEqual(pendingRejectedStories(draft, dismissed), []);
  assert.deepEqual(pendingRejectedStories({ ...draft, checkedAt: '2026-12-30T07:00:00Z' }, config), []);
});

test('unresolved JAMnews Google tag links stay out of an older rejected draft', () => {
  const draft = { checkedAt: '2026-12-29T18:05:36Z', editorialRejections: [
    { id: 'tag', title: 'Russia Georgia talks 2026', sourceName: 'JAMnews', url: 'https://news.google.com/rss/articles/CBMi?oc=5' },
    { id: 'article', title: 'Georgia agrees to OSCE proposal', sourceName: 'JAMnews', url: 'https://jam-news.net/georgia-agrees-to-osce-leadership-rotation/' }
  ] };
  assert.deepEqual(pendingRejectedStories(draft, defaultSiteConfig()).map(item => item.id), ['article']);
});
