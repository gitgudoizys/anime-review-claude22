import { test } from 'node:test';
import assert from 'node:assert/strict';
import { patterns, classify, reference } from '../web/js/epgraphs/archetypes.js';
import { points, pearson, spearman, trend, compareReview } from '../web/js/asps-math.js';
import { runLength, splitRun } from '../web/js/dropped.js';

test('each named shape can win, including an arc-driven profile and both fallback states', () => {
  const cases = {
    'Fortress': [8,8,8,8,8,8],
    'Flatline': [6,6,6,6,6,6],
    'Slow Burn': [5,6,7,8,9,10],
    'Long Goodbye': [9,9,8,7,6,5],
    'Second Wind': [5,5,5,5,8,8,8,8],
    'Late Bloomer': [5,5,5,5,5,5,8,8],
    'False Dawn': [8,8,5,5,5,5,5,5],
    'The Collapse': [8,8,8,8,5,5,5,5],
    'Final Boss': [7,7,7,7,7,7,7,10],
    'Midseason Abyss': [9,9,6,6,6,6,9,9],
    'Shooting Star': [6,6,9,9,6,6,6,6],
    'Staircase': [5,5,7,7,9,9,9,9],
    'Twin Peaks': [5,5,9,9,5,5,9,9,5,5],
    'Sawtooth': [5,7,8,5,7,8,5,5],
    'Heart Monitor': [5,9,5,9,5,9,5,9],
    'Anthology': [5,5,5,7,7,7,6,6,6],
    'Mixed run': [5,5,7,5,7,5,5,5],
    'Too early to call': [9,1,4,6,8],
  };
  assert.deepEqual(Object.keys(cases).sort(), Object.keys(patterns).sort());
  for (const [name, scores] of Object.entries(cases)) {
    const arcs = name === 'Anthology' ? [0,3,6].map(start => ({ start, length: 3 })) : [];
    assert.equal(classify(scores, { arcs }).name, name);
  }
});

test('all 65,536 eight-episode sequences on a four-score grid have valid, unique matches and evidence', () => {
  for (let i = 0; i < 4 ** 8; i++) {
    const scores = Array.from({ length: 8 }, (_, j) => [5, 7, 8, 10][(i >> (2 * j)) & 3]);
    const p = classify(scores);
    assert.ok(patterns[p.name]);
    assert.equal(new Set(p.matches.map(m => m.name)).size, p.matches.length);
    for (const match of [p, ...p.matches, ...p.traits]) {
      assert.ok(match.indices.length && match.indices.every(i => Number.isFinite(scores[i])));
      assert.doesNotMatch(match.why, /NaN|Infinity/);
    }
  }
});

test('a spike alone is not a sustained lift, and a drop is not a finale', () => {
  assert.ok(!classify([5,5,5,5,5,5,7,5]).matches.some(m => m.name === 'Late Bloomer'));
  assert.ok(!classify([7,7,7,7,7,10], { unfinished: true }).matches.some(m => m.name === 'Final Boss'));
});

test('reference thresholds exclude the current show, drops and short runs', () => {
  const item = { name: 'peer', installment_scores: [[7,8,7,8,7,8],[4,5,6]] };
  const library = [...Array(8).fill(item), { ...item, dropped: true }, { ...item, name: 'current' }];
  const ref = reference(library, 'current', true);
  assert.equal(ref.count, 8);
  assert.equal(classify(item.installment_scores[0], { ref }).personal, true);
  assert.equal(classify(item.installment_scores[0], { ref: reference(library.slice(1), 'current', false) }).personal, false);
});

test('the cutoff compares disjoint segments, even at the ends', () => {
  assert.deepEqual(splitRun([3,6,9], 1), { seen: 3, missed: 7.5, delta: 4.5 });
  assert.deepEqual(splitRun([3,6,9], 2), { seen: 4.5, missed: 9, delta: 4.5 });
  assert.equal(splitRun([8,4], 1).delta, -4);
});

test('watch count alone cannot determine a dropped show’s runtime', () => {
  const s = { dropped: true, title: 'New', episodes: 3, scores: [4,5,6] };
  assert.equal(runLength(s), null);
  assert.equal(runLength(s, 2), null);
  assert.equal(runLength(s, 12), 12);
  assert.equal(runLength({ ...s, episodes: 13 }), 13);
  assert.equal(runLength({ ...s, title: 'Lucifer and the Biscuit Hammer' }), 24);
  assert.equal(runLength({ ...s, dropped: false }), 3);
});

test('pair only scored categories with recorded tallies, retaining genuine zero net values', () => {
  const table = { title: 'A', installment: 'S1', cats: { A: 7, B: 8 }, episodes: [{ A: [1,1] }, { A: [0,0] }] };
  assert.deepEqual(points([table], 'net', ['A','B','C']).map(p => [p.x, p.y]), [[0,7]]);
  assert.equal(points([table], 'share', ['A'])[0].x, 50);
  assert.equal(points([{ ...table, episodes: [{ A: [0,0] }] }], 'share', ['A']).length, 0);
});

test('trend gaps, reversed ranks with ties, and undefined correlations', () => {
  const pairs = [2,6,4].map((y, x) => ({ x, y }));
  assert.equal(pearson(pairs), .5);
  assert.equal(spearman([1,1,2,3].map(x => ({ x, y: -x }))), -1);
  assert.deepEqual(trend(pairs).line, [{ x: 0, y: 3 }, { x: 2, y: 5 }]);
  assert.equal(trend(pairs).gaps[0].gap, 2);
  assert.equal(trend(pairs.slice(1)), null);
  assert.equal(trend(pairs.map(p => ({ ...p, x: .1 }))), null);
  assert.equal(trend(pairs.map(p => ({ ...p, y: 7 }))), null);
});

test('ASP frequency uses both signs and weights each installment once, with its own Average review score', () => {
  const table = { title: 'A', installment: 'Season 1', cats: { Story: 8, Humor: 3 }, scores: [2, 3],
    episodes: [{ Story: [2, 1] }, { Story: [0, 1], Humor: [4, 0] }] };
  const movie = { ...table, installment: 'Movie 1', episodes: [{ Story: [0, 0] }], cats: { Story: 5 } };
  const tables = [table, movie, { ...table, complete: false }, { ...movie, cats: { Story: 12 } }];
  assert.deepEqual(points(tables, 'total', ['Story', 'Humor']).map(p => [p.x, p.y]), [[2, 8], [0, 5]]);
  assert.deepEqual(points(tables, 'net', ['Story']).map(p => p.x), [0, 0]);
  assert.deepEqual(points(tables, 'count', ['Story']).map(p => p.x), [4, 0]);
});

test('compare a review to the same category in other shows, excluding all its seasons', () => {
  const table = (show, x, y) => ({ show, cats: { A: y, B: 5 }, episodes: [{ A: [x, 0], B: [1, 0] }] });
  const archive = [table('One', 0, 4), table('Two', 1, 6), table('Three', 2, 8),
    table('Mine [DROPPED]', 1, 1), table('Mine', 2, 2)];
  const [a, b] = compareReview(archive, table('mine', 1, 8), 'total', ['A', 'B']);
  assert.deepEqual([a.n, a.r, a.fitted, a.gap], [3, 1, 6, 2]);
  assert.equal(b.reason, 'No variation');
  const check = (data, x) => compareReview(data, table('mine', x, 7), 'total', ['A'])[0];
  assert.equal(check(archive, 3).reason, 'Outside ASP range');
  assert.equal(check(archive.slice(1), 1).reason, 'Too few reviews');
  assert.equal(check(archive, 2).gap, -1);
});
