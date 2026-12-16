import { load } from 'cheerio';

const reprintSites = {
  Reuters: ['internazionale.it'],
  AFP: ['france24.com', 'rfi.fr']
};

export function headlineMatch(a, b) {
  const words = value => new Set(String(value || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(word => word.length > 2));
  const left = words(a), right = words(b);
  if (left.size < 4 || right.size < 4) return false;
  const shared = [...left].filter(word => right.has(word)).length;
  return shared / Math.max(left.size, right.size) >= 0.7;
}

export async function findFreeReprint(item, { request, extractPage, trustedPublisher }) {
  const wire = String(item.wire || item.source || '').trim();
  const sites = reprintSites[wire];
  if (!sites || !item.headline) return null;
  for (const site of sites) {
    const query = `site:${site} "${item.headline.replace(/["\r\n]/g, ' ').slice(0, 120)}"`;
    const searches = [
      `https://www.bing.com/news/search?format=RSS&q=${encodeURIComponent(query)}`,
      `https://news.google.com/rss/search?hl=en-US&gl=US&ceid=US:en&q=${encodeURIComponent(query)}`
    ];
    for (const searchUrl of searches) {
      let xml;
      try { xml = await request(searchUrl); } catch { continue; }
      const $ = load(xml, { xmlMode: true });
      for (const result of $('item').toArray().slice(0, 5)) {
        const link = $(result).find('link').first().text().trim();
        const title = $(result).find('title').first().text().replace(/\s+-\s+[^-]+$/, '');
        let host;
        try { host = new URL(link).hostname.replace(/^www\./, ''); } catch { continue; }
        if (host !== site && !host.endsWith(`.${site}`)) continue;
        if (!trustedPublisher(link) || !headlineMatch(item.headline, title)) continue;
        try {
          const page = extractPage(await request(link, true), item.headline);
          if (!page || !headlineMatch(item.headline, page.title || title) || page.wire !== wire || page.text.length < 250) continue;
          if (!page.published || Math.abs(Date.parse(page.published) - Date.parse(item.published)) > 36 * 3600000) continue;
          return { link, page, wire };
        } catch { /* Try the next result. */ }
      }
    }
  }
  return null;
}
