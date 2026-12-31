export const DELETE_REASONS = [
  ['Irrelevant, unimportant', 'Outside DNU coverage, unrelated to security or politics, or too minor for the update'],
  ['Wrong source', 'This source should not be used to cover this country'],
  ['Duplication', 'Another story with similar or the same content exists in this DNU'],
  ['Covered, outdated', 'Already reported in a previous update, or old news'],
  ['Paywall, membership', 'Full article requires a paywall or membership and no verified free reprint is available'],
  ['Video, photo, audio', 'Not printed material'],
  ['Opinion, analysis', 'Opinion or analytical piece, or feature article']
];

const previousLabels = new Map([
  ['not relevant', 'irrelevant, unimportant'],
  ['duplicate', 'duplication'],
  ['already covered', 'covered, outdated'],
  ['outdated', 'covered, outdated'],
  ['paywall', 'paywall, membership']
]);

export function orderedDeleteReasons(editorialLearning = []) {
  const counts = new Map();
  for (const decision of editorialLearning) {
    if (decision.action !== 'reject') continue;
    const saved = String(decision.reason || '').trim().toLowerCase();
    const key = previousLabels.get(saved) || saved;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...DELETE_REASONS].sort((a, b) =>
    (counts.get(b[0].toLowerCase()) || 0) - (counts.get(a[0].toLowerCase()) || 0));
}
