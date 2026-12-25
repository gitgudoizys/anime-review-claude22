// Watch constellation: X = official rating, Y = story-shape curvature, Z (up) = date watched
import { h, clear, fmt } from './ui.js';
import { get } from './api.js';

const DAY = 864e5, SAME_WATCH = 60;                    // days between seasons that still count as one watch
const date = s => { const m = /(\d+)\/(\d+)\/(\d{4})/.exec(s || ''); return m ? Date.UTC(+m[3], m[2] - 1, +m[1]) : null; };
const say = (t, year = true) => new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: year ? 'numeric' : undefined, timeZone: 'UTC' });

// Legendre P2 coefficient of the episode scores: + dips in the middle, − peaks in the middle
function curvature(y) {
  const n = y.length; if (n < 6) return 0;
  const p = y.map((_, i) => { const x = 2 * i / (n - 1) - 1; return (3 * x * x - 1) / 2; });
  const sum = a => a.reduce((s, v) => s + v, 0), sp = sum(p), sy = sum(y);
  return (n * sum(p.map((v, i) => v * y[i])) - sp * sy) / (n * sum(p.map(v => v * v)) - sp * sp);
}

export function watchConstellation(shows) {
  const host = h('div', { class: 'card mt' }, h('h2', {}, 'Watch constellation'), h('div', { class: 'muted small' }, 'Charting your watches…'));
  Promise.all(shows.map(s => get('show', { name: s.name }))).then(all => build(host, all)).catch(e => { host.append(h('div', {}, 'Could not load: ' + e.message)); });
  return host;
}

function build(host, all) {
  const stars = [], lines = [], log = [], verdicts = []; let undated = 0;
  all.forEach(d => {
    const mine = [];
    d.installments.forEach(i => {
      const x = i.history || {}, a = date(x.start), b = date(x.end) ?? a, name = `${d.title} · ${i.installment}`;
      if (x.rewatch_label) verdicts.push({ name, show: d.name, label: x.rewatch_label, f: x.rewatch_factor });
      if (a == null || i.score == null) { undated++; return; }
      const base = { key: name, name, show: d.name, x: i.score, y: curvature(i.scores), eps: i.episodes || 1 };
      const s = { ...base, t: a, note: 'started' }, e = { ...base, t: b, note: 'finished' };
      stars.push(s); if (b !== a) stars.push(e);
      lines.push([s, b !== a ? e : s, '#ffffff']); mine.push({ s, e: b !== a ? e : s, watches: x.watches || [] });
      log.push({ ...base, t: a, end: b });
    });
    const avg = d.average?.history || {};
    if (avg.rewatch_label) verdicts.push({ name: d.title, show: d.name, label: avg.rewatch_label, f: avg.rewatch_factor });
    mine.sort((p, q) => p.s.t - q.s.t);
    mine.forEach((m, k) => { const prev = mine[k - 1]; if (prev && (m.s.t - prev.e.t) / DAY <= SAME_WATCH) lines.push([prev.e, m.s, '#4ade80']); });
    // earlier watches: golden stars, chained into the newer watch
    const chain = (watches, to) => {
      const old = watches.map(w => ({ w, t: date(w.date) })).filter(o => o.t != null && to).sort((p, q) => p.t - q.t)
        .map(o => ({ ...to, t: o.t, x: o.w.score ?? to.x, gold: true, note: 'earlier watch' }));
      old.forEach((s, k) => { stars.push(s); log.push({ ...s }); lines.push([s, old[k + 1] || to, '#f5c542']); });
    };
    mine.forEach(m => chain(m.watches, m.s));
    if (mine.length) chain(avg.watches || [], { ...mine[0].s, key: d.title, name: d.title });
  });
  clear(host).append(h('h2', {}, 'Watch constellation'));
  if (!stars.length) { host.append(h('div', { class: 'empty' }, 'No watch dates stored yet.')); return; }

  const first = Math.min(...stars.map(s => s.t)), last = Math.max(...stars.map(s => s.t), first + DAY);
  const dimmest = Math.min(...stars.map(s => s.x));
  let t0 = first, t1 = last;                         // the period on screen; it always fills the full height
  const inPeriod = s => s.t >= t0 && s.t <= t1;
  const r0 = Math.floor(Math.min(...stars.map(s => s.x))), r1 = 10, cm = Math.max(0.5, ...stars.map(s => Math.abs(s.y)));
  const at = s => [(s.x - r0) / (r1 - r0) * 2 - 1, s.y / cm, ((s.t - t0) / (t1 - t0) * 2 - 1) * 2.6];
  const canvas = h('canvas', { class: 'wc-canvas' }), tip = h('div', { class: 'fr-tip' });
  let yaw = -0.6, pitch = 0.3, zoom = 1, panY = 0, hover = null, lit = null, drag = null, moved = false, pts = [];
  const open = s => { location.hash = '#/show/' + encodeURIComponent(s.show); };

  function draw() {
    const W = canvas.clientWidth, H = canvas.clientHeight, dpr = devicePixelRatio || 1; if (!W) return;
    canvas.width = W * dpr; canvas.height = H * dpr;
    const c = canvas.getContext('2d'); c.scale(dpr, dpr);
    const k = Math.min(W / 3.2, H / 6.6) * zoom;
    const proj = ([x, y, z]) => {
      const X = x * Math.cos(yaw) - y * Math.sin(yaw), D = x * Math.sin(yaw) + y * Math.cos(yaw), f = 5 / (5 + D * Math.cos(pitch));
      return [W / 2 + X * k * f, H * 0.44 + panY - (z * Math.cos(pitch) + D * Math.sin(pitch)) * k * f, f];
    };
    const seg = (a, b, col, w = 1) => { const p = proj(a), q = proj(b); c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); };
    const text = (pos, str, align = 'center') => { const p = proj(pos); c.fillStyle = '#8b95b5'; c.font = '10px sans-serif'; c.textAlign = align; c.fillText(str, p[0], p[1]); };
    for (let n = -1; n <= 1.01; n += 0.5) { seg([n, -1, -2.6], [n, 1, -2.6], '#232a42'); seg([-1, n, -2.6], [1, n, -2.6], '#232a42'); text([n, -1.14, -2.6], fmt(r0 + (n + 1) / 2 * (r1 - r0))); }
    text([0, -1.4, -2.6], 'official rating →'); text([1.3, 0, -2.6], 'curvature (arch ← → dip)');
    seg([-1, 1, -2.6], [-1, 1, 2.6], '#37406a');
    for (let n = 0; n <= 10; n++) { const z = -2.6 + n * 0.52; seg([-1, 1, z], [-0.95, 1, z], '#37406a'); text([-1.08, 1, z], (t1 - t0 < 120 * DAY ? say(t0 + n / 10 * (t1 - t0), false) : say(t0 + n / 10 * (t1 - t0)).slice(3)), 'right'); }
    lines.forEach(([a, b, col]) => {
      const [lo, hi] = a.t <= b.t ? [a, b] : [b, a];
      if (hi.t < t0 || lo.t > t1) return;
      if (col !== '#ffffff' && !inPeriod(a) && !inPeriod(b)) return;   // no stray threads just passing through
      const cut = t => { const k = hi.t === lo.t ? 0 : (t - lo.t) / (hi.t - lo.t); return { x: lo.x + (hi.x - lo.x) * k, y: lo.y + (hi.y - lo.y) * k, t }; };   // clip to the period
      seg(at(cut(Math.max(lo.t, t0))), at(cut(Math.min(hi.t, t1))), col + (col === '#ffffff' ? 'b0' : 'd0'), col === '#ffffff' ? 1.2 : 1.6);
    });
    pts = stars.filter(inPeriod).map(s => { const [px, py, f] = proj(at(s)); return { s, px, py, r: (1.5 + Math.sqrt(s.eps) * 0.8) * f }; }).sort((a, b) => a.r - b.r);
    if (!pts.length) { c.fillStyle = '#8b95b5'; c.font = '14px sans-serif'; c.textAlign = 'center'; c.fillText('Nothing watched in this period', W / 2, H / 2); }
    pts.forEach(p => {
      const on = p.s.key === lit || p.s === hover, col = p.s.gold ? '#f5c542' : '#dbe7ff';
      // glow only from 9 up (10/10 gets its own, stronger one); brightness dims with the rating
      const x = p.s.x, was = v => ((v - 2) / 8) ** 3;
      const g = x >= 10 ? was(8.6) : x >= 9 ? was(7.35) + Math.min(1, (x - 9) / 0.99) * (was(7.7) - was(7.35)) : 0;
      if (g) {
        const R = p.r * (1.5 + 4 * g), halo = c.createRadialGradient(p.px, p.py, 0, p.px, p.py, R);
        halo.addColorStop(0, col + Math.round(40 + 190 * g).toString(16).padStart(2, '0')); halo.addColorStop(1, col + '00');
        c.fillStyle = halo; c.beginPath(); c.arc(p.px, p.py, R, 0, 7); c.fill();
      }
      c.globalAlpha = on ? 1 : 0.18 + 0.82 * Math.max(0, (x - dimmest) / (10 - dimmest || 1)) ** 1.5;
      c.shadowColor = col; c.shadowBlur = (on ? 14 : 0) + 30 * g * dpr; c.fillStyle = col;
      c.beginPath(); c.arc(p.px, p.py, p.r * (on ? 1.5 : 1), 0, 7); c.fill(); c.shadowBlur = 0; c.globalAlpha = 1;
    });
  }
  canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; moved = false; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (drag) {
      const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
      if (e.shiftKey || e.buttons & 2) panY += dy; else { yaw += dx * 0.008; pitch = Math.max(-0.2, Math.min(1.4, pitch + dy * 0.008)); } drag = [e.clientX, e.clientY]; tip.style.display = 'none'; draw(); return;
    }
    const b = canvas.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top;
    hover = pts.filter(p => Math.hypot(p.px - mx, p.py - my) < p.r + 5).pop()?.s || null;
    if (hover) {
      clear(tip).append(h('b', {}, hover.name), h('div', {}, `${hover.note} ${say(hover.t)}`), h('div', {}, `rated ${fmt(hover.x)} · ${hover.eps} eps · curvature ${fmt(hover.y)}`));
      Object.assign(tip.style, { display: 'block', left: Math.min(mx + 12, b.width - 220) + 'px', top: my + 12 + 'px' });
    } else tip.style.display = 'none';
    draw();
  });
  canvas.addEventListener('pointerup', () => { drag = null; if (!moved && hover) open(hover); });
  canvas.addEventListener('pointerleave', () => { hover = null; tip.style.display = 'none'; draw(); });
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(0.5, Math.min(6, zoom * (e.deltaY < 0 ? 1.1 : 0.9))); draw(); }, { passive: false });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  new ResizeObserver(draw).observe(canvas);
  const full = h('button', { class: 'wc-full', onClick: () => document.fullscreenElement ? document.exitFullscreen() : full.closest('.wc').requestFullscreen() }, '⛶ Full screen');

  // calendar: oldest first, grouped by month, so "what came next" reads downwards
  const calendar = h('div', { class: 'wc-side' });
  log.sort((a, b) => a.t - b.t);
  function fillCalendar() {
    let month = '';
    clear(calendar).append(h('h3', {}, 'Watch calendar'), ...log.filter(e => e.t <= t1 && (e.end ?? e.t) >= t0).flatMap(e => {
      const m = new Date(e.t).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
      const head = m !== month ? h('div', { class: 'wc-month' }, month = m) : null;
      return [head, h('div', { class: 'wc-entry' + (e.gold ? ' gold' : ''), onClick: () => open(e), onMouseenter: () => { lit = e.key; draw(); }, onMouseleave: () => { lit = null; draw(); } },
        h('span', {}, say(e.t, false) + (e.end && e.end !== e.t ? ' – ' + say(e.end, false) : '')), h('b', {}, e.name), h('small', {}, e.gold ? 'earlier watch' : `${e.eps} eps`))].filter(Boolean);
    }));
  }
  fillCalendar();
  const months = [];
  for (let d = new Date(first); ; ) {
    const y = d.getUTCFullYear(), m = d.getUTCMonth(); if (Date.UTC(y, m, 1) > last) break;
    months.push({ from: Date.UTC(y, m, 1), to: Date.UTC(y, m + 1, 0), label: d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) });
    d = new Date(Date.UTC(y, m + 1, 1));
  }
  const choose = () => h('select', { style: { width: 'auto' }, onChange: e => apply(e.target) }, months.map((m, k) => h('option', { value: String(k) }, m.label)));
  const from = choose(), to = choose(); to.value = String(months.length - 1);
  function apply(changed) {
    if (+from.value > +to.value) (changed === from ? to : from).value = changed.value;
    const whole = +from.value === 0 && +to.value === months.length - 1;
    t0 = whole ? first : months[+from.value].from; t1 = whole ? last : months[+to.value].to;
    zoom = 1; panY = 0; hover = null; fillCalendar(); draw();
  }
  const period = h('div', { class: 'row mb', style: { gap: '8px' } }, 'From', from, 'to', to,
    h('button', { class: 'ghost small', onClick: () => { from.value = '0'; to.value = String(months.length - 1); apply(from); } }, 'All time'));
  const tiers = {}; verdicts.forEach(v => (tiers[v.label] ||= []).push(v));
  const tierlist = h('div', { class: 'wc-side' }, h('h3', {}, 'Rewatchability'),
    verdicts.length ? Object.entries(tiers).sort((a, b) => Math.max(...b[1].map(v => v.f ?? 0)) - Math.max(...a[1].map(v => v.f ?? 0))).map(([label, list]) =>
      h('div', { class: 'wc-tier' }, h('b', {}, label), list.map(v => h('div', { class: 'wc-chip', onClick: () => open(v) }, v.name + (v.f != null ? ` (${fmt(v.f)})` : '')))))
      : h('div', { class: 'small muted' }, 'No verdicts stored yet.'));
  host.append(period, h('p', { class: 'small muted' }, `Drag to rotate, scroll to zoom, Shift-drag to move up and down. Brighter = higher rating; only 9+ glows. Bigger star = more episodes · white = start to finish · green = same show within ${SAME_WATCH} days · gold = an earlier watch.` + (undated ? ` ${undated} installments have no dates.` : '')),
    h('div', { class: 'wc' }, calendar, h('div', { class: 'wc-stage' }, canvas, tip, full), tierlist));
}
