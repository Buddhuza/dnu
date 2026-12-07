// Free reprints: when a selected story is paywalled or only partly readable, find the same story
// on a site that reprints agency copy for free (configured in sources.json as `freeReprintOf`) and
// use that page's text as the article body. The story keeps its original link, agency and placement.

export const PARTIAL_BODY_WORDS = 120;
const stopWords = new Set('the and for from with that this after over into amid about against says said will would could have has had been were was are its their his her not but who what when where which while more than they them news live update updates latest exclusive analysis'.split(' '));

export function headlineTokens(text) {
  return [...new Set(String(text || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/['’]s\b/g, '').replace(/[^a-z0-9]+/g, ' ').split(' ')
    .filter(word => word.length > 2 && !stopWords.has(word)))];
}

export function headlineSimilarity(a, b) {
  const left = headlineTokens(a), right = new Set(headlineTokens(b));
  if (left.length < 3 || right.size < 3) return 0;
  const shared = left.filter(word => right.has(word)).length;
  return shared / Math.min(left.length, right.size);
}

const words = text => String(text || '').trim().split(/\s+/).filter(Boolean).length;
const hostOf = link => { try { return new URL(link).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
const onDomain = (link, domain) => { const host = hostOf(link); return host === domain || host.endsWith(`.${domain}`); };

export function reprintSites(registry) {
  return registry.filter(source => Array.isArray(source.freeReprintOf) && source.freeReprintOf.length)
    .map(source => ({ domain: source.domain, name: source.name, agencies: source.freeReprintOf }));
}

export function needsFreeReprint(item) {
  return !item.fromLiveBlog && words(item.articleBody) < PARTIAL_BODY_WORDS;
}

// Returns reprint candidates for one story, best match first.
export function findFreeReprints(item, candidates, sites, threshold = 0.75) {
  if (!sites.length) return [];
  return candidates
    .filter(other => other !== item && other.link && other.link !== item.link && !onDomain(item.link, hostOf(other.link) || '-'))
    .map(other => ({ other, site: sites.find(site => onDomain(other.link, site.domain)) }))
    .filter(({ site }) => site)
    .map(({ other, site }) => ({ link: other.link, headline: other.headline, site, score: headlineSimilarity(item.headline, other.headline) }))
    .filter(match => match.score >= threshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

// Fetches the best free reprint and copies its text when it is longer than what the original yielded.
export async function fillFromFreeReprints(items, candidates, sites, fetchPage) {
  const outcomes = [];
  for (const item of items) {
    if (!needsFreeReprint(item)) continue;
    for (const match of findFreeReprints(item, candidates, sites)) {
      try {
        const text = String(await fetchPage(match.link, item.headline) || '').trim();
        if (words(text) >= Math.max(PARTIAL_BODY_WORDS, words(item.articleBody) + 1)) {
          item.articleBody = text;
          item.bodySourceUrl = match.link;
          item.bodySourceName = match.site.name;
          outcomes.push({ id: item.id, status: 'extracted-reprint', reprint: match.link });
          break;
        }
      } catch { /* Try the next match. */ }
    }
  }
  return outcomes;
}
