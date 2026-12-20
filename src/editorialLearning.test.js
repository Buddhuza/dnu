import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultSiteConfig, normalizeSiteConfig } from './siteConfig.js';
import { matchingAddedTopic, matchingEditorialDecision, recordAddedArticle, recordEditorialDecision, recordEditorialRejection } from './editorialLearning.js';

test('added stories teach topic and placement across sources without matching unrelated stories', () => {
  const added = { title: 'Serbia investigates factory explosion near Belgrade', sourceName: 'BBC', url: 'https://bbc.com/factory',
    sectionId: 'South Eastern Europe', subsection: 'Serbia', country: '' };
  const config = normalizeSiteConfig(recordAddedArticle(defaultSiteConfig(), added));
  const decision = config.editorialLearning[0];
  assert.equal(decision.origin, 'add');
  assert.deepEqual([decision.sectionId, decision.subsection], ['South Eastern Europe', 'Serbia']);
  assert.equal(matchingAddedTopic({ title: 'Belgrade factory explosion investigation expands', sourceName: 'Reuters' }, config.editorialLearning)?.subsection, 'Serbia');
  assert.equal(matchingAddedTopic({ title: 'Serbia parliament debates election law', sourceName: 'Reuters' }, config.editorialLearning), null);
  assert.equal(matchingEditorialDecision({ title: added.title, sourceName: 'Reuters' }, config.editorialLearning)?.action, 'approve');
});

test('approval learns a placement and survives shared settings normalization', () => {
  const article = { title: 'Turkmen parliament and Russian Federation Council sign 2027 cooperation plan', sourceName: 'Interfax', url: 'https://interfax.com/story' };
  const placement = { sectionId: 'Central Asia', subsection: 'Turkmenistan', country: '' };
  const config = normalizeSiteConfig(recordEditorialDecision(defaultSiteConfig(), article, 'approve', placement));
  const match = matchingEditorialDecision({ ...article, url: 'https://interfax.com/story?utm_source=rss' }, config.editorialLearning);
  assert.deepEqual([match.action, match.sectionId, match.subsection], ['approve', 'Central Asia', 'Turkmenistan']);
});

test('deleted stories suppress close repeats without blocking unrelated coverage by the same agency', () => {
  const original = { title: 'Serbia drops violent overthrow case against student protesters', sourceName: 'BIRN', url: 'https://birn.eu/first' };
  const { editorialLearning } = recordEditorialDecision(defaultSiteConfig(), original, 'reject');
  assert.equal(matchingEditorialDecision({ title: 'Serbia formally drops violent overthrow case against student protesters', sourceName: 'BIRN', url: 'https://birn.eu/rewrite' }, editorialLearning)?.action, 'reject');
  assert.equal(matchingEditorialDecision({ title: 'Serbia parliament passes new security law', sourceName: 'BIRN', url: 'https://birn.eu/other' }, editorialLearning), null);
});

test('a later editor decision replaces the earlier one for the same URL', () => {
  const article = { title: 'Regional security talks begin', sourceName: 'Reuters', url: 'https://reuters.com/item' };
  const approved = recordEditorialDecision(defaultSiteConfig(), article, 'approve', { sectionId: 'Miscellaneous', subsection: 'NORTH AMERICA', country: 'United States' });
  const rejected = recordEditorialDecision(approved, article, 'reject');
  assert.equal(rejected.editorialLearning.length, 1);
  assert.equal(matchingEditorialDecision(article, rejected.editorialLearning).action, 'reject');
});

test('a deletion reason survives shared settings and guides a close repeat', () => {
  const article = { title: 'Serbia parliament debates security law', sourceName: 'BIRN', url: 'https://birn.eu/security-law' };
  const saved = normalizeSiteConfig(recordEditorialRejection(defaultSiteConfig(), article, 'too broad'));
  const match = matchingEditorialDecision({ ...article, url: 'https://birn.eu/security-law?utm_source=rss' }, saved.editorialLearning);
  assert.equal(match.action, 'reject');
  assert.equal(match.reason, 'too broad');
  const custom = normalizeSiteConfig(recordEditorialRejection(saved, article, '  Outside the mandate  '));
  assert.equal(custom.editorialLearning.length, 1);
  assert.equal(custom.editorialLearning[0].reason, 'Outside the mandate');
});
