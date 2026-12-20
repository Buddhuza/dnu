import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaultSiteConfig, normalizeSiteConfig, displaySiteContent, displaySources, moveArticleInConfig, toggleLeadStoryInConfig, clearCustomArticlesInConfig, addCustomArticleInConfig } from './siteConfig.js';

test('Add article accepts placement directly under a section or subsection', () => {
  const initial = defaultSiteConfig([]);
  const base = { title: 'Regional security meeting', sourceName: 'Agency', url: 'https://example.com/security', manualOverride: true, sectionId: 'Miscellaneous' };
  const section = addCustomArticleInConfig(initial, { ...base, subsection: '', country: '' });
  assert.equal(section.customArticles.at(-1).subsection, '');
  const subsection = addCustomArticleInConfig(section, { ...base, url: 'https://example.com/security-2', subsection: 'MIDDLE EAST / NORTH AFRICA', country: '' });
  assert.equal(subsection.customArticles.at(-1).country, '');
});
import { MISCELLANEOUS_COUNTRIES } from './newsSections.js';
import { duplicateGroups } from './storyDuplicates.js';

test('existing site settings gain South Pacific between North East Asia and North America', () => {
  const previous = defaultSiteConfig([]);
  previous.sections.find(section => section.id === 'Miscellaneous').subsections = previous.sections.find(section => section.id === 'Miscellaneous').subsections.filter(name => name !== 'SOUTH PACIFIC');
  const config = normalizeSiteConfig(previous, []);
  const subsections = config.sections.find(section => section.id === 'Miscellaneous').subsections;
  assert.deepEqual(subsections.slice(subsections.indexOf('NORTH EAST ASIA'), subsections.indexOf('NORTH AMERICA') + 1),
    ['NORTH EAST ASIA', 'SOUTH PACIFIC', 'NORTH AMERICA']);
  assert.deepEqual(MISCELLANEOUS_COUNTRIES['SOUTH PACIFIC'], ['Australia', 'New Zealand']);
});

const articles = [
  { id: 'a', section: 'Europe', subsection: 'Poland', title: 'Original headline', summary: 'Original summary.', sourceName: 'Agency', url: 'https://example.com/a' },
  { id: 'b', section: 'Asia', subsection: 'Japan', title: 'Second headline', summary: 'Second summary.', sourceName: 'Agency', url: 'https://example.com/b' }
];

test('default reading text starts at 16 px', () => {
  assert.equal(defaultSiteConfig(articles).fontSize, 16);
});

test('legacy Situation Room settings display the current SitRoom title', () => {
  assert.equal(defaultSiteConfig(articles).brandName, 'SITROOM');
  assert.equal(normalizeSiteConfig({ ...defaultSiteConfig(articles), brandName: 'SITUATION ROOM' }, articles).brandName, 'SITROOM');
});

test('existing DM Sans, Helvetica and Source Sans 3 themes use Lato after normalisation', () => {
  const previous = defaultSiteConfig(articles);
  previous.theme.font = 'DM Sans';
  previous.darkTheme.font = 'Source Sans 3';
  const config = normalizeSiteConfig(previous, articles);
  assert.equal(config.theme.font, 'Lato');
  assert.equal(config.darkTheme.font, 'Lato');
  previous.darkTheme.font = 'Helvetica';
  assert.equal(normalizeSiteConfig(previous, articles).darkTheme.font, 'Lato');
});

test('the previous default palette and narrow width move to the approved blue columns design', () => {
  const previous = JSON.parse(readFileSync(new URL('../data/site-config.json', import.meta.url), 'utf8'));
  const config = normalizeSiteConfig(previous, []);
  assert.equal(config.theme.name, 'Blue columns');
  assert.equal(config.theme.background, '#e6edf1');
  assert.equal(config.updateWidth, 1400);
});

test('shared Scope keywords survive settings normalisation', () => {
  const config = normalizeSiteConfig({ ...defaultSiteConfig(articles), scopeInclude: 'diplomacy, security', scopeExclude: 'sports' }, articles);
  assert.equal(config.scopeInclude, 'diplomacy, security');
  assert.equal(config.scopeExclude, 'sports');
});

test('section edits reorder, rename, and hide news without changing source data', () => {
  const config = defaultSiteConfig(articles);
  config.sections = [{ id: 'Asia', name: 'Asia Pacific', visible: true }, { id: 'Europe', name: 'Europe', visible: false }];
  config.articleEdits.b = { title: 'Edited headline', summary: 'New detail.', sectionId: 'Asia', subsection: 'Japan', hidden: false };
  const displayed = displaySiteContent(articles, config);
  assert.deepEqual(displayed.map(item => item.title), ['Edited headline']);
  assert.equal(displayed[0].section, 'Asia Pacific');
  assert.equal(articles[1].title, 'Second headline');
});

test('countries stay alphabetical even when a manually added story has a later article order', () => {
  const stories = [
    { id: 'uk', section: 'Miscellaneous', subsection: 'WESTERN / CENTRAL EUROPE', country: 'United Kingdom', title: 'UK story' },
    { id: 'italy', section: 'Miscellaneous', subsection: 'WESTERN / CENTRAL EUROPE', country: 'Italy', title: 'Italy story' },
    { id: 'germany', section: 'Miscellaneous', subsection: 'WESTERN / CENTRAL EUROPE', country: 'Germany', title: 'Germany story' }
  ];
  const config = defaultSiteConfig(stories);
  config.articleOrder = ['uk', 'italy', 'germany'];
  config.customArticles = [{ id: 'manual-italy', title: 'New Italy story', url: 'https://example.com/italy', sourceName: 'Agency', sectionId: 'Miscellaneous', subsection: 'WESTERN / CENTRAL EUROPE', country: 'Italy' }];
  assert.deepEqual(displaySiteContent(stories, config).map(item => item.country), ['Germany', 'Italy', 'Italy', 'United Kingdom']);
});

test('international organisation stories display in report priority order', () => {
  const countries = ['CSTO', 'NATO', 'BRICS', 'OSCE', 'IMF', 'CIS', 'UN', 'EU'];
  const stories = countries.map((country, index) => ({ id: String(index), url: `https://example.com/${index}`, section: 'Miscellaneous', subsection: 'INTERNATIONAL ORGANISATIONS', country, title: `${country} news`, sourceName: 'Agency' }));
  assert.deepEqual(displaySiteContent(stories, defaultSiteConfig(stories)).map(item => item.country), ['OSCE', 'EU', 'UN', 'NATO', 'IMF', 'CIS', 'CSTO', 'BRICS']);
});

test('star creates a lead heading and removing it restores the original placement after reload', () => {
  const stories = [{ id: 'armenia', section: 'South Caucasus', subsection: 'Armenia', title: 'Armenia signs regional deal', sourceName: 'Agency', url: 'https://example.com/armenia' }];
  const initial = defaultSiteConfig(stories);
  const starred = toggleLeadStoryInConfig(initial, stories, 'armenia');
  assert.deepEqual(displaySiteContent(stories, starred).map(item => [item.sectionId, item.subsection]), [['Lead stories', 'Armenia']]);
  assert.ok(starred.sections.find(section => section.id === 'Lead stories').subsections.includes('Armenia'));
  const restored = normalizeSiteConfig(JSON.parse(JSON.stringify(starred)), stories);
  const unstarred = toggleLeadStoryInConfig(restored, stories, 'armenia');
  assert.deepEqual(displaySiteContent(stories, unstarred).map(item => [item.sectionId, item.subsection]), [['South Caucasus', 'Armenia']]);
  assert.ok(!unstarred.sections.find(section => section.id === 'Lead stories').subsections.includes('Armenia'));
  assert.equal(unstarred.leadOrigins.armenia, undefined);
});

test('lead stories sort regional headings before Miscellaneous headings', () => {
  const stories = [
    { id: 'me', section: 'Lead stories', subsection: 'Middle East', title: 'Iran story', sourceName: 'Agency', url: 'https://example.com/me' },
    { id: 'ua', section: 'Lead stories', subsection: 'Ukraine', title: 'Ukraine story', sourceName: 'Reuters', url: 'https://example.com/ua' },
    { id: 'other', section: 'South Caucasus', subsection: 'Armenia', title: 'Armenia story', sourceName: 'Agency', url: 'https://example.com/other' }
  ];
  const initial = defaultSiteConfig(stories);
  assert.deepEqual(displaySiteContent(stories, initial).filter(item => item.sectionId === 'Lead stories').map(item => item.subsection), ['Ukraine', 'Middle East']);
  const config = toggleLeadStoryInConfig(initial, stories, 'other');
  config.sections.find(section => section.id === 'Lead stories').subsections = ['Armenia', 'Middle East', 'Ukraine'];
  assert.deepEqual(displaySiteContent(stories, config).map(item => item.subsection), ['Armenia', 'Ukraine', 'Middle East']);
  config.articleEdits.other.hidden = true;
  assert.deepEqual(displaySiteContent(stories, config).map(item => item.subsection), ['Ukraine', 'Middle East']);
});

test('an Albanian lead precedes Ukraine and Middle East in the website and download order', () => {
  const stories = [
    { id: 'me', section: 'Lead stories', subsection: 'Middle East', title: 'Iran story', sourceName: 'Agency', url: 'https://example.com/me' },
    { id: 'ua', section: 'Lead stories', subsection: 'Ukraine', title: 'Ukraine story', sourceName: 'Reuters', url: 'https://example.com/ua' },
    { id: 'al', section: 'South Eastern Europe', subsection: 'Albania', title: 'Albania story', sourceName: 'Agency', url: 'https://example.com/al' }
  ];
  const config = toggleLeadStoryInConfig(defaultSiteConfig(stories), stories, 'al');
  assert.deepEqual(displaySiteContent(stories, config).map(item => item.subsection), ['Albania', 'Ukraine', 'Middle East']);
});

test('removing an original Middle East lead creates its relevant country', () => {
  const stories = [{ id: 'saudi', section: 'Lead stories', subsection: 'Middle East', title: 'Houthis strike Saudi oil company Aramco', sourceName: 'Agency', url: 'https://example.com/saudi' }];
  const config = toggleLeadStoryInConfig(defaultSiteConfig(stories), stories, 'saudi');
  assert.deepEqual(displaySiteContent(stories, config).map(item => [item.sectionId, item.subsection, item.country]), [['Miscellaneous', 'MIDDLE EAST / NORTH AFRICA', 'Saudi Arabia']]);
  assert.ok(MISCELLANEOUS_COUNTRIES['MIDDLE EAST / NORTH AFRICA'].includes('Saudi Arabia'));
});

test('headline, empty summary, and agency edits survive saved settings', () => {
  const config = defaultSiteConfig(articles);
  config.articleEdits.a = { title: 'Edited headline', summary: '', summaryEdited: true, sourceName: 'New agency', sectionId: 'Europe', subsection: 'Poland' };
  const restored = normalizeSiteConfig(config, articles);
  const story = displaySiteContent(articles, restored).find(item => item.id === 'a');
  assert.equal(story.title, 'Edited headline');
  assert.equal(story.summary, '');
  assert.equal(story.sourceName, 'New agency');
});

test('an edited article date survives saved settings and appears in the public story', () => {
  const stories = [{ id: 'dated', section: 'Eastern Europe', subsection: 'Ukraine', title: 'Ukraine and EU meet', sourceName: 'Reuters', url: 'https://example.com/dated', publishedAt: '2026-11-08T10:00:00Z' }];
  const config = defaultSiteConfig(stories);
  config.articleEdits.dated = { publishedAt: '2026-11-07T10:00:00Z' };
  const restored = normalizeSiteConfig(config, stories);
  assert.equal(displaySiteContent(stories, restored)[0].publishedAt, '2026-11-07T10:00:00.000Z');
});

test('editor attribution and import origin survive shared settings normalisation', () => {
  const owner = { id: 'owner-id', name: 'Buddhuza', role: 'owner' };
  const colleague = { id: 'editor-id', name: 'Colleague', role: 'editor' };
  const config = defaultSiteConfig(articles);
  config.articleEdits.a = { editedBy: colleague, editedAt: '2026-11-17T12:00:00Z' };
  config.customArticles = [{
    id: 'manual-imported', url: 'https://example.com/imported', title: 'Imported story',
    sourceName: 'Agency', sectionId: 'Europe', subsection: 'Poland',
    publishedAt: '2026-11-17T11:00:00Z', ingestMethod: 'import', addedBy: owner
  }];
  const restored = normalizeSiteConfig(JSON.parse(JSON.stringify(config)), articles);
  const displayed = displaySiteContent(articles, restored);
  assert.deepEqual(displayed.find(item => item.id === 'a').editedBy, colleague);
  assert.equal(displayed.find(item => item.id === 'manual-imported').ingestMethod, 'import');
  assert.deepEqual(displayed.find(item => item.id === 'manual-imported').addedBy, owner);
});

test('old text-only edits restore the original country and subsection', () => {
  const stories = [{ id: 'italy', section: 'Miscellaneous', subsection: 'WESTERN / CENTRAL EUROPE', country: 'Italy', title: 'Original', sourceName: 'Agency' }];
  const config = normalizeSiteConfig({ ...defaultSiteConfig(stories), articleEdits: { italy: { title: 'Edited', summary: '', summaryEdited: true, sourceName: 'New agency', sectionId: '', subsection: '', country: '' } } }, stories);
  const [story] = displaySiteContent(stories, config);
  assert.equal(story.subsection, 'WESTERN / CENTRAL EUROPE');
  assert.equal(story.country, 'Italy');
});

test('import rejects unsafe links and invalid colors', () => {
  const config = normalizeSiteConfig({
    version: 1,
    theme: { primary: 'red; background: black' },
    customArticles: [{ title: 'Unsafe', url: 'javascript:alert(1)' }]
  }, articles);
  assert.equal(config.theme.primary, defaultSiteConfig(articles).theme.primary);
  assert.equal(config.customArticles.length, 0);
  assert.equal(config.sections.length, 8);
  assert.ok(config.sections.some(section => section.id === 'Miscellaneous' && section.subsections.includes('INTERNATIONAL ORGANISATIONS')));
});

test('custom sources, visibility, and dark appearance survive settings import', () => {
  const config = normalizeSiteConfig({
    ...defaultSiteConfig(articles),
    darkMode: true,
    fontSize: 17,
    customSources: [{ id: 'manual-source-test-1', name: 'New outlet', group: 'Europe', url: 'https://example.com/news' }],
    hiddenSourceIds: ['provided']
  }, articles);
  assert.equal(config.darkMode, true);
  assert.equal(config.fontSize, 17);
  assert.deepEqual(displaySources([{ id: 'provided', name: 'Old outlet' }], config).map(item => item.name), ['New outlet']);
});

test('a provided source can use a reviewed collection page on the same website', () => {
  const config = normalizeSiteConfig({ version: 1, sourceListingOverrides: { 'source-1': 'https://example.com/politics', 'source-2': 'javascript:alert(1)' } }, articles);
  const displayed = displaySources([{ id: 'source-1', name: 'Example', url: 'https://example.com/' }, { id: 'source-2', name: 'Other', url: 'https://other.com/' }], config);
  assert.equal(displayed[0].listingUrl, 'https://example.com/politics');
  assert.equal(displayed[1].listingUrl, undefined);
});

test('old organisation stories move into Miscellaneous', () => {
  const article = { ...articles[0], section: 'Lead stories', subsection: 'International organisations' };
  const config = normalizeSiteConfig({
    version: 1,
    customArticles: [{ id: 'manual-org', title: 'OSCE meeting', url: 'https://example.com/osce', sourceName: 'Agency', sectionId: 'International organisations', subsection: 'OSCE' }]
  }, [article]);
  const displayed = displaySiteContent([article], config);
  assert.deepEqual(displayed.map(item => [item.section, item.subsection]), [
    ['Miscellaneous', 'INTERNATIONAL ORGANISATIONS'],
    ['Miscellaneous', 'INTERNATIONAL ORGANISATIONS']
  ]);
});

test('estimated import time remains identified after browser settings reload', () => {
  const config = normalizeSiteConfig({ version: 1, customArticles: [{ id: 'manual-estimated', title: 'OSCE chair visits Armenia', url: 'https://example.com/article', sourceName: 'Agency', summary: 'The chair met the foreign minister.', sectionId: 'South Caucasus', subsection: 'Armenia', publishedAt: '2026-10-13T10:00:00Z', timeSource: 'inferred' }] }, []);
  assert.equal(config.customArticles[0].timeSource, 'inferred');
  assert.equal(displaySiteContent([], config)[0].timeSource, 'inferred');
});

test('moving a story changes its section, subsection, and order after settings reload', () => {
  const stories = [
    { id: 'one', section: 'Lead stories', subsection: 'Ukraine', title: 'One' },
    { id: 'two', section: 'Lead stories', subsection: 'Ukraine', title: 'Two' },
    { id: 'three', section: 'Eastern Europe', subsection: 'Belarus', country: 'Minsk', title: 'Three' }
  ];
  const config = defaultSiteConfig(stories);
  const moved = moveArticleInConfig(config, stories, 'three', { sectionId: 'Lead stories', subsection: 'Ukraine', country: '', anchorId: 'one', after: true });
  assert.deepEqual(displaySiteContent(stories, normalizeSiteConfig(moved, stories)).map(item => [item.id, item.section, item.subsection]), [
    ['one', 'Lead stories', 'Ukraine'], ['three', 'Lead stories', 'Ukraine'], ['two', 'Lead stories', 'Ukraine']
  ]);
  assert.equal(displaySiteContent(stories, normalizeSiteConfig(moved, stories))[1].country, '');
  assert.equal(stories[2].section, 'Eastern Europe');
});

test('moving a custom story into an empty subsection retains its new placement', () => {
  const config = defaultSiteConfig([]);
  config.customArticles = [{ id: 'manual-a', title: 'Custom', url: 'https://example.com/a', sectionId: 'Lead stories', subsection: 'Ukraine' }];
  const moved = moveArticleInConfig(config, [], 'manual-a', { sectionId: 'South Caucasus', subsection: 'Armenia', country: '' });
  assert.deepEqual(displaySiteContent([], normalizeSiteConfig(moved, []))[0].subsection, 'Armenia');
  assert.equal(moved.customArticles[0].sectionId, 'South Caucasus');
});

test('story duplicates remain visible and are flagged for editor review', () => {
  const stories = [
    { id: 'first', url: 'https://example.com/article?utm_source=feed', section: 'South Caucasus', subsection: 'Azerbaijan', title: 'President hosts dinner for participants of CICA summit (PHOTO)', sourceName: 'Agency A' },
    { id: 'same-url', url: 'https://www.example.com/article/', section: 'South Caucasus', subsection: 'Azerbaijan', title: 'Completely different metadata title', sourceName: 'Agency B' },
    { id: 'same-story', url: 'https://other.example.com/story', section: 'South Caucasus', subsection: 'Azerbaijan', title: 'President hosts dinner for participants of CICA summit', sourceName: 'Agency C' },
    { id: 'different-country', url: 'https://example.com/other', section: 'South Caucasus', subsection: 'Armenia', title: 'President hosts dinner for participants of CICA summit', sourceName: 'Agency D' }
  ];
  const displayed = displaySiteContent(stories, defaultSiteConfig(stories));
  assert.deepEqual(displayed.map(item => item.id), ['different-country', 'first', 'same-url', 'same-story']);
  const groups = duplicateGroups(displayed);
  assert.ok(groups.has('first'));
  assert.ok(groups.has('same-url'));
  assert.ok(groups.has('same-story'));
});

test('similar diplomatic headlines about different countries remain separate', () => {
  const stories = [
    { id: 'tajik', section: 'South Caucasus', subsection: 'Azerbaijan', title: 'President Ilham Aliyev met with President of Tajikistan', sourceName: 'Agency A' },
    { id: 'uzbek', section: 'South Caucasus', subsection: 'Azerbaijan', title: 'President Ilham Aliyev met with President of Uzbekistan', sourceName: 'Agency B' }
  ];
  assert.equal(displaySiteContent(stories, defaultSiteConfig(stories)).length, 2);
});

test('one planned diplomatic trip stays visible across sources for duplicate review', () => {
  const stories = [
    { id: 'local', section: 'Central Asia', subsection: 'Uzbekistan', title: 'Rubio to visit India, Uzbekistan', sourceName: 'Pajhwok', publishedAt: '2026-10-14T09:19:00Z' },
    { id: 'local-two', section: 'Miscellaneous', subsection: 'NORTH AMERICA', country: 'United States', title: 'US Secretary of State Marco Rubio to visit Uzbekistan this week', sourceName: 'Reuters', publishedAt: '2026-10-14T11:45:00Z' },
    { id: 'international', section: 'Miscellaneous', subsection: 'NORTH AMERICA', country: 'United States', title: 'US top diplomat Marco Rubio to visit India and Uzbekistan', sourceName: 'AFP', publishedAt: '2026-10-14T02:43:00Z' },
    { id: 'different-trip', section: 'Miscellaneous', subsection: 'NORTH AMERICA', country: 'United States', title: 'Marco Rubio to visit Japan and China', sourceName: 'AP', publishedAt: '2026-10-14T04:00:00Z' }
  ];
  const displayed = displaySiteContent(stories, defaultSiteConfig(stories));
  assert.deepEqual(displayed.map(item => item.id), ['local', 'local-two', 'international', 'different-trip']);
  const groups = duplicateGroups(displayed);
  assert.ok(groups.has('local'));
  assert.ok(groups.has('international'));
  assert.ok(!groups.has('different-trip'));
});

test('published update has one Rubio visit story from the preferred source', () => {
  const update = JSON.parse(readFileSync(new URL('../data/daily-update-2026-10-14-15.json', import.meta.url), 'utf8'));
  const visits = update.articles.filter(article => /Rubio.*\bvisit\b/i.test(article.title));
  assert.deepEqual(visits.map(article => article.sourceName), ['AsiaOne']);
});

test('a manually added version stays alongside a similar snapshot story', () => {
  const stories = [{ id: 'snapshot', section: 'Eastern Europe', subsection: 'Ukraine', title: 'Ukraine and Germany agree on new security cooperation', url: 'https://example.com/original', sourceName: 'Reuters' }];
  const config = defaultSiteConfig(stories);
  config.customArticles = [{ id: 'manual-new', sourceId: 'manual', sectionId: 'Eastern Europe', subsection: 'Ukraine', title: 'Ukraine and Germany agree on new security cooperation', url: 'https://example.org/alternate', sourceName: 'Another agency' }];
  assert.deepEqual(displaySiteContent(stories, config).map(item => item.id), ['snapshot', 'manual-new']);
});

test('similar headlines from different dates remain separate', () => {
  const stories = [
    { id: 'recent', section: 'Eastern Europe', subsection: 'Ukraine', title: 'Ukraine and Germany agree on new security cooperation', publishedAt: '2026-10-14T12:00:00Z' },
    { id: 'old', section: 'Eastern Europe', subsection: 'Ukraine', title: 'Ukraine and Germany agree on new security cooperation', publishedAt: '2024-10-14T12:00:00Z' }
  ];
  assert.equal(displaySiteContent(stories, defaultSiteConfig(stories)).length, 2);
});

test('moving to a new regional country and organisation persists across reload', () => {
  const stories = [{ id: 'one', section: 'Eastern Europe', subsection: 'Ukraine', title: 'One' }, { id: 'two', section: 'Miscellaneous', subsection: 'INTERNATIONAL ORGANISATIONS', country: 'OSCE', title: 'Two' }];
  const initial = defaultSiteConfig(stories);
  const regional = moveArticleInConfig(initial, stories, 'one', { sectionId: 'South Eastern Europe', subsection: 'New country', country: '', createSubsection: true });
  const organisation = moveArticleInConfig(regional, stories, 'two', { sectionId: 'Miscellaneous', subsection: 'INTERNATIONAL ORGANISATIONS', country: 'New organisation', createCountry: true });
  const restored = normalizeSiteConfig(organisation, stories);
  assert.ok(restored.sections.find(item => item.id === 'South Eastern Europe').subsections.includes('New country'));
  assert.ok(restored.customCountries['INTERNATIONAL ORGANISATIONS'].includes('New organisation'));
  assert.deepEqual(displaySiteContent(stories, restored).map(item => [item.id, item.subsection, item.country]), [
    ['one', 'New country', ''], ['two', 'INTERNATIONAL ORGANISATIONS', 'New organisation']
  ]);
});

test('moving the last story removes empty headings and unused custom destinations', () => {
  const stories = [{ id: 'one', section: 'Eastern Europe', subsection: 'Ukraine', title: 'One' }, { id: 'two', section: 'Miscellaneous', subsection: 'INTERNATIONAL ORGANISATIONS', country: 'OSCE', title: 'Two' }];
  let config = defaultSiteConfig(stories);
  config = moveArticleInConfig(config, stories, 'one', { sectionId: 'South Caucasus', subsection: 'New country', country: '', createSubsection: true });
  config = moveArticleInConfig(config, stories, 'two', { sectionId: 'Miscellaneous', subsection: 'INTERNATIONAL ORGANISATIONS', country: 'New organisation', createCountry: true });
  config = moveArticleInConfig(config, stories, 'one', { sectionId: 'Eastern Europe', subsection: 'Ukraine', country: '' });
  config = moveArticleInConfig(config, stories, 'two', { sectionId: 'Miscellaneous', subsection: 'INTERNATIONAL ORGANISATIONS', country: 'OSCE' });
  assert.ok(!config.sections.find(item => item.id === 'South Caucasus').subsections.includes('New country'));
  assert.ok(!config.customCountries['INTERNATIONAL ORGANISATIONS']?.includes('New organisation'));
  assert.deepEqual(displaySiteContent(stories, normalizeSiteConfig(config, stories)).map(item => [item.sectionId, item.subsection, item.country]), [
    ['Eastern Europe', 'Ukraine', ''], ['Miscellaneous', 'INTERNATIONAL ORGANISATIONS', 'OSCE']
  ]);
});

test('moving the sole story out of a custom section removes that section', () => {
  const stories = [{ id: 'one', section: 'Eastern Europe', subsection: 'Ukraine', title: 'One' }];
  const config = defaultSiteConfig(stories);
  config.sections.push({ id: 'Custom section', name: 'Custom section', visible: true, subsections: ['Country'] });
  const custom = moveArticleInConfig(config, stories, 'one', { sectionId: 'Custom section', subsection: 'Country', country: '' });
  const moved = moveArticleInConfig(custom, stories, 'one', { sectionId: 'Eastern Europe', subsection: 'Ukraine', country: '' });
  assert.ok(!moved.sections.some(item => item.id === 'Custom section'));
});

test('the explicit custom-story clearing helper preserves site settings and prepared story edits', () => {
  const config = defaultSiteConfig([]);
  config.customArticles = [{ id: 'manual-old', url: 'https://example.com/old', title: 'Older imported story' }];
  config.articleOrder = ['manual-old', 'prepared-story'];
  config.articleEdits = { 'manual-old': { title: 'Edited import' }, 'prepared-story': { title: 'Edited prepared story' } };
  config.leadOrigins = { 'manual-old': { sectionId: 'South Caucasus', subsection: 'Georgia' } };
  config.darkMode = true;
  const cleared = clearCustomArticlesInConfig(config);
  assert.deepEqual(cleared.customArticles, []);
  assert.deepEqual(cleared.articleOrder, ['prepared-story']);
  assert.deepEqual(cleared.articleEdits, { 'prepared-story': { title: 'Edited prepared story' } });
  assert.deepEqual(cleared.leadOrigins, {});
  assert.equal(cleared.darkMode, true);
  assert.equal(clearCustomArticlesInConfig(cleared), cleared);
});
