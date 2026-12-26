// Dashboard: "Anatomy of a Fall" and "What if you dropped them?"
import { h, fmt, scoreColor } from './ui.js';
import { chartBox } from './charts.js';
import { card } from './views/common.js';

const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
const open = s => { location.hash = '#/show/' + encodeURIComponent(s.name); };

export function droppedCards(shows) {
  const all = shows.map(s => ({ ...s, scores: s.watched || [] })).filter(s => s.scores.length);
  const dropped = all.filter(s => s.dropped), kept = all.filter(s => !s.dropped);
  if (!dropped.length) return [card('Anatomy of a Fall', '', h('div', { class: 'empty' }, 'No dropped shows with episode scores yet.'))];
  const border = Math.round(mean(dropped.map(s => s.scores.length)));
  return [fall(all, dropped, kept, border), whatIf(kept, border)];
}

function fall(all, dropped, kept, border) {
  const canvas = h('canvas', { style: { width: '100%', height: '340px', display: 'block', cursor: 'pointer' } });
  const upTo = (s, k) => mean(s.scores.slice(0, k));
  const order = [...dropped].sort((a, b) => a.scores.length - b.scores.length).map(s => s.name);   // spread the landing spots
  const paths = [...all].sort((a, b) => a.dropped - b.dropped).map((s, i) => {
    const n = s.scores.length;
    const eps = s.dropped ? [1, Math.min(3, n), n] : [1, Math.min(3, n), Math.ceil(n / 2), n];
    return { s, delay: (i % 12) * 0.08, pts: eps.map((k, j) => [s.dropped && j === 2 ? 1.12 + 0.75 * order.indexOf(s.name) / order.length : j, upTo(s, k)]) };
  });
  let start = null, dots = [];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function draw(t) {
    const w = canvas.clientWidth, H = 340, r = window.devicePixelRatio || 1;
    if (!w) return;
    canvas.width = w * r; canvas.height = H * r;
    const g = canvas.getContext('2d'), css = getComputedStyle(canvas);
    g.scale(r, r); g.font = '11px sans-serif'; g.textAlign = 'center';
    const X = v => 34 + v / 3 * (w - 58), Y = v => 24 + (10 - v) / 8 * (H - 92), floor = H - 26;
    const muted = css.getPropertyValue('--muted'), line = css.getPropertyValue('--border');
    g.strokeStyle = line; g.fillStyle = muted;
    ['Ep 1', 'Ep 3', 'Midpoint', 'Finale'].forEach((l, i) => { g.beginPath(); g.moveTo(X(i), 14); g.lineTo(X(i), floor); g.stroke(); g.fillText(l, X(i), H - 6); });
    [2, 4, 6, 8, 10].forEach(v => g.fillText(v, 12, Y(v) + 4));
    g.strokeStyle = '#f43f5e'; g.beginPath(); g.moveTo(34, floor); g.lineTo(w - 24, floor); g.stroke();
    dots = [];
    for (const p of paths) {
      const u = Math.max(0, (t - p.delay) * 1.1), last = p.pts.length - 1;
      const j = Math.min(last - 1, Math.floor(u)), f = Math.min(1, u - j);
      const a = p.pts[j], b = p.pts[j + 1];
      let x = X(a[0] + (b[0] - a[0]) * f), y = Y(a[1] + (b[1] - a[1]) * f), color = scoreColor(a[1] + (b[1] - a[1]) * f);
      const falling = p.s.dropped ? Math.max(0, u - last) : 0;
      if (falling) { color = '#f43f5e'; x += Math.min(1, falling) * 18; y = Math.min(floor, y + falling * falling * (H - 60)); }
      g.fillStyle = color; g.globalAlpha = p.s.dropped ? 1 : 0.75;
      g.beginPath(); g.arc(x, y, p.s.dropped ? 6 : 4.5, 0, 7); g.fill(); g.globalAlpha = 1;
      if (falling && y === floor) {
        const burst = Math.min(1, falling - 1);
        if (burst > 0 && burst < 1) { g.strokeStyle = color; g.globalAlpha = 1 - burst; g.beginPath(); g.arc(x, y, 6 + burst * 20, 0, 7); g.stroke(); g.globalAlpha = 1; }
        g.fillStyle = color; g.fillText('ep ' + p.s.scores.length, x, y - 10 - (dots.filter(d => d.y === floor && Math.abs(d.x - x) < 34).length * 12));
      }
      dots.push({ x, y, s: p.s });
    }
  }
  const frame = now => {
    if (!canvas.isConnected) return;
    start ??= now;
    const t = still ? 9 : (now - start) / 1000;
    draw(t);
    if (t < 6) requestAnimationFrame(frame);
  };
  const play = () => { const idle = start == null || performance.now() - start > 6000; start = null; if (idle) requestAnimationFrame(frame); };
  requestAnimationFrame(() => requestAnimationFrame(frame));
  new ResizeObserver(() => draw(9)).observe(canvas);
  const near = e => { const b = canvas.getBoundingClientRect(); return dots.find(d => Math.hypot(d.x - e.clientX + b.left, d.y - e.clientY + b.top) < 9); };
  canvas.addEventListener('mousemove', e => { const d = near(e); canvas.title = d ? `${d.s.title} · ${d.s.scores.length} eps · mean ${fmt(mean(d.s.scores))}` : ''; });
  canvas.addEventListener('click', e => { const d = near(e); if (d) open(d.s); });

  const rated = dropped.filter(s => s.rating != null);
  return card('Anatomy of a Fall', 'running episode average, and where shows fell', h('div', {},
    h('div', { class: 'row between small mb' },
      h('span', {}, 'Dropped average ', h('b', {}, rated.length ? fmt(mean(rated.map(s => s.rating))) : '–')),
      h('span', {}, 'Drop border ', h('b', {}, `ep ${border}`)),
      h('span', {}, h('b', {}, kept.length), ' kept / ', h('b', {}, dropped.length), ' dropped'),
      h('button', { class: 'small', onClick: play }, '↻ Replay')),
    canvas,
    h('div', { class: 'row small', style: { flexWrap: 'wrap', gap: '6px', marginTop: '8px' } },
      [...dropped].sort((a, b) => a.scores.length - b.scores.length).map(s => h('button', { class: 'small ghost', onClick: () => open(s) }, `Ep ${s.scores.length}: ${s.title}`)))));
}

function whatIf(kept, border) {
  const moved = kept.filter(s => s.scores.length > border).map(s => {
    const early = mean(s.scores.slice(0, border)), final = mean(s.scores);
    return { ...s, early, final, d: +(final - early).toFixed(2) };
  }).sort((a, b) => b.d - a.d);
  const list = [...moved.filter(s => s.d > 0).slice(0, 7), ...moved.filter(s => s.d < 0).slice(-7)];
  const chart = list.length ? chartBox(() => ({
    type: 'bar', data: { labels: list.map(s => s.title), datasets: [{ data: list.map(s => s.d), backgroundColor: list.map(s => s.d > 0 ? '#22c55e' : '#f43f5e') }] },
    options: { indexAxis: 'y', onClick: (_, hit) => { if (hit[0]) open(list[hit[0].index]); },
      scales: { y: { grid: { display: false }, ticks: { autoSkip: false, callback(v) { const l = this.getLabelForValue(v); return l.length > 28 ? l.slice(0, 27) + '…' : l; } } }, x: { title: { display: true, text: 'change in episode average' } } },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: i => { const s = list[i.dataIndex]; return `first ${border}: ${fmt(s.early)} → all ${s.scores.length}: ${fmt(s.final)} (${s.d > 0 ? '+' : ''}${fmt(s.d)})`; } } } } },
  })) : h('div', { class: 'empty' }, `No finished show differs after episode ${border}.`);
  if (list.length) chart.style.height = '400px';
  return card('What if you dropped them?', `average of the first ${border} episodes vs. the whole run`, chart);
}
