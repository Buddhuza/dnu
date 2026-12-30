export const DELETE_REASONS = [
  ['Not relevant', 'Country not covered in DNU, or unrelated to security or politics'],
  ['Wrong source', 'This source should not be used to cover this country'],
  ['Duplicate', 'Another story with similar or the same content exists in this DNU'],
  ['Already covered', 'Already reported in a previous update'],
  ['Outdated', 'Old news'],
  ['Paywall', 'Full article is not freely accessible and no verified free reprint is available'],
  ['Video, photo, audio', 'Not printed material'],
  ['Opinion, analysis', 'Opinion or analytical piece, or feature article']
];

export function orderedDeleteReasons(editorialLearning = []) {
  const counts = new Map();
  for (const decision of editorialLearning) {
    if (decision.action !== 'reject') continue;
    const key = String(decision.reason || '').trim().toLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...DELETE_REASONS].sort((a, b) =>
    (counts.get(b[0].toLowerCase()) || 0) - (counts.get(a[0].toLowerCase()) || 0));
}
