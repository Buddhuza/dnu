import test from 'node:test';
import assert from 'node:assert/strict';
import { DIRECTLY_UNDER_SECTION, approvedRejectedPlacement, validRejectedPlacement } from './rejectedPlacement.js';

const section = { id: 'Miscellaneous', visible: true, subsections: ['NORTH AMERICA'] };
const publishedAt = '2026-12-18T10:00:00Z';

test('rejected review approves direct section placement without a country', () => {
  const choice = { sectionId: 'Miscellaneous', subsection: DIRECTLY_UNDER_SECTION, country: '', publishedAt };
  assert.equal(validRejectedPlacement(section, choice, ['US']), true);
  assert.deepEqual(approvedRejectedPlacement(choice), { ...choice, subsection: '' });
  assert.equal(validRejectedPlacement(section, { ...choice, country: 'US' }, ['US']), false);
});

test('rejected review still requires a deliberate placement and valid date', () => {
  assert.equal(validRejectedPlacement(section, { subsection: '', country: '', publishedAt }, ['US']), false);
  assert.equal(validRejectedPlacement(section, { subsection: 'NORTH AMERICA', country: 'US', publishedAt }, ['US']), true);
  assert.equal(validRejectedPlacement(section, { subsection: 'NORTH AMERICA', country: 'Canada', publishedAt }, ['US']), false);
  assert.equal(validRejectedPlacement(section, { subsection: DIRECTLY_UNDER_SECTION, country: '', publishedAt: 'bad' }, ['US']), false);
});
