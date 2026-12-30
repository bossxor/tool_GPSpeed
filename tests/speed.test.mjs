import assert from 'node:assert/strict';
import test from 'node:test';
import { convertSpeed, formatSpeed, unitLabel } from '../src/utils/speed.ts';

test('convertSpeed maps meters per second to km/h and mph', () => {
  assert.equal(convertSpeed(10, 'kmh'), 36);
  assert.equal(Number(convertSpeed(10, 'mph').toFixed(1)), 22.4);
  assert.equal(convertSpeed(0, 'kmh'), 0);
  assert.equal(convertSpeed(0, 'mph'), 0);
});

test('formatSpeed shows stationary zero and blanks invalid readings', () => {
  assert.equal(formatSpeed(0, 'kmh'), '0.0');
  assert.equal(formatSpeed(0, 'mph'), '0.0');
  assert.equal(formatSpeed(10, 'kmh'), '36.0');
  assert.equal(formatSpeed(10, 'mph'), '22.4');
  assert.equal(formatSpeed(null, 'kmh'), '--');
  assert.equal(formatSpeed(-1, 'kmh'), '--');
  assert.equal(formatSpeed(Number.NaN, 'kmh'), '--');
  assert.equal(formatSpeed(Number.POSITIVE_INFINITY, 'kmh'), '--');
  assert.equal(formatSpeed(Number.NEGATIVE_INFINITY, 'mph'), '--');
});

test('unitLabel matches the toggle labels shown in the UI', () => {
  assert.equal(unitLabel('kmh'), 'km/h');
  assert.equal(unitLabel('mph'), 'mph');
});
