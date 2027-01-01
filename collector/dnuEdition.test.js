import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptSelectedArticles, dedupeNativeEvents, limitBelarusStateAgency } from './dnuEdition.js';
import { recordAddedArticle } from '../src/editorialLearning.js';
import { defaultSiteConfig } from '../src/siteConfig.js';

const registry = [{ id: 'source-83', domain: 'bbc.com', name: 'BBC' }];
const item = (title, extras = {}) => ({
  id: title, headline: title, description: '', publicSummary: 'Ministers discussed security arrangements.',
  published: '2026-11-10T09:00:00Z', source: 'BBC', sourceDomain: 'bbc.com',
  link: 'https://bbc.com/' + encodeURIComponent(title), category: 'International', country: '',
  articleBody: 'Ministers discussed security arrangements and agreed to hold further talks next month. '.repeat(5),
  ...extras
});

test('added article topic can place a later article without a location clue', () => {
  const added = { title: 'Serbia investigates factory explosion after blast', sourceName: 'BBC', url: 'https://bbc.com/earlier',
    sectionId: 'South Eastern Europe', subsection: 'Serbia', country: '' };
  const learning = recordAddedArticle(defaultSiteConfig(), added).editorialLearning;
  const result = adaptSelectedArticles([item('Factory explosion investigation after blast')], new Set(), registry, learning);
  assert.equal(result.articles[0]?.subsection, 'Serbia');
});

test('AA covers the brief while Trend stays within Azerbaijan and Central Asia', () => {
  const sources = [
    { id: 'source-149', domain: 'aa.com.tr', name: 'AA', country: 'International' },
    { id: 'source-56', domain: 'trend.az', name: 'Trend', country: 'Azerbaijan' }
  ];
  const selected = [
    item('Albania parliament approves new security agreement', { source: 'AA', sourceDomain: 'aa.com.tr', link: 'https://www.aa.com.tr/en/europe/agreement' }),
    item('Kazakhstan parliament approves new security agreement', { source: 'Trend', sourceDomain: 'trend.az', link: 'https://www.trend.az/casia/agreement' }),
    item('Iran parliament approves new security agreement', { source: 'Trend', sourceDomain: 'trend.az', link: 'https://www.trend.az/iran/agreement' })
  ];
  const { articles, rejected } = adaptSelectedArticles(selected, new Set(), sources);
  assert.deepEqual(articles.map(article => article.sourceName), ['AA', 'Trend']);
  assert.deepEqual(articles.map(article => article.subsection), ['Albania', 'Kazakhstan']);
  assert.match(rejected[0].reason, /Trend is used only/);
});

test('native articles use DNU country and lead headings with stable source IDs', () => {
  const selected = [
    item('Trump announces new US security talks', { country: 'United States' }),
    item('Ukraine peace talks resume', { category: 'Eastern Europe', country: 'Ukraine' })
  ];
  const { articles, rejected } = adaptSelectedArticles(selected, new Set([selected[1].id]), registry);
  assert.equal(rejected.length, 0);
  assert.deepEqual(articles.map(article => [article.sectionId, article.subsection, article.country]), [
    ['Miscellaneous', 'NORTH AMERICA', 'United States'], ['Lead stories', 'Ukraine', '']
  ]);
  assert.equal(articles[0].sourceId, 'source-83');
  assert.ok(articles[0].body.length > 25);
});

test('a country explicitly named in the headline is placed instead of rejected for lack of heading', () => {
  const { articles, rejected } = adaptSelectedArticles([item('Taiwan president orders probe after navy frigate blaze')], new Set(), registry);
  assert.equal(rejected.length, 0);
  assert.deepEqual([articles[0].sectionId, articles[0].subsection, articles[0].country],
    ['Miscellaneous', 'NORTH EAST ASIA', 'China']);
});

test('unambiguous public figures and RS Government give headline placement clues', () => {
  const cases = [
    ['Attack on Pashinyan’s wife was planned for months, Anna Hakobyan says', 'South Caucasus', 'Armenia'],
    ['Parents of servicemen demand Tokayev reclassify criminal case', 'Central Asia', 'Kazakhstan'],
    ['President Ilham Aliyev outlines new security policy', 'South Caucasus', 'Azerbaijan'],
    ['RS Government approves new security coordination plan', 'South Eastern Europe', 'Bosnia and Herzegovina']
  ];
  const result = adaptSelectedArticles(cases.map(([title]) => item(title)), new Set(), registry);
  assert.deepEqual(result.rejected, []);
  assert.deepEqual(result.articles.map(article => [article.sectionId, article.subsection]), cases.map(([, section, subsection]) => [section, subsection]));
});

test('Azerbaijani MFA coverage from APA stays under Azerbaijan despite an OSCE mention', () => {
  const title = 'Azerbaijani MFA issues statement on OSCE chairmanship in 2028';
  const selected = [item(title, {
    source: 'APA', sourceDomain: 'apa.az',
    link: 'https://en.apa.az/foreign-policy/azerbaijani-mfa-issues-statement-on-osce-chairmanship-in-2028-545555'
  })];
  const sources = [{ id: 'source-55', domain: 'apa.az', name: 'APA', country: 'Azerbaijan', group: 'South Caucasus' }];
  const { articles, rejected } = adaptSelectedArticles(selected, new Set(), sources);
  assert.equal(rejected.length, 0);
  assert.deepEqual([articles[0].sectionId, articles[0].subsection], ['South Caucasus', 'Azerbaijan']);
});

test('NBC video is rejected for its format rather than its Ukraine source', () => {
  const selected = [item('Russia and Ukraine exchange prisoners but accuse each other of violating ceasefire', {
    source: 'NBC', sourceDomain: 'nbcnews.com',
    articleBody: '',
    link: 'https://www.nbcnews.com/video/russia-and-ukraine-exchange-prisoners-but-accuse-each-other-of-violating-ceasefire-276148805625'
  })];
  const sources = [{ id: 'source-159', domain: 'nbcnews.com', name: 'NBC', country: 'International' }];
  const { articles, rejected } = adaptSelectedArticles(selected, new Set(), sources);
  assert.equal(articles.length, 0);
  assert.equal(rejected[0]?.reason, 'Video page rather than a written news article');
});

test('a resolved Sky News video is rejected before duplicate selection', () => {
  const selected = [item("Iran's foreign minister warns the country is 'ready for war'", {
    source: 'Sky News', sourceDomain: 'news.sky.com',
    articleBody: '',
    link: 'https://news.sky.com/video/irans-foreign-minister-warns-the-country-is-ready-for-war-13628936'
  })];
  const sources = [{ id: 'source-gas-news-sky-com', domain: 'news.sky.com', name: 'Sky News', country: 'International' }];
  const result = adaptSelectedArticles(selected, new Set(), sources);
  assert.equal(result.articles.length, 0);
  assert.equal(result.rejected[0].reason, 'Video page rather than a written news article');
});

test('a substantial written report remains eligible when a video appears on the page', () => {
  const selected = [item('Iranian parliament approves new security agreement', {
    source: 'Sky News', sourceDomain: 'news.sky.com',
    link: 'https://news.sky.com/video/iranian-parliament-approves-security-agreement-12345678'
  })];
  const sources = [{ id: 'sky', domain: 'news.sky.com', name: 'Sky News', country: 'International' }];
  const result = adaptSelectedArticles(selected, new Set(), sources);
  assert.equal(result.rejected.length, 0);
  assert.equal(result.articles.length, 1);
});

test('known source country is the final fallback when the story has no place clue', () => {
  const sources = [{ id: 'source-trend', domain: 'trend.az', name: 'Trend', country: 'Azerbaijan' }];
  const result = adaptSelectedArticles([item('Government approves security coordination plan', {
    source: 'Trend', sourceDomain: 'trend.az', link: 'https://trend.az/plan'
  })], new Set(), sources);
  assert.equal(result.rejected.length, 0);
  assert.deepEqual([result.articles[0].sectionId, result.articles[0].subsection], ['South Caucasus', 'Azerbaijan']);
});

test('Koha stories use the Serbia / Kosovo heading when Kosovo is the outlet home', () => {
  const sources = [{ id: 'source-gas-koha-net', domain: 'koha.net', name: 'Koha', country: 'Kosovo' }];
  const selected = [
    item('Kurti: The delay in the Constitutional Treaty on the Sovereign Fund constitutes an attack on democracy', {
      source: 'Koha', sourceDomain: 'www.koha.net', link: 'https://www.koha.net/arberi/example'
    }),
    item('Constitutional court delays sovereign fund decision', {
      source: 'Koha', sourceDomain: 'koha.net', link: 'https://www.koha.net/arberi/another'
    })
  ];
  const result = adaptSelectedArticles(selected, new Set(), sources);
  assert.deepEqual(result.rejected, []);
  assert.deepEqual(result.articles.map(article => [article.sectionId, article.subsection]), [
    ['South Eastern Europe', 'Serbia / Kosovo'], ['South Eastern Europe', 'Serbia / Kosovo']
  ]);
});

test('a verified source country works when a feed domain is absent from the registry', () => {
  const result = adaptSelectedArticles([item('Constitutional court delays sovereign fund decision', {
    source: 'Koha', sourceDomain: 'koha.net', sourceCountry: 'Kosovo', sourceVerified: true,
    link: 'https://news.google.com/rss/articles/koha-example'
  })], new Set(), []);
  assert.equal(result.rejected.length, 0);
  assert.equal(result.articles[0].subsection, 'Serbia / Kosovo');
});

test('headline country outranks the publisher home country', () => {
  const sources = [{ id: 'source-local', domain: 'example.ba', name: 'Local News', country: 'Bosnia and Herzegovina' }];
  const result = adaptSelectedArticles([item('Albania parliament approves new security plan', {
    source: 'Local News', sourceDomain: 'example.ba', link: 'https://example.ba/albania-plan'
  })], new Set(), sources);
  assert.equal(result.articles[0]?.subsection, 'Albania');
});

test('a routine headline with a named country is placed and .ua publishers are ignored', () => {
  const result = adaptSelectedArticles([
    item('Bulgaria highway pileup kills 12, dozens injured: PM'),
    item('Ukraine parliament approves security law', { sourceDomain: 'example.ua', link: 'https://example.ua/story' })
  ], new Set(), registry);
  assert.equal(result.articles.length, 1);
  assert.equal(result.articles[0].country, 'Bulgaria');
  assert.equal(result.rejected.length, 0);
});

test('territory headlines stay under Ukraine or Georgia even when Russia is named first', () => {
  const cases = [
    ['Russia strikes Crimea bridge after overnight attack', 'Eastern Europe', 'Ukraine'],
    ['Russian officials discuss security in Donbas', 'Eastern Europe', 'Ukraine'],
    ['Russia reports new fighting near Luhansk', 'Eastern Europe', 'Ukraine'],
    ['Russia and Abkhazia hold security talks', 'South Caucasus', 'Georgia'],
    ['Russian officials visit South Ossetia', 'South Caucasus', 'Georgia']
  ];
  const { articles, rejected } = adaptSelectedArticles(cases.map(([title]) => item(title)), new Set(), registry);
  assert.deepEqual(rejected, []);
  assert.deepEqual(articles.map(article => [article.sectionId, article.subsection]), cases.map(([, section, subsection]) => [section, subsection]));
});

test('native adapter drops live blogs and direct OSCE publications', () => {
  const { articles, rejected } = adaptSelectedArticles([
    item('LIVE: US security talks begin'),
    item('OSCE statement on regional security', { source: 'OSCE', sourceDomain: 'osce.org', link: 'https://news.google.com/rss/articles/example' })
  ], new Set(), registry);
  assert.equal(articles.length, 0);
  assert.match(rejected[0].reason, /Live blogs/);
  assert.match(rejected[1].reason, /OSCE publication/);
  assert.equal(rejected[0].sourceName, 'BBC');
  assert.equal(rejected[0].sourceId, 'source-83');
  assert.equal(rejected[0].url, 'https://bbc.com/LIVE%3A%20US%20security%20talks%20begin');
  assert.equal(rejected[0].publishedAt, '2026-11-10T09:00:00Z');
  assert.equal(typeof rejected[0].summary, 'string');
});

test('native adapter drops a Guardian war briefing even when its title highlights one statement', () => {
  const { articles, rejected } = adaptSelectedArticles([
    item('Ukraine war briefing: Trump open to Kyiv getting Nato-like mutual defence guarantee, says Kushner',
      { source: 'Guardian', sourceDomain: 'theguardian.com' })
  ], new Set(), registry);
  assert.equal(articles.length, 0);
  assert.match(rejected[0].reason, /Multi-story war briefing/);
});

test('an Afghan school blast is not assigned to an Azerbaijani or Montenegrin publisher home', () => {
  const headline = 'At least six students killed in blast beside school in Afghanistan’s Kunar';
  const candidates = [
    item(headline, { source: 'APA', sourceDomain: 'apa.az', category: 'South Caucasus', country: 'Azerbaijan' }),
    item('Explosion near school in Afghanistan: Seven students killed', { source: 'Vijesti.me', sourceDomain: 'vijesti.me', category: 'South Eastern Europe', country: 'Montenegro' })
  ];
  const result = adaptSelectedArticles(candidates, new Set(), [
    { id: 'source-55', domain: 'apa.az', name: 'APA', country: 'Azerbaijan' },
    { id: 'source-12', domain: 'vijesti.me', name: 'Vijesti.me', country: 'Montenegro' }
  ]);
  assert.ok(result.articles.every(story => story.sectionId === 'Miscellaneous' && story.subsection === 'AFGHANISTAN / PAKISTAN' && story.country === 'Afghanistan'));
  assert.ok(result.rejected.every(story => !/outside the DNU brief/.test(story.reason)));
});

test('Afghanistan border airstrikes are placed under Afghanistan', () => {
  const title = 'Afghanistan says 12 civilians killed in Pakistani airstrikes as Islamabad reports 19 militants dead';
  const source = { id: 'euronews', domain: 'euronews.com', name: 'Euronews', country: 'International' };
  const { articles, rejected } = adaptSelectedArticles([item(title, {
    source: 'Euronews', sourceDomain: 'euronews.com',
    link: 'https://www.euronews.com/2026/12/23/afghanistan-says-12-civilians-killed-in-pakistani-airstrikes-as-islamabad-reports-19-milit'
  })], new Set(), [source]);
  assert.equal(rejected.length, 0);
  assert.deepEqual([articles[0].sectionId, articles[0].subsection, articles[0].country],
    ['Miscellaneous', 'AFGHANISTAN / PAKISTAN', 'Afghanistan']);
});

test('a saved editor decision overrides rejection and places the next matching story', () => {
  const candidate = item('LIVE: US security talks begin');
  const decision = { action: 'approve', title: candidate.headline, sourceName: 'BBC', url: candidate.link,
    sectionId: 'Miscellaneous', subsection: 'NORTH AMERICA', country: 'United States' };
  const result = adaptSelectedArticles([candidate], new Set(), registry, [decision]);
  assert.equal(result.rejected.length, 0);
  assert.equal(result.articles[0].editorialApproval, true);
  assert.equal(result.articles[0].country, 'United States');
  const deleted = adaptSelectedArticles([candidate], new Set(), registry, [{ ...decision, action: 'reject', reason: 'opinion, analysis' }]);
  assert.equal(deleted.articles.length, 0);
  assert.equal(deleted.rejected[0].editorDecision, 'deleted');
  assert.match(deleted.rejected[0].reason, /opinion, analysis/);
});

test('a reviewed direct section placement is reused without bypassing a blocked publisher', () => {
  const candidate = item('Regional security talks begin in Tirana');
  const decision = { action: 'approve', title: candidate.headline, sourceName: 'BBC', url: candidate.link,
    sectionId: 'South Eastern Europe', subsection: '', country: '' };
  const placed = adaptSelectedArticles([candidate], new Set(), registry, [decision]);
  assert.equal(placed.articles[0].sectionId, 'South Eastern Europe');
  assert.equal(placed.articles[0].subsection, '');

  const osce = item('OSCE statement on regional security', { source: 'OSCE', sourceDomain: 'osce.org', link: 'https://osce.org/statement' });
  const osceDecision = { ...decision, title: osce.headline, sourceName: 'OSCE', url: osce.link };
  const blocked = adaptSelectedArticles([osce], new Set(), registry, [osceDecision]);
  assert.equal(blocked.articles.length, 0);
  assert.match(blocked.rejected[0].reason, /OSCE publication|Direct organisation publication|publisher/i);
});

test('DW live updates follow the official making the statement', () => {
  const titles = [
    'German defense minister open to talks with Russia',
    "Trump says Putin's his friend, not sure if he is a friend to America",
    'Moscow invites Germany France and UK for talks on Ukraine',
    'Trump says Putin will discuss Ukraine security'
  ];
  const candidates = titles.map(title => item(title, { source: 'DW', sourceDomain: 'dw.com', category: 'Eastern Europe', country: 'Ukraine' }));
  const { articles, rejected } = adaptSelectedArticles(candidates, new Set(), [...registry, { id: 'source-dw', domain: 'dw.com', name: 'DW', country: 'International' }]);
  assert.equal(rejected.length, 0);
  assert.deepEqual(articles.map(article => article.country), ['Germany', 'United States', 'Russia', 'United States']);
});

test('native event deduplication keeps the international account of a repeated event', () => {
  const stories = [
    { id: 'regional', title: 'Hegseth faces impeachment effort over Iran war', sourceName: 'Gazeta Express', body: '', subsection: 'NORTH AMERICA' },
    { id: 'international', title: 'US defence chief Hegseth faces impeachment push', sourceName: 'DW', body: 'A full article body.', subsection: 'NORTH AMERICA' }
  ];
  const result = dedupeNativeEvents(stories);
  assert.deepEqual(result.articles.map(article => article.id), ['international']);
  assert.equal(result.removed.length, 1);
});

test('routine traffic crashes do not appear under a regional outlet', () => {
  const { articles, rejected } = adaptSelectedArticles([
    item('At least 5 students killed, 21 injured in Cambodia bus crash', {
      source: 'News.az', sourceDomain: 'news.az', country: 'Azerbaijan', category: 'South Caucasus Region'
    })
  ], new Set(), [...registry, { id: 'source-58', domain: 'news.az', name: 'News.az', country: 'Azerbaijan' }]);
  assert.equal(articles.length, 0);
  assert.equal(rejected.length, 1);
});

test('native adapter strips a publisher teaser and relative timestamp from a headline', () => {
  const { articles } = adaptSelectedArticles([item('UK to provide Ukraine with 1,000 long-range strike drones The prime minister made the announcement at a meeting in Berlin. 2 hrs ago UK', {
    category: 'Eastern Europe', country: 'Ukraine'
  })], new Set(), registry);
  assert.equal(articles[0].title, 'UK to provide Ukraine with 1,000 long-range strike drones');
});

test('native placement follows the event, not the publisher home', () => {
  const cases = [
    ['China’s Xi urges US and Russia to join forces to safeguard world peace', 'Al Jazeera', 'aljazeera.com', 'NORTH EAST ASIA', 'China'],
    ['Alleged Russian agent arrested for spying on Silicon Valley tech firm', 'Euronews', 'euronews.com', 'NORTH AMERICA', 'United States'],
    ['Asylum minister reaffirms Syria is safe despite Council of State ruling', 'NL Times', 'nltimes.nl', 'WESTERN / CENTRAL EUROPE', 'Netherlands']
  ];
  const sources = cases.map(([, name, domain], index) => ({ id: `source-${200 + index}`, name, domain }));
  const { articles, rejected } = adaptSelectedArticles(cases.map(([title, name, domain]) => item(title, {
    source: name, sourceDomain: domain, link: `https://${domain}/article`, category: 'South Caucasus Region', country: 'Azerbaijan'
  })), new Set(), [...registry, ...sources]);
  assert.deepEqual(rejected, []);
  assert.deepEqual(articles.map(article => [article.subsection, article.country]), cases.map(([, , , subsection, country]) => [subsection, country]));
});

test('local sources do not place foreign events under their home countries', () => {
  const sources = [
    ['News.az', 'news.az', 'Azerbaijan', 'Haiti police report 34 gang suspects killed in capital raid'],
    ['Radio Moldova', 'radiomoldova.md', 'Moldova', 'Putin warns of painful response after third Crimea bridge strike'],
    ['Gazeta Express', 'gazetaexpress.com', 'Serbia / Kosovo', 'Xi calls for a world without nuclear weapons in meeting with Trump and Putin']
  ];
  const registryWithSources = sources.map(([name, domain, country], index) => ({ id: `source-${220 + index}`, name, domain, country }));
  const { articles, rejected } = adaptSelectedArticles(sources.map(([titleName, domain, country, title]) => item(title, {
    source: titleName, sourceDomain: domain, link: `https://${domain}/article`, category: 'South Caucasus Region', country
  })), new Set(), [...registry, ...registryWithSources]);
  assert.equal(articles.length + rejected.length, 3);
  assert.ok(articles.every(article => !['Azerbaijan', 'Moldova', 'Serbia / Kosovo'].includes(article.subsection)));
});

test('unlisted outlets are eligible and their headlines determine placement', () => {
  const { articles, rejected } = adaptSelectedArticles([
    item('Albania parliament approves new security agreement', { source: 'New Public News', sourceDomain: 'newpublicnews.example', link: 'https://newpublicnews.example/albania-security', category: 'South Caucasus Region', country: 'Azerbaijan' }),
    item('Kazakhstan parliament approves new security agreement', { source: 'Baku News', sourceDomain: 'bakunews.az', link: 'https://bakunews.az/kazakhstan-security', category: 'South Caucasus Region', country: 'Azerbaijan' })
  ], new Set(), registry);
  assert.deepEqual(rejected, []);
  assert.deepEqual(articles.map(article => [article.sourceName, article.sectionId, article.subsection]), [
    ['New Public News', 'South Eastern Europe', 'Albania'],
    ['Baku News', 'Central Asia', 'Kazakhstan']
  ]);
});

test('collector falls back to a named city in the headline', () => {
  const { articles, rejected } = adaptSelectedArticles([
    item('Sarajevo court orders security inquiry after minister detained', { source: 'New Public News', sourceDomain: 'newpublicnews.example', link: 'https://newpublicnews.example/sarajevo-inquiry', category: 'South Caucasus Region', country: 'Azerbaijan' }),
    item('Bishkek lawmakers approve new defence agreement', { source: 'New Public News', sourceDomain: 'newpublicnews.example', link: 'https://newpublicnews.example/bishkek-agreement', category: 'South Caucasus Region', country: 'Azerbaijan' })
  ], new Set(), registry);
  assert.deepEqual(rejected, []);
  assert.deepEqual(articles.map(article => [article.sectionId, article.subsection]), [
    ['South Eastern Europe', 'Bosnia and Herzegovina'],
    ['Central Asia', 'Kyrgyzstan']
  ]);
});

test('approved regional coverage and named international placements are retained', () => {
  const cases = [
    ['Belsat', 'belsat.eu', 'Belarus', 'Lukashenka confirms US raised issue of replenishing political prisoner exchange fund', 'Eastern Europe', 'Belarus', ''],
    ['BIRN', 'balkaninsight.com', 'Regional', 'Serbia Formally Drops Violent Overthrow Case Against Student Protesters', 'South Eastern Europe', 'Serbia', ''],
    ['Kabar', 'kabar.kg', 'Kyrgyzstan', 'Speakers of CIS parliaments meet with Gurbanguly Berdimuhamedov', 'Central Asia', 'Turkmenistan', ''],
    ['Trend', 'trend.az', 'Azerbaijan', 'Turkmenistan seeks CIS assembly observer status for parliament', 'Central Asia', 'Turkmenistan', ''],
    ['DTT', 'dtt-net.com', 'Regional', 'Albania Parliament approves 2027 budget draft-law in the first reading', 'South Eastern Europe', 'Albania', ''],
    ['Azertag', 'azertag.az', 'Azerbaijan', 'Russian MFA describes peace between Baku and Yerevan as a prerequisite for development in South Caucasus', 'South Caucasus', 'Azerbaijan', ''],
    ['Interfax', 'interfax.com', 'Russia', 'Turkmen parliament, Russian Federation Council sign cooperation plan for 2027', 'Central Asia', 'Turkmenistan', ''],
    ['Copenhagen Post', 'cphpost.dk', 'International', 'Trump, Xi and Putin agree on UN reform, energy supplies, international courts and nuclear weapons in joint peace declaration', 'Miscellaneous', 'NORTH EAST ASIA', 'China'],
    ['Ekathimerini', 'ekathimerini.com', 'International', 'Athens police bust suspected forgery lab producing fake asylum documents', 'Miscellaneous', 'WESTERN / CENTRAL EUROPE', 'Greece'],
    ['Reuters', 'reuters.com', 'International', 'Spanish police used excessive force during general strike, Amnesty says', 'Miscellaneous', 'WESTERN / CENTRAL EUROPE', 'Spain'],
    ['Demócrata', 'democrata.es', 'Spain', 'The Constitutional Court of Bosnia enrages the Bosnian Serbs by overturning the veto of its representative in the Presidency', 'South Eastern Europe', 'Bosnia and Herzegovina', ''],
    ['Reuters', 'reuters.com', 'International', 'Saudi-led forces strike Yemen port as Houthis warn airlines off the kingdom', 'Miscellaneous', 'MIDDLE EAST / NORTH AFRICA', 'Yemen']
  ];
  const sources = cases.map(([name, domain, country], index) => ({ id: `source-case-${index}`, name, domain, country }));
  const selected = cases.map(([name, domain, , title], index) => item(title, {
    source: name, sourceDomain: domain, link: `https://${domain}/article-${index}`
  }));
  const { articles, rejected } = adaptSelectedArticles(selected, new Set(), [...registry, ...sources]);
  assert.deepEqual(rejected.map(article => article.title), []);
  assert.deepEqual(articles.map(article => [article.sectionId, article.subsection, article.country]), cases.map(([, , , , section, subsection, country]) => [section, subsection, country]));
});

test('a minister offering condolences is still excluded', () => {
  const title = 'Education Minister offers condolences to the families of those killed in the Ponichala tragedy';
  const { articles, rejected } = adaptSelectedArticles([item(title, {
    source: '1TV.ge', sourceDomain: '1tv.ge', link: 'https://1tv.ge/article'
  })], new Set(), [...registry, { id: 'source-62', name: '1TV.ge', domain: '1tv.ge', country: 'Georgia' }]);
  assert.equal(articles.length, 0);
  assert.match(rejected[0].reason, /Condolence message/);
});

test('Belarus state agency coverage is limited within one edition', () => {
  const result = limitBelarusStateAgency([
    { id: 'a', sourceName: 'BelTA', sectionId: 'Eastern Europe', subsection: 'Belarus' },
    { id: 'b', sourceName: 'BelTA', sectionId: 'Eastern Europe', subsection: 'Belarus' },
    { id: 'c', sourceName: 'Euroradio', sectionId: 'Eastern Europe', subsection: 'Belarus' }
  ]);
  assert.deepEqual(result.articles.map(article => article.id), ['a', 'c']);
  assert.deepEqual(result.removed.map(article => article.id), ['b']);
});
