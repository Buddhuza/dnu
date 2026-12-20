import test from 'node:test';
import assert from 'node:assert/strict';
import { orderedDeleteReasons } from './deleteReasonOrder.js';

test('reason choices follow saved rejection frequency regardless of case', () => {
  const decisions = ['wrong source', 'Wrong source', 'duplicate', 'Opinion, analysis'].map(reason => ({ action: 'reject', reason }));
  assert.deepEqual(orderedDeleteReasons(decisions).slice(0, 3).map(([reason]) => reason), ['Wrong source', 'Duplicate', 'Opinion, analysis']);
  assert.equal(orderedDeleteReasons([])[0][0], 'Not relevant');
});
