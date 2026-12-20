import { h, clear, scoreColor, fmt } from '../ui.js';
import { get } from '../api.js';
import { chartBox, ratingHistChart, volatilityChart, CAT_SHORT, pal } from '../charts.js';
import { statCard, card, showCard, loading, bingeLevel, BINGE_COLORS } from './common.js';

const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const deltaNum = (v) => (v >= 0 ? '+' : '') + v.toFixed(2);

export async function dashboard(root) {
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
      { label: 'Installments', data: inst.map(i => ({ x: i.avg, y: i.official })), backgroundColor: inst.map(i => scoreColor(i.official)), pointRadius: 5.5, pointHoverRadius: 8.5, pointHitRadius: 12 },
      { type: 'line', label: 'official = average', data: [{ x: 2, y: 2 }, { x: 10, y: 10 }], borderColor: '#888', borderDash: [5, 5], pointRadius: 0, borderWidth: 1 }] },
    options: { animation: { duration: 750 },
      interaction: { mode: 'nearest', intersect: true },
      scales: { x: { min: 2, max: 10, title: { display: true, text: 'Average of episode scores' } }, y: { min: 2, max: 10, title: { display: true, text: 'Official score you gave' } } },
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
  const distHost = h('div', {}), distInfo = h('div', { class: 'small muted', style: { lineHeight: 1.6 } });
  const drawDist = () => {
    const vals = d.episode_scores.filter(([, dr]) => dist.dropped || !dr).map(([v]) => v);
    const odd = vals.filter(v => Math.abs(v * 4 - Math.round(v * 4)) > 1e-9);
    distInfo.textContent = `${vals.length} episodes · mean ${fmt(vals.reduce((a, b) => a + b, 0) / vals.length)} · median ${fmt(median(vals))} · ` +
      `${vals.filter(v => v === 10).length} perfect 10s · ${vals.filter(v => v >= 9).length} at 9+ · lowest ${Math.min(...vals)}` +
      (odd.length ? ` · ${odd.length} scores are not multiples of 0.25 (e.g. ${[...new Set(odd)].slice(0, 3).join(', ')}) and go to their nearest bar` : '');
    distHost.firstChild?.chart?.destroy(); clear(distHost).append(chartBox(() => ratingHistChart(vals, dist.step), 'short'));
  };
  const stepSel = h('select', { style: { width: 'auto' }, onChange: () => { dist.step = +stepSel.value; drawDist(); } }, [['0.25', 'bars of 0.25'], ['0.5', 'bars of 0.5'], ['1', 'bars of 1']].map(([v, l]) => h('option', { value: v }, l)));
  const dropChk = h('input', { type: 'checkbox', checked: true, onChange: () => { dist.dropped = dropChk.checked; drawDist(); } });

  // ---- volatility
  const vol = { sort: 'mean' };
  const volHost = h('div', {});
  const drawVol = () => {
    const cfg = volatilityChart(d.shows, { sort: vol.sort, onOpen: open });
    volHost.firstChild?.chart?.destroy(); clear(volHost).append(chartBox(() => cfg, 'vol'));
    volHost.firstChild.style.height = Math.max(320, cfg._list.length * 24 + 80) + 'px';
  };
  const sortSel = h('select', { style: { width: 'auto' }, onChange: () => { vol.sort = sortSel.value; drawVol(); } },
    [['mean', 'sort by mean ↓'], ['vol', 'sort by volatility ↓'], ['range', 'sort by range ↓'], ['min', 'sort by lowest episode ↓']].map(([v, l]) => h('option', { value: v }, l)));
  const sds = d.shows.filter(s => s.vol).map(s => s.vol.sd);

  // ---- category spread
  const means = {}; d.categories.forEach(c => { (means[c.category] ||= []).push(c.score); });
  const catMean = Object.fromEntries(Object.entries(means).map(([k, v]) => [k, +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2)]));
  const catSpread = chartBox(() => ({
    type: 'bar',
    data: { labels: d.categories_list.map(c => CAT_SHORT[c]), datasets: [
      { label: 'Lowest', data: d.categories_list.map(c => Math.min(...(means[c] || [0]))), backgroundColor: pal(1) + 'cc', borderRadius: 3 },
      { label: 'Mean', data: d.categories_list.map(c => catMean[c]), backgroundColor: pal(0) + 'cc', borderRadius: 3 },
      { label: 'Highest', data: d.categories_list.map(c => Math.max(...(means[c] || [0]))), backgroundColor: pal(2) + 'cc', borderRadius: 3 }] },
    options: { scales: { y: { min: 0, max: 10 }, x: { grid: { display: false } } }, plugins: { legend: { position: 'bottom' } } },
  }));

  // ---- pace
  const pace = d.shows.filter(s => s.episodes_per_day != null && s.rating != null);
  const paceChart = chartBox(() => ({
    type: 'scatter', data: { datasets: [{ data: pace.map(s => ({ x: s.episodes_per_day, y: s.rating })), backgroundColor: pace.map(s => scoreColor(s.rating)), pointRadius: 5, pointHoverRadius: 8 }] },
    options: { scales: { x: { type: 'logarithmic', title: { display: true, text: 'Episodes per day (log)' } }, y: { min: 0, max: 10, title: { display: true, text: 'Final rating' } } },
      onClick: (_e, el) => el.length && open(pace[el[0].index].name),
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: i => `${pace[i.dataIndex].title}: ${pace[i.dataIndex].episodes_per_day} eps/day → ${i.parsed.y}` } } } },
  }));

  // ---- music lollipops
  const withMusic = d.shows.filter(s => s.music_pct != null).sort((a, b) => b.music_pct - a.music_pct);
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
        h('span', { class: 'nm' }, s.title), h('div', { class: 'rail' }, fill, knob), h('small', {}, `${s.music_worthy ?? '?'}/${s.music_total ?? '?'} · ${fmt(pct, 0)}%`)));
      requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = pct + '%'; knob.style.left = pct + '%'; }));
    });
    if (withMusic.length > 10) lolliHost.append(h('button', { class: 'small ghost mt', onClick: () => { allMusic = !allMusic; drawLolli(); } }, allMusic ? 'Show fewer' : `Show all ${withMusic.length}`));
  };

  // ---- new index graphs: 9+ %, bingeability, rewatchability
  const nines = d.shows.filter(s => s.nine_pct != null).sort((a, b) => b.nine_pct - a.nine_pct);
  const bingeShows = d.shows.filter(s => s.episodes_per_day != null).sort((a, b) => b.episodes_per_day - a.episodes_per_day);
  const rewShows = d.shows.filter(s => s.rewatch_factor != null).sort((a, b) => b.rewatch_factor - a.rewatch_factor);
  const rowH = Math.max(280, Math.min(640, Math.max(nines.length, bingeShows.length, rewShows.length) * 19 + 80));
  // One bar per show, two colours stacked: green = 9+ (not a 10), golden = 10/10. Shininess is a
  // spectrum, not a switch: it ramps up continuously with the percentage and is at its fullest from
  // 44% of 9+ episodes (22% of 10/10s) — lower percentages keep a fainter shine and dimmer hue.
  const shine = (p, full) => Math.max(0, Math.min(1, p / full));
  const goldCol = (p) => `hsl(45 ${Math.round(38 + shine(p, 22) * 58)}% ${Math.round(42 + shine(p, 22) * 16)}%)`;
  const greenCol = (p) => `hsl(145 ${Math.round(30 + shine(p, 44) * 42)}% ${Math.round(35 + shine(p, 44) * 11)}%)`;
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
  const tickTrunc = (list) => ({ autoSkip: false, font: { size: 10.5 }, callback: (_v, i) => { const t = list[i].title; return t.length > 26 ? t.slice(0, 25) + '…' : t; } });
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
  nineBox.style.height = rowH + 'px';

  const bingeBox = chartBox(() => ({
    type: 'bar',
    data: { labels: bingeShows.map(s => s.title), datasets: [{ label: 'Episodes per day', data: bingeShows.map(s => s.episodes_per_day),
      backgroundColor: bingeShows.map(s => BINGE_COLORS[bingeLevel(s.episodes_per_day)?.i ?? 0]), borderRadius: 3, barPercentage: 0.78, categoryPercentage: 0.86 }] },
    options: { indexAxis: 'y', animation: { duration: 800 }, layout: { padding: { right: 14 } },
      scales: { x: { min: 0, title: { display: true, text: 'episodes per day' } }, y: { grid: { display: false }, ticks: tickTrunc(bingeShows) } },
      onClick: (_e, el) => el.length && open(bingeShows[el[0].index].name), onHover: (e, el) => { e.native.target.style.cursor = el.length ? 'pointer' : 'default'; },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: i => { const s = bingeShows[i.dataIndex], b = bingeLevel(s.episodes_per_day); return `${b?.name ?? ''} · ${fmt(s.episodes_per_day)} eps/day`; } } } } },
  }));
  bingeBox.style.height = rowH + 'px';

  const REW_COLORS = { none: '#64748b', low: '#f87171', moderate: '#fbbf24', high: '#4ade80', 'extremely high': '#22d3ee', infinite: '#c084fc' };
  const rewColor = (label) => REW_COLORS[(label || '').toLowerCase()] || '#7c9cff';
  const rewHost = h('div', {});
  if (!rewShows.length) rewHost.append(h('div', { class: 'empty' }, 'No rewatchability data yet (add earlier watches in the Watching step).'));
  else {
    const rewBox = chartBox(() => ({
      type: 'bar',
      data: { labels: rewShows.map(s => s.title), datasets: [{ label: 'Rewatchability', data: rewShows.map(s => s.rewatch_factor),
        backgroundColor: rewShows.map(s => rewColor(s.rewatch_label)), borderRadius: 3, barPercentage: 0.78, categoryPercentage: 0.86 }] },
      options: { indexAxis: 'y', animation: { duration: 800 }, layout: { padding: { right: 14 } },
        scales: { x: { title: { display: true, text: 'rewatchability factor' } }, y: { grid: { display: false }, ticks: tickTrunc(rewShows) } },
        onClick: (_e, el) => el.length && open(rewShows[el[0].index].name), onHover: (e, el) => { e.native.target.style.cursor = el.length ? 'pointer' : 'default'; },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: i => { const s = rewShows[i.dataIndex]; return `${s.rewatch_label || 'Rewatchability'} · factor ${fmt(s.rewatch_factor)}`; } } } } },
    }));
    rewBox.style.height = rowH + 'px';
    rewHost.append(rewBox);
  }

  root.append(h('div', { class: 'page fade' },
    h('h1', {}, 'Dashboard'), h('p', { class: 'sub' }, 'Everything in your Anime.txt, drawn. Click a bar or a dot to open the show.'),
    h('div', { class: 'grid g4 mb' },
      statCard(T.shows, `shows (${T.dropped} dropped)`), statCard(T.episodes, `episodes · ${T.installments} installments`),
      statCard(fmt(T.mean_rating), 'mean rating'), statCard(T.days, `days of watching · ${T.tracks} tracks rated`)),
    h('div', { class: 'grid g-side' },
      card('Ranking', 'all shows by final rating', rankChart),
      h('div', { class: 'col' },
        card('Rating habits', 'official vs. episode average', bias, h('p', { class: 'small muted' }, 'Hover a dot for its installment name. Click a dot for its details; use ‹ › to swap between dots that are almost on top of each other.')),
        card('Episode scores', 'exact distribution, 0 → 10', h('div', { class: 'row small mb' }, stepSel, h('label', { class: 'chk' }, dropChk, 'include dropped shows')), distHost, distInfo))),
    h('div', { class: 'mt' }, card('Volatility', 'lowest → highest episode · ◆ mean · colour = volatility', h('div', { class: 'row between mb' },
      h('div', { class: 'row small muted' }, h('span', {}, `steady σ ${fmt(Math.min(...sds))}`), h('div', { class: 'volbar' }), h('span', {}, `volatile σ ${fmt(Math.max(...sds))}`)), sortSel), volHost)),
    h('div', { class: 'grid g2 mt' }, card('Category spread', 'lowest · mean · highest', catSpread), card('Pace vs. rating', 'do you rate binges higher?', paceChart)),
    h('div', { class: 'grid g3 mt' },
      card('9+ episodes', 'one bar per show: green = 9+ (not a 10), gold = 10/10 · shine is a spectrum — fullest from 44% 9+ / 22% 10s', nineBox),
      card('Bingeability Index', 'episodes per day, coloured by level', bingeBox),
      card('Rewatchability Index', 'rewatchability factor', rewHost)),
    h('div', { class: 'grid g2 mt' },
      card('Music worth hearing', 'share of a soundtrack you rated 7+ · dot size = number of tracks', lolliHost),
      card('Most-credited composers', '2+ mentions', d.composers.length
        ? h('table', { class: 't' }, d.composers.map(c => h('tr', {}, h('td', {}, c.name), h('td', { class: 'muted' }, `${c.count}×`))))
        : h('div', { class: 'empty' }, 'No composer is credited twice yet.')))));
  drawDist(); drawVol(); drawLolli();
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
