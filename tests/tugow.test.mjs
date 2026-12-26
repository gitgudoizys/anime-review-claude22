import { test } from 'node:test';
import assert from 'node:assert/strict';
import { axisLimit, toneOf, signedDelta, ropePairs } from '../web/js/tugow.js';
import { CATEGORIES } from '../web/js/charts.js';

test('canonical category order and capitalization stay exactly as parsed', () => {
  assert.deepEqual(CATEGORIES, ['Story / Plot', 'Non-plot', 'Dialogue', 'World-building', 'Characters',
    'Humor', 'Fan-service Toleration', 'Visuals', 'Sound', 'Enjoyment', 'Main']);
});

test('axisLimit picks one shared scale for every rope', () => {
  assert.equal(axisLimit(0), 1);
  assert.equal(axisLimit(0.75), 1);
  assert.equal(axisLimit(1.23), 2);
  assert.equal(axisLimit(2), 3);
  assert.equal(axisLimit(3.5), 4);
  assert.equal(axisLimit(10), 20);
});

test('tone follows the direction of the pull', () => {
  assert.equal(toneOf(0.01), 'pos');
  assert.equal(toneOf(-0.01), 'neg');
  assert.equal(toneOf(0), 'tie');
});

test('deltas print with a true minus sign', () => {
  assert.equal(signedDelta(0.75), '+0.75');
  assert.equal(signedDelta(-0.75), '−0.75');
  assert.equal(signedDelta(0), '0');
  assert.equal(signedDelta(1.5), '+1.5');
});

test('ropePairs: one rope per rated category and rival, canonical order, rounded gaps', () => {
  const baseline = { label: 'A', values: { 'Story / Plot': 8, Humor: 6 } };
  const rival = { label: 'B', short: 'B', values: { 'Story / Plot': 7, Humor: 6, Main: 9 } };
  const pairs = ropePairs(baseline, [rival]);
  // category order follows CATEGORIES; a category the baseline never rated stays out
  assert.deepEqual(pairs.map(p => p.cat), ['Story / Plot', 'Humor']);
  assert.deepEqual(pairs.map(p => p.d), [-1, 0]);
  // single rival: the row label is just the category
  assert.equal(pairs[0].label, 'Story / Plot');

  const many = ropePairs(baseline, [rival, { label: 'C', short: 'S2', values: { 'Story / Plot': 9 } }]);
  assert.equal(many.length, 3);
  assert.deepEqual(many.map(p => p.label), ['Story / Plot · B', 'Story / Plot · S2', 'Humor · B']);
  assert.deepEqual(many.map(p => p.d), [-1, 1, 0]);
  assert.equal(many[1].opponent, 1);
});
