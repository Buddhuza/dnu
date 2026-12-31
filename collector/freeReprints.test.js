import test from 'node:test';
import assert from 'node:assert/strict';
import { findAccessibleAlternative, findFreeReprint, headlineMatch, sameDevelopment } from './freeReprints.js';

const headline = 'Leaders agree new security talks after border clashes';
const link = 'https://www.internazionale.it/ultime-notizie-reuters/2026/12/07/security-talks';
const xml = `<rss><channel><item><title>${headline} - Internazionale</title><link>${link}</link></item></channel></rss>`;
const item = { headline, source: 'Reuters', published: '2026-12-07T07:00:00Z' };
const request = async url => url.startsWith('https://www.bing.com/') ? xml : '<html></html>';
const trustedPublisher = url => url === link;
test('accepts a matching, dated and explicitly credited free reprint', async () => {
  const found = await findFreeReprint(item, { request, trustedPublisher, extractPage: () => ({ title: headline, wire: 'Reuters', published: item.published, text: 'Article text. '.repeat(30) }) });
  assert.equal(found?.link, link);
});
test('rejects an uncredited article and unrelated headline', async () => {
  assert.equal(headlineMatch(headline, 'Leaders open security talks on border'), false);
  const found = await findFreeReprint(item, { request, trustedPublisher, extractPage: () => ({ title: headline, wire: '', published: item.published, text: 'Article text. '.repeat(30) }) });
  assert.equal(found, null);
});

test('finds a dated, readable report of the same development and credits its publisher', async () => {
  const original = 'Russia and Ukraine trade ceasefire violation accusations as POWs exchanged';
  const alternativeTitle = 'Ukraine, Russia Allege Truce Violations As New Year Arrives In Region';
  const alternativeLink = 'https://www.rferl.org/a/ukraine-russia-holiday-ceasefire-violations-prisoner-exchange/33931418.html';
  const bingLink = `https://www.bing.com/news/apiclick.aspx?url=${encodeURIComponent(alternativeLink)}`;
  const results = `<rss><channel><item><title>${alternativeTitle}</title><link>${bingLink.replaceAll('&', '&amp;')}</link></item></channel></rss>`;
  const body = 'Ukraine and Russia accused each other of violating the ceasefire while exchanging prisoners. '.repeat(8);
  assert.equal(sameDevelopment(original, alternativeTitle, body), true);
  const story = { headline: original, link: 'https://www.nbcnews.com/world/story', source: 'NBC', published: '2026-12-31T13:26:42Z', paywalled: true };
  const options = { request: async url => url.includes('bing.com') ? results : '<html></html>',
    extractPage: () => ({ title: alternativeTitle, published: '2026-12-31T17:00:00Z', text: body, status: 'publisher_article_html' }),
    trustedPublisher: url => url === alternativeLink,
    registry: [{ id: 'source-rferl', domain: 'rferl.org', name: 'RFE/RL', country: 'International' }],
    editionWindow: { start: new Date('2026-12-30T19:00:00Z'), end: new Date('2026-12-31T19:00:00Z') } };
  const found = await findAccessibleAlternative(story, options);
  assert.equal(found?.link, alternativeLink);
  assert.equal(found?.source.name, 'RFE/RL');
  assert.equal(await findAccessibleAlternative(story, { ...options, extractPage: () => ({ title: alternativeTitle, published: '2026-12-31T17:00:00Z', text: body, paywalled: true }) }), null);
  assert.equal(await findAccessibleAlternative(story, { ...options, editionWindow: { start: new Date('2026-12-30T19:00:00Z'), end: new Date('2026-12-31T15:00:00Z') } }), null);
});
