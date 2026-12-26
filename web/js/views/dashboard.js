import { h, clear, scoreColor, fmt } from '../ui.js';
import { get } from '../api.js';
import { watchConstellation } from '../constellation.js';
import { aspsCard } from '../asps.js';
import { droppedCards } from '../dropped.js';
import { markovCard } from '../markov.js';
import { chartBox, ratingHistChart, CAT_SHORT, pal } from '../charts.js';
import { statCard, card, showCard, loading, bingeLevel, BINGE_COLORS } from './common.js';

const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const deltaNum = (v) => (v >= 0 ? '+' : '') + v.toFixed(2);

export async function dashboard(root, openGallery) {
  root.append(loading());
  const d = await get('dashboard');
  clear(root);
  const T = d.totals;
  const open = (name) => { location.hash = '#/show/' + encodeURIComponent(name); };

  // ---- ranking
  const rated = d.shows.filter(s => s.rating != null);
  const ranked = [...rated].sort((a, b) => b.rating - a.rating);
  const rankChart = chartBox(() => ({
    type: 'bar',
    data: { labels: ranked.map(s => s.title), datasets: [{ data: ranked.map(s => s.rating), backgroundColor: ranked.map(s => scoreColor(s.rating, s.dropped ? 0.4 : 1)), borderRadius: 4 }] },
    options: { indexAxis: 'y', scales: { x: { min: 0, max: 10 }, y: { grid: { display: false }, ticks: { autoSkip: false, font: { size: 11 } } } },
      onClick: (_e, el) => el.length && open(ranked[el[0].index].name), onHover: (e, el) => { e.native.target.style.cursor = el.length ? 'pointer' : 'default'; },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: i => `Rating ${i.parsed.x}${ranked[i.dataIndex].dropped ? ' (dropped)' : ''}` } } } },
  }), 'tall');

  // ---- official vs average ("Rating habits") – one custom window per dot
  const inst = d.installments.filter(i => i.avg != null && i.official != null);
  const instName = (s) => s.installment ? `${s.title || s.show} ${s.installment}` : (s.title || s.show);   // e.g. "Vinland Saga Season 2"
  // Very close dots: BOTH avg and official differ by less than 0.09. Connected groups of any size.
  const adj = inst.map(() => []);
  for (let i = 0; i < inst.length; i++) for (let j = i + 1; j < inst.length; j++) {
    if (Math.abs(inst[i].avg - inst[j].avg) < 0.09 && Math.abs(inst[i].official - inst[j].official) < 0.09) { adj[i].push(j); adj[j].push(i); }
  }
  const clusters = [], clusterOf = new Array(inst.length).fill(-1), seen = new Array(inst.length).fill(false);
  for (let i = 0; i < inst.length; i++) {
    if (seen[i]) continue;
    const comp = [], stack = [i]; seen[i] = true;
    while (stack.length) { const u = stack.pop(); comp.push(u); for (const v of adj[u]) if (!seen[v]) { seen[v] = true; stack.push(v); } }
    comp.sort((a, b) => a - b);
    const cid = clusters.length; clusters.push(comp); comp.forEach(u => clusterOf[u] = cid);
  }
  let pinned = null, lastChart = null;
  const hoverTip = h('div', { class: 'bias-tip hover', style: { display: 'none' } });
  const detail = h('div', { class: 'bias-tip detail', style: { display: 'none' } });
  const bias = chartBox(() => ({
    type: 'scatter',
    data: { datasets: [
      { label: 'Installments', data: inst.map(i => ({ x: i.avg, y: i.official })), backgroundColor: inst.map(i => scoreColor(i.official)), clip: false, pointRadius: 5.5, pointHoverRadius: 8.5, pointHitRadius: 12 },
      { type: 'line', label: 'official = average', data: [{ x: 2, y: 2 }, { x: 10, y: 10 }], borderColor: '#888', borderDash: [5, 5], pointRadius: 0, borderWidth: 1 }] },
    options: { animation: { duration: 750 },
      interaction: { mode: 'nearest', intersect: true },
      scales: { x: { min: 1.5, max: 10.5, afterBuildTicks: a => { a.ticks = [2, 4, 6, 8, 10].map(value => ({ value })); }, title: { display: true, text: 'Average of episode scores' } }, y: { min: 1.5, max: 10.5, afterBuildTicks: a => { a.ticks = [2, 4, 6, 8, 10].map(value => ({ value })); }, title: { display: true, text: 'Official score you gave' } } },
      onClick: (_e, els, chart) => {
        const el = els.find(x => x.datasetIndex === 0);
        if (!el) { pinned = null; detail.style.display = 'none'; return; }
        lastChart = chart; pinned = el.index; renderDetail();
      },
      onHover: (e, els, chart) => {
        lastChart = chart;
        const el = els.find(x => x.datasetIndex === 0);
        if (!el || pinned != null) { hoverTip.style.display = 'none'; return; }
        const s = inst[el.index];
        hoverTip.replaceChildren(h('div', { class: 'bias-hover-name' }, instName(s)));
        hoverTip.style.display = 'block';
        const bw = bias.clientWidth, bh = bias.clientHeight;
        const left = Math.max(4, Math.min(e.x + 12, bw - hoverTip.offsetWidth - 4));
        const top = Math.max(4, Math.min(e.y - hoverTip.offsetHeight - 10, bh - hoverTip.offsetHeight - 4));
        hoverTip.style.left = left + 'px'; hoverTip.style.top = top + 'px';
      },
      plugins: { legend: { display: false }, tooltip: { enabled: false } } },
  }));
  bias.append(hoverTip, detail);
  bias.addEventListener('mouseleave', () => { hoverTip.style.display = 'none'; });

  function positionDetail() {
    if (pinned == null || !lastChart) return;
    const s = inst[pinned];
    const px = lastChart.scales.x.getPixelForValue(s.avg);
    const py = lastChart.scales.y.getPixelForValue(s.official);
    const bw = bias.clientWidth, bh = bias.clientHeight;
    const w = detail.offsetWidth, hh = detail.offsetHeight;
    let left = px + 14; if (left + w > bw - 4) left = px - w - 14;
    left = Math.max(4, Math.min(left, bw - w - 4));
    const top = Math.max(4, Math.min(py - hh / 2, bh - hh - 4));
    detail.style.left = left + 'px'; detail.style.top = top + 'px';
  }
  function cycle(dir) {
    if (pinned == null) return;
    const comp = clusters[clusterOf[pinned]];
    if (comp.length < 2) return;
    const pos = comp.indexOf(pinned);
    pinned = comp[(pos + dir + comp.length) % comp.length];
    renderDetail();
  }
  function renderDetail() {
    if (pinned == null) { detail.style.display = 'none'; return; }
    const s = inst[pinned];
    const comp = clusters[clusterOf[pinned]];
    const delta = s.official - s.avg;
    const arrows = comp.length > 1 ? h('div', { class: 'bias-arrows', title: 'Close dots — swap between them' },
      h('button', { class: 'bias-arrow', onClick: (e) => { e.stopPropagation(); cycle(-1); } }, '‹'),
      h('span', { class: 'bias-count' }, `${comp.indexOf(pinned) + 1}/${comp.length}`),
      h('button', { class: 'bias-arrow', onClick: (e) => { e.stopPropagation(); cycle(1); } }, '›')) : null;
    detail.replaceChildren(
      h('button', { class: 'bias-close', title: 'Close', onClick: (e) => { e.stopPropagation(); pinned = null; detail.style.display = 'none'; } }, '×'),
      arrows,
      h('div', { class: 'bias-title' }, s.title || s.show),
      h('div', { class: 'bias-row bias-official' }, 'Official Rating: ', h('strong', {}, s.official.toFixed(2))),
      h('div', { class: 'bias-row bias-avg' }, 'Episode Math Avg: ', h('strong', {}, s.avg.toFixed(2))),
      h('div', { class: 'bias-row ' + (delta >= 0 ? 'bias-pos' : 'bias-neg') }, 'Calibration Bias: ', h('strong', {}, deltaNum(delta))));
    detail.style.display = 'block';
    positionDetail();
  }

  // ---- episode distribution (bins round down, 0 -> 10)
  const dist = { step: 0.25, dropped: true };
  const distHost = h('div', {});
  const drawDist = () => {
    const vals = d.episode_scores.filter(([, dr]) => dist.dropped || !dr).map(([v]) => v);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    distHost.firstChild?.chart?.destroy(); clear(distHost).append(chartBox(() => {
      const cfg = ratingHistChart(vals, dist.step), c = cfg.data.labels;
      cfg.options.scales.x.ticks.padding = 9;
      cfg.plugins = [...(cfg.plugins || []), { id: 'meanArrow', afterDraw: ({ ctx, chartArea, scales }) => {
        const a = scales.x.getPixelForValue(0), x = a + (mean - c[0]) / (c[1] - c[0]) * (scales.x.getPixelForValue(1) - a), y = chartArea.bottom + 1;
        ctx.save(); ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text') || '#fff';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 8); ctx.lineTo(x + 5, y + 8); ctx.fill(); ctx.restore(); } }];
      return cfg;
    }, 'short'));
  };
  const stepSel = h('select', { style: { width: 'auto' }, onChange: () => { dist.step = +stepSel.value; drawDist(); } }, [['0.25', 'bars of 0.25'], ['0.5', 'bars of 0.5'], ['1', 'bars of 1']].map(([v, l]) => h('option', { value: v }, l)));
  const dropChk = h('input', { type: 'checkbox', checked: true, onChange: () => { dist.dropped = dropChk.checked; drawDist(); } });

  // ---- volatility

  // ---- category spread
  const means = {}; d.categories.forEach(c => { (means[c.category] ||= []).push(c.score); });
  const catMean = Object.fromEntries(Object.entries(means).map(([k, v]) => [k, +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2)]));
  // ---- pace
  // multi-season shows get one dot per season (no series average)
  const seasonsOf = Object.fromEntries(await Promise.all(d.shows.filter(s => s.n_installments > 1)
    .map(async s => [s.name, (await get('show', { name: s.name })).installments])));
  const pace = d.shows.flatMap(s => {
    const ins = seasonsOf[s.name];
    if (ins) return ins.filter(i => i.history?.episodes_per_day != null && i.score != null)
      .map(i => ({ name: s.name, title: `${s.title} · ${i.installment}`, x: i.history.episodes_per_day, y: i.score }));
    return s.episodes_per_day != null && s.rating != null ? [{ name: s.name, title: s.title, x: s.episodes_per_day, y: s.rating }] : [];
  });
  const FLOOR = 0.4;                             // slower paces sit on the left edge so they don't squash the rest
  const vols = d.shows.filter(s => s.vol).map(s => [+s.vol.sd.toFixed(2), s.title]).sort((a, b) => b[0] - a[0]);
  const metronome = h('iframe', { src: '/static/metronome.html#' + encodeURIComponent(JSON.stringify(vols)), title: 'Volatility metronome', style: { width: '100%', height: '340px', border: '0', borderRadius: '12px' } });
  const paceChart = chartBox(() => ({
    type: 'scatter', data: { datasets: [{ data: pace.map(s => ({ x: s.y, y: Math.max(FLOOR, s.x) })), backgroundColor: pace.map(s => scoreColor(s.y)), pointRadius: 5, pointHoverRadius: 8 }] },
    options: { scales: { x: { min: Math.max(0, Math.floor(Math.min(10, ...pace.map(s => s.y)))), max: 10, title: { display: true, text: 'Final rating' } }, y: { type: 'logarithmic', min: FLOOR, title: { display: true, text: 'Bingeability index (eps/day, log)' } } },
      onClick: (_e, el) => el.length && open(pace[el[0].index].name),
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: i => `${pace[i.dataIndex].title}: ${fmt(pace[i.dataIndex].x)} eps/day → ${i.parsed.x}` } } } },
  }));

  paceChart.style.height = '340px';
  bias.style.height = '340px';

  // ---- music lollipops
  const withMusic = d.shows.filter(s => s.music_total >= 3 && s.music_score != null).sort((a, b) => b.music_score - a.music_score);
  const maxTotal = Math.max(...withMusic.map(s => s.music_total || 1), 1);
  let allMusic = false; const lolliHost = h('div', {});
  const drawLolli = () => {
    clear(lolliHost);
    const list = allMusic ? withMusic : withMusic.slice(0, 10);
    list.forEach(s => {
      const pct = Math.max(0, Math.min(100, s.music_pct)), r = 5 + ((s.music_total || 1) / maxTotal) * 6;
      const col = `hsl(${330 - pct * 1.4} 80% 62%)`;
      const fill = h('i', { class: 'fill', style: { background: `linear-gradient(90deg, hsl(330 80% 62%), ${col})` } }), knob = h('i', { class: 'knob', style: { width: r * 2 + 'px', height: r * 2 + 'px', background: col } });
      lolliHost.append(h('div', { class: 'lolli', title: `${s.title}: ${s.music_worthy ?? '?'} of ${s.music_total ?? '?'} tracks worthy`, onClick: () => open(s.name) },
        h('span', { class: 'nm' }, s.title), h('div', { class: 'rail' }, fill, knob), h('small', {}, `${s.music_worthy ?? '?'}/${s.music_total ?? '?'} · ${fmt(pct, 0)}% · S ${fmt(s.music_score)}`)));
      requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = pct + '%'; knob.style.left = pct + '%'; }));
    });
    if (withMusic.length > 10) lolliHost.append(h('button', { class: 'small ghost mt', onClick: () => { allMusic = !allMusic; drawLolli(); } }, allMusic ? 'Show fewer' : `Show all ${withMusic.length}`));
  };

  // ---- new index graphs: 9+ %, bingeability, rewatchability
  const nines = d.shows.filter(s => s.nine_pct != null).sort((a, b) => b.nine_pct - a.nine_pct);
  // One bar per show, two colours stacked: green = 9+ (not a 10), golden = 10/10. Shininess is a
  // spectrum, not a switch: it ramps up continuously with the percentage and is at its fullest from
  // 44% of 9+ episodes (22% of 10/10s) — lower percentages keep a fainter shine and dimmer hue.
  const shine = (p, full) => Math.max(0, Math.min(1, p / full));
  const goldCol = (p) => `hsl(45 ${Math.round(38 + shine(p, 22) * 58)}% ${Math.round(42 + shine(p, 22) * 16)}%)`;
  const greenCol = (p) => `hsl(145 ${Math.round(30 + shine(p, 44) * 42)}% ${Math.round(35 + shine(p, 44) * 11)}%)`;
  const makeNines = (nines) => {
  const nineShine = nines.map(s => ({ green: shine(s.nine_pct ?? 0, 44), gold: shine(s.ten_pct ?? 0, 22) }));
  const nineGlow = { id: 'nineGlow', afterDatasetsDraw(chart, _a, o) {
    if (!o || !o.shine) return;
    const ctx = chart.ctx;
    chart.data.datasets.forEach((ds, di) => {
      const meta = chart.getDatasetMeta(di);
      if (meta.hidden) return;
      meta.data.forEach((el, i) => {
        const k = di === 0 ? o.shine[i].green : o.shine[i].gold;   // 0 = no shine yet, 1 = full shine
        if (k <= 0.02) return;
        const p = el.getProps(['x', 'y', 'base', 'width', 'height'], true);  // horizontal bar: x/base = the two ends, y = centre, height = thickness
        const left = Math.min(p.x, p.base), w = Math.abs(p.base - p.x), h = p.height || 8, top = p.y - h / 2;
        if (w < 1) return;
        ctx.save();
        ctx.shadowColor = (di === 0 ? 'rgba(74,222,128,' : 'rgba(251,191,36,') + (0.85 * k).toFixed(2) + ')';
        ctx.shadowBlur = 1.5 + 9 * k;
        ctx.fillStyle = (di === 0 ? 'rgba(74,222,128,' : 'rgba(251,191,36,') + (0.28 * k).toFixed(2) + ')';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(left - 1, top - 1.5, w + 2, h + 3, 4); else ctx.rect(left - 1, top - 1.5, w + 2, h + 3);
        ctx.fill(); ctx.fill();
        ctx.restore();
      });
    });
  } };
  // these three charts share a narrow 3-column grid: tick labels are truncated so long titles never
  //  spill past the left edge (the tooltip still shows the full title from data.labels)
  const tickTrunc = (list) => ({ autoSkip: false, font: { size: 10.5 }, callback: (_v, i) => { if (list[i].tick) return list[i].tick; const t = list[i].title; return t.length > 26 ? t.slice(0, 25) + '…' : t; } });
  const nineBox = chartBox(() => ({
    type: 'bar',
    plugins: [nineGlow],
    data: { labels: nines.map(s => s.title), datasets: [
      { label: '9+ (not a 10)', stack: 'nine', data: nines.map(s => Math.max(0, (s.nine_pct ?? 0) - (s.ten_pct ?? 0))), backgroundColor: nines.map(s => greenCol(s.nine_pct ?? 0)), borderRadius: 3, barPercentage: 0.9, categoryPercentage: 0.84 },
      { label: '10/10 episodes', stack: 'nine', data: nines.map(s => s.ten_pct ?? 0), backgroundColor: nines.map(s => goldCol(s.ten_pct ?? 0)), borderRadius: 3, barPercentage: 0.9, categoryPercentage: 0.84 }] },
    options: { indexAxis: 'y', animation: { duration: 800 }, layout: { padding: { right: 14 } },
      scales: { x: { min: 0, max: 100, stacked: true, ticks: { callback: v => v + '%' } }, y: { grid: { display: false }, ticks: tickTrunc(nines) } },
      onClick: (_e, el) => el.length && open(nines[el[0].index].name), onHover: (e, el) => { e.native.target.style.cursor = el.length ? 'pointer' : 'default'; },
      plugins: { nineGlow: { shine: nineShine }, legend: { position: 'bottom' },
        tooltip: { callbacks: { label: i => `${i.dataset.label}: ${fmt(i.parsed.x, 1)}%`, footer: its => its.length ? `9+ in total: ${fmt(nines[its[0].dataIndex].nine_pct, 1)}% of episodes` : '' } } } },
  }));
  nineBox.style.height = Math.max(260, nines.length * 17 + 60) + 'px';
  return nineBox;
  };
  const byInstallment = d.installments.filter(i => i.nine_pct != null).map(i => ({ name: i.show, title: `${i.title} · ${i.installment}`, nine_pct: i.nine_pct, ten_pct: i.ten_pct,
    tick: `${i.title.length > 18 ? i.title.slice(0, 17) + '…' : i.title} · ${i.installment.replace('Season ', 'S')}` })).sort((a, b) => b.nine_pct - a.nine_pct);
  const nineHost = h('div', {});
  const drawNines = (mode) => clear(nineHost).append(
    h('div', { class: 'row', style: { gap: '6px', marginBottom: '8px' } }, [['show', 'By show'], ['inst', 'By installment']].map(([k, l]) =>
      h('button', { class: 'chip' + (k === mode ? ' on' : ''), onClick: () => drawNines(k) }, l))),
    makeNines(mode === 'show' ? nines : byInstallment));
  drawNines('show');


  const REW_COLORS = { none: '#64748b', low: '#f87171', moderate: '#fbbf24', high: '#4ade80', 'extremely high': '#22d3ee', infinite: '#c084fc' };

  const shows = statCard(T.shows, `shows (${T.dropped} dropped)`);
  let presses = 0;
  // Keep the ordinary stat card appearance, including on repeated taps.
  Object.assign(shows.style, { userSelect: 'none', touchAction: 'manipulation', webkitTapHighlightColor: 'transparent' });
  shows.addEventListener('click', () => {
    if (++presses === 5) openGallery();
  });

  root.append(h('div', { class: 'page fade' },
    h('h1', {}, 'Dashboard'), h('p', { class: 'sub' }, 'Everything in your Anime.txt, drawn. Click a bar or a dot to open the show.'),
    h('div', { class: 'grid g4 mb' },
      shows, statCard(T.episodes, `episodes · ${T.installments} installments`),
      statCard(fmt(T.mean_rating), 'mean rating'), statCard(T.days, `days of watching · ${T.tracks} tracks rated`)),
    h('div', { class: 'grid g-side' },
      card('Ranking', 'all shows by final rating', rankChart),
      h('div', { class: 'col' },
        card('Rating habits', 'official vs. episode average', bias),
        card('Episode scores', 'exact distribution, 0 → 10', h('div', { class: 'row small mb' }, stepSel, h('label', { class: 'chk' }, dropChk, 'include dropped shows')), distHost))),
    h('div', { class: 'grid g2 mt' }, card('Volatility', 'click a dot to set the ± boundary', metronome), card('Pace vs. rating', 'do you rate binges higher?', paceChart)),
    h('div', { class: 'grid g2 mt' }, card('Percentage of 9+ and 10/10 Episodes across all shows.', '', nineHost), markovCard(d.shows)),
    h('div', { class: 'grid g2 mt' }, droppedCards(d.shows)),
    h('div', { class: 'grid g2 mt' },
      card('Music worth hearing', 'sorted by S = worthy share × tracks^0.35 · dot size = number of tracks', lolliHost),
      card('Most-credited composers', '2+ mentions', d.composers.length
        ? h('table', { class: 't' }, d.composers.map(c => h('tr', {}, h('td', {}, c.name), h('td', { class: 'muted' }, `${c.count}×`))))
        : h('div', { class: 'empty' }, 'No composer is credited twice yet.')))));
  root.lastElementChild.append(watchConstellation(d.shows), aspsCard());
  drawDist(); drawLolli();
}

export async function library(root) {
  root.append(loading());
  const shows = await get('shows');
  clear(root);
  const q = h('input', { placeholder: 'Filter shows…  (press / to focus)', id: 'libq' });
  const sort = h('select', {}, ['Added (newest)', 'Rating ↓', 'Rating ↑', 'Title A–Z', 'Episodes ↓'].map(o => h('option', {}, o)));
  const hideDropped = h('input', { type: 'checkbox' });
  const grid = h('div', { class: 'show-grid' });
  const full = h('div', { class: 'col mt' });
  const draw = () => {
    const t = q.value.toLowerCase();
    let list = shows.map((s, i) => ({ ...s, i })).filter(s => s.name.toLowerCase().includes(t) && !(hideDropped.checked && s.dropped));
    const k = sort.selectedIndex;
    list.sort((a, b) => k === 0 ? b.i - a.i : k === 1 ? (b.rating ?? 0) - (a.rating ?? 0) : k === 2 ? (a.rating ?? 99) - (b.rating ?? 99) : k === 3 ? a.title.localeCompare(b.title) : (b.episodes || 0) - (a.episodes || 0));
    clear(grid).append(...list.map(showCard));
    if (!list.length) grid.append(h('div', { class: 'empty' }, 'No show matches.'));
    clear(full);
    if (t.length >= 3) get('search', { q: t }).then(res => {
      if (!res.length || q.value.toLowerCase() !== t) return;
      full.append(h('h2', {}, 'Mentions in reviews, arcs, music, history'), h('div', { class: 'card flat' }, res.map(r =>
        h('div', { class: 'close-row clickable', style: { gridTemplateColumns: '220px 120px 1fr' }, onClick: () => location.hash = '#/show/' + encodeURIComponent(r.show) },
          h('span', { class: 'nm' }, r.show), h('small', {}, `${r.installment} · ${r.column}`), h('span', { class: 'small muted' }, r.snippet)))));
    }).catch(() => {});
  };
  [q, sort, hideDropped].forEach(e => e.addEventListener('input', draw));
  root.append(h('div', { class: 'page fade' }, h('h1', {}, 'Library'), h('p', { class: 'sub' }, `${shows.length} shows. The filter also searches the review texts once you type 3+ characters.`),
    h('div', { class: 'row mb' }, h('div', { class: 'grow' }, q), sort, h('label', { class: 'chk' }, hideDropped, 'hide dropped')), grid, full));
  draw();
}
