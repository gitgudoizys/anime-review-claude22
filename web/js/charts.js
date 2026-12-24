import { h, cssVar, scoreColor } from './ui.js';
import { gradeColor } from './grades.js';

const live = new Set();
export function destroyCharts() { live.forEach(c => { try { c.destroy(); } catch (_) {} }); live.clear(); }

export function theme() {
  const C = window.Chart;
  C.defaults.color = cssVar('--muted');
  C.defaults.borderColor = cssVar('--border');
  C.defaults.font.family = cssVar('--sans');
  C.defaults.font.size = 12;
  C.defaults.maintainAspectRatio = false;
  C.defaults.animation.duration = 700;
  C.defaults.animation.easing = 'easeOutQuart';
  C.defaults.plugins.legend.labels.boxWidth = 10;
  C.defaults.plugins.legend.labels.usePointStyle = true;
  C.defaults.plugins.tooltip.backgroundColor = cssVar('--surface3');
  C.defaults.plugins.tooltip.titleColor = cssVar('--text');
  C.defaults.plugins.tooltip.bodyColor = cssVar('--text');
  C.defaults.plugins.tooltip.borderColor = cssVar('--border');
  C.defaults.plugins.tooltip.borderWidth = 1;
  C.defaults.plugins.tooltip.padding = 10;
}

/** Returns a div containing a canvas; the chart is created once the div is in the page. */
export function chartBox(config, cls = '') {
  const canvas = h('canvas');
  const box = h('div', { class: 'chart-box ' + cls }, canvas);
  const make = (tries = 0) => {
    if (!box.isConnected) { if (tries < 20) requestAnimationFrame(() => make(tries + 1)); return; }
    box.chart = new window.Chart(canvas, typeof config === 'function' ? config() : config);
    live.add(box.chart);
  };
  requestAnimationFrame(() => make());
  return box;
}

// ------------------------------------------------------------------ plugins
const bandPlugin = {
  id: 'band',
  beforeDatasetsDraw(chart, _a, o) {
    if (!o || !o.bands) return;
    const { ctx, chartArea: a, scales: { y } } = chart;
    ctx.save();
    for (const b of o.bands) {
      const x0 = chart.scales.x.getPixelForValue(b.from - 0.5), x1 = chart.scales.x.getPixelForValue(b.to + 0.5);
      const y0 = y.getPixelForValue(b.mean + b.dev), y1 = y.getPixelForValue(b.mean - b.dev);
      ctx.fillStyle = cssVar('--accent') + '22';
      ctx.fillRect(Math.max(x0, a.left), y0, Math.min(x1, a.right) - Math.max(x0, a.left), y1 - y0);
    }
    ctx.restore();
  },
};
const seasonStartsPlugin = {
  id: 'seasonStarts',
  beforeDatasetsDraw(chart, _a, o) {
    if (!o || !o.items) return;
    const { ctx, chartArea: a } = chart;
    ctx.save();
    o.items.forEach(it => {
      const x = chart.scales.x.getPixelForValue(it.at);   // centre of the installment's first episode dot
      if (x < a.left || x > a.right) return;
      ctx.strokeStyle = cssVar('--accent2'); ctx.lineWidth = 1.6; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(x, a.top); ctx.lineTo(x, a.bottom); ctx.stroke();
      ctx.setLineDash([]); ctx.fillStyle = cssVar('--accent2'); ctx.font = '600 10.5px ' + cssVar('--sans'); ctx.textAlign = 'left';
      const w = ctx.measureText(it.name).width;
      ctx.fillText(it.name, Math.min(x + 5, a.right - w - 2), a.top + 12);
    });
    ctx.restore();
  },
};
const dividerPlugin = {
  id: 'dividers',
  beforeDatasetsDraw(chart, _a, o) {
    if (!o || !o.items) return;
    const { ctx, chartArea: a } = chart;
    ctx.save();
    o.items.forEach((it, i) => {
      const x = chart.scales.x.getPixelForValue(it.from);   // centre of the segment's first episode dot — the line passes clean through it, under the dot
      if (i > 0) { ctx.strokeStyle = cssVar('--border'); ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x, a.top); ctx.lineTo(x, a.bottom); ctx.stroke(); }
      ctx.setLineDash([]); ctx.fillStyle = cssVar('--muted'); ctx.font = '600 11px ' + cssVar('--sans'); ctx.textAlign = 'left';
      ctx.fillText(it.name, Math.max(x, a.left) + 6, a.bottom - 6);
    });
    ctx.restore();
  },
};
const lineAt = {
  id: 'lineAt',
  afterDatasetsDraw(chart, _a, o) {
    if (!o || o.value == null) return;
    const { ctx, chartArea: a, scales } = chart;
    const sc = o.horizontal ? scales.x : scales.y;
    const p = sc.getPixelForValue(o.value);
    ctx.save(); ctx.strokeStyle = o.color || cssVar('--warn'); ctx.setLineDash([5, 4]); ctx.beginPath();
    if (o.horizontal) { ctx.moveTo(p, a.top); ctx.lineTo(p, a.bottom); } else { ctx.moveTo(a.left, p); ctx.lineTo(a.right, p); }
    ctx.stroke(); ctx.fillStyle = o.color || cssVar('--warn'); ctx.font = '11px ' + cssVar('--sans');
    if (o.label) ctx.fillText(o.label, o.horizontal ? p + 4 : a.right - 4 - ctx.measureText(o.label).width, o.horizontal ? a.top + 11 : p - 4);
    ctx.restore();
  },
};
export function registerPlugins() { window.Chart.register(bandPlugin, dividerPlugin, seasonStartsPlugin, lineAt); }

// ------------------------------------------------------------------ builders
const wrapText = (t, n = 70) => (t || '').replace(/\s+/g, ' ').trim().match(new RegExp(`.{1,${n}}(\\s|$)`, 'g'))?.slice(0, 4).map(s => s.trim()) || [];

/** items: [{name, scores, official, avg, deviation, scenes:[ep], reviews:{ep:text}, nine:[ep]}]
 *  seasonStarts (optional): [{ at: index of an installment's first episode among all plotted points,
 *  name: installment }] — a dashed line is drawn through the centre of that dot. */
export function episodeChart(items, { onPoint, hideScenes = false, continuousX = false, seasonStarts = null } = {}) {
  const pts = [];
  items.forEach((it, k) => it.scores.forEach((s, i) => pts.push({ s, ep: i + 1, inst: it, k, idx: pts.length })));
  const offsets = []; let o = 0; items.forEach(it => { offsets.push(o); o += it.scores.length; });
  const bands = items.map((it, k) => ({ from: offsets[k], to: offsets[k] + it.scores.length - 1, mean: it.avg, dev: it.deviation || 0 })).filter(b => b.mean != null);
  const ys = pts.map(p => p.s);
  const lo = Math.max(0, Math.floor(Math.min(...ys, ...items.map(i => i.official ?? 10)) - 1)), hi = 10;
  const epOf = (p) => continuousX ? p.idx + 1 : p.ep;
  const sceneOn = (p) => !hideScenes && p.inst.scenes?.includes(p.ep);
  const nineOn = (p) => p.inst.nine?.includes(p.ep);
  return {
    type: 'line',
    data: {
      labels: pts.map(p => epOf(p)),
      datasets: [
        {
          label: 'Episode score', data: pts.map(p => p.s), borderColor: cssVar('--accent'), borderWidth: 2, tension: 0.25,
          clip: false,
          pointBackgroundColor: pts.map(p => (sceneOn(p) && gradeColor(p.inst.sceneGrades?.[p.ep])) || scoreColor(p.s)),
          pointBorderColor: pts.map(p => sceneOn(p) ? (gradeColor(p.inst.sceneGrades?.[p.ep]) ? cssVar('--bg') : cssVar('--text')) : (nineOn(p) ? cssVar('--warn') : cssVar('--surface'))),
          pointBorderWidth: pts.map(p => sceneOn(p) ? (gradeColor(p.inst.sceneGrades?.[p.ep]) ? 1 : 1.3) : (nineOn(p) ? 2.5 : 1.5)),
          pointRadius: pts.map(p => sceneOn(p) ? 9.5 : (nineOn(p) ? 6.5 : 4.5)),
          pointStyle: pts.map(p => sceneOn(p) ? 'star' : 'circle'), pointHoverRadius: 9,
        },
        {
          label: 'Official score', data: pts.map(p => p.inst.official ?? null), borderColor: cssVar('--accent2'), borderDash: [6, 5], borderWidth: 1.6, pointRadius: 0,
          segment: { borderColor: c => c.p0.parsed.y !== c.p1.parsed.y ? 'transparent' : cssVar('--accent2') },
        },
        {
          label: 'Average', data: pts.map(p => p.inst.avg ?? null), borderColor: cssVar('--faint'), borderDash: [2, 4], borderWidth: 1.4, pointRadius: 0,
          segment: { borderColor: c => c.p0.parsed.y !== c.p1.parsed.y ? 'transparent' : cssVar('--faint') },
        },
      ],
    },
    options: {
      animation: { duration: 850, easing: 'easeOutQuart' },
      interaction: { mode: 'index', intersect: false },
      onClick: (_e, els) => { if (els.length && onPoint) { const p = pts[els[0].index]; onPoint(p.k, p.ep); } },
      onHover: (e, els) => { e.native.target.style.cursor = els.length && onPoint ? 'pointer' : 'default'; },
      layout: { padding: { top: 14, right: 16, left: 4, bottom: 2 } },
      scales: { y: { min: lo, max: 10.6, ticks: { stepSize: 1, callback: v => v > 10 ? '' : v } }, x: { offset: true, grid: { display: false }, title: { display: true, text: 'Episode' } } },
      plugins: {
        band: { bands }, dividers: items.length > 1 ? { items: items.map((it, k) => ({ name: it.name || '', from: offsets[k] })) } : {},
        seasonStarts: seasonStarts && seasonStarts.length ? { items: seasonStarts } : {},
        legend: { position: 'bottom', labels: { usePointStyle: false, boxWidth: 14, boxHeight: 3 } },
        tooltip: {
          filter: i => i.datasetIndex === 0,
          callbacks: {
            title: (i) => { const p = pts[i[0].dataIndex]; return `${p.inst.name ? p.inst.name + ' · ' : ''}Episode ${epOf(p)}`; },
            label: (i) => `Score ${i.parsed.y}`,
            afterLabel: (i) => {
              const p = pts[i.dataIndex]; const out = [];
              if (nineOn(p)) out.push('★ 9+ episode');
              if (sceneOn(p)) out.push('✦ favourite scene' + (p.inst.sceneGrades?.[p.ep] ? ` (${p.inst.sceneGrades[p.ep]})` : ''));
              const rv = p.inst.reviews?.[p.ep]; if (rv) out.push('', ...wrapText(rv));
              return out;
            },
          },
        },
      },
    },
  };
}

/** Every selected installment overlaid on one chart (x = episode number inside the installment). */
export function overlayEpisodeChart(items, { hideScenes = false, onPoint } = {}) {
  const maxEp = Math.max(...items.map(it => it.scores.length), 1);
  const labels = Array.from({ length: maxEp }, (_, i) => i + 1);
  const ys = items.flatMap(it => it.scores);
  const lo = Math.max(0, Math.floor(Math.min(...ys, ...items.map(i => i.official ?? 10)) - 1));
  const datasets = items.map((it, k) => {
    const col = pal(k), real = it.scores.length;
    const data = Array.from({ length: maxEp }, (_, i) => i < real ? it.scores[i] : null);
    const sceneOn = (i) => !hideScenes && it.scenes?.includes(i + 1);
    return {
      label: it.name, data, borderColor: col, backgroundColor: col, borderWidth: 2, tension: 0.25, spanGaps: false,
      pointBackgroundColor: data.map((s, i) => s == null ? 'transparent' : ((sceneOn(i) && gradeColor(it.sceneGrades?.[i + 1])) || scoreColor(s))),
      pointBorderColor: data.map((s, i) => s == null ? 'transparent' : (sceneOn(i) ? cssVar('--bg') : scoreColor(s))),
      pointBorderWidth: data.map((s, i) => s == null ? 0 : (sceneOn(i) ? 1 : 1.2)),
      pointRadius: data.map((s, i) => s == null ? 0 : (sceneOn(i) ? 9.5 : 3.8)),
      pointStyle: data.map((s, i) => s != null && sceneOn(i) ? 'star' : 'circle'), pointHoverRadius: 8,
    };
  });
  return {
    type: 'line', data: { labels, datasets },
    options: {
      animation: { duration: 900, easing: 'easeOutQuart' },
      interaction: { mode: 'index', intersect: false },
      onClick: (_e, els) => { if (els.length && onPoint) { const el = els[0], ep = el.index + 1; if (items[el.datasetIndex].scores[ep - 1] != null) onPoint(el.datasetIndex, ep); } },
      onHover: (e, els) => { e.native.target.style.cursor = els.length && onPoint ? 'pointer' : 'default'; },
      layout: { padding: { top: 14, right: 16, left: 4, bottom: 2 } },
      scales: { y: { min: lo, max: 10.6, ticks: { stepSize: 1, callback: v => v > 10 ? '' : v } }, x: { offset: true, grid: { display: false }, title: { display: true, text: 'Episode' } } },
      plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { title: i => `Episode ${i[0].label}`, label: i => i.parsed.y == null ? null : `${i.dataset.label}: ${i.parsed.y}` } } },
    },
  };
}

export const CAT_SHORT = { 'Story / Plot': 'Story', 'Non-plot': 'Non-plot', 'Dialogue': 'Dialogue', 'World-building': 'World', 'Characters': 'Characters', 'Humor': 'Humor', 'Fan-service Toleration': 'Fan-service', 'Visuals': 'Visuals', 'Sound': 'Sound', 'Enjoyment': 'Enjoyment', 'Main': 'Main' };
export const CATEGORIES = Object.keys(CAT_SHORT);
const PALETTE = ['#7c9cff', '#ff8fb1', '#4ade80', '#fbbf24', '#67e8f9', '#c084fc', '#fb923c', '#a3e635'];
export const pal = (i) => PALETTE[i % PALETTE.length];

export function radarChart(categories, sets, { onToggle } = {}) {
  return {
    type: 'radar',
    data: { labels: categories.map(c => CAT_SHORT[c] || c), datasets: sets.map((s, i) => ({
      label: s.label, data: categories.map(c => s.values[c] ?? null), borderColor: s.color || pal(i), backgroundColor: (s.color || pal(i)) + '2a',
      pointBackgroundColor: s.color || pal(i), borderWidth: s.dashed ? 1.6 : 2, borderDash: s.dashed ? [5, 4] : undefined,
      pointRadius: s.dashed ? 2 : 3, spanGaps: true, hidden: !!s.hidden })) },
    options: { scales: { r: { min: 0, max: 10, ticks: { stepSize: 2, backdropColor: 'transparent' }, grid: { color: cssVar('--border') }, angleLines: { color: cssVar('--border') }, pointLabels: { color: cssVar('--text'), font: { size: 11.5 } } } },
      plugins: { legend: { position: 'bottom', display: sets.length > 1,
        // the legend under the radar shows/hides a season; greyed items stay clickable
        onClick: onToggle ? (e, li, legend) => {
          const chart = legend.chart, meta = chart.getDatasetMeta(li.datasetIndex);
          meta.hidden = meta.hidden === null ? !chart.data.datasets[li.datasetIndex].hidden : !meta.hidden;
          chart.update(); onToggle();
        } : undefined } } },
  };
}

/** Each score lands in the bar that is mathematically nearest (ties round up, so 2.75 -> 3.0 with both
 *  the 1.0 and the 0.5 bars). The one exception: nothing ever rounds UP to a 9.0 or a 10.0 — those scores
 *  fall into the next bar below instead (8.99 -> 8.75 / 8.5 / 8.0 depending on the bar, 9.99 -> 9.75 …). */
export function centredHistogram(values, step = 0.25, lo = 0, hi = 10) {
  const n = Math.round((hi - lo) / step) + 1;
  const centers = Array.from({ length: n }, (_, i) => +(lo + i * step).toFixed(4));
  const counts = new Array(n).fill(0); let outOfRange = 0;
  values.forEach(v => {
    let i = Math.round((v - lo) / step);                          // nearest bar, halves round up
    const c = lo + i * step;                                      // its value
    if ((Math.abs(c - 9) < 1e-9 || Math.abs(c - 10) < 1e-9) && v < c - 1e-9)
      i = Math.floor((v - lo) / step + 1e-9);                     // never round up to a 9 or a 10
    if (i < 0 || i >= n) outOfRange++; else counts[i]++;
  });
  return { centers, counts, outOfRange };
}
export function ratingHistChart(values, step, onBar) {
  const { centers, counts } = centredHistogram(values, step);
  const total = values.length || 1;
  return { type: 'bar', data: { labels: centers, datasets: [{ label: 'Episodes', data: counts, backgroundColor: centers.map(c => scoreColor(c)), borderRadius: 3, categoryPercentage: 0.96, barPercentage: 0.92 }] },
    options: { scales: { x: { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 0, callback: (_v, i) => Number.isInteger(centers[i]) ? centers[i] : '' }, title: { display: true, text: 'Episode score (nearest bar; nothing rounds up to 9 or 10)' } },
      y: { beginAtZero: true, ticks: { precision: 0 } } },
      plugins: { legend: { display: false }, tooltip: { callbacks: { title: i => `Score ${i[0].label}`, label: i => `${i.parsed.y} episode${i.parsed.y === 1 ? '' : 's'} (${(i.parsed.y / total * 100).toFixed(1)}%)` } } } } };
}

export const volColor = (t) => `hsl(${(190 * (1 - Math.max(0, Math.min(1, t)))).toFixed(0)} 80% 55%)`;
/** One bar per show from its lowest to its highest episode; ◆ = mean; colour = volatility (σ of the episode scores). */
export function volatilityChart(shows, { sort = 'mean', onOpen } = {}) {
  const key = { mean: s => s.vol.mean, vol: s => s.vol.sd, range: s => s.vol.max - s.vol.min, min: s => s.vol.min }[sort];
  const list = shows.filter(s => s.vol).sort((a, b) => key(b) - key(a));
  const sds = list.map(s => s.vol.sd), lo = Math.min(...sds), hi = Math.max(...sds);
  const t = (sd) => (sd - lo) / ((hi - lo) || 1);
  const diamonds = { id: 'diamonds', afterDatasetsDraw(chart) {
    const { ctx, scales: { x } } = chart; const meta = chart.getDatasetMeta(0); ctx.save();
    meta.data.forEach((bar, i) => { const cx = x.getPixelForValue(list[i].vol.mean), cy = bar.y, r = 7;
      ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath();
      ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = '#161922'; ctx.stroke(); });
    ctx.restore(); } };
  return { type: 'bar', plugins: [diamonds], _list: list,
    data: { labels: list.map(s => s.title + (s.dropped ? ' (dropped)' : '')), datasets: [{ data: list.map(s => [s.vol.min, s.vol.max]), backgroundColor: list.map(s => volColor(t(s.vol.sd))), borderRadius: 6, borderSkipped: false, barPercentage: 0.62, categoryPercentage: 0.9, minBarLength: 5 }] },
    options: { indexAxis: 'y', layout: { padding: { right: 14 } }, scales: { x: { min: 0, max: 10, ticks: { stepSize: 1 }, title: { display: true, text: 'Episode score — bar = lowest to highest episode' } }, y: { grid: { display: false }, ticks: { autoSkip: false, font: { size: 11 } } } },
      onClick: (_e, el) => el.length && onOpen && onOpen(list[el[0].index].name), onHover: (e, el) => { e.native.target.style.cursor = el.length ? 'pointer' : 'default'; },
      plugins: { legend: { display: false }, tooltip: { callbacks: { title: i => list[i[0].dataIndex].title,
        label: i => { const v = list[i.dataIndex].vol; return [`lowest ${v.min} → highest ${v.max}  (range ${(v.max - v.min).toFixed(2)})`, `mean ${v.mean.toFixed(2)} ◆`, `volatility σ ${v.sd.toFixed(2)}`, `${v.n} episodes`]; } } } } } };
}

/** name -> stable colour inside one show (so the same MVP has the same colour in every arc's pie) */
export function nameColors() { const m = new Map(); return (n) => { if (!m.has(n)) m.set(n, pal(m.size)); return m.get(n); }; }
export function mvpPie(mvps, colorOf) {
  return { type: 'doughnut', data: { labels: mvps.map(m => m.name), datasets: [{ data: mvps.map(m => m.count), backgroundColor: mvps.map(m => colorOf(m.name)), borderWidth: 2, borderColor: cssVar('--surface') }] },
    options: { cutout: '55%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: i => `${i.label}: ${i.parsed} episode${i.parsed === 1 ? '' : 's'}` } } } } };
}

export function musicChart(tracks) {
  const kindColor = { Opening: pal(1), Ending: pal(4), OST: pal(0) };
  return {
    type: 'bar',
    data: { labels: tracks.map(t => t.kind === 'OST' ? `${t.n ?? ''}` : `${t.kind === 'Opening' ? 'OP' : 'ED'}${t.n ?? ''}`),
      datasets: [{ label: 'Track rating', data: tracks.map(t => t.rating), backgroundColor: tracks.map(t => kindColor[t.kind] || pal(0)), borderRadius: 3, maxBarThickness: 46 }] },
    options: { scales: { y: { min: 5, max: 10 }, x: { grid: { display: false } } }, plugins: { legend: { display: false }, lineAt: { value: 7, label: 'worthy ≥ 7.0' },
      tooltip: { callbacks: { title: (i) => { const t = tracks[i[0].dataIndex]; return `${t.kind} ${t.n ?? ''}: ${t.title}`; }, label: (i) => `Rating ${i.parsed.y}` } } } },
  };
}
