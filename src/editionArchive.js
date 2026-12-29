import { sharedClient } from './sharedEdition.js';

export function editionDateKey(value) {
  if (!Number.isFinite(Date.parse(value))) return '';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date(value)).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export async function listArchives() {
  const { data, error } = await sharedClient.from('dnu_archives')
    .select('edition_date,locked,revision,source_compiled_at,archived_at,updated_at').order('edition_date', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function loadArchive(date) {
  const { data, error } = await sharedClient.from('dnu_archives')
    .select('edition_date,snapshot,locked,revision,source_compiled_at,archived_at').eq('edition_date', date).single();
  if (error) throw error;
  return data;
}

export async function loadArchiveSnapshots() {
  const { data, error } = await sharedClient.from('dnu_archives')
    .select('edition_date,locked,snapshot').eq('locked', true).order('edition_date', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function saveArchive(date, snapshot, revision = null) {
  const { data, error } = await sharedClient.rpc('save_dnu_archive', {
    p_date: date, p_snapshot: snapshot, p_expected_revision: revision
  });
  if (error) throw error;
  return Number(data);
}

export async function unlockArchive(date) {
  const { data, error } = await sharedClient.rpc('unlock_dnu_archive', { p_date: date });
  if (error) throw error;
  return Number(data);
}

export async function deleteArchive(date) {
  const { error } = await sharedClient.rpc('delete_dnu_archive', { p_date: date });
  if (error) throw error;
}
