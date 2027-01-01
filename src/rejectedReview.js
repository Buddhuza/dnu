import { canonicalArticleUrl } from './siteConfig.js';
import { isTemporarilyIgnoredSource } from './temporarySourceFilter.js';
import { isUnresolvedJamNewsLink } from './jamNewsLinks.js';
import { sameNewsEvent } from './storyDuplicates.js';

export function duplicateReference(item, draft) {
  const sourceName = String(item?.reason || '').match(/^Duplicate development; kept (.+)$/)?.[1];
  if (!sourceName) return null;
  const preferred = draft?.articles?.find(article => article.sourceName === sourceName && sameNewsEvent(item, article));
  const url = item.preferredUrl || preferred?.url;
  return /^https:\/\/[^\s]+$/i.test(String(url || '')) ? { sourceName, url } : null;
}

export function displayRejectedReason(reason, item = {}) {
  if (/^https:\/\/(?:www\.)?nbcnews\.com\/world\/ukraine\/russia-ukraine-ceasefire-violation-accusations-prisoner-exchange-rcna617205\/?(?:[?#]|$)/i.test(String(item.url || ''))
    && /^Ukraine coverage requires an international(?: or Western)? news source$/.test(String(reason || '')))
    return 'Paywall, membership';
  if (/^https:\/\/(?:www\.)?nbcnews\.com\/video\//i.test(String(item.url || ''))
    && /^Ukraine coverage requires an international(?: or Western)? news source$/.test(String(reason || '')))
    return 'Video page rather than a written news article';
  return reason === 'Ukraine coverage requires an international or Western news source'
    ? 'Ukraine coverage requires an international news source' : reason || 'No reason recorded';
}

export function pendingRejectedStories(draft, config, publishedArticles = []) {
  const deleted = new Set(config.rejectedReview?.checkedAt === draft?.checkedAt ? config.rejectedReview.deletedIds : []);
  const publishedUrls = new Set([...publishedArticles, ...(config.customArticles || [])].map(item => canonicalArticleUrl(item.url)));
  const supplemental = config.rejectedReview?.checkedAt === draft?.checkedAt ? config.rejectedReview.archiveDuplicates || [] : [];
  const seen = new Set();
  return [...(draft?.editorialRejections || []), ...supplemental].filter(item => {
    const url = canonicalArticleUrl(item?.url);
    if (!item?.id || !item?.title || isTemporarilyIgnoredSource(item) || isUnresolvedJamNewsLink(item) || item.editorDecision === 'deleted' || deleted.has(item.id)
      || publishedUrls.has(url) || seen.has(url)) return false;
    seen.add(url);
    return true;
  });
}

export function dismissRejectedStory(config, draftCheckedAt, id) {
  const prior = config.rejectedReview?.checkedAt === draftCheckedAt ? config.rejectedReview.deletedIds : [];
  return { ...config, rejectedReview: { checkedAt: draftCheckedAt, deletedIds: [...new Set([...prior, id])],
    archiveDuplicates: config.rejectedReview?.checkedAt === draftCheckedAt ? config.rejectedReview.archiveDuplicates || [] : [] } };
}
