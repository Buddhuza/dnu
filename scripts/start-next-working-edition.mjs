import { emptyEdition } from '../src/emptyEdition.js';
import { nextWorkingEditionTimestamp } from '../src/workingEditionDate.js';

export async function startNextWorkingEdition(client, message) {
  const sentAt = message.archiveSnapshot?.compiled_at;
  const revision = Number(message.revision);
  if (!sentAt || !Number.isSafeInteger(revision)) throw new Error('The sent message has no edition revision or date.');
  const { data: current, error } = await client.from('dnu_state')
    .select('revision,edition,settings,compiled_at').eq('id', 'main').single();
  if (error) throw error;
  if (Number(current.revision) !== revision || Date.parse(current.compiled_at) !== Date.parse(sentAt)) return false;
  const nextAt = nextWorkingEditionTimestamp(sentAt);
  const settings = { ...current.settings, showUpdate: true, customArticles: [], articleEdits: {}, articleOrder: [], leadOrigins: {} };
  const { data: saved, error: saveError } = await client.from('dnu_state').update({
    revision: revision + 1,
    edition: emptyEdition(current.edition, nextAt),
    settings,
    excluded_story_ids: [],
    compiled_at: nextAt,
    updated_at: new Date().toISOString()
  }).eq('id', 'main').eq('revision', revision).select('revision').maybeSingle();
  if (saveError) throw saveError;
  return Boolean(saved);
}
