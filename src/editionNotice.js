export function editionNotice(publicationMode) {
  return publicationMode === 'automatic'
    ? { label: 'Weekend/holiday edition:', detail: '⚠ This edition was sent automatically without human review.', caution: 'Please treat its content with particular caution.' }
    : { label: 'Weekday edition:', detail: 'This edition has been reviewed and validated', continuation: 'by a Situation Room Duty Officer.' };
}
