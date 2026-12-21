export function archiveSnapshotFromPayload(payload, headlineOnly) {
  if (!Array.isArray(payload?.update?.articles) || !payload?.compiled_at)
    throw new Error('The edition is not ready to archive.');
  return {
    edition: payload.update,
    settings: payload.settings,
    excluded_story_ids: payload.excluded_story_ids,
    compiled_at: payload.compiled_at,
    headline_only: headlineOnly === true
  };
}
