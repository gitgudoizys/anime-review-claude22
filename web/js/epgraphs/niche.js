import { S, T, r2, clamp, mean, sdev, quant, monotone, polyline, starPts, polar, uid } from './kit.js';
import { fmt, scoreColor } from '../ui.js';

const hue = (k, a = 1) => `hsl(${(k * 67 + 190) % 360} 80% 62% / ${a})`;
const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const ols = (xs, ys) => { const n = xs.length, mx = mean(xs), my = mean(ys); let sxy = 0, sxx = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; }); const b = sxx ? sxy / sxx : 0; return { b, a: my - b * mx, n }; };
const pearson = (x, y) => { const mx = mean(x), my = mean(y); let sxy = 0, sxx = 0, syy = 0; x.forEach((v, i) => { sxy += (v - mx) * (y[i] - my); sxx += (v - mx) ** 2; syy += (y[i] - my) ** 2; }); return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0; };
const kde = (vals, grid, bw) => grid.map(g => vals.reduce((a, v) => a + Math.exp(-0.5 * ((g - v) / bw) ** 2), 0) / (vals.length * bw * Math.sqrt(2 * Math.PI)));
const rowsHeight = (K, rows, rowH, top = 20, bottom = 34) => { const total = top + rows * rowH + bottom; K.newHeight = total; return total; };

// ---- Western Electric zone rules on the whole series
function wecoFlags(vals) {
  const m = mean(vals), sd = sdev(vals) || 1, z = vals.map(v => (v - m) / sd), notes = vals.map(() => []), tag = (i, t) => { if (!notes[i].includes(t)) notes[i].push(t); };
  z.forEach((v, i) => { if (Math.abs(v) > 3) tag(i, 'Rule 1: beyond 3σ'); });
  for (let i = 2; i < z.length; i++) for (const sg of [1, -1]) { const w = z.slice(i - 2, i + 1); if (w.filter(v => v * sg > 2).length >= 2) w.forEach((v, j) => { if (v * sg > 2) tag(i - 2 + j, 'Rule 2: 2 of 3 beyond 2σ'); }); }
  for (let i = 4; i < z.length; i++) for (const sg of [1, -1]) { const w = z.slice(i - 4, i + 1); if (w.filter(v => v * sg > 1).length >= 4) w.forEach((v, j) => { if (v * sg > 1) tag(i - 4 + j, 'Rule 3: 4 of 5 beyond 1σ'); }); }
  for (let i = 7; i < z.length; i++) for (const sg of [1, -1]) { const w = z.slice(i - 7, i + 1); if (w.every(v => v * sg > 0)) w.forEach((_, j) => tag(i - 7 + j, 'Rule 4: 8 in a row on one side of the mean')); }
  return { m, sd, notes };
}

// ---- Reagan et al. 2016 – six core emotional-arc shapes, as templates over t in [0,1]
const lerpPts = (pts) => (t) => { const x = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(x)); return pts[i] + (pts[i + 1] - pts[i]) * (x - i); };
const SHAPES = [
  ['Rags to riches', 'steady rise', (t) => t], ['Tragedy', 'steady fall', (t) => 1 - t],
  ['Man in a hole', 'fall, then rise', (t) => (2 * t - 1) ** 2], ['Icarus', 'rise, then fall', (t) => 1 - (2 * t - 1) ** 2],
  ['Cinderella', 'rise, fall, rise', lerpPts([0.2, 0.62, 0.28, 1])], ['Oedipus', 'fall, rise, fall', lerpPts([0.85, 0.3, 0.65, 0])],
];
function smoothCurve(vals, sigma) { return vals.map((_, i) => { let a = 0, w = 0; vals.forEach((v, j) => { const k = Math.exp(-0.5 * ((i - j) / sigma) ** 2); a += v * k; w += k; }); return a / w; }); }

const PENTA = [0, 2, 4, 7, 9], NOTE_NAMES = ['C', 'D', 'E', 'G', 'A'];
const noteIdx = (s) => clamp(Math.round(s / 10 * 14), 0, 14), noteFreq = (idx) => 440 * 2 ** ((60 + 12 * Math.floor(idx / 5) + PENTA[idx % 5] - 69) / 12);

export const NICHE = [
  { id: 'story', group: 'niche', name: 'Story shape (Vonnegut / Reagan)', blurb: 'Smooths the scores into one arc and compares it with the six basic story shapes found by Reagan et al. (2016) – Kurt Vonnegut\'s "shapes of stories". Which one is this show?', height: 400, compact: false,
    make(K) {
      const { P } = K, svg = K.svg(), pl = K.plot({ b: 26, t: 112 }), vals = P.pts.map(p => p.s), sm = smoothCurve(vals, Math.max(1.3, P.n * 0.07)), M = 60;
      const res = Array.from({ length: M }, (_, i) => { const x = i / (M - 1) * (P.n - 1), a = Math.floor(x), b = Math.min(P.n - 1, a + 1); return sm[a] + (sm[b] - sm[a]) * (x - a); });
      const scores = SHAPES.map(([nm, d, f]) => ({ nm, d, f, r: pearson(res, Array.from({ length: M }, (_, i) => f(i / (M - 1)))) })), best = scores.reduce((a, b) => (b.r > a.r ? b : a));
      svg.append(K.axes(pl, { gridOp: 0.3, dash: '2 5' }), K.dividers(pl, { labelY: pl.bottom - 6 }));
      P.pts.forEach((p, i) => svg.append(S('circle', { cx: r2(pl.x(i)), cy: r2(pl.y(p.s)), r: 2.6, fill: scoreColor(p.s), 'fill-opacity': 0.55, 'pointer-events': 'none' })));
      svg.append(S('path', { d: monotone(sm.map((v, i) => ({ x: pl.x(i), y: pl.y(v) }))), fill: 'none', stroke: K.c.accent2, 'stroke-width': 4, 'stroke-linecap': 'round', style: { filter: `drop-shadow(0 0 6px ${K.c.accent2})` }, 'pointer-events': 'none' }), K.hits(pl));
      P.pts.forEach((p, i) => { if (p.scene || p.nine) svg.append(K.dot(pl.x(i), pl.y(p.s), p, 3.6)); });
      svg.append(T(pl.l, 20, `Closest basic shape: ${best.nm}`, { 'font-size': 16, 'font-weight': 700, fill: K.c.text }), T(pl.l, 38, `${best.d} · correlation ${fmt(best.r, 2)} · the six shapes from Reagan et al. 2016:`, { 'font-size': 11 }));
      const tw = Math.min(88, (K.w - 2 * 14 - 5 * 8) / 6), th = 34; scores.forEach((sc, i) => { const x = 14 + i * (tw + 8), y = 48, hit = sc === best;
        svg.append(S('rect', { x, y, width: tw, height: th + 16, rx: 6, fill: hit ? K.c.accent : K.c.surface2, 'fill-opacity': hit ? 0.2 : 0.6, stroke: hit ? K.c.accent : K.c.border }),
          S('path', { d: polyline(Array.from({ length: 20 }, (_, j) => ({ x: x + 8 + j / 19 * (tw - 16), y: y + 6 + (1 - sc.f(j / 19)) * (th - 8) }))), fill: 'none', stroke: hit ? K.c.accent : K.c.muted, 'stroke-width': hit ? 2.2 : 1.4 }), T(x + tw / 2, y + th + 11, sc.nm, { 'text-anchor': 'middle', 'font-size': tw < 70 ? 8.5 : 9.5, fill: hit ? K.c.text : K.c.muted })); });
      return svg;
    } },
  { id: 'spiral', group: 'niche', name: 'Spiral', blurb: 'Episodes coil outward with even spacing. Short shows curl into a small tight coil; around 50 episodes fills the space.', height: 460, compact: 'square', compactH: 62,
    make(K) {
      const { P } = K, max = Math.min(K.w, K.h) / 2 - (K.compact ? 1 : 16), g = max / (Math.sqrt(Math.max(P.n, 50) / Math.PI + 1) + 0.5), svg = K.svg(); let th = 2 * Math.PI;
      P.pts.forEach((p) => { const r = g * th / (2 * Math.PI), [x, y] = polar(K.w / 2, K.h / 2, r, th - Math.PI / 2), size = g * 0.46 * (0.6 + 0.04 * p.s);
        svg.append(K.compact ? S('circle', { cx: x, cy: y, r: size, fill: scoreColor(p.s) }) : K.dot(x, y, p, size)); th += g / r; });
      if (!K.compact) svg.append(T(6, 16, `${P.n} episodes, centre = first`, { 'font-size': 11 }));
      return svg;
    } },
  { id: 'running', group: 'niche', name: 'Running average (settling)', blurb: 'The average-so-far after each episode, with a ±1 standard-error ribbon that narrows as evidence builds. Shows when your opinion of the show "settled" and which episodes moved it.', height: 320, compact: true,
    make(K) {
      const { P } = K, svg = K.svg(), pl = K.plot(), run = [], vals = P.pts.map(p => p.s); vals.forEach((_, i) => { const w = vals.slice(0, i + 1), sd = sdev(w); run.push({ m: mean(w), se: i ? sd / Math.sqrt(i + 1) : 0 }); });
      svg.append(K.axes(pl, { gridOp: 0.3, dash: '2 5' }), K.dividers(pl));
      const up = run.map((r, i) => ({ x: pl.x(i), y: pl.y(Math.min(10.4, r.m + r.se)) })), dn = run.map((r, i) => ({ x: pl.x(i), y: pl.y(Math.max(pl.lo, r.m - r.se)) }));
      svg.append(S('path', { d: monotone(up) + 'L' + monotone([...dn].reverse()).slice(1) + 'Z', fill: K.c.accent, 'fill-opacity': 0.16 }));
      P.pts.forEach((p, i) => svg.append(S('circle', { cx: r2(pl.x(i)), cy: r2(pl.y(p.s)), r: K.compact ? 1 : 2.6, fill: scoreColor(p.s), 'fill-opacity': 0.5, 'pointer-events': 'none' })));
      svg.append(S('path', { d: monotone(run.map((r, i) => ({ x: pl.x(i), y: pl.y(r.m) }))), fill: 'none', stroke: K.c.accent, 'stroke-width': K.compact ? 1.6 : 2.6, 'stroke-linecap': 'round' }));
      if (!K.compact) { const fin = run[run.length - 1].m; let settle = run.length - 1; while (settle > 0 && Math.abs(run[settle - 1].m - fin) < 0.15) settle--;
        svg.append(K.hline(pl, fin, { color: K.c.warn, label: `final ${fmt(fin, 2)}`, left: false }), S('line', { x1: r2(pl.x(settle)), x2: r2(pl.x(settle)), y1: pl.t, y2: pl.bottom, stroke: K.c.accent2, 'stroke-dasharray': '3 3' }), T(pl.x(settle) + (settle > P.n / 2 ? -5 : 5), pl.t + 12, `settles within ±0.15 from episode ${P.pts[settle].idx + 1}`, { fill: K.c.accent2, 'font-size': 11, 'text-anchor': settle > P.n / 2 ? 'end' : 'start' }), K.hits(pl, (p, i) => [`running average ${fmt(run[i].m, 2)} (±${fmt(run[i].se, 2)})`]));
        P.pts.forEach((p, i) => { if (p.scene || p.nine) svg.append(K.dot(pl.x(i), pl.y(p.s), p, 3.4)); }); }
      return svg;
    } },
];
