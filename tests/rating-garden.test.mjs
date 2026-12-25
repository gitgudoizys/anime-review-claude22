import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flowerTier, gardenGroups, planGarden, moveTarget } from '../web/rating-garden/layout.js';

const row = (installment, official, scenes = []) => ({ installment, official, scenes });
const species = Array(10).fill({ height: 22 });

test('ceil fractional scores but reserve the perfect flower for exactly 10', () => {
  assert.deepEqual([0, .3, 1, 1.01, 8.01, 9, 9.01, 9.99, 10].map(flowerTier),
                   [1, 1, 1, 2, 9, 9, 9, 9, 10]);
});

test('match S grades by exact tag and show, retaining names and unrounded scores', () => {
  const [bed, single] = gardenGroups([
    { name: 'A, B', installments: [
      row('Season 1', 9.99), row('Season 10', 6.01), row('Season 2 Part 1', 8),
      row('Movie 1', 7), row('OVA 1', 10), row('Season 3', 9, [{ grade: 'S' }]),
    ], scenes: [
      { tag: 's1', grade: 'A+' }, { tag: 's10', grade: 'S-' }, { tag: 's10', grade: 'S+' },
      { tag: 's2p1', grade: 'S' }, { tag: 'mov1', grade: 'S+' }, { tag: 'ova1', grade: 'S++' },
    ] },
    { name: 'Other', installments: [row('Movie 1', 7), row('Movie 2', null)], scenes: [] },
  ]);
  assert.deepEqual(bed.map(p => p.bee), [false, true, true, true, true, true]);
  assert.ok(bed.every(p => p.bed === 1 && p.show === 'A, B'));
  assert.equal(bed[0].official, 9.99);
  assert.equal(bed[2].installment, 'Season 2 Part 1');
  assert.equal(single.length, 1);
  assert.equal(single[0].bed, 0);
  assert.equal(single[0].bee, false);
});

test('dense gardens add plots without losing flowers or putting baskets side by side', () => {
  const groups = gardenGroups(Array.from({ length: 100 }, (_, i) => ({
    name: 'Show ' + i, scenes: [],
    installments: Array.from({ length: 1 + i % 6 }, (_, j) => row('Season ' + (j + 1), 6.7)),
  })));
  const plots = planGarden(groups, species);
  assert.ok(plots.length > 1);
  assert.deepEqual(plots.flatMap(p => p.flowers.map(f => f.index)).sort((a, b) => a - b),
                   groups.flat().map(f => f.index));
  for (const { beds } of plots) {
    for (const [i, a] of beds.entries()) {
      assert.deepEqual(a.items, groups.find(group => group[0].bed === a.id));
      for (const b of beds.slice(i + 1)) {
        if (Math.abs(a.y - b.y) < 58) {
          assert.ok(Math.max(a.left - b.right, b.left - a.right) - a.dx >= 32);
        }
      }
    }
  }
  const plot = plots[0];
  const [a, b] = plot.beds;
  const flower = plot.flowers.find(f => f.bed === a.id);
  assert.equal(moveTarget(plot, flower, b.left, b.y), undefined);
});
