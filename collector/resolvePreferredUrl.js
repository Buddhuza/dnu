import { load } from 'cheerio';
import { headlineMatch } from './freeReprints.js';
import { publicArticleUrl } from '../server/importArticle.js';

export async function resolvePreferredUrl(article, registry, request) {
  const original = publicArticleUrl(article?.url);
  if (!original || original.hostname !== 'news.google.com' || !original.pathname.startsWith('/rss/articles/')) return original?.href || '';
  const source = registry.find(entry => entry.id === article.sourceId)
    || registry.find(entry => entry.domain === article.sourceDomain)
    || registry.find(entry => entry.name === (article.sourceName || article.source));
  if (!source?.domain || !article.title) return original.href;
  const query = `site:${source.domain} ${article.title.replace(/["\r\n]/g, ' ').slice(0, 130)}`;
  let xml;
  try { xml = await request(`https://www.bing.com/news/search?format=RSS&q=${encodeURIComponent(query)}`); }
  catch { return original.href; }
  const $ = load(xml, { xmlMode: true });
  for (const result of $('item').toArray().slice(0, 8)) {
    const title = $(result).find('title').first().text().replace(/\s+-\s+[^-]+$/, '');
    const resultLink = $(result).find('link').first().text().trim();
    let url;
    try {
      const wrapper = new URL(resultLink);
      url = publicArticleUrl(wrapper.hostname === 'www.bing.com' && wrapper.pathname === '/news/apiclick.aspx'
        ? wrapper.searchParams.get('url') : resultLink);
    } catch { continue; }
    const host = url?.hostname.replace(/^www\./, '');
    if (url && (host === source.domain || host?.endsWith(`.${source.domain}`)) && headlineMatch(article.title, title)) return url.href;
  }
  return original.href;
}
