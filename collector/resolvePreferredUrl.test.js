import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePreferredUrl } from './resolvePreferredUrl.js';

test('duplicate reference resolves a Google News pointer to the retained publisher article', async () => {
  const article = { url: 'https://news.google.com/rss/articles/example?oc=5',
    title: "Iran's foreign minister warns the country is 'ready for war'",
    sourceId: 'sky', sourceName: 'Sky News' };
  const link = 'https://news.sky.com/story/iran-foreign-minister-warns-country-ready-for-war-12345678';
  const wrapped = `https://www.bing.com/news/apiclick.aspx?url=${encodeURIComponent(link)}`;
  const xml = `<rss><channel><item><title>${article.title}</title><link>${wrapped.replaceAll('&', '&amp;')}</link></item></channel></rss>`;
  assert.equal(await resolvePreferredUrl(article, [{ id: 'sky', name: 'Sky News', domain: 'news.sky.com' }], async () => xml), link);
  assert.equal(await resolvePreferredUrl({ url: article.url, headline: article.title, title: article.title,
    source: 'Sky News', sourceDomain: 'news.sky.com' }, [{ id: 'sky', name: 'Sky News', domain: 'news.sky.com' }], async () => xml), link);
  assert.equal(await resolvePreferredUrl(article, [{ id: 'sky', name: 'Sky News', domain: 'news.sky.com' }], async () => '<rss/>'), article.url);
});
