// Fluid radar + 11-category breakdown, ported from ZAI v2.3
import { h, clear } from './ui.js';
import { CATEGORIES, CAT_SHORT, pal } from './charts.js';

const num = v => String(+(+v).toFixed(2));
// [upper limit, lower limit, dark shade, light shade]
const BANDS = [
  [2.75, 1, '#5c0014', '#d11a35'], [4, 2.75, '#e0424f', '#f58a90'], [4.999, 4, '#85575f', '#ad8b91'],
  [6, 4.999, '#74767c', '#aaacb1'], [7.25, 6, '#6f819b', '#9fb5d1'], [8.499, 7.25, '#2563c9', '#6ab2ff'],
  [9.499, 8.499, '#178a47', '#5eea8d'], [10, 9.499, '#d39e00', '#ffe45c'],
];
export function bandColor(v) {
  const [hi, lo, a, b] = BANDS.find(x => v <= x[0]) || BANDS[BANDS.length - 1];
  const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  const rgb = [1, 3, 5].map(i => { const p = parseInt(a.substr(i, 2), 16), q = parseInt(b.substr(i, 2), 16); return Math.round(p + (q - p) * t); });
  return `rgb(${rgb.join(',')})`;
}

// closed Catmull-Rom spline as cubic Béziers: no sharp vertices
function smoothPath(p) {
  const n = p.length, f = x => x.toFixed(1);
  if (n < 2) return '';
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n], e = p[(i + 2) % n];
    d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)},${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)},${f(c[0])} ${f(c[1])}`;
  }
  return d + 'Z';
}

let uid = 0;
/** sets: [{label, values, color, dashed, hidden}]. Legend clicks show/hide a set and call onToggle. */
export function fluidRadar(sets, { onToggle } = {}) {
  const id = 'fr' + (++uid), state = new Map();          // label -> hidden
  const plot = h('div'), legend = h('div', { class: 'fr-legend' }), tip = h('div', { class: 'fr-tip' });
  const node = h('div', { class: 'fr-box' }, h('h3', {}, 'Your 11-category fingerprint'), plot, legend, tip);
  const cx = 220, cy = 190, R = 130;
  const polar = (i, v) => {
    const a = -Math.PI / 2 + i * 2 * Math.PI / CATEGORIES.length, r = Math.max(0, Math.min(12.6, v)) / 10 * R;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  };
  function draw() {
    tip.style.display = 'none';
    const list = sets.map((s, i) => ({ ...s, color: s.color || pal(i) }));
    const vis = list.filter(s => !state.get(s.label));
    const own = vis.filter(s => !s.dashed), solo = own.length === 1 ? own[0] : null;
    let svg = `<svg viewBox="0 0 440 380" role="img" aria-label="11-category radar"><defs>`;
    vis.forEach((s, k) => { svg += `<radialGradient id="${id}-${k}"><stop offset="0%" stop-color="${s.color}" stop-opacity="${s.dashed ? .12 : solo ? .34 : .2}"/><stop offset="100%" stop-color="${s.color}" stop-opacity="${s.dashed ? .05 : solo ? .13 : .07}"/></radialGradient>`; });
    svg += '</defs>';
    [2, 4, 6, 8, 10].forEach(v => {
      svg += `<polygon class="fr-grid" points="${CATEGORIES.map((_, i) => polar(i, v).join(',')).join(' ')}"${v === 6 ? ' stroke-dasharray="2 2"' : ''}/><text class="fr-ring" x="${cx + 4}" y="${polar(0, v)[1] - 2}">${v}</text>`;
    });
    CATEGORIES.forEach((c, i) => {
      const o = polar(i, 10), l = polar(i, 11.4);
      const anchor = l[0] < cx - 14 ? 'end' : l[0] > cx + 14 ? 'start' : 'middle';
      const val = solo && solo.values[c] != null ? ` <tspan class="fr-val">${num(solo.values[c])}</tspan>` : '';
      svg += `<line class="fr-grid" x1="${cx}" y1="${cy}" x2="${o[0]}" y2="${o[1]}"/><text class="fr-label" x="${l[0]}" y="${l[1] + 3}" text-anchor="${anchor}">${CAT_SHORT[c]}${val}</text>`;
    });
    vis.forEach((s, k) => {
      const pts = CATEGORIES.map((c, i) => s.values[c] == null ? null : [...polar(i, s.values[c]), i]).filter(Boolean);
      svg += `<path d="${smoothPath(pts)}" fill="url(#${id}-${k})" stroke="${s.color}" stroke-width="${s.dashed ? 1.5 : 2}"${s.dashed ? ' stroke-dasharray="4 3"' : ''} style="filter:drop-shadow(0 0 6px ${s.color}66)"/>`;
      pts.forEach(([x, y, i]) => { svg += `<circle class="fr-dot" cx="${x}" cy="${y}" r="4" fill="${s.color}" data-i="${i}"/>`; });
    });
    plot.innerHTML = svg + '</svg>';
    plot.querySelectorAll('.fr-dot').forEach(dot => {
      dot.addEventListener('mouseenter', () => {
        const c = CATEGORIES[+dot.dataset.i], box = node.getBoundingClientRect(), r = dot.getBoundingClientRect();
        clear(tip).append(h('b', {}, c), ...vis.filter(s => s.values[c] != null).map(s => h('div', { style: { color: s.color } }, `${s.label}: ${num(s.values[c])}`)));
        Object.assign(tip.style, { display: 'block', left: Math.min(r.left - box.left + 10, box.width - 200) + 'px', top: (r.top - box.top + 10) + 'px' });
      });
      dot.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
    });
    clear(legend).append(...list.map(s => h('button', { type: 'button', class: state.get(s.label) ? 'off' : '', onClick: () => { state.set(s.label, !state.get(s.label)); draw(); onToggle?.(); } },
      h('i', { style: { background: s.color } }), s.label)));
  }
  const update = next => { sets = next; sets.forEach(s => { if (!state.has(s.label)) state.set(s.label, !!s.hidden); }); draw(); };
  update(sets);
  return { node, update, isHidden: label => !!state.get(label) };
}

/** primary: {cat: {score, text}}. overlays: [{name, color, scores, texts}]. extra(cat) -> {dot, tag} */
export function breakdown(primary, overlays = [], extra, self) {
  const who = (name, color) => h('div', { class: 'small', style: { color, fontWeight: 700 } }, name);
  return h('div', { class: 'bd' }, CATEGORIES.filter(c => primary[c]).map(c => {
    const { score, text } = primary[c], x = extra?.(c) || {};
    const cmp = overlays.filter(o => o.scores[c] != null).map(o => {
      const d = +(score - o.scores[c]).toFixed(2);
      return { ...o, v: o.scores[c], d, cls: Math.abs(d) <= .5 ? 'yellow' : d > 0 ? 'green' : 'red' };
    });
    const texts = [text ? h('div', {}, self ? who(self.name, self.color) : null, h('div', { class: 'ep-text' }, text)) : null,
      ...overlays.filter(o => o.texts[c]).map(o => h('div', {}, who(o.name, o.color), h('div', { class: 'ep-text' }, o.texts[c])))].filter(Boolean);
    return h('div', { class: 'bd-item' },
      h('div', { class: 'bd-row' },
        h('span', {}, x.dot, c),
        h('div', {},
          h('div', { class: 'bar' }, h('i', { style: { width: score * 10 + '%', background: bandColor(score) } })),
          cmp.map(o => h('div', { class: 'bd-thin', title: `${o.name}: ${num(o.v)}` }, h('i', { class: 'bd-' + o.cls, style: { width: o.v * 10 + '%' } })))),
        h('b', {}, num(score))),
      cmp.length ? h('div', { class: 'bd-deltas' }, cmp.map(o => h('span', { class: 'bd-' + o.cls, title: o.name },
        h('i', { style: { background: o.color } }), `${num(o.v)} (${o.d > 0 ? '+' : ''}${num(o.d)})`))) : null,
      texts.length
        ? h('details', { class: 'raw' }, h('summary', { class: 'small' }, 'review text'), x.tag, ...texts)
        : x.tag);
  }));
}
