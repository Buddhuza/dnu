import { readFile, writeFile, rename } from 'node:fs/promises';
import { writeFileSync, renameSync } from 'node:fs';
import { load } from 'cheerio';
import { listingCandidates_, parseItem_, extractPage_, baselineScore_, selectArticles_, publicSummary_, feeds_, PUBLISHER_PAGES } from './rules.js';
import { adaptSelectedArticles, dedupeNativeEvents, limitBelarusStateAgency } from './dnuEdition.js';
import { selectWeekendStories, ensureUkraineWarLeads } from '../src/weekendEdition.js';
import { collectionDataPath, ensureCollectionData } from '../server/dataDirectory.js';
import { collectorClient, loadEditorialLearning } from './loadEditorialLearning.js';
import { archivedEditionDate, archivedStoriesFromRows, findArchivedDuplicate } from '../src/archiveDuplicates.js';
import { matchingAddedTopic, matchingEditorialDecision } from '../src/editorialLearning.js';
import { extractDwLiveBlogEntries, isDwLiveBlog } from './dwLiveBlog.js';
import { extractSkyLiveBlogEntries, SKY_UKRAINE_LIVE_URL, SKY_UKRAINE_LIVE_FEED } from './skyLiveBlog.js';
import { extractCbsLiveBlogEntries, isCbsLiveBlog } from './cbsLiveBlog.js';
import { extractAlJazeeraLiveBlogEntries, isAlJazeeraLiveBlog, alJazeeraAmpUrl, alJazeeraMissingPostIds } from './alJazeeraLiveBlog.js';
import { extractBbcLiveBlogEntries, isBbcLiveBlog } from './bbcLiveBlog.js';
import { extractGuardianLiveBlogEntries, isGuardianLiveBlog, guardianNextPageUrl, guardianOldestPostTime } from './guardianLiveBlog.js';
import { extractFrance24LiveBlogEntries, isFrance24LiveBlog } from './france24LiveBlog.js';
import { extractIndependentLiveBlogEntries, independentLiveBlogPageUrls, isIndependentLiveBlog } from './independentLiveBlog.js';
import { isLiveBlogParentCandidate } from './liveBlogCandidates.js';
import { newSourceListingCandidates, shortlistNewSourcePages } from './newSourceListings.js';
import { findAccessibleAlternative, findFreeReprint } from './freeReprints.js';
import { resolvePreferredUrl } from './resolvePreferredUrl.js';
import { articlePlacement, publicArticleUrl } from '../server/importArticle.js';
import { blockedPlacementReason, directGovernmentPublicationReason, paywalledSourceReason } from '../src/sourcePolicy.js';
import { excludedHeadlineReason } from '../src/headlinePolicy.js';
import { isTemporarilyIgnoredSource } from '../src/temporarySourceFilter.js';
import { isUnresolvedJamNewsLink } from '../src/jamNewsLinks.js';

const root = new URL('../', import.meta.url);
ensureCollectionData();
const startedAt = new Date().toISOString();
const trigger = process.env.DNU_COLLECTION_TRIGGER === 'manual' ? 'manual' : 'automatic';
const progressFile = collectionDataPath('native-collection-progress.json');
function progress(state, phase, message, completed = 0, total = 0, details = {}) {
  const update = { state, phase, message, startedAt, updatedAt: new Date().toISOString(), completed, total, trigger, ...details };
  const temporary = collectionDataPath(`native-collection-progress.${process.pid}.tmp`);
  writeFileSync(temporary, JSON.stringify(update));
  renameSync(temporary, progressFile);
  console.log('DNU_PROGRESS ' + JSON.stringify(update));
}
const registry = JSON.parse(await readFile(new URL('sources.json',root)));
let editorialLearning = [];
try { editorialLearning = await loadEditorialLearning(); }
catch (error) { console.warn(`Could not load editor decisions: ${error.message}`); }
console.log(`Loaded ${editorialLearning.length} saved editor decisions for collection.`);
let archivedStories = [];
const archiveClient = await collectorClient();
if (archiveClient) {
  const { data, error } = await archiveClient.from('dnu_archives')
    .select('edition_date,locked,snapshot').eq('locked', true).order('edition_date', { ascending: false });
  if (error) throw new Error(`Could not compare archived editions: ${error.message}`);
  archivedStories = archivedStoriesFromRows(data || []);
  console.log(`Loaded ${archivedStories.length} archived stories for duplicate checks.`);
} else console.warn('Archived-edition duplicate checks unavailable: no Supabase key configured.');
const end = new Date();
const hours = new Intl.DateTimeFormat('en',{weekday:'short',timeZone:'Europe/Vienna'}).format(end)==='Mon' ? 72 : 24;
const window = {end, start:new Date(+end-hours*3600000),hours};
const routes = new Map();
function route(source,url,kind,search=false) {
  if(url && !routes.has(url)) routes.set(url,{...source,url,publisherDomain:source.domain,kind,search});
}
for(const source of registry){
  for(const url of source.feedUrls || []) route(source,url,'rss');
  route(source,source.listingUrl,'html');
  route(source,source.url,'html');
  if (source.domain !== 'jam-news.net') route(source,'https://news.google.com/rss/search?hl=en-US&gl=US&ceid=US:en&q='+encodeURIComponent('site:'+source.domain+' when:'+hours+'h'),'rss',true);
}
// The current live-blog URL changes each day; discover it from publisher listings.
for (const [domain, url] of [['cbsnews.com', 'https://www.cbsnews.com/'], ['aljazeera.com', 'https://www.aljazeera.com/'], ['bbc.com', 'https://www.bbc.com/'], ['theguardian.com', 'https://www.theguardian.com/']]) {
  const source = registry.find(item => item.domain === domain);
  if (source) route(source, url, 'html');
}
const france24 = registry.find(item => item.domain === 'france24.com');
if (france24) route(france24, 'https://www.france24.com/en/europe/', 'html');
for (const [domain, url] of [['pap.pl', 'https://www.pap.pl/en'], ['therecord.media', 'https://therecord.media/'], ['koreatimes.co.kr', 'https://www.koreatimes.co.kr/'],
  ['koreatimes.co.kr', 'https://www.koreatimes.co.kr/foreignaffairs'],
  ['koreatimes.co.kr', 'https://www.koreatimes.co.kr/southkorea']]) {
  const source = registry.find(item => item.domain === domain);
  if (source) route(source, url, 'html');
}
for(const [url] of PUBLISHER_PAGES){
  const host=new URL(url).hostname.replace(/^www\./,'');
  const source=registry.find(s=>host===s.domain||host.endsWith('.'+s.domain));
  if(source) route(source,url,'html');
}
for (const feed of feeds_(window,registry)) {
  if (routes.has(feed.url)) continue;
  const source = registry.find(s => s.domain === feed.publisherDomain || s.name === feed.name);
  routes.set(feed.url, {...source, ...feed, kind:feed.kind === 'publisher' ? 'html' : 'rss'});
}
function xmlElement($, node){
  return {getName:()=>node.name.split(':').pop(),getText:()=>$(node).text(),
    getChildren:()=>$(node).children().toArray().map(child=>xmlElement($, child)),
    getAttribute:name=>node.attribs[name] ? {getValue:()=>node.attribs[name]} : null};
}
function trustedPublisher(url) {
  return Boolean(publicArticleUrl(url));
}
async function request(url, publisherPage = false){
  if (publisherPage && !trustedPublisher(url)) throw Error('Unsafe publisher URL');
  const response=await fetch(url,{redirect:publisherPage?'error':'follow',signal:AbortSignal.timeout(10000),headers:{'User-Agent':'DNU news collector/1.0'}});
  if(!response.ok) throw Error('HTTP '+response.status);
  const chunks=[];let size=0;
  for await(const chunk of response.body){size+=chunk.length;if(size>4000000)throw Error('Page exceeds size limit');chunks.push(chunk);}
  return Buffer.concat(chunks).toString('utf8');
}
async function parallel(items,action){
  const queue=[...items];await Promise.all(Array.from({length:12},async()=>{while(queue.length)await action(queue.shift());}));
}
const candidates=[],outcomes=[];
const filter=process.env.DNU_TEST_DOMAIN;
const activeRoutes=[...routes.values()].filter(f=>(!filter||f.domain===filter) && !isTemporarilyIgnoredSource(f));
let routesDone=0;
progress('running','routes','Checking publisher feeds and pages…',0,activeRoutes.length);
await parallel(activeRoutes,async feed=>{
  let rows;
  try {const raw=await request(feed.url);
    if(feed.kind==='html')rows=newSourceListingCandidates(raw,feed,window,registry);
    else {const $=load(raw,{xmlMode:true});rows=$('item,entry').toArray().map(n=>parseItem_(xmlElement($,n),feed,window,registry)).filter(x=>x.id);}
    candidates.push(...rows);outcomes.push({id:feed.id,url:feed.url,status:'checked',count:rows.length});
  }catch(error){outcomes.push({id:feed.id,url:feed.url,status:'failed',reason:error.message});}
  routesDone++;
  if(routesDone%20===0||routesDone===activeRoutes.length) progress('running','routes','Checking publisher feeds and pages…',routesDone,activeRoutes.length,{candidates:candidates.length,failedRoutes:outcomes.filter(x=>x.status==='failed').length});
});
const liveParents = [...new Map(candidates.filter(item => isDwLiveBlog(item.link) && !new URL(item.link).searchParams.has('dnu-update'))
  .map(item => [new URL(item.link).pathname, item])).values()].slice(0, 8);
await parallel(liveParents, async parent => {
  try {
    const entries = extractDwLiveBlogEntries(await request(parent.link, true), parent)
      .filter(item => Date.parse(item.published) >= +window.start && Date.parse(item.published) <= +end);
    candidates.push(...entries);
    console.log(`DW live blog ${parent.link}: ${entries.length} dated individual updates in window.`);
  } catch (error) { console.warn(`DW live blog ${parent.link}: ${error.message}`); }
});
if (!filter || filter === 'bbc.com') {
  const source = registry.find(item => item.domain === 'bbc.com');
  const parents = [...new Map(candidates.filter(item => isBbcLiveBlog(item.link) && !new URL(item.link).searchParams.has('post'))
    .map(item => [new URL(item.link).pathname, item])).values()].slice(0, 8);
  await parallel(parents, async parent => {
    try {
      const entries = extractBbcLiveBlogEntries(await request(parent.link, true), parent)
        .filter(item => Date.parse(item.published) >= +window.start && Date.parse(item.published) <= +end);
      candidates.push(...entries);
      outcomes.push({ id: source?.id, url: parent.link, status: 'checked', count: entries.length });
      console.log(`BBC live blog ${parent.link}: ${entries.length} dated individual updates in window.`);
    } catch (error) {
      outcomes.push({ id: source?.id, url: parent.link, status: 'failed', reason: error.message });
      console.warn(`BBC live blog ${parent.link}: ${error.message}`);
    }
  });
}
if (!filter || filter === 'theguardian.com') {
  const source = registry.find(item => item.domain === 'theguardian.com');
  const parents = [...new Map(candidates.filter(item => isGuardianLiveBlog(item.link) && !new URL(item.link).searchParams.has('page'))
    .map(item => [new URL(item.link).pathname, item])).values()].slice(0, 8);
  await parallel(parents, async parent => {
    const entries = [], visited = new Set();
    let page = parent.link;
    try {
      for (let number = 0; page && number < 12 && !visited.has(page); number++) {
        visited.add(page);
        const html = await request(page, true);
        entries.push(...extractGuardianLiveBlogEntries(html, parent)
          .filter(item => Date.parse(item.published) >= +window.start && Date.parse(item.published) <= +end));
        const oldest = guardianOldestPostTime(html);
        if (!oldest || oldest < +window.start) break;
        page = guardianNextPageUrl(html, parent.link);
      }
      candidates.push(...entries);
      outcomes.push({ id: source?.id, url: parent.link, status: 'checked', count: entries.length });
      console.log(`Guardian live blog ${parent.link}: ${entries.length} dated individual updates in window.`);
    } catch (error) {
      candidates.push(...entries);
      outcomes.push({ id: source?.id, url: parent.link, status: 'failed', count: entries.length, reason: error.message });
      console.warn(`Guardian live blog ${parent.link}: ${error.message}`);
    }
  });
}
if (!filter || filter === 'france24.com') {
  const parents = [...new Map(candidates.filter(item => isFrance24LiveBlog(item.link) && !new URL(item.link).searchParams.has('arena_mid'))
    .map(item => [new URL(item.link).pathname, item])).values()].slice(0, 8);
  await parallel(parents, async parent => {
    try {
      const entries = extractFrance24LiveBlogEntries(await request(parent.link, true), parent)
        .filter(item => Date.parse(item.published) >= +window.start && Date.parse(item.published) <= +end);
      candidates.push(...entries);
      outcomes.push({ id: france24?.id, url: parent.link, status: 'checked', count: entries.length });
      console.log(`France 24 live blog ${parent.link}: ${entries.length} dated individual updates in window.`);
    } catch (error) {
      outcomes.push({ id: france24?.id, url: parent.link, status: 'failed', reason: error.message });
      console.warn(`France 24 live blog ${parent.link}: ${error.message}`);
    }
  });
}
if (!filter || filter === 'independent.co.uk') {
  const source = registry.find(item => item.domain === 'independent.co.uk');
  const parents = [...new Map(candidates.filter(item => isIndependentLiveBlog(item.link) && !new URL(item.link).hash)
    .map(item => [new URL(item.link).pathname, item])).values()].slice(0, 8);
  await parallel(parents, async parent => {
    try {
      const firstPage = await request(parent.link, true);
      const pages = independentLiveBlogPageUrls(firstPage, parent.link);
      const entries = [];
      for (const [index, pageUrl] of pages.entries()) {
        const html = index ? await request(pageUrl, true) : firstPage;
        entries.push(...extractIndependentLiveBlogEntries(html, { ...parent, link: pageUrl })
          .filter(item => Date.parse(item.published) >= +window.start && Date.parse(item.published) <= +end));
      }
      candidates.push(...entries);
      outcomes.push({ id: source?.id, url: parent.link, status: 'checked', count: entries.length });
      console.log(`Independent live blog ${parent.link}: ${entries.length} dated individual updates across ${pages.length} pages in window.`);
    } catch (error) {
      outcomes.push({ id: source?.id, url: parent.link, status: 'failed', reason: error.message });
      console.warn(`Independent live blog ${parent.link}: ${error.message}`);
    }
  });
}
if (!filter || filter === 'cbsnews.com') {
  const cbsSource = registry.find(source => source.domain === 'cbsnews.com');
  const parents = [...new Map(candidates.filter(item => isCbsLiveBlog(item.link))
    .map(item => [new URL(item.link).pathname, item])).values()].slice(0, 8);
  await parallel(parents, async parent => {
    try {
      const entries = extractCbsLiveBlogEntries(await request(parent.link, true), parent)
        .filter(item => Date.parse(item.published) >= +window.start && Date.parse(item.published) <= +end);
      candidates.push(...entries);
      outcomes.push({ id: cbsSource?.id, url: parent.link, status: 'checked', count: entries.length });
      console.log(`CBS live blog ${parent.link}: ${entries.length} dated individual updates in window.`);
    } catch (error) {
      outcomes.push({ id: cbsSource?.id, url: parent.link, status: 'failed', reason: error.message });
      console.warn(`CBS live blog ${parent.link}: ${error.message}`);
    }
  });
}
if (!filter || filter === 'aljazeera.com') {
  const source = registry.find(item => item.domain === 'aljazeera.com');
  const parents = [...new Map(candidates.filter(item => isAlJazeeraLiveBlog(item.link))
    .map(item => [new URL(item.link).pathname, item])).values()].slice(0, 8);
  await parallel(parents, async parent => {
    try {
      const ampUrl = alJazeeraAmpUrl(parent.link);
      const entries = extractAlJazeeraLiveBlogEntries(await request(ampUrl, true), parent)
        .filter(item => Date.parse(item.published) >= +window.start && Date.parse(item.published) <= +end);
      const missing = alJazeeraMissingPostIds(await request(`${new URL(parent.link).origin}${new URL(parent.link).pathname}`, true), entries, window.start, end);
      for (let index = 0; index < missing.length; index += 4) {
        const older = await Promise.all(missing.slice(index, index + 4).map(async id => {
          try { return extractAlJazeeraLiveBlogEntries(await request(`${ampUrl}?update=${id}`, true), parent); }
          catch (error) { console.warn(`Al Jazeera live update ${id}: ${error.message}`); return []; }
        }));
        entries.push(...older.flat());
      }
      candidates.push(...entries);
      outcomes.push({ id: source?.id, url: parent.link, status: 'checked', count: entries.length });
      console.log(`Al Jazeera live blog ${parent.link}: ${entries.length} dated individual updates in window.`);
    } catch (error) {
      outcomes.push({ id: source?.id, url: parent.link, status: 'failed', reason: error.message });
      console.warn(`Al Jazeera live blog ${parent.link}: ${error.message}`);
    }
  });
}
if (!filter || filter === 'news.sky.com') {
  const skySource = registry.find(source => source.domain === 'news.sky.com');
  try {
    const parent = { link: SKY_UKRAINE_LIVE_URL, headline: 'Ukraine war latest', source: skySource?.name || 'Sky News',
      sourceDomain: 'news.sky.com', sourceCountry: 'International', sourceVerified: true };
    const skyFeed = JSON.parse((await request(SKY_UKRAINE_LIVE_FEED)).replace(/^\uFEFF/, ''));
    if (skyFeed?.success !== true || !Array.isArray(skyFeed.result)) throw Error('Unexpected Sky live feed response');
    const entries = extractSkyLiveBlogEntries(skyFeed, parent)
      .filter(item => Date.parse(item.published) >= +window.start && Date.parse(item.published) <= +end);
    candidates.push(...entries);
    outcomes.push({ id: skySource?.id, url: SKY_UKRAINE_LIVE_FEED, status: 'checked', count: entries.length });
    console.log(`Sky Ukraine live blog: ${entries.length} dated individual updates in window.`);
  } catch (error) {
    outcomes.push({ id: skySource?.id, url: SKY_UKRAINE_LIVE_FEED, status: 'failed', reason: error.message });
    console.warn(`Sky Ukraine live blog: ${error.message}`);
  }
}
const collectionKey = item => isBbcLiveBlog(item.link) ? item.link.replace(/#post$/i, '') : item.link;
const articleCandidates = candidates.filter(item => !isLiveBlogParentCandidate(item) && !isTemporarilyIgnoredSource(item) && !isUnresolvedJamNewsLink(item));
const byLink = new Map(articleCandidates.sort((a,b)=>a.id.localeCompare(b.id)).map(item => [collectionKey(item), item]));
for (const item of articleCandidates) if (item.fromLiveBlog && item.articleBody) byLink.set(collectionKey(item), item);
const distinct = [...byLink.values()];
for(const item of distinct)item.score=baselineScore_(item);
const shortlist=shortlistNewSourcePages(distinct.filter(x=>x.score>0 && !x.fromLiveBlog && !x.link.startsWith('https://news.google.com/')));
let checkedPages=0;
progress('running','articles','Reading shortlisted original articles…',0,shortlist.length,{candidates:distinct.length});
await parallel(shortlist,async item=>{
  try {const page=extractPage_(await request(item.link,true),item.headline);if(page){item.published=page.published||item.published;item.pageVerified=Boolean(page.published);item.articleBody=page.text||'';item.paywalled=page.paywalled===true;item.wire=page.wire||item.wire;}}catch{/* Feed evidence remains available. */}
  checkedPages++;
  if(checkedPages%10===0||checkedPages===shortlist.length) progress('running','articles','Reading shortlisted original articles…',checkedPages,shortlist.length,{candidates:distinct.length});
});
const inWindow = distinct.filter(x=>Date.parse(x.published)>=+window.start && Date.parse(x.published)<=+end);
const selected=selectArticles_(inWindow);
await parallel(selected.filter(item => item.link.startsWith('https://news.google.com/rss/articles/')), async item => {
  const publisherUrl = await resolvePreferredUrl({ ...item, url: item.link, title: item.headline }, registry, request);
  if (publisherUrl && publisherUrl !== item.link) { item.originalLink = item.link; item.link = publisherUrl; }
});
const selectedUrls = new Set(selected.flatMap(item => [item.link, item.originalLink].filter(Boolean)));
for (const item of inWindow) {
  if (selectedUrls.has(item.link) || (matchingEditorialDecision(item, editorialLearning)?.action !== 'approve'
    && !matchingAddedTopic(item, editorialLearning))) continue;
  selected.push(item);
  selectedUrls.add(item.link);
}
const bodyOutcomes=[];
const bodyTargets=selected.filter(item=>(!item.articleBody || item.articleBody.length < 250) && !item.link.startsWith('https://news.google.com/'));
let bodiesDone=0;
progress('running','bodies','Checking full text for selected stories…',0,bodyTargets.length,{selected:selected.length});
await parallel(bodyTargets,async item=>{
  let fetchError;
  try {
    const page=extractPage_(await request(item.link,true),item.headline);
    if(page){item.published=page.published||item.published;item.pageVerified=Boolean(page.published);item.articleBody=page.text||'';item.paywalled=page.paywalled===true;item.wire=page.wire||item.wire;}
  } catch(error){fetchError=error;}
  if (!item.articleBody || item.articleBody.length < 250) {
    const reprint = await findFreeReprint(item, { request, extractPage: extractPage_, trustedPublisher });
    if (reprint) { item.link = reprint.link; item.articleBody = reprint.page.text; item.paywalled = false; item.wire = reprint.wire; item.published = reprint.page.published; item.pageVerified = true; item.reprintUrl = reprint.link; }
  }
  if (item.paywalled && !item.reprintUrl) {
    const alternative = await findAccessibleAlternative(item, { request, extractPage: extractPage_, trustedPublisher, registry, editionWindow: window,
      eligible: ({ link, page, source }) => {
        const candidate = { url: link, title: page.title, sourceId: source.id, sourceName: source.name, sourceDomain: source.domain };
        const placement = articlePlacement({}, page.title, page.text);
        return placement && !isTemporarilyIgnoredSource(candidate) && !directGovernmentPublicationReason(candidate)
          && !paywalledSourceReason(candidate) && !excludedHeadlineReason(page.title, page.text, link, page.text)
          && !blockedPlacementReason(candidate, placement);
      } });
    if (alternative) {
      item.originalLink = item.link;
      item.id = alternative.link;
      item.link = alternative.link;
      item.headline = alternative.page.title;
      item.description = '';
      item.summary = '';
      item.source = alternative.source.name;
      item.sourceDomain = alternative.source.domain;
      item.sourceCountry = alternative.source.country;
      item.sourceVerified = true;
      item.articleBody = alternative.page.text;
      item.paywalled = false;
      item.wire = alternative.page.wire || '';
      item.published = alternative.page.published;
      item.pageVerified = true;
      item.alternativeUrl = alternative.link;
    }
  }
  bodyOutcomes.push({id:item.id,status:item.alternativeUrl?'verified_alternative':item.reprintUrl?'verified_reprint':item.paywalled?'paywall':item.articleBody?'extracted':fetchError?'failed':'unavailable',reprintUrl:item.reprintUrl,alternativeUrl:item.alternativeUrl,reason:!item.articleBody?fetchError?.message:undefined});
  bodiesDone++;
  if(bodiesDone%5===0||bodiesDone===bodyTargets.length) progress('running','bodies','Checking full text for selected stories…',bodiesDone,bodyTargets.length,{selected:selected.length});
});
progress('running','selection','Applying editorial rules and removing duplicates…',0,0,{selected:selected.length});
const verifiedSelected=selected.filter(item=>Date.parse(item.published)>=+window.start && Date.parse(item.published)<=+end);
const leads=new Set();
for (const item of verifiedSelected) item.publicSummary = publicSummary_(item, leads.has(item.id));
const adapted = adaptSelectedArticles(verifiedSelected, leads, registry, editorialLearning);
const archivedDuplicates = [];
const freshArticles = adapted.articles.filter(article => {
  const match = findArchivedDuplicate(article, archivedStories);
  if (!match) return true;
  archivedDuplicates.push({ ...article, reason: `Duplicate. Reported on ${archivedEditionDate(match.editionDate)}` });
  return false;
});
const reviewed = selectWeekendStories(freshArticles);
const finalSelection = dedupeNativeEvents(reviewed.articles);
const balancedSelection = limitBelarusStateAgency(finalSelection.articles);
const leadSelection = ensureUkraineWarLeads(balancedSelection.articles, reviewed.leadOrigins);
const articles = leadSelection.articles;
const duplicateDecisions = await Promise.all([...reviewed.removed, ...finalSelection.removed].map(async item => ({ ...item.article,
  reason: 'Duplicate development; kept ' + item.preferred.sourceName,
  preferredUrl: await resolvePreferredUrl(item.preferred, registry, request) })));
const rejected = [...adapted.rejected, ...archivedDuplicates, ...duplicateDecisions,
  ...balancedSelection.removed.map(article => ({ ...article,
    reason: 'Limit on Belarus state agency coverage' }))];
console.log(JSON.stringify({routes:outcomes.length,failed:outcomes.filter(x=>x.status==='failed').length,candidates:distinct.length,selected:articles.length,rejected:rejected.length,bodies:articles.filter(x=>x.body).length,firstFailure:outcomes.find(x=>x.status==='failed')?.reason}));
if(!articles.length && !archivedDuplicates.length){progress('failed','selection','No qualifying articles. Previous edition retained.');throw Error('No qualifying articles. Previous edition retained.');}
const output=collectionDataPath(filter?'native-test-edition.json':process.argv.includes('--stage')?'native-pending.json':'prepared-update.json');
const temporary=output+'.'+process.pid+'.tmp';
await writeFile(temporary,JSON.stringify({nativeEdition:true,title:'DAILY NEWS UPDATE',checkedAt:end.toISOString(),windowStart:window.start.toISOString(),windowEnd:end.toISOString(),windowHours:hours,articles,sourceOutcomes:outcomes,bodyOutcomes,editorialRejections:rejected,leadOrigins:leadSelection.leadOrigins}));
await rename(temporary,output);
progress('complete','complete',`Draft ready: ${articles.length} stories; ${articles.filter(x=>x.body).length} full bodies. Review before publishing.`,articles.length,articles.length,{stories:articles.length,bodies:articles.filter(x=>x.body).length,checkedAt:end.toISOString()});
