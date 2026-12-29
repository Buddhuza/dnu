export function isUnresolvedJamNewsLink(item) {
  const source = String(item?.sourceDomain || item?.sourceName || item?.source || item?.sourceId || '').toLowerCase();
  if (!['jam-news.net', 'jamnews', 'source-66'].includes(source)) return false;
  try {
    const url = new URL(item?.url || item?.link);
    return url.hostname === 'news.google.com' && url.pathname.startsWith('/rss/articles/');
  } catch { return false; }
}
