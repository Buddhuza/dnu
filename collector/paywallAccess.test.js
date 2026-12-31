import test from 'node:test';
import assert from 'node:assert/strict';
import { extractPage_ } from './rules.js';
import { adaptSelectedArticles } from './dnuEdition.js';

const title = 'Russia and Ukraine trade ceasefire violation accusations as POWs exchanged';
const link = 'https://www.nbcnews.com/world/ukraine/russia-ukraine-ceasefire-violation-accusations-prisoner-exchange-rcna617205';

test('paywalled article metadata overrides a structured article excerpt', () => {
  const html = `<script type="application/ld+json">${JSON.stringify({
    '@type': 'NewsArticle', headline: title, datePublished: '2026-12-31T13:26:42Z',
    isAccessibleForFree: false, articleBody: 'A preview paragraph that should not count as a free full article.'
  })}</script>`;
  const page = extractPage_(html, title);
  assert.equal(page.paywalled, true);
  assert.equal(page.text, '');
  assert.equal(page.status, 'paywall');
});

test('a paywalled NBC report is rejected for access, not source origin', () => {
  const selected = [{ id: link, link, headline: title, source: 'NBC', sourceDomain: 'nbcnews.com',
    published: '2026-12-31T13:26:42Z', paywalled: true }];
  const registry = [{ id: 'source-159', domain: 'nbcnews.com', name: 'NBC', country: 'International' }];
  const result = adaptSelectedArticles(selected, new Set(), registry);
  assert.equal(result.articles.length, 0);
  assert.equal(result.rejected[0].reason, 'Paywall, membership');
});
