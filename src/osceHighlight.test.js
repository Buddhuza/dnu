import test from 'node:test';
import assert from 'node:assert/strict';
import { splitOsceMentions } from './osceHighlight.js';

test('OSCE styling targets standalone mentions without changing story text', () => {
  const story = 'OSCE says OSCE-backed talks continue; osce.org is a link.';
  const parts = splitOsceMentions(story);
  assert.equal(parts.join(''), story);
  assert.deepEqual(parts.filter((_, index) => index % 2), ['OSCE', 'OSCE', 'osce']);
});
