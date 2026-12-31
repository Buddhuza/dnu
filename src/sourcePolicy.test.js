import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blockedPlacementReason, directGovernmentPublicationReason, disallowedUkraineSource, isUkrainianOutlet } from './sourcePolicy.js';
import { defaultSiteConfig, displaySiteContent, moveArticleInConfig } from './siteConfig.js';

test('Ukrainian outlets are excluded from Ukraine placement but retained for other countries', () => {
  const outlet = { sourceId: 'source-34', url: 'https://www.ukrinform.net/article', sourceName: 'Ukrinform' };
  assert.equal(disallowedUkraineSource(outlet, { sectionId: 'Eastern Europe', subsection: 'Ukraine' }), true);
  assert.equal(disallowedUkraineSource(outlet, { sectionId: 'Lead stories', subsection: 'Ukraine' }), true);
  assert.equal(disallowedUkraineSource(outlet, { sectionId: 'Miscellaneous', subsection: 'NORTH AMERICA', country: 'United States' }), false);
  assert.equal(isUkrainianOutlet({ url: 'https://en.interfax.com.ua/news/example' }), true);
  assert.equal(isUkrainianOutlet({ url: 'https://example.ua/en/news/example' }), true);
  assert.equal(isUkrainianOutlet({ sourceId: 'source-85', url: 'https://apnews.com/article/example' }), false);
});

test('display and move rules keep Ukrainian outlet stories out of Ukraine', () => {
  const articles = [
    { id: 'local', section: 'Eastern Europe', subsection: 'Ukraine', sourceId: 'source-34', url: 'https://www.ukrinform.net/article', title: 'Ukraine story' },
    { id: 'global', section: 'Eastern Europe', subsection: 'Ukraine', sourceId: 'source-85', url: 'https://apnews.com/article/story', title: 'AP story' },
    { id: 'other', section: 'Miscellaneous', subsection: 'NORTH AMERICA', country: 'United States', sourceId: 'source-34', url: 'https://www.ukrinform.net/other', title: 'US story' }
  ];
  const config = defaultSiteConfig(articles);
  assert.deepEqual(displaySiteContent(articles, config).map(item => item.id), ['global']);
  assert.equal(moveArticleInConfig(config, articles, 'other', { sectionId: 'Lead stories', subsection: 'Ukraine' }), config);
});

test('Armenian and Azerbaijani outlets cannot cover the other country heading', () => {
  const armenian = { sourceId: 'source-47', url: 'https://www.pan.am/en/article' };
  const azerbaijani = { sourceId: 'source-59', url: 'https://news.az/news/article' };
  assert.match(blockedPlacementReason(armenian, { sectionId: 'South Caucasus', subsection: 'Azerbaijan' }), /Armenian outlet/);
  assert.match(blockedPlacementReason(azerbaijani, { sectionId: 'South Caucasus', subsection: 'Armenia' }), /Azerbaijani outlet/);
  assert.match(blockedPlacementReason(azerbaijani, { sectionId: 'Lead stories', subsection: 'Armenia' }), /Azerbaijani outlet/);
  assert.equal(blockedPlacementReason(armenian, { sectionId: 'South Caucasus', subsection: 'Armenia' }), '');
  assert.equal(blockedPlacementReason(azerbaijani, { sectionId: 'South Caucasus', subsection: 'Azerbaijan' }), '');
  assert.match(blockedPlacementReason({ sourceName: 'Hetq', url: 'https://news.google.com/rss/articles/example' }, { sectionId: 'South Caucasus', subsection: 'Azerbaijan' }), /Armenian outlet/);
  assert.equal(blockedPlacementReason({ url: 'https://oc-media.org/article' }, { sectionId: 'South Caucasus', subsection: 'Armenia' }), '');
});

test('Russian outlets stay under Russia in display and manual moves', () => {
  const russian = { id: 'tass', sourceId: 'source-97', url: 'https://tass.com/politics/123', section: 'Miscellaneous', subsection: 'RUSSIA / EURASIA', country: 'Russia', title: 'Russia holds diplomatic talks' };
  const config = defaultSiteConfig([russian]);
  assert.equal(blockedPlacementReason(russian), '');
  assert.match(blockedPlacementReason({ sourceName: 'Novaya Gazeta Europe', url: 'https://news.google.com/rss/articles/example' }, { sectionId: 'Eastern Europe', subsection: 'Belarus' }), /Russian outlet/);
  assert.match(blockedPlacementReason(russian, { sectionId: 'Lead stories', subsection: 'Russia' }), /Russian outlet/);
  assert.match(blockedPlacementReason(russian, { sectionId: 'Miscellaneous', subsection: 'INTERNATIONAL ORGANISATIONS', country: 'OSCE' }), /Russian outlet/);
  assert.equal(moveArticleInConfig(config, [russian], 'tass', { sectionId: 'Lead stories', subsection: 'Ukraine' }), config);
  assert.deepEqual(displaySiteContent([russian], config).map(item => item.id), ['tass']);
});

test('archived edition follows outlet placement restrictions', () => {
  const update = JSON.parse(readFileSync(new URL('../data/daily-update-2026-10-24.json', import.meta.url), 'utf8'));
  assert.ok(update.articles.some(article => article.section === 'Lead stories' && article.subsection === 'Ukraine'));
  assert.ok(update.articles.some(article => article.section === 'Eastern Europe' && article.subsection === 'Ukraine'));
  assert.ok(displaySiteContent(update.articles, defaultSiteConfig(update.articles)).every(article => !blockedPlacementReason(article)));
  assert.ok(update.articles.every(article => String(article.summary || '').trim().split(/\s+/).length <= 30));
  assert.ok(!update.articles.some(article => article.url.includes('tirana-erupts-in-chaos')));
});

test('Ukraine leads use international outlets and cross-country regional reporting is excluded', () => {
  const ukraine = { sectionId: 'Lead stories', subsection: 'Ukraine' };
  for (const sourceName of ['Ukrinform', 'Kyiv Independent']) {
    assert.match(blockedPlacementReason({ sourceName, url: 'https://example.com/story' }, ukraine), /international/);
  }
  for (const sourceName of ['APA', 'Armenpress', 'BelTA']) assert.equal(blockedPlacementReason({ sourceName, url: 'https://example.com/story' }, ukraine), 'Ukraine coverage requires an international news source');
  assert.equal(blockedPlacementReason({ sourceName: 'Reuters', url: 'https://reuters.com/story' }, ukraine), '');
  assert.equal(blockedPlacementReason({ sourceId: 'source-163', sourceName: 'Stars and Stripes', url: 'https://www.stripes.com/theaters/europe/2026-12-30/russia-ukraine-prisoner-exchange-peace-talks-23906092.html' }, ukraine), '');
  assert.equal(blockedPlacementReason({ sourceId: 'source-159', sourceName: 'NBC', url: 'https://www.nbcnews.com/world/story' }, ukraine), '');
  const armenia = { sectionId: 'South Caucasus', subsection: 'Armenia' };
  assert.match(blockedPlacementReason({ sourceName: 'Azernews', url: 'https://azernews.com/story' }, armenia), /Azerbaijani/);
  const france = { sectionId: 'Miscellaneous', subsection: 'WESTERN / CENTRAL EUROPE', country: 'France' };
  assert.match(blockedPlacementReason({ sourceName: 'Ukrinform', url: 'https://ukrinform.net/story' }, france), /outside its coverage region/);
  assert.equal(blockedPlacementReason({ sourceName: 'France 24', url: 'https://france24.com/story' }, france), '');
  const russia = { sectionId: 'Miscellaneous', subsection: 'RUSSIA / EURASIA', country: 'Russia' };
  assert.match(blockedPlacementReason({ sourceName: 'شبكة تواصل الإخبارية', url: 'https://example.com/story' }, russia), /Russia coverage/);
  assert.match(blockedPlacementReason({ sourceName: 'Azernews', url: 'https://azernews.com/story' }, { sectionId: 'Lead stories', subsection: 'Russia' }), /outside its coverage region/);
  const us = { sectionId: 'Miscellaneous', subsection: 'NORTH AMERICA', country: 'United States' };
  for (const sourceName of ['Sarajevo Times', 'Gulf News']) assert.ok(blockedPlacementReason({ sourceName, url: 'https://example.com/story' }, us));
});

test('international and Western outlets cover any region; regional outlets cover their region', () => {
  const ukraine = { sectionId: 'Eastern Europe', subsection: 'Ukraine' };
  const georgia = { sectionId: 'South Caucasus', subsection: 'Georgia' };
  const moldovan = { sourceId: 'source-32', sourceName: 'IPN.md', url: 'https://ipn.md/story' };
  const georgian = { sourceId: 'source-63', sourceName: 'IPN.ge', url: 'https://ipn.ge/story' };
  assert.match(blockedPlacementReason(moldovan, ukraine), /international news source/);
  assert.equal(blockedPlacementReason(georgian, georgia), '');
  assert.match(blockedPlacementReason(georgian, ukraine), /international news source/);
  assert.equal(blockedPlacementReason({ sourceName: 'RFI', url: 'https://rfi.fr/story' }, ukraine), '');
  assert.equal(blockedPlacementReason({ sourceName: 'Reuters', url: 'https://reuters.com/story' }, georgia), '');
  assert.equal(blockedPlacementReason({ sourceId: 'source-149', sourceName: 'AA', url: 'https://aa.com.tr/story' }, ukraine), '');
  assert.equal(blockedPlacementReason({ sourceId: 'source-56', sourceName: 'Trend', url: 'https://trend.az/story' }, { sectionId: 'Central Asia', subsection: 'Kazakhstan' }), '');
  assert.equal(blockedPlacementReason({ sourceId: 'source-67', sourceName: 'Trend', url: 'https://trend.az/story' }, { sectionId: 'South Caucasus', subsection: 'Azerbaijan' }), '');
  assert.match(blockedPlacementReason({ sourceId: 'source-56', sourceName: 'Trend', url: 'https://trend.az/story' }, ukraine), /Trend restricted/);
});


test('non-local outlets cannot be filed under Ukraine, Russia, Germany or the US against policy', () => {
  const ukraine = { sectionId: 'Eastern Europe', subsection: 'Ukraine' };
  const russia = { sectionId: 'Miscellaneous', subsection: 'RUSSIA / EURASIA', country: 'Russia' };
  const germany = { sectionId: 'Miscellaneous', subsection: 'WESTERN / CENTRAL EUROPE', country: 'Germany' };
  const us = { sectionId: 'Miscellaneous', subsection: 'NORTH AMERICA', country: 'United States' };
  for (const sourceId of ['source-55', 'source-58', 'source-68']) assert.ok(blockedPlacementReason({ sourceId, url: 'https://example.com/article' }, ukraine));
  for (const sourceId of ['source-32', 'source-36', 'source-50']) assert.ok(blockedPlacementReason({ sourceId, url: 'https://example.com/article' }, russia));
  assert.ok(blockedPlacementReason({ sourceId: 'source-38', url: 'https://hromadske.ua/en/article' }, germany));
  for (const sourceId of ['source-58', 'source-103']) assert.ok(blockedPlacementReason({ sourceId, url: 'https://example.com/article' }, us));
  assert.equal(blockedPlacementReason({ sourceId: 'source-106', url: 'https://theguardian.com/article' }, us), '');
});

test('direct government publications are excluded while independent and OSCE reporting remain eligible', () => {
  assert.equal(directGovernmentPublicationReason({ sourceName: 'GOV.UK', url: 'https://news.google.com/rss/articles/example' }), 'Direct government publication');
  assert.equal(directGovernmentPublicationReason({ sourceName: 'Turkmenistan government', url: 'https://news.google.com/rss/articles/example' }), 'Direct government publication');
  assert.equal(directGovernmentPublicationReason({ sourceName: 'News', url: 'https://www.gov.uk/government/news/example' }), 'Direct government publication');
  for (const sourceName of ['BBC', 'TASS']) assert.equal(directGovernmentPublicationReason({ sourceName, url: 'https://example.com/story' }), '');
  assert.equal(directGovernmentPublicationReason({ sourceName: 'OSCE', url: 'https://news.google.com/rss/articles/example' }), 'Direct OSCE publication');
  const stories = [
    { id: 'official', url: 'https://news.google.com/rss/articles/official', sourceName: 'GOV.UK', title: 'UK government addresses OSCE', sectionId: 'Miscellaneous', subsection: 'WESTERN / CENTRAL EUROPE', country: 'United Kingdom', fromSpreadsheet: true },
    { id: 'osce-proxy', url: 'https://news.google.com/rss/articles/osce', sourceName: 'OSCE', title: 'Swiss Federal Councillor and 2026 OSCE Chairman-in-Office', sectionId: 'Miscellaneous', subsection: 'INTERNATIONAL ORGANISATIONS', country: 'OSCE', fromSpreadsheet: true },
    { id: 'independent', url: 'https://bbc.com/news/story', sourceName: 'BBC', title: 'UK government addresses OSCE', sectionId: 'Miscellaneous', subsection: 'WESTERN / CENTRAL EUROPE', country: 'United Kingdom', fromSpreadsheet: true }
  ];
  assert.deepEqual(displaySiteContent(stories, defaultSiteConfig(stories)).map(item => item.id), ['independent']);
});
