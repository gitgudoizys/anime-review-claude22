// Category tug-of-war for the Compare shows tab (Calibrate). Replaces the old 11-category
// critique breakdown: every category becomes a rope between two shows, pulled toward the
// stronger one. The values are fed in automatically — they are the averaged category
// ratings compareTab already computes from each show's `average.categories`
// (show -> installment -> {'Story / Plot': {score, text}, ...}), so the canonical
// category order and capitalization live in charts.js and are never re-typed here.
//
// The rope engine itself (hemp texture, knots, smoothstep tween, tug shake, idle bob)
// is ported from the standalone pairwise-comparison page.
import { h, fmt } from './ui.js';
import { CATEGORIES } from './charts.js';

// ------------------------------------------------------------------ pure helpers (unit-tested in tests/tugow.test.mjs)
export const TONE_COLORS = { neg: '#ce354b', tie: '#e7a710', pos: '#07976b' };
export const toneOf = (d) => (d > 0 ? 'pos' : d < 0 ? 'neg' : 'tie');

/** Nice shared scale so every rope uses the same ±limit (ported). */
export function axisLimit(max) {
  if (!max) return 1;
  const power = 10 ** Math.floor(Math.log10(max));
  return Number(([2, 3, 4, 5, 6, 8, 10, 12].find((x) => x * power >= max * 1.09) * power).toPrecision(8));
}

/** '+0.75' / '−0.75' / '0' — true minus sign, like the source page. */
export function signedDelta(d) {
  if (!d) return '0';
  return (d > 0 ? '+' : '−') + fmt(Math.abs(d));
}

const tickLabel = (v) => (v === 0 ? '0' : (v > 0 ? '+' : '−') + String(+Math.abs(v).toFixed(2)));

/**
 * One rope per (category, opponent) pair, in the canonical category order.
 * baseline / opponents: {label, short, color, values, texts}. Only categories the
 * baseline actually rated become ropes; opponents missing a category are skipped.
 */
export function ropePairs(baseline, opponents) {
  const pairs = [];
  const many = opponents.length > 1;
  CATEGORIES.forEach((cat) => {
    const a = baseline.values?.[cat];
    if (a == null) return;
    opponents.forEach((o, i) => {
      const b = o.values?.[cat];
      if (b == null) return;
      pairs.push({ cat, a, b, opponent: i, d: +(b - a).toFixed(2), label: many ? `${cat} · ${o.short || o.label}` : cat });
    });
  });
  return pairs;
}

// ------------------------------------------------------------------ rope texture (lazy: nothing canvas-y runs at import time, so Node tests can load this module)
const UNIT = 48, PERIOD = 0.72, SPAN = PERIOD * UNIT, TAU = 2 * Math.PI;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const seeded = (n) => () => ((n = Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;

function surface(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

/** Procedural hemp: a rope tile, or a knotted binding when `knot` is set (exact port). */
function hemp(knot) {
  const w = knot ? UNIT * 5 : Math.round(UNIT * SPAN), h = knot ? UNIT * 4 : UNIT + 12;
  const paper = surface(w, h), ctx = paper.getContext('2d'), data = ctx.createImageData(w, h);
  const z = new Float32Array(w * h).fill(-10), noise = seeded(617);
  const p = [[-3, 0, 0], [-2, 0, 0], [-1.39, .02, -.08], [-.66, -.24, -.49], [.38, -.83, -.34], [.88, -.7, -.1], [1.04, -.12, .28],
    [.86, .57, .56], [.35, .8, .78], [-.06, .16, .98], [-.36, -.67, .86], [-.86, -.73, .42], [-1.08, -.09, .25], [-.84, .62, .12],
    [-.35, .78, -.3], [.59, .33, -.6], [1.44, .02, -.1], [2, 0, 0], [3, 0, 0]];
  function curve(t) {
    const i = Math.floor(t), u = t - i;
    return p[i].map((b, k) => {
      const a = p[i - 1][k], c = p[i + 1][k], d = p[i + 2][k];
      return b + .5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
    });
  }
  let len = 0, prev;
  const count = knot ? 2200 : w;
  for (let i = 0; i < count; i++) {
    let x, y, depth, dx, dy;
    if (knot) {
      const t = 1 + i * (p.length - 3) / count;
      [x, y, depth] = curve(t);
      if (prev) len += Math.hypot(x - prev[0], y - prev[1], .65 * (depth - prev[2]));
      prev = [x, y, depth];
      const q = curve(t + .001); dx = q[0] - x; dy = q[1] - y;
      const norm = Math.hypot(dx, dy); dx /= norm; dy /= norm;
      x = x * UNIT + w / 2; y = y * UNIT + h / 2;
    } else { x = i; y = h / 2; depth = 0; dx = 1; dy = 0; len = i / w * SPAN; }
    for (let j = -UNIT * .54; j <= UNIT * .54; j += knot ? .48 : 1) {
      const a = Math.round(x - dy * j), b = Math.round(y + dx * j);
      if (a < 0 || a >= w || b < 0 || b >= h) continue;
      const idx = b * w + a, v = knot ? j * 2 / UNIT : (b - h / 2 + .5) * 2 / UNIT;
      const theta = Math.asin(clamp(v, -1, 1));
      const phase = len / PERIOD + theta * .47 + .019 * Math.sin(len * TAU / SPAN * 12);
      const f = phase - Math.round(phase), crown = Math.sqrt(1 - 3.95 * f * f);
      const hair = (noise() - .5) * .045;
      const rad = .90 + .113 * crown + hair;
      if (Math.abs(v) > rad) continue;
      const round = Math.sqrt(rad * rad - v * v), elev = depth + round * .52;
      if (elev <= z[idx]) continue;
      z[idx] = elev;
      const grain = Math.sin((len / PERIOD + theta * .64) * TAU * 5 + Math.sin(len * 14) * .52);
      const fine = Math.cos((len / PERIOD + theta * .65) * TAU * 13);
      let light = .16 + .37 * round + .31 * crown - .25 * f - .21 * (dx * v + dy * .32 * v) - .23 * Math.pow(2 * f, 8);
      if (knot) light += .095 * (depth - .4);
      light += grain * .082 + fine * .043 + .22 * (noise() - .5);
      if (Math.abs(v) > .90 * rad) light *= .5;
      const offset = 4 * idx;
      data.data[offset] = 53 + 202 * light;
      data.data[offset + 1] = 41 + 177 * light;
      data.data[offset + 2] = 33 + 130 * light + Math.pow(Math.max(0, light), 4) * 52;
      data.data[offset + 3] = 255;
    }
  }
  if (knot) {
    for (let b = 2; b < h - 1; b++) for (let a = 1; a < w - 1; a++) {
      const idx = w * b + a; if (z[idx] < -5) continue;
      let occlusion = 0;
      for (let d = 1; d <= 14; d += 2) {
        const k = idx - w * d;
        occlusion += clamp((z[k] - z[idx]) * .7, 0, .92) + .45 * clamp((z[k - d] - z[idx]) * .7, 0, .95);
      }
      for (let channel = 0; channel < 3; channel++) data.data[4 * idx + channel] *= 1 - occlusion * .057;
    }
  }
  ctx.putImageData(data, 0, 0);
  const final = surface(w, h), g = final.getContext('2d');
  g.drawImage(paper, 0, 0);
  if (knot) { g.drawImage(paper, -1, 0); g.drawImage(paper, 0, 1); }
  return final;
}

let ropeTile = null, knotArt = null;
function textures() {
  if (!ropeTile) { ropeTile = hemp(false); knotArt = hemp(true); }
  return { ropeTile, knotArt };
}

// ------------------------------------------------------------------ live rows
// The engine is created on first use so importing this module stays DOM-free.
let engine = null;
function ensureEngine() {
  if (engine) return engine;
  const tracked = new Map();               // canvas -> row
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const eng = engine = { tracked, paused: media.matches, running: false, latest: 0, media };
  eng.resizer = new ResizeObserver((entries) => {
    for (const e of entries) {
      const r = tracked.get(e.target); if (!r) continue;
      const { width: w, height: h } = e.contentRect;
      r.w = w; r.h = h; r.inset = r.plot.firstElementChild.offsetLeft;
      if (!w || !h) continue;
      r.ratio = Math.max(1.5, Math.min(3, window.devicePixelRatio || 1));
      r.canvas.width = Math.round(w * r.ratio); r.canvas.height = Math.round(h * r.ratio);
      paint(r, performance.now()); kick();
    }
  });
  eng.visibility = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const r = tracked.get(entry.target);
      if (r) { r.visible = entry.isIntersecting; if (r.visible) { paint(r, performance.now()); kick(); } }
    }
  });
  media.addEventListener('change', (e) => {
    eng.paused = e.matches;
    tracked.forEach((r) => { r.static = eng.paused; });
    refresh();
  });
  document.addEventListener('visibilitychange', refresh);
  return eng;
}

/** Drop rows whose canvas left the page (compareTab rebuilds its DOM on every change). */
function sweep() {
  if (!engine) return;
  for (const [canvas, r] of engine.tracked) {
    if (!canvas.isConnected) { engine.tracked.delete(canvas); engine.resizer.unobserve(canvas); engine.visibility.unobserve(canvas); }
  }
}

function kick() {
  const eng = ensureEngine();
  if (eng.running || !eng.tracked.size || eng.paused || document.hidden) return;
  eng.running = true;
  requestAnimationFrame(frame);
}

function refresh() {
  if (!engine) return;
  sweep();
  const now = performance.now();
  for (const r of engine.tracked.values()) if (r.visible) paint(r, now);
  kick();
}

function frame(now) {
  const eng = ensureEngine();
  eng.running = false;
  if (document.hidden || eng.paused) return;
  sweep();
  if (!eng.tracked.size) return;
  if (now - eng.latest >= 30) {
    for (const r of eng.tracked.values()) if (r.visible) paint(r, now);
    eng.latest = now;
  }
  eng.running = true;
  requestAnimationFrame(frame);
}

// The pointer stays on the measured gap; only the rope and its binding oscillate (exact port).
function paint(r, now) {
  const { w, h, ratio, ctx: g } = r;
  if (!w || !h) return;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  const mid = w / 2, span = Math.max(1, mid - r.inset), y = h / 2, sec = Math.max(0, (now - r.start) / 1000);
  const phase = r.phase, signColor = TONE_COLORS[r.tone];
  const t = r.static ? 1 : Math.min(1, sec / 1.18);
  const progress = t * t * (3 - 2 * t);
  const shake = r.static ? 0 : Math.sin(t * Math.PI) * Math.sin(sec * 13 + phase) * Math.min(11, span * .08);
  const idle = r.static ? 0 : progress * (1.6 * Math.sin(sec * 3.35 + phase) + .66 * Math.cos(sec * 5.4 + phase));
  r.pos = r.from + (r.target - r.from) * progress;
  const x = mid + r.pos * span, marker = clamp(x + shake + idle, mid - span, mid + span);
  const start = Math.min(mid, x), dist = Math.abs(mid - x);
  const rect = (a, b, c, d, f, color) => { g.beginPath(); g.roundRect(a, b, c, d, f); g.fillStyle = color; g.fill(); };
  const d = Math.min(10, Math.max(6.1, r.inset * .242), w * .029);
  const move = marker - mid;
  if (dist > 1) rect(start, y - 11, dist, 22, 2, signColor + '14');
  g.save();
  const bob = r.static ? 0 : .47 * Math.sin(sec * 4.5 + phase) + shake * .075;
  g.translate(0, y + bob);
  const tile = d * PERIOD * UNIT;
  g.beginPath(); g.roundRect(2, -d * .5, w - 4, d, 2); g.clip();
  for (let a = move % tile - tile; a < w; a += tile) g.drawImage(ropeTile, a, -d * .625, tile + .42, d * 1.25);
  g.restore();
  for (let i = 0; i < 2; i++) {
    g.save();
    g.translate((i ? w - d * 2.03 : d * 2.03) + shake * .1 + idle * .21, y + bob);
    if (i) g.scale(-1, 1);
    g.drawImage(knotArt, UNIT * .94, 0, UNIT * 3.12, UNIT * 4, -d * 1.56, -2 * d, 3.12 * d, 4 * d);
    g.restore();
  }
  rect(marker - 4.5, y - 9 + bob, 9, 18, 2, '#fff');
  rect(marker - 3.25, y - 8 + bob, 6.5, 16, 1.4, signColor);
  rect(marker - 2.5, y - 6 + bob, 5, 2, 1, '#ffffff55');
  g.fillStyle = signColor;
  g.beginPath(); g.moveTo(x - 4.5, y - 17); g.lineTo(x + 4.5, y - 17); g.lineTo(x, y - 11); g.fill();
}

// ------------------------------------------------------------------ component
/**
 * tugow(baseline, opponents) -> node. Each set: {label, short, color, values, texts}.
 * The baseline sits on the left end of every rope, each opponent on the right end;
 * d = opponent - baseline, so a rope pulled to the right means the opponent wins the
 * category. Every value comes in automatically from the parsed Average reviews.
 */
export function tugow(baseline, opponents = []) {
  const root = h('div', { class: 'tow' });
  if (!opponents.length) {
    root.append(h('div', { class: 'tow-empty' }, 'Add a second show (or another season of the same show) and every category becomes a rope, pulled toward the stronger side.'));
    return root;
  }
  textures();
  const eng = ensureEngine();
  sweep();
  const pairs = ropePairs(baseline, opponents);
  if (!pairs.length) {
    root.append(h('div', { class: 'tow-empty' }, 'None of the picked seasons shares a rated category with ', h('b', {}, baseline.label), '.'));
    return root;
  }
  const limit = axisLimit(Math.max(0, ...pairs.map((p) => Math.abs(p.d))));

  // picked show's POV: + at the left (picked) end, − at the right
  const ticks = () => h('div', { class: 'tow-plot' }, h('div', { class: 'tow-ticks' },
    [limit, limit / 2, 0, -limit / 2, -limit].map((v) => h('span', {}, tickLabel(v)))));
  // shared-scale strip, aligned with every rope below (the ends are named
  // by the legend line above and by the coloured score chips on each row)
  root.append(h('div', { class: 'tow-row tow-head' },
    h('span', { class: 'small muted', style: { fontWeight: 600 } }, 'Category'),
    h('span'),
    ticks(),
    h('span'),
    h('span', { class: 'small muted', style: { textAlign: 'right', fontWeight: 600 } }, 'gap')));

  // one block per category (canonical order), one rope per rival inside it
  const groups = [];
  pairs.forEach((p) => {
    let g = groups[groups.length - 1];
    if (!g || g.cat !== p.cat) { g = { cat: p.cat, rows: [] }; groups.push(g); }
    g.rows.push(p);
  });
  let i = 0;
  groups.forEach((g, n) => {
    if (n && n % 2 === 0) root.append(h('div', { class: 'tow-row tow-head' }, h('span'), h('span'), ticks(), h('span'), h('span')));
    const block = h('div', { class: 'tow-block' });
    root.append(block);
    g.rows.forEach((p) => {
      const o = opponents[p.opponent];
      const tone = toneOf(-p.d);   // green = the picked show wins
      const winner = p.d > 0 ? o.color : p.d < 0 ? baseline.color : TONE_COLORS.tie;
      const canvas = h('canvas');
      block.append(h('div', { class: 'tow-row tone-' + tone },
        h('span', { class: 'tow-key', style: { color: winner }, title: `${p.cat} — ${o.label}` }, p.label),
        h('span', { class: 'tow-score', style: { color: baseline.color }, title: `${baseline.label}: ${fmt(p.a)}/10` }, fmt(p.a)),
        h('div', { class: 'tow-plot', title: `${tone === 'tie' ? 'Dead even' : (p.d > 0 ? o.label : baseline.label) + ' stronger'} · ${signedDelta(-p.d)}` },
          h('div', { class: 'tow-guides' }, h('i'), h('i'), h('i'), h('i'), h('i')),
          canvas),
        h('span', { class: 'tow-score', style: { color: o.color }, title: `${o.label}: ${fmt(p.b)}/10` }, fmt(p.b)),
        h('span', { class: 'tow-delta', style: { color: TONE_COLORS[tone] } }, signedDelta(-p.d))));

      const row = {
        canvas, ctx: canvas.getContext('2d'), plot: canvas.parentElement,
        w: 0, h: 0, inset: 34, pos: 0, from: 0, target: p.d / limit, tone,
        start: performance.now(), phase: i++ * 1.67, static: eng.paused, visible: false,
      };
      eng.tracked.set(canvas, row);
      eng.resizer.observe(canvas);
      eng.visibility.observe(canvas);
    });

    // the category's review texts, once per category: baseline first, then every rival that wrote one
    const texts = [baseline, ...opponents].flatMap((set) => (set.parts?.[g.cat] || []).map(([inst, text]) => h('div', {},
      h('div', { class: 'small', style: { color: set.color, fontWeight: 700 } }, `${set.title} · ${inst}`), h('div', { class: 'ep-text' }, text))));
    if (texts.length) block.append(h('details', { class: 'raw tow-text' }, h('summary', { class: 'small' }, 'review text'), ...texts));
  });
  return root;
}
