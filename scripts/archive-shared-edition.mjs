export function viennaEditionDate(value) {
  if (!Number.isFinite(Date.parse(value))) return '';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date(value)).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export async function archiveSharedEdition(client, state) {
  if (!state?.edition?.articles?.length) return false;
  const compiledAt = state.compiled_at || state.edition.checkedAt;
  const date = viennaEditionDate(compiledAt);
  if (!date) return false;
  const { gmailRecipients, ...settings } = state.settings || {};
  const { error } = await client.from('dnu_archives').upsert({
    edition_date: date, snapshot: {
      edition: state.edition, settings,
      excluded_story_ids: state.excluded_story_ids || [], compiled_at: compiledAt
    }
  }, { onConflict: 'edition_date', ignoreDuplicates: true });
  if (error) throw error;
  return true;
}
