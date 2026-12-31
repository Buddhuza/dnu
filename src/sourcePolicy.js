import sources from '../sources.json' with { type: 'json' };

const ukrainianSourceIds = new Set(Array.from({ length: 13 }, (_, index) => `source-${index + 33}`));
const ukrainianHosts = new Set([
  'interfax.com.ua', 'ukrinform.net', 'newsukraine.rbc.ua', 'pravda.com.ua',
  'kyivpost.com', 'hromadske.ua', 'kyivindependent.com', 'nikvesti.com',
  'khpg.org', 'ukranews.com', 'unn.ua', 'euromaidanpress.com', 'tsn.ua'
]);
const armenianSourceIds = new Set(Array.from({ length: 9 }, (_, index) => `source-${index + 46}`));
const azerbaijaniSourceIds = new Set(Array.from({ length: 6 }, (_, index) => `source-${index + 55}`));
const armenianHosts = new Set(['arminfo.info']);
const russianSourceIds = new Set(['source-97', 'source-98', 'source-99', 'source-115', 'source-116']);
const russianHosts = new Set(['tass.com', 'iz.ru', 'sputniknews.com', 'sputnikglobe.com', 'themoscowtimes.com', 'meduza.io']);
const internationalOutlets = /^(?:Reuters|AP|AP News|Associated Press|AFP|Agence France-Presse|AA|Anadolu(?: Agency)?|BBC(?: News)?|DW|Deutsche Welle|dpa|Politico(?:\.eu| Europe)?|Euronews|France 24|Al Jazeera|CNN|Sky News|The Guardian|Guardian|The Independent|The Defense Post|The Record|DefenseScoop|SecurityWeek|Stars and Stripes|Financial Times|FT|RFE\/RL|VOA|Bloomberg|PBS|NBC News|ABC News|CBS News|NPR|The New York Times|The Washington Post)$/i;
const internationalSourceIds = new Set(['source-79', 'source-80', 'source-81', 'source-82', 'source-83', 'source-84', 'source-85', 'source-86', 'source-87', 'source-101', 'source-106', 'source-122', 'source-149', 'source-153', 'source-154', 'source-155', 'source-156', 'source-163', 'source-165']);
const westernOutlets = /^(?:Le Monde|Le Figaro|Libération|France Info|Franceinfo|RFI|Local\.(?:fr|de|es|se|ch|at)|Der Spiegel|Spiegel|Die Zeit|Süddeutsche Zeitung|FAZ|Tagesschau|USA Today|Axios|The Hill|Defense News|Defense One|Military Times|Breaking Defense|C-SPAN|Fox(?: News)?|ANSA|ERR|Yle|LSM|LRT|BNS|Delfi|TVP World|Radio Prague|Hina|BTA|BGNES|Ekathimerini|RTE|Polskie Radio|Novinite|Romania Insider|Cyprus Mail|Baltic Times|NewsinEnglish\.no|Copenhagen Post|Catalan News|NL Times|Dutch News|Belga|VRT|Swissinfo|Vindobona|The Journal|ITV|4 News|Iceland Review|Tovima|Malta Independent|Portugal News|Croatia Week|Slovenia Times|PAP|Internazionale)$/i;
const sourceById = new Map(sources.map(source => [source.id, source]));
const sourceByName = new Map();
for (const source of sources) {
  const name = source.name?.trim().toLowerCase();
  if (!name) continue;
  if (!sourceByName.has(name)) sourceByName.set(name, source);
  else if (sourceByName.get(name)?.country !== source.country) sourceByName.set(name, null);
}
const regionalGroups = new Map([['South Eastern Europe', 'South Eastern Europe'], ['East Europe', 'Eastern Europe'], ['South Caucasus', 'South Caucasus'], ['Central Asia', 'Central Asia']]);
const regionalGroupByName = new Map();
for (const source of sources) {
  const name = source.name?.trim().toLowerCase();
  if (!name || !regionalGroups.has(source.group)) continue;
  const region = regionalGroups.get(source.group);
  if (!regionalGroupByName.has(name)) regionalGroupByName.set(name, region);
  else if (regionalGroupByName.get(name) !== region) regionalGroupByName.set(name, '');
}

function knownSource(article) {
  return sourceById.get(article.sourceId) || sources.find(item => item.domain && (sourceHost(article) === item.domain || sourceHost(article).endsWith(`.${item.domain}`))) || sourceByName.get(String(article.sourceName || '').trim().toLowerCase());
}

function regionalSourceGroup(article) {
  const source = knownSource(article);
  return regionalGroups.get(source?.group) || regionalGroupByName.get(String(article.sourceName || '').trim().toLowerCase()) || '';
}

function westernOrInternationalOutlet(article) {
  return isInternationalOutlet(article) || westernOutlets.test(String(article.sourceName || '').trim());
}

function placementRegion(place) {
  const section = place.sectionId || place.section;
  if (section !== 'Lead stories') return section;
  const country = place.subsection;
  if (['Albania', 'Bosnia and Herzegovina', 'Montenegro', 'North Macedonia', 'Serbia', 'Serbia / Kosovo'].includes(country)) return 'South Eastern Europe';
  if (['Belarus', 'Moldova', 'Moldova / Transdniestria', 'Ukraine'].includes(country)) return 'Eastern Europe';
  if (['Armenia', 'Azerbaijan', 'Georgia', 'Georgia / Abkhazia / South Ossetia'].includes(country)) return 'South Caucasus';
  if (['Kazakhstan', 'Kyrgyzstan', 'Tajikistan', 'Turkmenistan', 'Uzbekistan'].includes(country)) return 'Central Asia';
  return section;
}

export function isInternationalOutlet(article) {
  if (!article.sourceName && !article.sourceId && !article.url) return true;
  return internationalSourceIds.has(article.sourceId) || internationalOutlets.test(String(article.sourceName || '').trim()) || ['apnews.com', 'theguardian.com', 'reuters.com', 'bbc.com', 'bbc.co.uk'].some(host => sourceHost(article) === host || sourceHost(article).endsWith(`.${host}`));
}

function sourceHost(article) {
  try { return new URL(article.url).hostname.replace(/^www\./, '').toLowerCase(); }
  catch { return ''; }
}

export function directGovernmentPublicationReason(article) {
  const name = String(article.sourceName || '').trim();
  const host = sourceHost(article);
  if (/^(?:OSCE|osce\.org|Organisation for Security and Co-operation in Europe)$/i.test(name) || /(?:^|\.)osce\.org$/i.test(host)) return 'Direct OSCE publication';
  if (/^president\.uz$/i.test(name) || /(?:^|\.)president\.uz$/i.test(host)) return 'Direct presidential publication';
  if (/^(?:World Bank|International Bank for Reconstruction and Development)$/i.test(name) || /(?:^|\.)worldbank\.org$/i.test(host)) return 'Direct organisation publication';
  if (/^(?:GOV\.UK|government of\b|ministry of\b|office of the president\b|presidency\b|prime minister(?:'s|’s)? office\b|white house\b|president of\b)/i.test(name) ||
      /\bgovernment$/i.test(name) ||
      /(?:^|\.)(?:gov|gob|gouv|go)\.[a-z]{2,3}$/i.test(host) ||
      /(?:^|\.)gov$/i.test(host)) return 'Direct government publication';
  return '';
}

export function paywalledSourceReason(article) {
  return /^Bloomberg$/i.test(String(article.sourceName || '').trim()) || /(?:^|\.)bloomberg\.com$/i.test(sourceHost(article))
    ? 'Bloomberg article is paywalled' : '';
}

export function unattributedRepublisherReason(article) {
  return /^Yahoo(?: News|\.com)?$/i.test(String(article.sourceName || '').trim())
    ? 'Yahoo republication without a verified original agency' : '';
}

export function isUkrainianOutlet(article) {
  if (ukrainianSourceIds.has(article.sourceId)) return true;
  const hostname = sourceHost(article);
  return knownSource(article)?.country === 'Ukraine' || hostname.endsWith('.ua') || [...ukrainianHosts].some(host => hostname === host || hostname.endsWith(`.${host}`));
}

export function isArmenianOutlet(article) {
  const hostname = sourceHost(article);
  return knownSource(article)?.country === 'Armenia' || armenianSourceIds.has(article.sourceId) || hostname.endsWith('.am') || armenianHosts.has(hostname) || /^(?:Armenpress|PAN|Pan Armenian|News\.am|Armenia Liberty)$/i.test(String(article.sourceName || '').trim());
}

export function isAzerbaijaniOutlet(article) {
  return knownSource(article)?.country === 'Azerbaijan' || azerbaijaniSourceIds.has(article.sourceId) || sourceHost(article).endsWith('.az') || /^(?:APA|Azernews|News\.az|Azertac|Trend)$/i.test(String(article.sourceName || '').trim());
}

export function isRussianOutlet(article) {
  const host = sourceHost(article);
  return article.russianSource === true || knownSource(article)?.country === 'Russia' || russianSourceIds.has(article.sourceId) || /^(?:TASS|Izvestia|Sputnik(?: News)?|RIA Novosti|The Moscow Times|Meduza)$/i.test(String(article.sourceName || '').trim()) || [...russianHosts].some(value => host === value || host.endsWith(`.${value}`));
}

export function isUkrainePlacement(place) {
  return (place.sectionId === 'Eastern Europe' || place.sectionId === 'Lead stories' || place.section === 'Eastern Europe' || place.section === 'Lead stories') && place.subsection === 'Ukraine';
}

export function disallowedUkraineSource(article, place = article) {
  return isUkrainePlacement(place) && isUkrainianOutlet(article);
}

export function blockedPlacementReason(article, place = article) {
  const sourceRegion = regionalSourceGroup(article);
  const targetRegion = placementRegion(place);
  const sourceName = String(article.sourceName || '').trim();
  if (sourceName === 'Trend' && targetRegion !== 'Central Asia' && place.subsection !== 'Azerbaijan') return 'Trend restricted to Azerbaijan and Central Asia';
  if (isUkrainePlacement(place) && isUkrainianOutlet(article)) return 'Ukraine coverage requires an international or Western news source';
  if (isUkrainePlacement(place) && !westernOrInternationalOutlet(article)) return 'Ukraine coverage requires an international or Western news source';
  if (sourceRegion && sourceRegion !== targetRegion && !westernOrInternationalOutlet(article) && !(sourceName === 'Trend' && (targetRegion === 'Central Asia' || place.subsection === 'Azerbaijan'))) return 'Regional source outside its coverage region';
  const section = place.sectionId || place.section;
  const russianFederationCouncilStory = /^Interfax$/i.test(sourceName) && section === 'Central Asia'
    && /\bRussian Federation Council\b/i.test(String(article.title || ''));
  if (isRussianOutlet(article) && !russianFederationCouncilStory && (section !== 'Miscellaneous' || place.subsection !== 'RUSSIA / EURASIA' || place.country !== 'Russia')) return 'Russian outlet restricted to Russia';
  if ((section === 'Miscellaneous' && place.subsection === 'RUSSIA / EURASIA' && place.country === 'Russia' || section === 'Lead stories' && place.subsection === 'Russia') && !isRussianOutlet(article) && !westernOrInternationalOutlet(article)) return 'Russia coverage requires an international, Western or Russian news source';
  if ((section === 'Miscellaneous' && place.subsection === 'WESTERN / CENTRAL EUROPE' && place.country === 'France' || section === 'Lead stories' && place.subsection === 'France') && !westernOrInternationalOutlet(article) && !/^French presidential candidate pledges to enforce ICC arrest warrant for Netanyahu if elected\b/i.test(String(article.title || ''))) return 'France coverage requires an international or Western news source';
  if ((section === 'Miscellaneous' && place.subsection === 'WESTERN / CENTRAL EUROPE' && place.country === 'Germany' || section === 'Lead stories' && place.subsection === 'Germany') && !westernOrInternationalOutlet(article)) return 'Germany coverage requires an international or Western news source';
  if ((section === 'Miscellaneous' && place.subsection === 'NORTH AMERICA' && ['United States', 'US'].includes(place.country) || section === 'Lead stories' && ['United States', 'US'].includes(place.subsection)) && !westernOrInternationalOutlet(article)) return 'US coverage requires an international or Western news source';
  if (section !== 'South Caucasus' && section !== 'Lead stories') return '';
  if (place.subsection === 'Armenia' && isAzerbaijaniOutlet(article)) return 'Azerbaijani outlet excluded from Armenia coverage';
  if (place.subsection === 'Azerbaijan' && isArmenianOutlet(article)) return 'Armenian outlet excluded from Azerbaijan coverage';
  return '';
}
