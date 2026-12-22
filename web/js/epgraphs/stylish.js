import { S, T, r2, clamp, mean, monotone, polyline, starPts, polar, sector, uid } from './kit.js';
import { fmt, scoreColor } from '../ui.js';

const bySeg = (P) => P.items.map((_, k) => P.pts.filter(p => p.k === k)).filter(a => a.length);
const rolling = (vals, w) => vals.map((_, i) => { const a = Math.max(0, i - Math.floor(w / 2)), b = Math.min(vals.length, i + Math.ceil(w / 2)); return mean(vals.slice(a, b)); });
/** axes drawn in light ink for dark panels */
function darkAxes(K, svg, pl, ink, grid, op = 0.16) {
  if (K.compact) return;
  const ticks = Array.from({ length: Math.floor(10 - pl.lo) + 1 }, (_, i) => pl.lo + i).filter(v => v <= 10), every = Math.max(1, Math.ceil(K.P.n / Math.floor(pl.pw / 26)));
  ticks.forEach(v => { svg.append(S('line', { x1: pl.l, x2: pl.right, y1: r2(pl.y(v)), y2: r2(pl.y(v)), stroke: grid, 'stroke-opacity': op })); svg.append(T(pl.l - 8, pl.y(v) + 4, v, { 'text-anchor': 'end', fill: ink })); });
  K.P.pts.forEach((p, i) => { if (i % every === 0) svg.append(T(pl.x(i), pl.bottom + 17, p.ep, { 'text-anchor': 'middle', fill: ink, 'font-size': 10.5 })); });
  K.P.offsets.forEach((off, k) => { if (k > 0) svg.append(S('line', { x1: r2(pl.l + off * pl.step), x2: r2(pl.l + off * pl.step), y1: pl.t, y2: pl.bottom, stroke: ink, 'stroke-opacity': 0.35, 'stroke-dasharray': '4 4' })); const nm = K.items[k].name; if (nm && K.items.length > 1) svg.append(T(pl.l + off * pl.step + 6, pl.t + 12, nm, { fill: ink, 'font-weight': 600, 'font-size': 10.5 })); });
}

function radial(K, area) {
  const { P } = K, size = Math.min(K.w, K.h), cx = K.w / 2, cy = K.h / 2, R = size / 2 - (K.compact ? 1 : 30), ri = R * (area ? 0.05 : 0.25), n = P.n, step = 2 * Math.PI / n, a0 = -Math.PI / 2;
  const rr = (v) => area ? ri + (R - ri) * Math.sqrt(clamp(v, 0, 10) / 10) : ri + (R - ri) * clamp(v, 0, 10) / 10, svg = K.svg();
  if (!K.compact) [5, 10].forEach(v => { svg.append(S('circle', { cx, cy, r: r2(rr(v)), fill: 'none', stroke: K.c.border, 'stroke-dasharray': v === 10 ? null : '3 4' }), T(cx + 3, cy - rr(v) + 11, v, { 'font-size': 9.5, fill: K.c.faint })); });
  P.pts.forEach((p, i) => {
    const g = step * (n > 1 ? 0.07 : 0), s0 = a0 + i * step + g, s1 = a0 + (i + 1) * step - g, mid = (s0 + s1) / 2, r1 = rr(p.s);
    svg.append(K.bind(S('path', { d: sector(cx, cy, ri, r1, s0, s1), fill: scoreColor(p.s), ...K.nineStroke(p) }), p));
    const [fx, fy] = polar(cx, cy, r1 + 11, mid), f = K.flag(fx, fy, p, 6); if (f) svg.append(f);
  });
  if (!K.compact) {
    const every = Math.ceil(n / 24); P.pts.forEach((p, i) => { if (i % every === 0) { const [x, y] = polar(cx, cy, R + 15, a0 + (i + 0.5) * step); svg.append(T(x, y + 3.5, p.ep, { 'text-anchor': 'middle', 'font-size': 9.5 })); } });
    P.offsets.forEach((off, k) => { if (k > 0) { const [x0, y0] = polar(cx, cy, ri - 4, a0 + off * step), [x1, y1] = polar(cx, cy, R + 4, a0 + off * step); svg.append(S('line', { x1: r2(x0), y1: r2(y0), x2: r2(x1), y2: r2(y1), stroke: K.c.text, 'stroke-opacity': 0.4, 'stroke-dasharray': '3 3' })); } });
    if (area) svg.append(T(6, 16, 'mean ' + fmt(P.mean), { 'font-size': 13, 'font-weight': 700, fill: K.c.text }), T(6, 32, 'area = score', { 'font-size': 10.5 }));
    else { svg.append(T(cx, cy + 4, fmt(P.mean), { 'text-anchor': 'middle', 'font-size': 22, 'font-weight': 700, fill: K.c.text }), T(cx, cy + 20, 'mean', { 'text-anchor': 'middle', 'font-size': 10.5 }));
      if (K.items.length === 1 && K.items[0].official != null) svg.append(T(cx, cy - 18, 'official ' + fmt(K.items[0].official), { 'text-anchor': 'middle', 'font-size': 10.5, fill: K.c.accent2 })); }
  }
  return svg;
}
const hexPts = (cx, cy, r) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 3 * i - Math.PI / 6; return `${r2(cx + r * Math.cos(a))},${r2(cy + r * Math.sin(a))}`; }).join(' ');

export const STYLISH = [
  { id: 'radial', group: 'stylish', name: 'Radial bars', blurb: 'Episodes clockwise around a circle, bar length = score. Pretty and compact – but studies show circular charts are read less accurately than straight ones.', height: 440, compact: 'square', compactH: 62, make: (K) => radial(K, false) },
  { id: 'mountains', group: 'stylish', wide: true, name: 'Pixel mountains', blurb: 'Pixel-art range: every episode is a summit, and each 10/10 is a snow-capped peak with a flag.', height: 320, compact: true,
    make(K) {
      const { P } = K, svg = K.svg(), px = K.compact ? 2 : 5, W = Math.ceil(K.w / px), H = Math.floor(K.h / px), lo = Math.max(0, P.lo - 1), layers = {};
      const put = (c, x, y, h = 1) => { if (h > 0) layers[c] = (layers[c] || '') + `M${x * px},${y * px}h${px}v${h * px}h-${px}z`; };
      ['#14163a', '#22215a', '#3b2d73', '#6b3f86', '#b8618a', '#f29a7a'].forEach((c, i) => svg.append(S('rect', { y: i * K.h / 6, width: K.w, height: K.h / 6 + 1, fill: c })));
      const step = W / P.n, hOf = (s) => Math.round((s - lo) / (10 - lo) * H * 0.82);
      for (let i = 0; i < 44; i++) put('#dbe4ff', (i * 37 + 11) % W, (i * 19 + 3) % Math.max(2, Math.floor(H * 0.42)));
      const sx = Math.floor(W * 0.84), sy = Math.floor(H * 0.2), sr = K.compact ? 2 : 5;
      for (let dx = -sr; dx <= sr; dx++) for (let dy = -sr; dy <= sr; dy++) if (dx * dx + dy * dy <= sr * sr) put('#ffd98a', sx + dx, sy + dy);
      for (let x = 0; x < W; x++) {
        const t = clamp(x / step - 0.5, 0, P.n - 1), i = Math.floor(t), j = Math.min(P.n - 1, i + 1), f = t - i, near = Math.round(t), a = P.pts[i].s, b = P.pts[j].s;
        const rough = ((x * 7) % 5 === 0 ? 1 : 0) + ((x * 13) % 11 === 0 ? 1 : 0), top = H - Math.max(3, hOf(a + (b - a) * f)) - rough, lit = b >= a;
        const yb = H - Math.round(H * 0.3 + Math.sin(x / 9) * 3 + Math.sin(x / 4)); put('#4a4478', x, yb, H - yb);
        put(lit ? '#5d6b8a' : '#3d4766', x, top, H - top); const ys = top + Math.round((H - top) * 0.45) + (x % 2); put(lit ? '#46536f' : '#2f3752', x, ys, H - ys);
        if (P.pts[near].s >= 10) { const d = Math.abs(t - near), cap = Math.round(H * 0.17 * (1 - d * 1.6)) + (x % 3); if (d < 0.6) { put(lit ? '#ffffff' : '#c7d6f2', x, top, cap); put('#8fa6cf', x, top + Math.max(0, cap), 1); } }
        const yg = H - 4 - (x % 4 === 0 ? 3 : x % 2); put('#1f4d3a', x, yg, H - yg);
      }
      Object.entries(layers).forEach(([c, d]) => svg.append(S('path', { d, fill: c, 'shape-rendering': 'crispEdges' })));
      if (!K.compact) { svg.append(K.hits({ ...K.plot({ l: 0, r: 0, t: 0, b: 0 }) }));
        P.pts.forEach((p, i) => { const x = (i + 0.5) * K.w / P.n, y = (H - hOf(p.s)) * px - 6;
          if (p.s >= 10) svg.append(S('path', { d: `M${x},${y}v-16h10v6h-8`, stroke: '#fff', 'stroke-width': 2, fill: '#ef4444', 'pointer-events': 'none' }));
          if (p.scene) svg.append(K.flag(x, y - 22, p, 7)); }); }
      return svg;
    } },
  { id: 'ticker', group: 'stylish', name: 'Ticker candles', blurb: 'Stock-chart candles: each body runs from the PREVIOUS episode\'s score to this one (green = it went up, red = it fell), plus a 5-episode moving average like a trader\'s SMA.', height: 310, compact: true,
    make(K) {
      const { P } = K, svg = K.svg(), pl = K.plot();
      svg.append(K.axes(pl, { gridOp: 0.35, dash: '2 5' }), K.dividers(pl));
      const bw = Math.max(1.5, pl.step * 0.62);
      P.pts.forEach((p, i) => {
        const x = pl.x(i), prev = i && P.pts[i - 1].k === p.k ? P.pts[i - 1].s : p.s, up = p.s >= prev, y0 = pl.y(Math.max(prev, p.s)), y1 = pl.y(Math.min(prev, p.s)), col = up ? K.c.good : K.c.bad;
        svg.append(K.bind(S('rect', { x: r2(x - bw / 2), y: r2(y0), width: r2(bw), height: r2(Math.max(2, y1 - y0)), rx: 1.5, fill: up ? col : 'none', stroke: p.nine && !K.compact ? K.c.warn : col, 'stroke-width': p.nine && !K.compact ? 2.2 : 1.6 }), p, [prev === p.s ? 'flat vs previous' : `${up ? '▲' : '▼'} from ${fmt(prev, 2)}`]));
        const f = K.flag(x, y0 - 9, p, 6); if (f) svg.append(f);
      });
      const sma = rolling(P.pts.map(p => p.s), 5).map((v, i) => ({ x: pl.x(i), y: pl.y(v) }));
      svg.append(S('path', { d: monotone(sma), fill: 'none', stroke: K.c.accent2, 'stroke-width': 1.8, 'stroke-dasharray': K.compact ? null : '1 0', 'pointer-events': 'none' }));
      if (!K.compact) svg.append(K.legend([[K.c.good, 'up vs previous'], [K.c.bad, 'down'], [K.c.accent2, '5-episode moving average', 'line']], pl.l + 6, pl.t + 4));
      return svg;
    } },
];
