import { h } from '../ui.js';
import { prep, S, polar, r2, sector, starPts } from './kit.js';
import { patterns, classify, reference } from './archetypes.js';

const tau = Math.PI * 2;
const xy = (radius, angle) => polar(0, 0, radius, angle).map(r2);
const gold = '#f6d997', paper = '#fff2d5', ink = '#131c23';
const ring = (r, stroke, width = .65) => S('circle', { r, stroke, 'stroke-width': width, fill: 'none' });
function tick(from, to, angle, stroke, width = 1) {
  const [x1, y1] = xy(from, angle), [x2, y2] = xy(to, angle);
  return S('line', { x1, y1, x2, y2, stroke, 'stroke-width': width });
}

// A complete turn is the selected run. Each groove blends the inner flower
// into the score contour. The outer marks retain the individual episode scores.
function disc(P, profile, inspect, read) {
  const { pts, n } = P;
  const pattern = Object.keys(patterns).indexOf(profile.name);
  const petals = 4 + pattern % 7;
  const accent = ['#9cdad2', '#ef9572', '#89b4e7', '#d29fc7', '#b0c58a'][pattern % 5];
  const at = i => tau * i / n - Math.PI / 2;
  const svg = S('svg', { viewBox: '-170 -170 340 340', role: 'img',
    'aria-label': `${profile.name} · ${n} episodes · average ${P.mean.toFixed(2)}` },
    S('circle', { r: 167, fill: ink }), ring(164, accent, 1.2), ring(159, paper), ring(130, accent));
  for (let i = 0; i < 120; i++) {
    svg.append(tick(i % 10 ? 154 : 151, 158, at(i * n / 120), i % 10 ? accent : gold, i % 10 ? .55 : 1.6));
  }
  const samples = Math.min(1440, Math.max(240, n * 4));
  const contour = Array.from({ length: samples }, (_, j) => {
    const pos = j / samples * n, i = Math.floor(pos), u = pos - i;
    const score = pts[i].s + (pts[(i + 1) % n].s - pts[i].s) * (1 - Math.cos(u * Math.PI)) / 2;
    return { angle: at(pos), r: 55 + score * 7.2 };
  });
  for (let j = 0; j <= 20; j++) {
    const u = j / 20;
    const d = contour.map(({ angle, r }, i) => {
      const wave = Math.sin(angle * petals + u * 5.7) * Math.sin(Math.PI * u);
      const radius = 43 + u * (r - 43) + wave * (7 + Math.min(10, profile.movement * 6));
      return (i ? 'L' : 'M') + xy(radius, angle + .07 * Math.sin(tau * u)).join(',');
    }).join('') + 'Z';
    svg.append(S('path', { d, fill: 'none', stroke: j % 5 ? accent : gold, 'stroke-width': j === 20 ? 1.8 : .8, opacity: .7 + u * .3 }));
  }
  svg.append(ring(37, gold), ring(34, accent), S('text', { y: 4, fill: paper, 'text-anchor': 'middle',
    'font-size': 14, 'font-weight': 600 }, P.mean.toFixed(2)));
  const evidence = S('g'), needle = S('g', { 'pointer-events': 'none' }, tick(38, 165, at(0), paper),
    S('circle', { cy: -163, r: 3, fill: paper }));
  svg.append(evidence);
  for (const p of pts) {
    const t = at(p.idx);
    svg.append(tick(132, 134 + 1.45 * p.s, t, p.s === 10 ? gold : accent, Math.min(5, 530 / n)));
    if (p.scene) svg.append(S('polygon', { points: starPts(...xy(148, t), 4), fill: paper }));
    if (p.s === 10) svg.append(tick(151, 162, t, gold, 2.5));
    if (!p.i) svg.append(tick(128, 164, at(p.idx - .5), paper, 1.4));
  }
  // Map the pointer angle directly so even very long shows need one hit area.
  const hit = S('circle', { r: 166, fill: '#000', 'fill-opacity': 0, style: { cursor: 'pointer' } });
  const locate = e => {
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return (Math.round((Math.atan2(y, x) + Math.PI / 2) / tau * n) + n) % n;
  };
  hit.addEventListener('pointermove', e => inspect(locate(e)));
  hit.addEventListener('click', e => { inspect(locate(e)); read(); });
  svg.append(needle, hit);
  return {
    svg,
    point: i => needle.setAttribute('transform', 'rotate(' + 360 * i / n + ')'),
    highlight(indices) {
      evidence.replaceChildren(...indices.map(i => S('path', {
        d: sector(0, 0, 39, 129, at(i - .5), at(i + .5) - .0001), fill: gold, opacity: .15,
      })));
    },
  };
}

export function fingerprint(items, { library, name, bySeason, arcs, official, unfinished, hideScenes, onPoint }) {
  const P = prep(items, { hideScenes });
  if (!P.n) return h('div', { class: 'muted' }, 'No episode scores stored for this selection.');
  const ref = reference(library, name, bySeason);
  const profile = classify(P.pts.map(p => p.s), { ref, arcs, official, unfinished,
    groups: items.map(i => i.scores), scenes: P.pts.filter(p => p.scene) });
  const current = h('output', { class: 'mono small' });
  const slider = h('input', { type: 'range', min: 1, max: P.n, value: 1, 'aria-label': 'Inspect episode',
    onInput: e => inspect(+e.target.value - 1) });
  const read = () => {
    const p = P.pts[slider.value - 1];
    onPoint(p.k, p.ep);
  };
  const open = h('button', { class: 'small', onClick: read }, 'Read episode');
  const record = disc(P, profile, inspect, read);
  function inspect(i) {
    const p = P.pts[i];
    slider.value = i + 1;
    current.textContent = `${p.inst.name} · Ep ${p.ep} / ${p.s.toFixed(2)}${p.scene ? ' ✦ ' + (p.grade || '') : ''}`;
    open.disabled = !p.review;
    record.point(i);
  }
  const proof = h('div', { class: 'fp-proof', 'aria-live': 'polite' });
  const buttons = new Map();
  const choices = (label, list) => list.length ? h('div', { class: 'fp-options' },
    h('h3', {}, label), list.map(match => {
      const button = h('button', { class: 'small', onClick: () => select(match) }, match.name);
      buttons.set(match, button);
      return button;
    })) : null;
  const matches = profile.matches.length ? profile.matches : [profile];
  const options = [choices('Patterns', matches), choices('Traits', profile.traits)];
  function select(match) {
    for (const [m, b] of buttons) b.setAttribute('aria-pressed', String(match === m));
    const indices = match.indices.length ? match.indices : P.pts.map(p => p.idx);
    record.highlight(indices);
    inspect(indices[0]);
    proof.replaceChildren(h('b', {}, patterns[match.name] || match.name), h('div', { class: 'muted small' }, match.why));
  }
  select(matches[0]);
  return h('div', { class: 'fp' },
    h('div', { class: 'fp-art' }, record.svg, h('div', { class: 'small muted' },
      'Clockwise from the top · center shows the mean · gold ticks mark 10s', hideScenes ? '' : ' · ✦ favourite scene')),
    h('div', { class: 'col' }, h('div', {}, h('h3', {}, 'Show archetype'), h('div', { class: 'fp-title' }, profile.name),
      h('div', { class: 'small mono muted' }, `${P.n} episodes · mean step ${profile.movement.toFixed(2)}${unfinished ? ' · partial run' : ''}`)),
      options, proof, h('div', { class: 'row between' }, current, open), slider,
      h('details', { class: 'small' }, h('summary', {}, 'How to read the fingerprint'),
        h('p', {}, 'Longer ticks mean higher scores. Choose a pattern or trait to light up its episodes, then move the needle or click the disc to read a review. Episode ranges count from the start of the selection.'),
        h('p', {}, profile.personal ? `Thresholds use ${ref.count} other finished ${ref.unit} with at least six scores.` : 'Default thresholds apply until eight other finished runs have six or more scores.'),
        h('dl', {}, Object.entries(patterns).map(([title, text]) => h('div', {}, h('dt', {}, title), h('dd', {}, text)))))));
}
