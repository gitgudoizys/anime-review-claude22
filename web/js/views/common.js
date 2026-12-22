import { catalogue } from '../epgraphs/print.js';
import { h, scoreColor, scorePill, fmt } from '../ui.js';
import { getSparkStyle, sparkGraph } from '../epgraphs/index.js';
import { CATEGORIES } from '../charts.js';

const NS = 'http://www.w3.org/2000/svg';
let sparkSeq = 0;
/** One continuous line across every episode. A dot ON THE LINE marks where the next installment begins —
 *  the line is never broken into sub-lines. Animates itself in (left to right) every time it is plotted. */
export function spark(installments) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 100 34'); svg.setAttribute('preserveAspectRatio', 'none'); svg.classList.add('spark');
  const segs = (installments || []).map(s => Array.isArray(s) ? s : [s]).filter(a => a && a.length);
  const flat = segs.flat();
  if (!flat.length) return svg;
  const n = flat.length;
  const y = (s) => 33 - (Math.max(2, Math.min(10, s)) - 2) / 8 * 31;
  const x = (i) => n > 1 ? (i / (n - 1)) * 100 : 50;
  const dot = (parent, cx, cy, r, fill = 'currentColor') => {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', cx.toFixed(2)); c.setAttribute('cy', cy.toFixed(2)); c.setAttribute('r', r);
    c.setAttribute('fill', fill); c.style.stroke = 'var(--surface)'; c.setAttribute('stroke-width', '1');
    parent.append(c); return c;
  };
  // season separators: simple fat black dots, kept ROUND and edged in a light colour so they stay
  // visible on the dark background too (the viewBox stretches ~2.6x horizontally, hence rx = ry/2.6)
  const seasonDot = (parent, cx, cy) => {
    const c = document.createElementNS(NS, 'ellipse');
    c.setAttribute('cx', cx.toFixed(2)); c.setAttribute('cy', cy.toFixed(2));
    c.setAttribute('ry', 3.3); c.setAttribute('rx', (3.3 / 2.6).toFixed(2));
    c.setAttribute('fill', '#000'); c.style.stroke = 'var(--muted)';
    c.setAttribute('stroke-width', '1.4'); c.setAttribute('vector-effect', 'non-scaling-stroke');
    parent.append(c); return c;
  };
  // the animation is a clip rectangle that sweeps from 0 to full width, so line and dots draw on together
  // (plain rAF, not SMIL: Chrome does not reliably animate geometry inside a <clipPath>)
  const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const id = 'spk' + (++sparkSeq);
  const g = document.createElementNS(NS, 'g');
  if (animate) {
    const cp = document.createElementNS(NS, 'clipPath'); cp.setAttribute('id', id);
    const r = document.createElementNS(NS, 'rect');
    r.setAttribute('x', '0'); r.setAttribute('y', '0'); r.setAttribute('width', '100'); r.setAttribute('height', '34');
    cp.append(r); svg.append(cp);
    g.setAttribute('clip-path', `url(#${id})`);
    const wall = performance.now(); let t0 = null;
    const step = (now) => {
      if (!svg.isConnected) {                       // the card was re-rendered before we could start
        if (now - wall < 2000) return requestAnimationFrame(step);
        r.setAttribute('width', '100'); return;
      }
      if (t0 === null) t0 = now;
      const k = Math.min(1, (now - t0) / 700), e = 1 - Math.pow(1 - k, 3);   // ease-out cubic
      r.setAttribute('width', (100 * e).toFixed(2));
      if (k < 1) requestAnimationFrame(step);
    };
    r.setAttribute('width', '0');
    requestAnimationFrame(step);
  }
  svg.append(g);
  if (n > 1) {
    const pl = document.createElementNS(NS, 'polyline');
    pl.setAttribute('points', flat.map((s, i) => `${x(i).toFixed(1)},${y(s).toFixed(1)}`).join(' '));
    pl.setAttribute('fill', 'none'); pl.setAttribute('stroke', 'currentColor');
    pl.setAttribute('stroke-width', '1.6'); pl.setAttribute('vector-effect', 'non-scaling-stroke'); pl.setAttribute('stroke-linejoin', 'round');
    g.append(pl);
  }
  let idx = 0;                                   // where the next installment begins: fat black dots, on the line
  segs.forEach((scores, si) => {
    if (si > 0) seasonDot(g, x(idx), y(flat[idx]));
    idx += scores.length;
  });
  if (n === 1) dot(g, x(0), y(flat[0]), 1.9);
  const avg = flat.reduce((a, b) => a + b, 0) / n;
  svg.style.color = scoreColor(avg);
  return svg;
}

let vialSeq = 0;
/** 9+ % and 10/10 % as ONE bar of two colours that PARTIALLY fills the container: the liquid rises
 *  with the 9+ percentage and is split vertically — a green layer (the 9+s that are not 10s) with the
 *  golden 10/10 layer sitting on top of it, so the two colours shift vertically (two layers on top of
 *  each other) instead of side by side. Shininess is a spectrum: it ramps up with the percentage and
 *  is at its fullest from 44% of 9+ episodes (22% of 10/10s) — never fully dark below that. */
export function vial(ninePct, tenPct) {
  if (ninePct == null && tenPct == null) return h('span', { class: 'small muted' }, '–');
  const p9 = Math.max(0, Math.min(100, ninePct ?? 0)), p10 = Math.max(0, Math.min(100, tenPct ?? 0));
  const innerW = 14, x0 = 4, topY = 5, innerH = 27, baseY = topY + innerH;
  const shine9 = Math.max(0, Math.min(1, p9 / 44)), shine10 = Math.max(0, Math.min(1, p10 / 22));
  const goldH = innerH * Math.min(p10, p9) / 100;                    // 10/10 layer on top of the green
  const greenH = Math.max(0, innerH * p9 / 100 - goldH);            // 9+s that are not 10s, underneath
  const green = `hsl(145 ${Math.round(30 + shine9 * 42)}% ${Math.round(35 + shine9 * 11)}%)`;
  const gold = `hsl(45 ${Math.round(38 + shine10 * 58)}% ${Math.round(42 + shine10 * 16)}%)`;
  const id = 'v' + (++vialSeq);
  const glow = [
    shine9 > 0.02 ? `drop-shadow(0 0 ${(1.5 + 4.5 * shine9).toFixed(1)}px rgba(74,222,128,${(0.8 * shine9).toFixed(2)}))` : '',
    shine10 > 0.02 ? `drop-shadow(0 0 ${(1.5 + 4.5 * shine10).toFixed(1)}px rgba(251,191,36,${(0.8 * shine10).toFixed(2)}))` : '',
  ].filter(Boolean).join(' ');
  const svg = `<svg viewBox="0 0 22 36" width="22" height="36" aria-hidden="true">
    <defs>
      <clipPath id="${id}c"><rect x="4" y="${topY}" width="14" height="${innerH}" rx="4"/></clipPath>
      <linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${green}" stop-opacity=".72"/><stop offset="1" stop-color="${green}"/></linearGradient>
      <linearGradient id="${id}y" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${gold}" stop-opacity=".72"/><stop offset="1" stop-color="${gold}"/></linearGradient>
    </defs>
    <rect x="4" y="${topY}" width="14" height="${innerH}" rx="4" fill="var(--surface2)" stroke="var(--border)" stroke-width="1.4"/>
    <g clip-path="url(#${id}c)">
      <rect x="${x0}" y="${(baseY - greenH).toFixed(2)}" width="${innerW}" height="${greenH.toFixed(2)}" fill="url(#${id}g)"/>
      <rect x="${x0}" y="${(baseY - greenH - goldH).toFixed(2)}" width="${innerW}" height="${goldH.toFixed(2)}" fill="url(#${id}y)"/>
      <rect x="5.6" y="${(baseY - greenH - goldH + 1).toFixed(2)}" width="1.5" height="${Math.max(0, greenH + goldH - 2).toFixed(2)}" rx="0.75" fill="#fff" opacity="0.16"/>
    </g>
  </svg>`;
  return h('span', { class: 'vial', title: `9+ episodes: ${fmt(p9, 0)}% · 10/10 episodes: ${fmt(p10, 0)}% · liquid height = 9+%, golden top layer = 10/10`,
    style: { filter: glow || 'none' }, html: svg });
}

/** The 11 category ratings as a stained-glass cathedral rose: one petal per category, petal length =
 *  its score, colour = score band. Sits between the Bias and the 9+ vial on a show card. */
export function rose(cats, rating) {
  const cx = 55, cy = 55, maxR = 44, step = (Math.PI * 2) / CATEGORIES.length;
  let petals = '';
  CATEGORIES.forEach((c, i) => {
    const val = cats && cats[c] != null ? cats[c] : 6.5;                 // missing categories: neutral 6.5
    const r = (Math.max(0, Math.min(10, val)) / 10) * maxR;
    const a1 = -Math.PI / 2 + i * step - step * 0.42;
    const a2 = -Math.PI / 2 + i * step + step * 0.42;
    const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    const x2 = cx + r * Math.cos(a2), y2 = cy + r * Math.sin(a2);
    const clr = val >= 9.5 ? '#fbbf24' : val >= 8.5 ? '#34d399' : val >= 7.5 ? '#38bdf8' : val >= 6.0 ? '#6366f1' : '#fb7185';
    petals += `<polygon points="${cx},${cy} ${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" fill="${clr}" fill-opacity="0.78" stroke="#070b14" stroke-width="1"><title>${c}: ${val}</title></polygon>`;
  });
  const num = rating != null ? (+rating).toFixed(1) : '';
  const svg = `<svg viewBox="0 0 110 110" class="rose" aria-hidden="true">
    <circle cx="55" cy="55" r="46" fill="#0b1120" stroke="#1e293b" stroke-width="1.5"/>
    ${petals}
    <circle cx="55" cy="55" r="14" fill="#070b14" stroke="#334155" stroke-width="1.5"/>
    ${num ? `<text x="55" y="59.5" text-anchor="middle" fill="#ffffff" font-size="15" font-family="JetBrains Mono, ui-monospace, monospace" font-weight="800">${num}</text>` : ''}
  </svg>`;
  const tips = CATEGORIES.map(c => `${c}: ${cats && cats[c] != null ? cats[c] : '6.5'}`).join('\n');
  return h('span', { class: 'rose-wrap', title: tips, html: svg });
}

export function showCard(s) {
  const bias = s.bias;
  const biasEl = bias == null ? h('span', { class: 'muted' }, '–')
    : h('b', { class: bias >= 0 ? 'bias-pos' : 'bias-neg' }, (bias >= 0 ? '+' : '') + bias.toFixed(2));
  return h('a', { class: 'show-card' + (s.dropped ? ' dropped' : ''), href: '#/show/' + encodeURIComponent(s.name) },
    h('div', { class: 'row between', style: { gap: '6px', flexWrap: 'nowrap' } }, scorePill(s.rating),
      h('div', { class: 'grow' }, s.episodes_per_day != null ? bingeMeter(s.episodes_per_day, '', { compact: true }) : null),
      s.dropped ? h('span', { class: 'pill dropped' }, 'dropped') : null,
      h('span', { class: 'badge' }, `${s.episodes ?? '?'} eps`)),
    h('div',{class:'rh-kicker'},catalogue(s.name)),
    h('div', { class: 'ttl' }, s.title),
    (() => { const inst = s.installment_scores || (s.spark && s.spark.length ? [s.spark] : []), st = getSparkStyle(); return st === 'classic' ? spark(inst) : sparkGraph(st, inst, {identity:s.name}); })(),
    h('div', { class: 'row', style: { alignItems: 'center', gap: '10px', flexWrap: 'nowrap' } },
      h('div', { class: 'biasblock' }, h('span', { class: 'small muted' }, 'Bias'), biasEl),
      h('div', { class: 'grow', style: { display: 'flex', justifyContent: 'center' } }, rose(s.categories, s.rating)),
      vial(s.nine_pct, s.ten_pct)));
}

export function statCard(value, label) { return h('div', { class: 'card flat stat' }, h('b', {}, value), h('span', {}, label)); }
export function card(title, hint, ...body) { return h('div', { class: 'card' }, h('h2', {}, title, hint ? h('span', { class: 'hint' }, hint) : null), ...body); }
export function loading() { return h('div', { class: 'empty' }, 'Loading…'); }

/** A card whose header folds the body away (remembered per title). el.setOpen(bool) opens/closes it from code. */
export function collapsible(title, hint, body, { key = title, open } = {}) {
  const k = 'rh.fold.' + key;
  let isOpen = open ?? localStorage.getItem(k) !== '0';
  const chev = h('span', { class: 'chev' }, '▾');
  const el = h('div', { class: 'card collapsible' + (isOpen ? '' : ' closed') },
    h('h2', { class: 'chead', onClick: () => el.setOpen(!isOpen) }, h('span', {}, chev, ' ', title), hint ? h('span', { class: 'hint' }, hint) : null),
    h('div', { class: 'cbody' }, ...[].concat(body)));
  el.setOpen = (v) => { isOpen = v; el.classList.toggle('closed', !v); try { localStorage.setItem(k, v ? '1' : '0'); } catch (_) { /* ignore */ } if (v) setTimeout(() => window.dispatchEvent(new Event('resize')), 30); };
  return el;
}

/** Seven-step bingeability scale with a marker at `perDay` episodes per day. */
export const BINGE = [['Non-existent', 0, 0.1], ['Extremely low', 0.1, 1], ['Low', 1, 1.9], ['Moderate', 1.9, 3.5], ['High', 3.5, 5], ['Extremely high', 5, 8], ['Ludicrous', 8, 12]];
export const BINGE_COLORS = ['#64748b', '#60a5fa', '#38bdf8', '#4ade80', '#fbbf24', '#fb923c', '#f43f5e'];
export function bingeLevel(perDay) {
  if (perDay == null || isNaN(perDay)) return null;
  let i = BINGE.findIndex(([, lo, hi]) => perDay < hi); if (i < 0) i = BINGE.length - 1;
  const [name, lo, hi] = BINGE[i];
  return { i, name, lo, hi, frac: Math.max(0, Math.min(1, (perDay - lo) / (hi - lo))) };
}
export function bingeMeter(perDay, caption, { compact = false } = {}) {
  const b = bingeLevel(perDay);
  if (!b) return null;
  const { i, name, frac } = b; const pos = (i + frac) / BINGE.length * 100;
  if (compact) return h('div', { class: 'binge compact', title: `${name} · ${fmt(perDay)} episodes per day` },
    h('div', { class: 'seg' }, BINGE.map((_, k) => h('i', { style: { background: `hsl(${200 - k * 33} 75% 55%)`, opacity: k === i ? 1 : 0.45 } })),
      h('span', { class: 'mark', style: { left: pos + '%' } })));
  return h('div', { class: 'binge', title: `${perDay} episodes per day` },
    h('div', { class: 'seg' }, BINGE.map((_, k) => h('i', { style: { background: `hsl(${200 - k * 33} 75% 55%)`, opacity: k === i ? 1 : 0.5 } })), h('span', { class: 'mark', style: { left: pos + '%' } })),
    h('div', { class: 'lbl' }, h('span', {}, 'barely'), h('span', {}, 'casual'), h('span', {}, 'devoured')),
    h('div', { class: 'cap' }, h('b', { style: { color: 'var(--text)' } }, name), ` · ${fmt(perDay)} eps/day`, caption ? ' · ' + caption : ''));
}
