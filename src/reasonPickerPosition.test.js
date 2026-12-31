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

test('mobile picker is centered within the visible viewport', () => {
  assert.deepEqual(reasonPickerPosition({}, picker, viewport, true), { left: 85, top: 160 });
});
