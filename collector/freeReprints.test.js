import test from 'node:test';
import assert from 'node:assert/strict';
import { findFreeReprint, headlineMatch } from './freeReprints.js';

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
