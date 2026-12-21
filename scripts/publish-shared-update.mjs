import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { createArticleCache } from '../server/articleCache.js';
import { extractArticleBody } from '../server/articleBody.js';
import { articleJson } from '../src/articleTranslation.js';
import { appendScrapedEdition, latestCollectionArticles } from '../src/editionActions.js';
import { extendSiteConfigForImportedPlacements, normalizeSiteConfig } from '../src/siteConfig.js';
import { ensureRequiredLeads } from '../src/weekendEdition.js';
import { keepWorkingEditionAfterArchive } from '../src/workingEditionDate.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in this process environment.');

const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const edition = JSON.parse(readFileSync(join(root, 'data/prepared-update.json'), 'utf8'));
const cache = createArticleCache(join(root, 'data/article-cache.jsonl'));
const incoming = latestCollectionArticles(edition);
const bodies = incoming.flatMap(article => {
  const page = cache.get(article.url)?.page;
  const body = String(article.body || '').trim() || extractArticleBody(page, article.title);
  return body.split(/\s+/).length >= 25 ? [{ url: article.url, heading: String(article.originalHeadline || page?.metadata?.title || articleJson(page).exactHeadline || article.title).trim(), body, translated: article.translated === true }] : [];
});
if (bodies.length) {
  const { error } = await client.from('dnu_bodies').upsert(bodies, { onConflict: 'url' });
  if (error) throw error;
}

let published;
for (let attempt = 0; attempt < 3; attempt++) {
  const { data: state, error: readError } = await client.from('dnu_state')
    .select('revision,edition,settings,excluded_story_ids,compiled_at').eq('id', 'main').single();
  if (readError) throw readError;
  const { data: latestArchive, error: archiveError } = await client.from('dnu_archives')
    .select('edition_date').eq('locked', true).order('edition_date', { ascending: false }).limit(1).maybeSingle();
  if (archiveError) throw archiveError;
  const customUrls = (state.settings?.customArticles || []).map(article => article.url);
  const leads = ensureRequiredLeads(incoming, edition.leadOrigins);
  const update = appendScrapedEdition(state.edition?.articles ? state.edition : {}, { ...edition, articles: leads.articles.map(({ body, ...article }) => article), leadOrigins: leads.leadOrigins, publicationMode: 'manual' }, customUrls);
  const { gmailRecipients, ...settings } = extendSiteConfigForImportedPlacements(normalizeSiteConfig(state.settings, update.articles), update.articles);
  settings.leadOrigins = { ...settings.leadOrigins, ...leads.leadOrigins };
  const { data, error } = await client.from('dnu_state').update({
    revision: Number(state.revision) + 1,
    edition: update,
    settings,
    compiled_at: keepWorkingEditionAfterArchive(state.compiled_at, edition.checkedAt, latestArchive?.edition_date),
    updated_at: new Date().toISOString()
  }).eq('id', 'main').eq('revision', state.revision).select('revision').maybeSingle();
  if (error) throw error;
  if (data) {
    published = { revision: data.revision, added: update.articles.length - (state.edition?.articles?.length || 0), total: update.articles.length };
    break;
  }
}
if (!published) throw new Error('The shared edition changed during publication. Retry the run.');
console.log(`Published shared DNU revision ${published.revision}: ${published.added} new stories, ${published.total} total, ${bodies.length} cached full bodies. Existing editor stories, settings and exclusions remain.`);
