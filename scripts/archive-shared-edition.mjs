export function viennaEditionDate(value) {
  if (!Number.isFinite(Date.parse(value))) return '';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date(value)).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export async function assertArchiveSlotFree(client, value) {
  const date = viennaEditionDate(value);
  if (!date) throw new Error('The edition has no valid archive date.');
  const { data, error } = await client.from('dnu_archives').select('edition_date').eq('edition_date', date).maybeSingle();
  if (error) throw error;
  if (data) throw new Error(`An edition for ${date} is already archived. The owner must delete or unarchive it before another send.`);
}

export async function archiveSharedEdition(client, state) {
  if (!state?.edition?.articles?.length) return false;
  const compiledAt = state.compiled_at || state.edition.checkedAt;
  const date = viennaEditionDate(compiledAt);
  if (!date) return false;
  const { gmailRecipients, ...settings } = state.settings || {};
  const snapshot = {
    edition: state.edition, settings,
    excluded_story_ids: state.excluded_story_ids || [], compiled_at: compiledAt,
    headline_only: state.headline_only === true
  };
  const { error } = await client.from('dnu_archives').upsert({
    edition_date: date, source_compiled_at: compiledAt, snapshot
  }, { onConflict: 'edition_date', ignoreDuplicates: true });
  if (error) throw error;
  const { data: saved, error: readError } = await client.from('dnu_archives')
    .select('snapshot').eq('edition_date', date).single();
  if (readError) throw readError;
  if (!isDeepStrictEqual(saved.snapshot, JSON.parse(JSON.stringify(snapshot))))
    throw new Error(`Another edition is already archived for ${date}.`);
  return true;
}
import { isDeepStrictEqual } from 'node:util';
