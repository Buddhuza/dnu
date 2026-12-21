export function viennaDateKey(value) {
  if (!Number.isFinite(Date.parse(value))) return '';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date(value)).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function nextWorkingEditionTimestamp(sentAt) {
  const date = viennaDateKey(sentAt);
  if (!date) throw new Error('The sent edition has no valid date.');
  const next = new Date(`${date}T12:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString();
}

export function keepPlannedEditionDate(current, candidate = new Date().toISOString()) {
  return viennaDateKey(current) > viennaDateKey(candidate) ? current : candidate;
}

export function keepWorkingEditionAfterArchive(current, candidate, latestArchivedDate = '') {
  const planned = keepPlannedEditionDate(current, candidate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(latestArchivedDate) || viennaDateKey(planned) > latestArchivedDate) return planned;
  return nextWorkingEditionTimestamp(`${latestArchivedDate}T12:00:00.000Z`);
}
