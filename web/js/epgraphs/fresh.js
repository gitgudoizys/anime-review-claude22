import { S, T, r2, clamp, mean, monotone, polar, uid } from './kit.js';
import { fmt, scoreColor } from '../ui.js';

export const FRESH = [
  { id: 'garden', group: 'stylish', wide: true, name: 'Episode garden', blurb: 'Each episode is a flower: more petals and a bigger bloom mean a better score. Below 5 it wilts.', height: 200, compact: false,
    make(K) {
      const { P } = K, cols = K.compact ? P.n : Math.max(1, Math.floor(K.w / 54)), cw = K.w / cols, rh = K.compact ? K.h : 78, total = Math.ceil(P.n / cols) * rh;
      if (!K.compact) K.newHeight = total; const svg = K.svg(total);
      P.pts.forEach((p, i) => { const x = (i % cols + 0.5) * cw, base = (Math.floor(i / cols) + 1) * rh, y = base - rh * 0.6, R = Math.min(cw * 0.5, K.compact ? 9 : 19) * (0.35 + p.s * 0.065), wilt = p.s < 5, g = S('g', {});
        g.append(S('path', { d: `M${x},${base - (K.compact ? 1 : 14)}Q${x + (wilt ? 12 : 3)},${y} ${x},${y}`, stroke: '#3f9b57', 'stroke-width': K.compact ? 1 : 2, fill: 'none' }));
        const n = Math.max(3, Math.round(p.s)); for (let k = 0; k < n; k++) { const [a, b] = polar(x, y, R * 0.6, k / n * 6.283); g.append(S('circle', { cx: r2(a), cy: r2(b), r: r2(R * 0.42), fill: wilt ? '#8a7b6b' : scoreColor(p.s) })); }
        g.append(S('circle', { cx: x, cy: y, r: R * 0.34, fill: p.scene ? '#a855f7' : '#fde047' }));
        if (!K.compact) g.append(T(x, base - 2, p.ep, { 'text-anchor': 'middle' }));
        svg.append(K.bind(g, p)); });
      return svg;
    } },
  { id: 'dartboard', group: 'stylish', name: 'Dartboard', blurb: 'Every episode is a dart: a 10 hits the bullseye, weaker ones land further out. Clockwise from the top in episode order.', height: 420, compact: 'square', compactH: 62,
    make(K) {
      const { P } = K, svg = K.svg(), cx = K.w / 2, cy = K.h / 2, R = Math.min(cx, cy) - (K.compact ? 2 : 14), lo = Math.min(4, Math.floor(P.min)), rr = (s) => (10 - s) / (10 - lo) * R;
      [lo, 6, 7, 8, 9].forEach((v, i) => svg.append(S('circle', { cx, cy, r: Math.max(1, rr(v)), fill: i % 2 ? '#14532d' : '#7f1d1d', 'fill-opacity': 0.6, stroke: '#d6d3d1', 'stroke-opacity': 0.4 })));
      P.pts.forEach((p, i) => { const [x, y] = polar(cx, cy, rr(p.s), -1.571 + (i + 0.5) / P.n * 6.283); svg.append(K.compact ? S('circle', { cx: x, cy: y, r: 1.6, fill: '#fde047' }) : K.dot(x, y, p, 5.5)); });
      if (!K.compact) [lo, 6, 7, 8, 9].forEach(v => svg.append(T(cx + 3, cy - rr(v) + 11, v, { fill: '#fafaf9' })));
      return svg;
    } },
  { id: 'podium', group: 'stylish', name: 'Awards podium', blurb: 'Gold, silver and bronze for your three best episodes, plus a pit for the three weakest.', height: 300, compact: false,
    make(K) {
      const { P } = K, svg = K.svg(), s = [...P.pts].sort((a, b) => b.s - a.s || a.idx - b.idx), w = K.w / 7, ground = 185;
      const block = (p, col, y, h, fill, label) => { const x = col * w + 3, g = S('g', {}, S('rect', { x, y, width: w - 6, height: h, rx: 6, fill }), T(x + w / 2 - 3, y + h / 2 + 5, fmt(p.s, 1), { 'text-anchor': 'middle', fill: '#111', 'font-size': 16, 'font-weight': 700 }), T(x + w / 2 - 3, label, `Ep ${p.ep}`, { 'text-anchor': 'middle', fill: K.c.text, 'font-weight': 600 }), T(x + w / 2 - 3, label + (y < ground ? -14 : 14), p.inst.name || '', { 'text-anchor': 'middle', 'font-size': 10 })); svg.append(K.bind(g, p)); };
      [[1, 0, 100, '#cbd5e1'], [0, 1, 135, '#facc15'], [2, 2, 75, '#d97706']].forEach(([r, col, h, c]) => s[r] && block(s[r], col, ground - h, h, c, ground - h - 8));
      s.slice(3).slice(-3).reverse().forEach((p, i) => block(p, 4 + i, ground + 4, 45 + (2 - i) * 18, '#f87171', ground + 63 + (2 - i) * 18));
      return svg;
    } },
  { id: 'archetype', group: 'niche', name: 'Show archetype', blurb: 'Reads the three acts and the mood swings, then gives the show a type: Slow Burner, Front-Loaded, Rollercoaster and so on.', height: 290, compact: false,
    make(K) {
      const { P } = K, svg = K.svg(), v = P.pts.map(p => p.s), k = Math.max(1, Math.round(P.n / 3));
      const acts = [v.slice(0, k), v.slice(k, P.n - k), v.slice(-k)].map(a => mean(a.length ? a : v)), [a, b, c] = acts;
      const [name, why] = P.n < 3 ? ['Too early to call', 'needs 3+ episodes'] : P.sd > 1.5 ? ['Rollercoaster', 'big swings between episodes'] : c - a > 0.7 ? ['Slow Burner', 'the finale act beats the opening'] : a - c > 0.7 ? ['Front-Loaded', 'the opening beats the finale act'] : b < Math.min(a, c) - 0.5 ? ['Mid-Season Sag', 'the middle dips'] : b > Math.max(a, c) + 0.5 ? ['Centrepiece', 'the middle is the high point'] : P.mean >= 8 ? ['Consistent Banger', 'high and steady'] : ['Steady Cruiser', 'even from start to end'];
      svg.append(T(K.w / 2, 34, name.toUpperCase(), { 'text-anchor': 'middle', 'font-size': 26, 'font-weight': 800, fill: K.c.accent2 }), T(K.w / 2, 54, why, { 'text-anchor': 'middle' }));
      const w = K.w / 3; ['Opening', 'Middle', 'Finale'].forEach((l, i) => svg.append(S('rect', { x: i * w + 6, y: 70, width: w - 12, height: 80, rx: 10, fill: scoreColor(acts[i], 0.25), stroke: scoreColor(acts[i]) }), T(i * w + w / 2, 112, fmt(acts[i]), { 'text-anchor': 'middle', 'font-size': 26, 'font-weight': 700, fill: K.c.text }), T(i * w + w / 2, 138, l, { 'text-anchor': 'middle' })));
      svg.append(T(6, 180, `Mood swings (σ ${fmt(P.sd)})`), S('rect', { x: 6, y: 188, width: K.w - 12, height: 10, rx: 5, fill: K.c.surface2 }), S('rect', { x: 6, y: 188, width: (K.w - 12) * clamp(P.sd / 3, 0.02, 1), height: 10, rx: 5, fill: K.c.accent }));
      const s = [...P.pts].sort((x, y) => y.s - x.s);
      [['Best', s[0], K.c.good], ['Worst', s[s.length - 1], K.c.bad]].forEach(([l, p, col], i) => svg.append(K.bind(S('g', {}, S('rect', { x: i * K.w / 2 + 6, y: 220, width: K.w / 2 - 12, height: 44, rx: 10, fill: K.c.surface2, stroke: col }), T(i * K.w / 2 + K.w / 4, 247, `${l}: Ep ${p.ep} · ${fmt(p.s, 1)}`, { 'text-anchor': 'middle', fill: K.c.text, 'font-size': 13 })), p)));
      return svg;
    } },
  { id: 'balance', group: 'niche', name: 'The scales', blurb: 'Episodes scoring 7+ pile onto one pan, weaker ones onto the other. The beam tips by how far each sits from 7.', height: 340, compact: false,
    make(K) {
      const { P } = K, svg = K.svg(), good = P.pts.filter(p => p.s >= 7), bad = P.pts.filter(p => p.s < 7), wt = (a) => a.reduce((t, p) => t + Math.abs(p.s - 7) + 0.1, 0), G = wt(good), B = wt(bad), tilt = (G - B) / (G + B) * 40, cx = K.w / 2, arm = K.w * 0.27, pw = K.w * 0.4;
      svg.append(S('path', { d: `M${cx},150L${cx - 40},320h80z`, fill: K.c.surface2 }), S('line', { x1: cx - arm, y1: 150 - tilt, x2: cx + arm, y2: 150 + tilt, stroke: K.c.text, 'stroke-width': 5, 'stroke-linecap': 'round' }));
      [[bad, -1, K.c.bad, 'below 7'], [good, 1, K.c.good, '7 and up']].forEach(([list, side, col, label]) => {
        const x = cx + side * arm, y = 150 + side * tilt + 90, cols = Math.max(1, Math.ceil(Math.sqrt(list.length * 2.5))), d = Math.min(20, pw / cols, 140 / Math.ceil(list.length / cols || 1));
        svg.append(S('path', { d: `M${x - pw / 2},${y}L${x},${y - 90}L${x + pw / 2},${y}`, fill: 'none', stroke: K.c.faint }), S('rect', { x: x - pw / 2, y, width: pw, height: 7, rx: 3, fill: col }), T(x, y + 24, `${list.length} episodes ${label}`, { 'text-anchor': 'middle', fill: col, 'font-weight': 700 }));
        list.forEach((p, i) => svg.append(K.dot(x + (i % cols - (cols - 1) / 2) * d, y - d / 2 - Math.floor(i / cols) * d, p, d * 0.45))); });
      return svg;
    } },
  { id: 'river', group: 'niche', wide: true, name: 'River of quality', blurb: 'A river flowing left to right: wide where episodes are strong, a narrow creek where they are weak.', height: 240, compact: true,
    make(K) {
      const { P } = K, svg = K.svg(), id = uid(), mid = K.h / 2, x = (i) => (i + 0.5) * K.w / P.n, cy = (i) => mid + Math.sin(i / 3) * K.h * 0.07;
      const edge = (side) => P.pts.map((p, i) => ({ x: x(i), y: cy(i) + side * Math.max(1.5, (p.s / 10) ** 2 * K.h * 0.4) }));
      svg.append(S('defs', {}, S('linearGradient', { id }, P.pts.map((p, i) => S('stop', { offset: (i + 0.5) / P.n, 'stop-color': scoreColor(p.s) })))),
        S('path', { d: monotone(edge(-1)) + 'L' + monotone(edge(1).reverse()).slice(1) + 'Z', fill: `url(#${id})`, 'fill-opacity': 0.85 }));
      if (!K.compact) P.pts.forEach((p, i) => svg.append(K.dot(x(i), cy(i), p, 3.5, { fill: '#fff' })));
      return svg;
    } },
];
