import sources from '../sources.json' with { type: 'json' };

const ukrainianSources = sources.filter(source => source.country === 'Ukraine');
const ukrainianIds = new Set(ukrainianSources.map(source => source.id));
const ukrainianDomains = new Set(ukrainianSources.map(source => source.domain.toLowerCase()));
const ukrainianNames = new Set(ukrainianSources.map(source => source.name.toLowerCase()));

export function isTemporarilyIgnoredSource(item) {
  if (item?.sourceCountry === 'Ukraine' || ukrainianIds.has(item?.sourceId || item?.id)
    || ukrainianNames.has(String(item?.sourceName || item?.source || '').toLowerCase())) return true;
  const domains = [item?.sourceDomain, item?.url, item?.link];
  return domains.some(value => {
    try {
      const host = new URL(String(value).includes('://') ? value : `https://${value}`).hostname.toLowerCase().replace(/^www\./, '');
      return host.endsWith('.ua') || ukrainianDomains.has(host);
    }
    catch { return false; }
  });
}
