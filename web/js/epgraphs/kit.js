// Shared toolkit for every episode-graph style: SVG helpers, data prep, scales, tooltip + click wiring.
// A style is just a function  make(K) -> <svg>  ; K carries everything below, so each style stays short and
// automatically gets: hover tooltips (score, ★ 9+, ✦ favourite scene, your review text), click-to-open-episode
// (opts.onPoint(k, ep) – the same callback the classic chart uses), scene stars and 9+ rings.
import { h, scoreColor, cssVar } from '../ui.js';
import { gradeColor } from '../grades.js';

const NS = 'http://www.w3.org/2000/svg';
export const r2 = (n) => +(+n).toFixed(2);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
export const sdev = (a) => { const m = mean(a); return a.length ? Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length) : 0; };
export const quant = (sorted, q) => { if (!sorted.length) return 0; const p = (sorted.length - 1) * q, b = Math.floor(p), r = p - b; return sorted[b + 1] != null ? sorted[b] + r * (sorted[b + 1] - sorted[b]) : sorted[b]; };

/** createElementNS shorthand: S('rect', {x:1,y:2}, child…) */
export function S(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'style' && typeof v === 'object') Object.assign(e.style, v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) { if (kid == null || kid === false) continue; e.append(kid.nodeType ? kid : document.createTextNode(String(kid))); }
  return e;
}
export const T = (x, y, text, attrs = {}) => S('text', { x: r2(x), y: r2(y), 'font-family': cssVar('--sans'), 'font-size': 11, fill: cssVar('--muted'), ...attrs }, text);
export const starPts = (cx, cy, r) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; return `${r2(cx + rr * Math.cos(a))},${r2(cy + rr * Math.sin(a))}`; }).join(' ');
export const polar = (cx, cy, r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
export const uid = () => 'g' + Math.random().toString(36).slice(2, 8);
/** annular sector path (angles in radians, clockwise from 3 o'clock) */
export function sector(cx, cy, r0, r1, a0, a1) {
  const [x0, y0] = polar(cx, cy, r1, a0), [x1, y1] = polar(cx, cy, r1, a1), [x2, y2] = polar(cx, cy, r0, a1), [x3, y3] = polar(cx, cy, r0, a0), big = a1 - a0 > Math.PI ? 1 : 0;
  return `M${r2(x0)},${r2(y0)}A${r2(r1)},${r2(r1)} 0 ${big} 1 ${r2(x1)},${r2(y1)}L${r2(x2)},${r2(y2)}` + (r0 > 0.5 ? `A${r2(r0)},${r2(r0)} 0 ${big} 0 ${r2(x3)},${r2(y3)}Z` : 'Z');
}

/** monotone cubic path through [{x,y}] (no overshoot) – like d3.curveMonotoneX */
export function monotone(p) {
  const n = p.length; if (n < 2) return n ? `M${r2(p[0].x)},${r2(p[0].y)}` : '';
  if (n === 2) return `M${r2(p[0].x)},${r2(p[0].y)}L${r2(p[1].x)},${r2(p[1].y)}`;
  const dx = [], m = [], t = new Array(n);
  for (let i = 0; i < n - 1; i++) { dx[i] = p[i + 1].x - p[i].x || 1e-6; m[i] = (p[i + 1].y - p[i].y) / dx[i]; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  let d = `M${r2(p[0].x)},${r2(p[0].y)}`;
  for (let i = 0; i < n - 1; i++) { const hh = dx[i] / 3; d += `C${r2(p[i].x + hh)},${r2(p[i].y + t[i] * hh)} ${r2(p[i + 1].x - hh)},${r2(p[i + 1].y - t[i + 1] * hh)} ${r2(p[i + 1].x)},${r2(p[i + 1].y)}`; }
  return d;
}
export const polyline = (p) => p.map((q, i) => `${i ? 'L' : 'M'}${r2(q.x)},${r2(q.y)}`).join('');

/** relative colour (Hawkins-style: centred on the show's own mean, ±2.6σ spans the scale): cool = below, warm = above */
export function diverge(v, m, sd) {
  const t = clamp((v - m) / ((sd || 1) * 2.6), -1, 1), a = 0.18 + 0.82 * Math.abs(t);
  return t >= 0 ? `hsl(${Math.round(42 - 24 * t)} 92% ${Math.round(62 - 8 * t)}% / ${a.toFixed(2)})` : `hsl(${Math.round(215 + 20 * -t)} 85% ${Math.round(64 - 10 * -t)}% / ${a.toFixed(2)})`;
}

// ------------------------------------------------------------------ data
/** flatten items [{name, scores, official, avg, deviation, scenes, sceneGrades, reviews, nine}] into points + stats */
export function prep(items, opts = {}) {
  const pts = [], offsets = [];
  items.forEach((it, k) => {
    offsets.push(pts.length);
    it.scores.forEach((s, i) => pts.push({ s, ep: opts.continuousX ? pts.length + 1 : i + 1, k, i, inst: it, idx: pts.length,
      scene: !opts.hideScenes && !!it.scenes?.includes(i + 1), grade: it.sceneGrades?.[i + 1] || null,
      nine: !!it.nine?.includes(i + 1), review: it.reviews?.[i + 1] || '' }));
  });
  const vals = pts.map(p => p.s), n = vals.length;
  const mn = n ? Math.min(...vals) : 0, mx = n ? Math.max(...vals) : 0;
  const lo = Math.max(0, Math.floor(Math.min(mn, ...items.map(i => i.official ?? 10)) - 1));
  return { pts, offsets, n, mean: mean(vals), sd: sdev(vals), min: mn, max: mx, lo, hi: 10, items };
}
const wrap = (t, n = 70) => (t || '').replace(/\s+/g, ' ').trim().match(new RegExp(`.{1,${n}}(\\s|$)`, 'g'))?.slice(0, 4).map(s => s.trim()) || [];

// ------------------------------------------------------------------ host (responsive, redraws on resize)
export function makeHost(styleDef, items, opts = {}) {
  const compact = !!opts.compact;
  const height = opts.height || (compact ? (styleDef.compactH || 40) : (styleDef.height || 320));
  const el = h('div', { class: 'epg' + (compact ? ' compact' : ''), style: { position: 'relative', width: '100%', height: styleDef.fluid && !compact ? 'auto' : height + 'px' } });
  const P = prep(items, opts);
  if (!P.n) { el.append(h('div', { class: 'epg-empty' }, compact ? '' : 'No episode scores stored for this selection.')); return el; }
  let lastW = -1;
  const run = () => {
    const w = Math.round(el.clientWidth);
    if (!w || Math.abs(w - lastW) < 2) return;
    lastW = w; el.replaceChildren();
    const tip = compact ? null : h('div', { class: 'epg-tip', style: { display: 'none' } });
    const K = makeKit({ el, tip, w, h: height, P, opts, compact, items });
    let svg;
    try { svg = styleDef.make(K); } catch (e) { console.error('episode style failed:', styleDef.id, e); el.replaceChildren(h('div', { class: 'epg-empty' }, 'This style could not be drawn: ' + e.message)); return; }
    el.append(svg); if (tip) el.append(tip);
    if (K.newHeight) el.style.height = K.newHeight + 'px';
  };
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(run).observe(el); else requestAnimationFrame(run);
  return el;
}

function makeKit({ el, tip, w, h: H, P, opts, compact, items }) {
  const onPoint = compact ? null : opts.onPoint;
  const K = { el, w, h: H, P, opts, compact, items, onPoint, newHeight: null };
  const css = (n) => cssVar(n);
  K.c = { text: css('--text'), muted: css('--muted'), faint: css('--faint'), border: css('--border'), bg: css('--bg'), surface: css('--surface'), surface2: css('--surface2'), surface3: css('--surface3'),
    accent: css('--accent'), accent2: css('--accent2'), good: css('--good'), bad: css('--bad'), warn: css('--warn'), cyan: css('--cyan') };
  K.svg = (hh = H, extra = {}) => S('svg', { viewBox: `0 0 ${w} ${hh}`, width: w, height: hh, role: 'img', style: { display: 'block', overflow: 'visible', maxWidth: '100%' }, ...extra });
  K.title = (p) => `${p.inst.name ? p.inst.name + ' · ' : ''}Episode ${p.ep}`;
  K.itemName = (k) => items[k]?.name || '';

  // ---- tooltip + click
  const hide = () => { if (tip) tip.style.display = 'none'; };
  const place = (e) => {
    if (!tip) return; const r = el.getBoundingClientRect();
    let x = e.clientX - r.left + 14, y = e.clientY - r.top - tip.offsetHeight - 12;
    if (x + tip.offsetWidth > r.width - 4) x = e.clientX - r.left - tip.offsetWidth - 14;
    if (y < 2) y = e.clientY - r.top + 18;
    tip.style.left = Math.max(2, x) + 'px'; tip.style.top = Math.max(2, y) + 'px';
  };
  const showInfo = (info, e) => {
    if (!tip) return;
    tip.replaceChildren(h('div', { class: 'epg-tt' }, info.title), ...(info.lines || []).map(l => h('div', { class: 'epg-tl' }, l)),
      ...(info.body || []).map(l => h('div', { class: 'epg-tb' }, l)));
    tip.style.display = 'block'; place(e);
  };
  /** generic hover/click: info = {title, lines[], body[]} (or a function returning it) */
  K.hover = (node, info, click) => {
    if (compact) return node;
    node.addEventListener('mouseenter', (e) => showInfo(typeof info === 'function' ? info() : info, e));
    node.addEventListener('mousemove', place); node.addEventListener('mouseleave', hide);
    if (click) { node.style.cursor = 'pointer'; node.addEventListener('click', click); }
    return node;
  };
  K.pointInfo = (p, extra = []) => {
    const lines = [`Score ${p.s}`, ...extra]; if (p.nine) lines.push('★ 9+ episode');
    if (p.scene) {
      const times=p.inst.stamps?.[p.i+1]||[];
      lines.push(['✦ favourite scene',p.grade,...times].filter(Boolean).join(' · '));
    }
    return { title: K.title(p), lines, body: wrap(p.review) };
  };
  /** wire a node to one episode point: tooltip + click -> opts.onPoint(installmentIndex, episodeNumber) */
  K.bind = (node, p, extra = []) => {
    if (compact) return node;
    node.addEventListener('mouseenter', (e) => showInfo(K.pointInfo(p, extra), e));
    node.addEventListener('mousemove', place); node.addEventListener('mouseleave', hide);
    if (onPoint) { node.style.cursor = 'pointer'; node.addEventListener('click', () => onPoint(p.k, p.i+1)); }
    node.setAttribute('aria-label', `${K.title(p)}: ${p.s}`);
    return node;
  };

  /** invisible full-height column per episode: hover/click anywhere in the column */
  K.hits = (pl, extra) => { const g = S('g', {}); if (compact) return g; P.pts.forEach((p, i) => g.append(K.bind(S('rect', { x: r2(pl.l + i * pl.step), y: pl.t, width: r2(pl.step), height: pl.ph, fill: 'transparent' }), p, extra ? extra(p, i) : []))); return g; };

  // ---- markers
  K.col = (s) => scoreColor(s);
  /** a clickable dot (becomes a ✦ star for favourite scenes, gets a golden ring for 9+ episodes) */
  K.dot = (x, y, p, r = 4.5, o = {}) => {
    const g = S('g', {});
    const fill = o.fill || scoreColor(p.s);
    if (p.scene && !compact) g.append(S('polygon', { points: starPts(x, y, Math.min(r * 2.1, 11)), fill: gradeColor(p.grade) || K.c.text, stroke: K.c.bg, 'stroke-width': 1 }));
    else g.append(S('circle', { cx: r2(x), cy: r2(y), r, fill, stroke: p.nine && !compact ? K.c.warn : (o.stroke || K.c.surface), 'stroke-width': p.nine && !compact ? 2.4 : (o.sw ?? 1.2) }));
    if (!compact) { const hit = S('circle', { cx: r2(x), cy: r2(y), r: Math.max(r + 5, 9), fill: 'transparent' }); g.append(hit); K.bind(hit, p, o.extra); }
    return g;
  };
  /** decorations for bar-like marks: a star floating above, a ring around */
  K.flag = (x, y, p, r = 6) => (compact ? null : p.scene ? S('polygon', { points: starPts(x, y, r), fill: gradeColor(p.grade) || K.c.text, stroke: K.c.bg, 'stroke-width': 0.8, 'pointer-events': 'none' }) : null);
  K.nineStroke = (p) => (p.nine && !compact ? { stroke: K.c.warn, 'stroke-width': 2 } : {});

  // ---- cartesian plot area
  K.plot = (m = {}) => {
    const l = m.l ?? (compact ? 2 : 38), r = m.r ?? (compact ? 2 : 14), t = m.t ?? (compact ? 3 : 14), b = m.b ?? (compact ? 3 : 28), lo = m.lo ?? P.lo, hi = m.hi ?? 10.4;
    const pw = w - l - r, ph = (m.h ?? H) - t - b, n = P.n;
    return { l, r, t, b, lo, hi, pw, ph, n, step: pw / n, x: (i) => l + (i + 0.5) * pw / n, y: (s) => t + ph * (1 - (s - lo) / (hi - lo)), bottom: t + ph, right: l + pw };
  };
  K.axes = (pl, o = {}) => {
    const g = S('g', {}); if (compact) return g;
    const ticks = o.ticks || Array.from({ length: Math.floor(10 - pl.lo) + 1 }, (_, i) => pl.lo + i).filter(v => v <= 10);
    const every = o.every || Math.max(1, Math.ceil(P.n / Math.floor(pl.pw / 26)));
    ticks.forEach(v => { if (o.grid !== false) g.append(S('line', { x1: pl.l, x2: pl.right, y1: r2(pl.y(v)), y2: r2(pl.y(v)), stroke: K.c.border, 'stroke-opacity': o.gridOp ?? 0.7, 'stroke-dasharray': o.dash })); g.append(T(pl.l - 8, pl.y(v) + 4, v, { 'text-anchor': 'end' })); });
    if (o.x !== false) P.pts.forEach((p, i) => { if (i % every === 0 || i === P.n - 1 && every < 3) g.append(T(pl.x(i), pl.bottom + 17, o.continuous ? p.idx + 1 : p.ep, { 'text-anchor': 'middle', 'font-size': 10.5 })); });
    return g;
  };
  /** dashed separators between installments / arcs (+ names) and installment starts from opts.seasonStarts */
  K.dividers = (pl, o = {}) => {
    const g = S('g', {}); if (compact) return g;
    P.offsets.forEach((off, k) => {
      const x = pl.l + off * pl.step;
      if (k > 0) g.append(S('line', { x1: r2(x), x2: r2(x), y1: pl.t, y2: pl.bottom, stroke: K.c.border, 'stroke-dasharray': '4 4' }));
      const nm = items[k].name; if (nm && items.length > 1) g.append(T(x + 6, o.labelY ?? pl.bottom - 6, nm, { 'font-weight': 600, 'font-size': 10.5 }));
    });
    (opts.seasonStarts || []).forEach(s => { const x = pl.l + s.at * pl.step + pl.step / 2; g.append(S('line', { x1: r2(x), x2: r2(x), y1: pl.t, y2: pl.bottom, stroke: K.c.accent2, 'stroke-width': 1.6, 'stroke-dasharray': '3 3' }), T(x + 5, pl.t + 12, s.name, { fill: K.c.accent2, 'font-weight': 600, 'font-size': 10.5 })); });
    return g;
  };
  K.hline = (pl, v, o = {}) => {
    const g = S('g', {}); const y = r2(pl.y(v));
    g.append(S('line', { x1: pl.l, x2: pl.right, y1: y, y2: y, stroke: o.color || K.c.warn, 'stroke-dasharray': o.dash ?? '5 4', 'stroke-width': o.w || 1.2, 'stroke-opacity': o.op ?? 1 }));
    if (o.label && !compact) g.append(T(o.left ? pl.l + 4 : pl.right - 4, y - 4, o.label, { 'text-anchor': o.left ? 'start' : 'end', fill: o.color || K.c.warn, 'font-size': 10.5 }));
    return g;
  };
  /** per-item mean as little plateaus (official / average) when an item has them */
  K.itemLines = (pl) => { const g = S('g', {}); if (compact) return g; items.forEach((it, k) => { const a = P.offsets[k], b = a + it.scores.length;
    if (it.official != null) g.append(S('line', { x1: pl.l + a * pl.step, x2: pl.l + b * pl.step, y1: r2(pl.y(it.official)), y2: r2(pl.y(it.official)), stroke: K.c.accent2, 'stroke-dasharray': '6 5', 'stroke-width': 1.4, 'stroke-opacity': 0.9 }));
    if (it.avg != null) g.append(S('line', { x1: pl.l + a * pl.step, x2: pl.l + b * pl.step, y1: r2(pl.y(it.avg)), y2: r2(pl.y(it.avg)), stroke: K.c.faint, 'stroke-dasharray': '2 4', 'stroke-width': 1.4 })); }); return g; };
  K.legend = (parts, x, y) => { const g = S('g', {}); if (compact) return g; let cx = x; parts.forEach(([col, label, shape]) => { g.append(shape === 'line' ? S('line', { x1: cx, x2: cx + 14, y1: y - 4, y2: y - 4, stroke: col, 'stroke-width': 2, 'stroke-dasharray': '4 3' }) : S('circle', { cx: cx + 5, cy: y - 4, r: 4.5, fill: col }), T(cx + 18, y, label, { 'font-size': 10.5 })); cx += 24 + label.length * 5.6; }); return g; };
  return K;
}
