import test from 'node:test';
import assert from 'node:assert/strict';
import { keepPlannedEditionDate, keepWorkingEditionAfterArchive, nextWorkingEditionTimestamp, viennaDateKey } from './workingEditionDate.js';

test('a sent edition opens a working edition on the next Vienna date', () => {
  for (const [sent, next] of [
    ['2026-12-20T06:05:31Z', '2026-12-21'],
    ['2026-03-29T05:00:00Z', '2026-03-30'],
    ['2026-10-25T05:00:00Z', '2026-10-26']
  ]) assert.equal(viennaDateKey(nextWorkingEditionTimestamp(sent)), next);
});

test('editing before the planned date keeps the date', () => {
  const planned = nextWorkingEditionTimestamp('2026-12-20T06:05:31Z');
  assert.equal(keepPlannedEditionDate(planned, '2026-12-20T18:00:00Z'), planned);
  assert.equal(keepPlannedEditionDate(planned, '2026-12-21T18:00:00Z'), '2026-12-21T18:00:00Z');
});

test('a later scrape cannot date the editable edition the same as a locked archive', () => {
  const compiled = '2026-12-21T18:05:52.995Z';
  assert.equal(viennaDateKey(keepWorkingEditionAfterArchive(compiled, compiled, '2026-12-21')), '2026-12-22');
  assert.equal(viennaDateKey(keepWorkingEditionAfterArchive('2026-12-22T12:00:00Z', compiled, '2026-12-21')), '2026-12-22');
  assert.equal(viennaDateKey(keepWorkingEditionAfterArchive('2026-12-23T12:00:00Z', compiled, '2026-12-21')), '2026-12-23');
});
