import test from 'node:test';
import assert from 'node:assert/strict';
import { reasonPickerPosition } from './reasonPickerPosition.js';

const viewport = { left: 0, top: 0, width: 390, height: 640 };
const picker = { width: 220, height: 320 };

test('reason picker stays visible beside delete buttons near every desktop edge', () => {
  for (const anchor of [
    { left: 0, right: 24, top: 5, bottom: 29 },
    { left: 366, right: 390, top: 5, bottom: 29 },
    { left: 0, right: 24, top: 611, bottom: 635 },
    { left: 366, right: 390, top: 611, bottom: 635 }
  ]) {
    const position = reasonPickerPosition(anchor, picker, viewport);
    assert.ok(position.left >= 12 && position.left + picker.width <= 378);
    assert.ok(position.top >= 12 && position.top + picker.height <= 628);
  }
});

test('mobile picker stays by its button and within site margins', () => {
  assert.deepEqual(reasonPickerPosition({ left: 0, right: 24, top: 5, bottom: 29 }, picker, viewport), { left: 12, top: 35 });
  assert.deepEqual(reasonPickerPosition({ left: 366, right: 390, top: 611, bottom: 635 }, picker, viewport), { left: 158, top: 285 });
});
