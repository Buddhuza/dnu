import { canonicalArticleUrl, displaySiteContent } from './siteConfig.js';
import { sameNewsEvent } from './storyDuplicates.js';

export function archivedStoriesFromRows(rows = []) {
  return rows.filter(row => row.locked && Array.isArray(row.snapshot?.edition?.articles) && row.snapshot?.settings?.sections)
    .flatMap(row => displaySiteContent(row.snapshot.edition.articles, row.snapshot.settings,
      new Set(row.snapshot.excluded_story_ids || []), row.snapshot.edition.importedFromSpreadsheet === true)
      .map(article => ({ ...article, editionDate: row.edition_date })));
}

function headline(value) {
  return String(value || '').toLocaleLowerCase('en').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

function closeHeadline(a, b) {
  const left = new Set(headline(a).split(' ').filter(Boolean));
  const right = new Set(headline(b).split(' ').filter(Boolean));
  if (left.size < 5 || right.size < 5) return false;
  const shared = [...left].filter(word => right.has(word)).length;
  return shared / Math.max(left.size, right.size) >= .85;
}

export function findArchivedDuplicate(article, archivedStories = []) {
  const url = canonicalArticleUrl(article.url);
  const articleDate = Date.parse(article.publishedAt);
  return archivedStories.find(previous => {
    if (url && url === canonicalArticleUrl(previous.url)) return true;
    const previousDate = Date.parse(previous.publishedAt);
    if (Number.isFinite(articleDate) && Number.isFinite(previousDate) && Math.abs(articleDate - previousDate) > 30 * 86400_000) return false;
    const title = article.title || article.headline;
    return closeHeadline(title, previous.title) && sameNewsEvent(
      { ...article, title, publishedAt: '' }, { ...previous, publishedAt: '' });
  }) || null;
}

export function archivedEditionDate(date) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${date}T12:00:00Z`));
}
