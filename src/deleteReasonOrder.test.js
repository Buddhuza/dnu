import test from 'node:test';
import assert from 'node:assert/strict';
import { orderedDeleteReasons } from './deleteReasonOrder.js';

test('reason choices follow saved rejection frequency regardless of case', () => {
  const decisions = ['wrong source', 'Wrong source', 'duplicate', 'Opinion, analysis', 'Paywall', 'paywall', 'PAYWALL'].map(reason => ({ action: 'reject', reason }));
  assert.deepEqual(orderedDeleteReasons(decisions).slice(0, 4).map(([reason]) => reason), ['Paywall', 'Wrong source', 'Duplicate', 'Opinion, analysis']);
  assert.equal(orderedDeleteReasons([])[0][0], 'Not relevant');
});
