import { canonicalArticleUrl } from './siteConfig.js';

const stopWords = new Set(['about', 'after', 'amid', 'from', 'into', 'over', 'says', 'said', 'that', 'their', 'the', 'this', 'with', 'will']);
const words = value => [...new Set(String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .match(/[a-z0-9]{3,}/g)?.filter(word => !stopWords.has(word)) || [])];
const normalisedTitle = value => words(value).join(' ');
const sourceKey = value => String(value || '').trim().toLowerCase();
const topicStopWords = new Set([...stopWords, 'news', 'report', 'reports', 'official', 'officials', 'latest', 'update', 'updates', 'people', 'new']);
const topicWords = value => words(value).filter(word => !topicStopWords.has(word)).slice(0, 24);

export function recordEditorialDecision(config, article, action, placement = {}, at = new Date().toISOString(), reason = '') {
  if (!['approve', 'reject'].includes(action) || !article?.title || !article?.url) return config;
  const decision = {
    action, title: article.title, sourceName: article.sourceName || '', url: article.url, at,
    reason: action === 'reject' ? String(reason || '').trim().slice(0, 300) : '',
    sectionId: action === 'approve' ? placement.sectionId || '' : '',
    subsection: action === 'approve' ? placement.subsection || '' : '',
    country: action === 'approve' ? placement.country || '' : ''
  };
  const key = canonicalArticleUrl(article.url);
  const prior = (config.editorialLearning || []).filter(item => canonicalArticleUrl(item.url) !== key);
  return { ...config, editorialLearning: [...prior, decision].slice(-500) };
}

export function recordEditorialRejection(config, article, reason) {
  return recordEditorialDecision(config, article, 'reject', {}, new Date().toISOString(), reason);
}

export function recordAddedArticle(config, article) {
  const saved = recordEditorialDecision(config, article, 'approve', {
    sectionId: article.sectionId, subsection: article.subsection, country: article.country || ''
  });
  if (saved === config) return config;
  const decisions = [...saved.editorialLearning];
  decisions[decisions.length - 1] = { ...decisions.at(-1), origin: 'add', topicTerms: topicWords(article.title) };
  return { ...saved, editorialLearning: decisions };
}

export function matchingEditorialDecision(article, decisions = []) {
  const url = canonicalArticleUrl(article.url || article.link);
  const title = normalisedTitle(article.title || article.headline);
  const currentWords = words(article.title || article.headline);
  const source = sourceKey(article.sourceName || article.source);
  for (const item of [...decisions].reverse()) {
    if (url && url === canonicalArticleUrl(item.url)) return item;
    const learnedTitle = normalisedTitle(item.title);
    if (!title || !learnedTitle) continue;
    if (title === learnedTitle) return item;
    if (source !== sourceKey(item.sourceName) && !(item.origin === 'add' && item.action === 'approve')) continue;
    const learnedWords = words(item.title);
    const shared = currentWords.filter(word => learnedWords.includes(word)).length;
    if (shared >= 4 && shared / Math.max(currentWords.length, learnedWords.length) >= 0.75) return item;
  }
  return null;
}

export function matchingAddedTopic(article, decisions = []) {
  const candidateWords = topicWords(article.title || article.headline);
  if (candidateWords.length < 3) return null;
  for (const item of [...decisions].reverse()) {
    if (item.action !== 'approve' || item.origin !== 'add' || !item.sectionId || !item.subsection) continue;
    const learnedWords = Array.isArray(item.topicTerms) ? item.topicTerms : topicWords(item.title);
    if (learnedWords.length < 3) continue;
    const shared = candidateWords.filter(word => learnedWords.includes(word)).length;
    if (shared >= 3 && shared / Math.min(candidateWords.length, learnedWords.length) >= 0.55) return item;
  }
  return null;
}
