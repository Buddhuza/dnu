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

const stopWords = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'the', 'to', 'with', 'new', 'year', 'says', 'say']);

function eventWords(value) {
  const normalize = word => {
    if (/^(?:pows?|prisoners?|captives?)$/.test(word)) return 'prisoner';
    if (/^(?:exchang\w*|swapp\w*)$/.test(word)) return 'exchange';
    if (/^(?:violat\w*|breach\w*)$/.test(word)) return 'violation';
    if (/^(?:accus\w*|alleg\w*)$/.test(word)) return 'accusation';
    if (/^(?:truce|ceasefire)$/.test(word)) return 'ceasefire';
    if (/^russi\w*$/.test(word)) return 'russia';
    if (/^ukrain\w*$/.test(word)) return 'ukraine';
    return word.replace(/s$/, '');
  };
  return new Set(String(value || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
    .filter(word => word.length > 2 && !stopWords.has(word)).map(normalize));
}

export function sameDevelopment(a, b, body = '') {
  const original = eventWords(a), candidate = eventWords(b), article = eventWords(body);
  const shared = [...original].filter(word => candidate.has(word)).length;
  const supported = [...original].filter(word => article.has(word)).length;
  return original.size >= 4 && shared >= 4 && shared / original.size >= 0.58
    && shared / candidate.size >= 0.45 && supported / original.size >= 0.65;
}

function directResultUrl(value) {
  try {
    const url = new URL(value);
    if (url.hostname === 'www.bing.com' && url.pathname === '/news/apiclick.aspx')
      return url.searchParams.get('url') || '';
    if (url.hostname === 'news.google.com' || url.hostname === 'www.bing.com') return '';
    return url.href;
  } catch { return ''; }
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
        const link = directResultUrl($(result).find('link').first().text().trim());
        const title = $(result).find('title').first().text().replace(/\s+-\s+[^-]+$/, '');
        let host;
        try { host = new URL(link).hostname.replace(/^www\./, ''); } catch { continue; }
        if (host !== site && !host.endsWith(`.${site}`)) continue;
        if (!trustedPublisher(link) || !headlineMatch(item.headline, title)) continue;
        try {
          const page = extractPage(await request(link, true), item.headline);
          if (!page || page.paywalled || page.status === 'publisher_meta_excerpt' || !headlineMatch(item.headline, page.title || title) || page.wire !== wire || page.text.length < 250) continue;
          if (!page.published || Math.abs(Date.parse(page.published) - Date.parse(item.published)) > 36 * 3600000) continue;
          return { link, page, wire };
        } catch { /* Try the next result. */ }
      }
    }
  }
  return null;
}

export async function findAccessibleAlternative(item, { request, extractPage, trustedPublisher, registry, editionWindow, eligible = () => true }) {
  if (!item.paywalled || !item.headline || !Number.isFinite(Date.parse(item.published))) return null;
  const search = `https://www.bing.com/news/search?format=RSS&q=${encodeURIComponent(item.headline.replace(/["\r\n]/g, ' ').slice(0, 160))}`;
  let xml;
  try { xml = await request(search); } catch { return null; }
  const $ = load(xml, { xmlMode: true });
  const originalHost = (() => { try { return new URL(item.link).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  for (const result of $('item').toArray().slice(0, 12)) {
    const link = directResultUrl($(result).find('link').first().text().trim());
    const resultTitle = $(result).find('title').first().text().replace(/\s+-\s+[^-]+$/, '');
    let host;
    try { host = new URL(link).hostname.replace(/^www\./, ''); } catch { continue; }
    if (host === originalHost || !trustedPublisher(link)) continue;
    const source = registry.find(entry => entry.domain && (host === entry.domain || host.endsWith(`.${entry.domain}`)));
    if (!source) continue;
    try {
      const page = extractPage(await request(link, true), resultTitle);
      if (!page || page.paywalled || page.status === 'publisher_meta_excerpt' || !page.title || !page.published
        || page.text.length < 250 || page.text.split(/\s+/).length < 45
        || !headlineMatch(resultTitle, page.title) || !sameDevelopment(item.headline, page.title, page.text)
        || Math.abs(Date.parse(page.published) - Date.parse(item.published)) > 36 * 3600000
        || editionWindow && (Date.parse(page.published) < +editionWindow.start || Date.parse(page.published) > +editionWindow.end)
        || !eligible({ link, page, source })) continue;
      return { link, page, source };
    } catch { /* Try the next publisher result. */ }
  }
  return null;
}
