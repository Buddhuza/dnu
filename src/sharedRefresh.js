export function mayApplyRemoteEdition({ editing, saving, pendingBodies, localPayload, savedPayload }) {
  return !editing && !saving && !pendingBodies && localPayload === savedPayload;
}
