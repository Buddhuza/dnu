import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { archiveSharedEdition } from './archive-shared-edition.mjs';
import { startNextWorkingEdition } from './start-next-working-edition.mjs';

const messagePath = process.argv[2];
if (!messagePath) throw new Error('Usage: archive-sent-message.mjs MESSAGE_JSON');
const message = JSON.parse(readFileSync(messagePath, 'utf8'));
if (!message.articleCount || !message.archiveSnapshot?.edition?.articles?.length)
  throw new Error('The sent message has no edition snapshot to archive.');
const url = process.env.SUPABASE_URL || 'https://epghsyajgspcywqqbfso.supabase.co';
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is required to archive a sent DNU.');
const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
await archiveSharedEdition(client, {
  edition: message.archiveSnapshot.edition,
  settings: message.archiveSnapshot.settings,
  excluded_story_ids: message.archiveSnapshot.excluded_story_ids,
  compiled_at: message.archiveSnapshot.compiled_at
});
console.log('Sent DNU saved and locked in the archive.');
const started = await startNextWorkingEdition(client, message);
console.log(started ? 'Started the next dated working edition.' : 'The live edition changed during delivery; left it unchanged.');
