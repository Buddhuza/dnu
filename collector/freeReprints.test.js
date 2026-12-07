import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fillFromFreeReprints, findFreeReprints, headlineSimilarity, needsFreeReprint, reprintSites } from './freeReprints.js';

const registry = JSON.parse(readFileSync(new URL('../sources.json', import.meta.url)));
const sites = reprintSites(registry);
const longText = Array.from({ length: 30 }, (_, i) => `Sentence number ${i} of the free reprint describes the agreement.`).join(' ');

test('Internazionale, France 24 and RFI are configured as free reprint sites', () => {
  assert.deepEqual(sites.map(site => [site.domain, site.agencies.join()]).sort(), [['france24.com', 'AFP'], ['internazionale.it', 'Reuters'], ['rfi.fr', 'AFP']]);
});

test('headline similarity matches reprints but not different events', () => {
  assert.ok(headlineSimilarity('Georgia ruling party moves to ban main opposition parties', "Georgia's ruling party moves to ban main opposition parties") >= 0.9);
  assert.ok(headlineSimilarity('Georgia ruling party moves to ban main opposition parties', 'Armenia opposition rallies against constitutional changes') < 0.75);
});

test('a paywalled story takes the text of a matching free reprint and keeps its own link', async () => {
  const item = { id: 'r1', link: 'https://www.reuters.com/world/europe/georgia-ban-2026-12-07/', headline: 'Georgia ruling party moves to ban main opposition parties', articleBody: 'Short teaser only.' };
  const candidates = [item,
    { link: 'https://www.internazionale.it/ultime-notizie-reuters/2026/12/07/georgia-ban', headline: "Georgia's ruling party moves to ban main opposition parties" },
    { link: 'https://www.france24.com/en/asia-pacific/20261207-japan-budget', headline: 'Japan cabinet approves record defence budget' },
    { link: 'https://www.bbc.com/news/georgia-ban', headline: 'Georgia ruling party moves to ban main opposition parties' }];
  assert.equal(needsFreeReprint(item), true);
  assert.deepEqual(findFreeReprints(item, candidates, sites).map(match => match.link), ['https://www.internazionale.it/ultime-notizie-reuters/2026/12/07/georgia-ban']);
  const fetched = [];
  const outcomes = await fillFromFreeReprints([item], candidates, sites, async link => { fetched.push(link); return longText; });
  assert.deepEqual(fetched, ['https://www.internazionale.it/ultime-notizie-reuters/2026/12/07/georgia-ban']);
  assert.equal(item.link, 'https://www.reuters.com/world/europe/georgia-ban-2026-12-07/');
  assert.equal(item.articleBody, longText);
  assert.equal(item.bodySourceName, 'Internazionale');
  assert.deepEqual(outcomes, [{ id: 'r1', status: 'extracted-reprint', reprint: fetched[0] }]);
});

test('stories with a full body, or reprints that are no longer, are left alone', async () => {
  assert.equal(needsFreeReprint({ articleBody: longText }), false);
  const item = { id: 'a1', link: 'https://example.com/a', headline: 'France and Germany agree new joint fighter jet schedule', articleBody: '' };
  const candidates = [{ link: 'https://www.rfi.fr/en/europe/20261207-fighter', headline: 'France and Germany agree new joint fighter jet schedule' }];
  assert.deepEqual(await fillFromFreeReprints([item], candidates, sites, async () => 'Too short.'), []);
  assert.equal(item.articleBody, '');
});
