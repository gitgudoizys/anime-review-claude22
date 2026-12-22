import { h, clear, scoreColor, scorePill, fmt } from '../ui.js';
import { get, post } from '../api.js';
import { chartBox, episodeChart, overlayEpisodeChart, radarChart, musicChart, destroyCharts, pal, CATEGORIES, mvpPie, nameColors } from '../charts.js';
import { card, collapsible, bingeMeter, loading } from './common.js';
import { gradeRank, gradeColor, gradeStyle, tagToInstallment } from '../grades.js';
import { episodeView } from '../epgraphs/index.js';

export async function showView(root, name) {
  root.append(loading());
  let a, all;
  try { [a, all] = await Promise.all([get('show', { name }), get('shows')]); }
  catch (e) { clear(root).append(h('div', { class: 'page empty' }, 'Could not load this show: ' + e.message, h('p', {}, h('a', { href: '#/library' }, '← Library')))); return; }
  clear(root);
  const avg = a.average || {};
  const insts = a.installments;
  let sel = 'all', focusEp = null, sceneOrder = 'episode';
  let hideScenes = false, overlayMode = false;
  const catOverlays = [];
  let cum = 0; insts.forEach(i => { i.globalStart = cum; cum += i.episodes || 0; });

  // best graded favourite scene per episode, per installment (for the star colours)
  const gradeMap = {};
  (avg.scenes || []).forEach(sc => { const nm = tagToInstallment(sc.tag); if (!nm || !sc.grade || gradeRank(sc.grade) < 0) return;
    const m = (gradeMap[nm] ||= {}); if (!m[sc.ep] || gradeRank(sc.grade) > gradeRank(m[sc.ep])) m[sc.ep] = sc.grade.toUpperCase(); });

  const body = h('div', {});
  const tabs = h('div', { class: 'tabs' });
  const drawTabs = () => {
    clear(tabs).append(...[['all', 'All installments'], ...insts.map((i, k) => [k, i.installment])].map(([v, label]) =>
      h('button', { class: 'tab' + (sel === v ? ' on' : ''), onClick: () => { sel = v; focusEp = null; if (v !== 'all') overlayMode = false; drawTabs(); draw(); } }, label)));
  };

  const hist = avg.history || {};
  const others = all.filter(x => x.name !== a.name && x.episodes_per_day != null);
  const faster = hist.episodes_per_day != null && others.length ? Math.round(others.filter(x => x.episodes_per_day < hist.episodes_per_day).length / others.length * 100) : null;
  root.append(h('div', { class: 'page fade' },
    h('div', { class: 'row between' }, h('a', { href: '#/library', class: 'muted' }, '← Library')),
    h('div', { class: 'row', style: { gap: '16px', margin: '6px 0 4px' } }, h('h1', { style: { margin: 0 } }, a.title), scorePill(a.rating), a.dropped ? h('span', { class: 'pill dropped' }, 'dropped') : null),
    h('div', { class: 'row between', style: { alignItems: 'flex-start', marginBottom: '18px' } },
      h('p', { class: 'sub', style: { margin: 0 } }, [`${insts.length} installment${insts.length === 1 ? '' : 's'}`, `${avg.episodes ?? '?'} episodes`,
        avg.nine_plus ? `${avg.nine_plus.pct}% 9+` : null, avg.tens ? `${avg.tens.pct}% perfect 10s` : null, hist.days != null ? `${hist.days} days` : null].filter(Boolean).join(' · ')),
      hist.episodes_per_day != null ? h('div', { style: { width: '340px', maxWidth: '100%' } }, bingeMeter(hist.episodes_per_day, faster != null ? `faster than ${faster}% of your other shows` : '')) : null),
    tabs, body));
  drawTabs();

  function episodeCells(cur) {
    return h('div', { class: 'epcells-wrap' }, cur.map(i => h('div', { class: 'epcells-inst' },
      h('div', { class: 'small muted' }, i.installment),
      h('div', { class: 'epcells' }, i.scores.map((s, k) => h('span', { class: 'epcell', title: `${i.installment} · Episode ${k + 1}: ${s}`, style: { background: scoreColor(s) } }, (+s.toFixed(2)).toString()))))));
  }

  function draw() {
    destroyCharts(); clear(body);
    const idx = sel === 'all' ? insts.map((_, k) => k) : [sel];
    const cur = idx.map(k => insts[k]);
    const sections = [];

    // ---- episodes (chart) and reviews (reader) are two separate fold-away cards
    const items = cur.map(i => ({ name: i.installment, scores: i.scores, official: i.score, avg: i.avg, deviation: i.deviation, globalStart: i.globalStart,
      scenes: i.scenes.map(s => s.ep), sceneGrades: gradeMap[i.installment] || {}, reviews: i.review_episodes, nine: i.nine_plus }));
    const reader = h('div', {});
    const reviewCard = collapsible('Reviews', 'what you wrote, episode by episode', reader, { key: 'reviews' });
    const drawReader = () => {
      clear(reader);
      cur.forEach(i => {
        const eps = Object.keys(i.review_episodes).map(Number).sort((x, y) => x - y);
        if (!eps.length && !i.review_general) return;
        reader.append(h('h3', { style: { marginTop: '14px' } }, `${i.installment} — review`));
        if (i.review_general) reader.append(h('div', { class: 'ep-text mb' }, i.review_general));
        eps.forEach(e => reader.append(h('div', { class: 'ep-review' + (focusEp && focusEp.inst === i.installment && focusEp.ep === e ? ' sel' : ''), id: `ep-${i.installment}-${e}` },
          h('div', {}, h('div', { class: 'ep-num' }, 'Ep ' + e), i.scores[e - 1] != null ? scorePill(i.scores[e - 1]) : null,
            i.nine_plus.includes(e) ? h('div', { class: 'small', style: { color: 'var(--warn)' } }, '★ 9+') : null),
          h('div', { class: 'ep-text' }, i.review_episodes[e]))));
      });
      if (!reader.children.length) reader.append(h('div', { class: 'muted' }, 'No per-episode review text stored for this selection.'));
    };
    drawReader();
    const openEpisode = (k, ep) => {
      focusEp = { inst: cur[k].installment, ep }; reviewCard.setOpen(true); drawReader();
      setTimeout(() => document.getElementById(`ep-${cur[k].installment}-${ep}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60);
    };
    const useOverlay = overlayMode && cur.length > 1;
    const chartNode = useOverlay
      ? h('div', { class: 'chart-overlay-wrap' },
        chartBox(() => overlayEpisodeChart(items, { hideScenes, onPoint: openEpisode }), 'tall'),
        h('div', { class: 'overlay-side' }, cur.map((i, k) => h('div', { class: 'overlay-item' },
          h('span', { class: 'dot', style: { background: pal(k) } }),
          h('div', {}, h('b', {}, i.installment), h('div', { class: 'small muted' }, `Avg ${fmt(i.avg)} · Official ${fmt(i.score)}`))))))
      : episodeView(items, { hideScenes, onPoint: openEpisode });
    const hideChk = h('input', { type: 'checkbox', checked: hideScenes, onChange: () => { hideScenes = hideChk.checked; draw(); } });
    const overChk = h('input', { type: 'checkbox', checked: useOverlay, disabled: sel !== 'all' || insts.length < 2, onChange: () => { overlayMode = overChk.checked; draw(); } });
    const controls = h('div', { class: 'row between mb', style: { gap: '12px' } },
      h('div', { class: 'row', style: { gap: '16px' } },
        h('label', { class: 'chk small' }, hideChk, 'hide favourite scenes'),
        h('label', { class: 'chk small' + (sel !== 'all' || insts.length < 2 ? ' muted' : '') }, overChk, 'overlay installments')),
      h('span', { class: 'small muted' }, useOverlay ? 'Episode numbers restart inside each installment. Means and official scores are on the right.' : '✦ = favourite scene (coloured by grade) · ringed = 9+ · band = ±σ · click a point to read that episode'));
    const epChart = collapsible('Episode scores', useOverlay ? 'installments overlaid' : '✦ = favourite scene · ringed = 9+ · click a point to read that episode',
      h('div', { class: 'col' }, controls, chartNode, episodeCells(cur)), { key: 'episodes' });
    sections.push(epChart);

    // ---- stats strip
    sections.push(h('div', { class: 'grid g4' }, cur.slice(0, 4).map(i => h('div', { class: 'card flat' },
      h('div', { class: 'row between' }, h('b', {}, i.installment), scorePill(i.score)),
      h('div', { class: 'small muted', style: { marginTop: '6px' } }, `${i.episodes} eps · avg ${fmt(i.avg)} · σ ${fmt(i.deviation)}`),
      h('div', { class: 'small muted' }, `9+: ${i.nine_plus.length} · 10: ${i.tens.length}${i.avg != null && i.score != null ? ` · you rated ${i.score > i.avg ? '+' : ''}${fmt(i.score - i.avg)} vs avg` : ''}`)))));
    sections.push(reviewCard);

    // ---- categories
    const cats = avg.categories || {};
    if (Object.keys(cats).length) sections.push(categoriesCard(a, cats, { sel, insts, all, catOverlays }));

    // ---- arcs
    const arcRows = cur.flatMap(i => i.arcs.arcs.map(x => ({ ...x, inst: i.installment })));
    if (arcRows.length || (avg.arcs && avg.arcs.ranking.length)) sections.push(arcsCard(cur, arcRows, avg.arcs || null, insts));

    // ---- music
    const musicBits = cur.filter(i => i.tracks.length || i.music_raw).map(i => {
      const sorted = i.tracks;
      return h('div', {}, h('div', { class: 'row between' }, h('b', {}, i.installment), h('span', { class: 'muted small' }, sorted.length ? `${sorted.length} worthy tracks · mean ${fmt(sorted.reduce((s, t) => s + t.rating, 0) / sorted.length)}` : i.music_raw)),
        sorted.length ? [chartBox(() => musicChart(sorted), 'short'), h('details', { class: 'raw' }, h('summary', {}, 'Track list'),
          h('div', { class: 'scroll-x' }, h('table', { class: 't' }, sorted.map(t => h('tr', {}, h('td', { class: 'muted' }, `${t.kind} ${t.n ?? ''}`), h('td', {}, t.title), h('td', {}, scorePill(t.rating)))))))] : null);
    });
    const ms = avg.music || {};
    if (musicBits.length) sections.push(collapsible('Music', ms.worthy != null && sel === 'all' ? `${ms.worthy}/${ms.total} worthy (${fmt(ms.pct, 0)}%) · composers: ${ms.composers || '–'}` : '', h('div', { class: 'col' }, musicBits), { key: 'music' }));

    // ---- favourite scenes, coloured by grade
    const wanted = sel === 'all' ? null : insts[sel].installment;
    const rawGraded = (avg.scenes || []).filter(sc => (sc.grade || '').toUpperCase() !== 'X' && (!wanted || tagToInstallment(sc.tag) === wanted));
    const graded = [...rawGraded].sort((x, y) => sceneOrder === 'grade' ? gradeRank(y.grade) - gradeRank(x.grade) || x.ep - y.ep
      : sceneOrder === 'worst' ? gradeRank(x.grade) - gradeRank(y.grade) || x.ep - y.ep : 0);
    const plain = cur.map(i => i.scenes.length ? h('div', {}, h('b', {}, i.installment), h('div', { class: 'row', style: { gap: '6px', marginTop: '6px' } }, i.scenes.map(s => h('span', { class: 'badge' }, `e${s.ep} · ${s.time}`)))) : null).filter(Boolean);
    if (graded.length || plain.length) {
      const order = h('select', { style: { width: 'auto' }, onChange: () => { sceneOrder = order.value; draw(); } },
        [['episode', 'in episode order'], ['grade', 'best grade first'], ['worst', 'worst grade first']].map(([v, l]) => h('option', { value: v, selected: v === sceneOrder }, l)));
      sections.push(collapsible('Favourite scenes', 'rated scenes (colour = grade) and ungraded {X} scenes per installment', h('div', { class: 'col' },
        graded.length ? h('div', { class: 'row between' }, h('span', { class: 'small muted' }, 'Rated scenes — Average cell'), order) : null,
        graded.length ? h('div', { class: 'row', style: { gap: '8px' } }, graded.map(sc => h('span', { class: 'gradechip', title: tagToInstallment(sc.tag) || '', style: gradeStyle(sc.grade) }, `${sc.tag || ''}e${sc.ep} · ${sc.time}`, h('b', {}, sc.grade)))) : null,
        plain.length ? h('div', { class: 'col' }, h('h3', {}, 'Ungraded {X} scenes per installment'), plain) : null), { key: 'scenes' }));
    }

    // ---- history + bingeability
    sections.push(collapsible('Watching history', sel === 'all' && hist.days != null ? `${hist.days} days in total · ${hist.rewatches ?? 0} rewatches` : '',
      h('div', { class: 'grid g3' }, cur.map(i => { const x = i.history; return h('div', { class: 'card flat' }, h('b', {}, i.installment),
        h('div', { class: 'small muted', style: { margin: '6px 0 10px', lineHeight: 1.7 } }, x.start ? `${x.start} → ${x.end}` : 'dates unknown', x.days != null ? ` · ${x.days} days` : '',
          x.rewatch_label ? h('div', {}, `Rewatch: ${x.rewatch_label}${x.rewatch_factor != null ? ' (' + x.rewatch_factor + ')' : ''}`) : null,
          x.watches.length ? h('div', {}, 'Previous: ' + x.watches.map(w => `${w.score} (${w.date})`).join(', ')) : null),
        bingeMeter(x.episodes_per_day)); }),
        sel === 'all' && (hist.rewatch_label || hist.watches?.length) ? h('div', { class: 'card flat' }, h('b', {}, 'Whole show'), h('div', { class: 'small muted', style: { marginTop: '6px', lineHeight: 1.7 } },
          hist.rewatch_label ? `Rewatch: ${hist.rewatch_label}${hist.rewatch_factor != null ? ' (' + hist.rewatch_factor + ')' : ''}` : null, hist.watches.length ? h('div', {}, 'Previous: ' + hist.watches.map(w => `${w.score} (${w.date})`).join(', ')) : null)) : null), { key: 'history' }));

    // ---- raw
    sections.push(collapsible('Stored text', 'exactly what is in Anime.txt (the old "unwinder")', a.raw.filter(r => sel === 'all' || r.installment === insts[sel].installment || r.installment === 'Average').map(r =>
      h('details', { class: 'raw' }, h('summary', {}, r.installment), h('div', { class: 'col', style: { marginTop: '10px' } },
        Object.entries(r.cells).filter(([k]) => k !== 'Installment' && r.cells[k]).map(([k, v]) => h('div', {}, h('h3', {}, k), h('pre', { class: 'block' }, v)))))), { key: 'raw', open: false }));

    body.append(h('div', { class: 'col' }, sections));   // no fade here on purpose: tab switches must not blank the page
  }
  draw();
}

/** Categories card: a radar whose legend (right under the chart) shows/hides a season. Picking an
 *  installment tab greys the other seasons out in that legend, but they stay one click away — the
 *  buttons are never blocked. Everything updates in place, so the page never blanks. */
function categoriesCard(a, cats, { sel, insts, all, catOverlays }) {
  const seasons = Object.keys(cats);
  const wanted = sel === 'all' ? null : insts[sel]?.installment;
  const tags = a.tags;

  // ---- radar sets: every season is always a dataset (hidden ones greyed out in the legend) + overlays
  const seasonSets = () => seasons.map((s, i) => ({
    label: s, values: Object.fromEntries(Object.entries(cats[s]).map(([c, v]) => [c, v.score])),
    color: pal(i), hidden: !!(wanted && s !== wanted),
  }));
  const allSets = () => [...seasonSets(), ...catOverlays.map(o => ({ label: `${o.show} · ${o.season} (overlay)`, values: o.values, color: o.color, dashed: true }))];

  // ---- the radar is updated in place (no rebuild, no black flash)
  const box = seasons.length ? chartBox(() => radarChart(CATEGORIES, allSets(), { onToggle: renderRows }), 'tall') : null;
  const refreshRadar = () => {
    if (!box || !box.chart) return;              // chart not created yet: it will read the fresh sets on creation
    const cfg = radarChart(CATEGORIES, allSets(), { onToggle: renderRows });
    const shown = new Map(box.chart.data.datasets.map((d, i) => [d.label, !(box.chart.getDatasetMeta(i).hidden ?? d.hidden)]));
    cfg.data.datasets.forEach(d => { if (shown.has(d.label)) d.hidden = !shown.get(d.label); });   // keep legend toggles
    box.chart.data = cfg.data; box.chart.options = cfg.options; box.chart.update();
  };
  const visibleSeasons = () => {
    if (!box || !box.chart) return seasons.filter(s => !(wanted && s !== wanted));
    return seasons.filter((s, i) => !(box.chart.getDatasetMeta(i).hidden ?? box.chart.data.datasets[i]?.hidden));
  };

  // ---- overlay controls
  const showSel = h('select', { style: { width: 'auto', maxWidth: '210px' } }, h('option', { value: '' }, 'Overlay show…'), ...all.map(s => h('option', { value: s.name }, s.title)));
  const seasonSel = h('select', { style: { width: 'auto' } }, h('option', { value: '' }, 'pick season'));
  let fetched = null;
  showSel.addEventListener('change', async () => {
    fetched = null; clear(seasonSel).append(h('option', { value: '' }, 'pick season'));
    if (!showSel.value) return;
    try {
      const data = await get('show', { name: showSel.value }); fetched = data;
      const keys = Object.keys(data.average?.categories || {});
      if (!keys.length) seasonSel.append(h('option', { value: '' }, 'no category scores'));
      keys.forEach(k => seasonSel.append(h('option', { value: k }, k)));
    } catch (e) { seasonSel.append(h('option', { value: '' }, 'could not load')); }
  });
  const addOverlay = () => {
    if (!fetched || !seasonSel.value) return;
    const season = seasonSel.value, catsObj = fetched.average?.categories?.[season] || {};
    const values = {}, texts = {};
    Object.entries(catsObj).forEach(([c, v]) => { values[c] = v.score; if (v.text) texts[c] = v.text; });
    catOverlays.push({ show: fetched.title || fetched.name, showName: fetched.name, season,
      color: pal(seasons.length + catOverlays.length + 1), values, texts });
    showSel.value = ''; clear(seasonSel).append(h('option', { value: '' }, 'pick season')); fetched = null;
    refreshRadar(); renderChips(); renderRows();
  };
  const overlayControls = h('div', { class: 'row mb', style: { gap: '8px' } }, showSel, seasonSel, h('button', { class: 'small', onClick: addOverlay }, 'Add overlay'));
  const chipHost = h('div', { class: 'row small mb', style: { gap: '8px' } });
  const renderChips = () => {
    clear(chipHost);
    if (!catOverlays.length) return;
    chipHost.append(h('span', { class: 'muted' }, 'Overlays:'),
      ...catOverlays.map((o, i) => h('span', { class: 'chip on', style: { borderColor: o.color, display: 'inline-flex', gap: '6px', alignItems: 'center' } },
        h('i', { class: 'dot', style: { background: o.color, width: '8px', height: '8px' } }), `${o.show} · ${o.season}`,
        h('button', { class: 'ghost small', style: { padding: '0 4px' }, onClick: () => { catOverlays.splice(i, 1); refreshRadar(); renderChips(); renderRows(); } }, '✕'))));
  };

  // ---- the side rows follow whatever the legend currently shows
  const rows = h('div', { class: 'col' });
  function renderRows() {
    clear(rows);
    const vis = visibleSeasons();
    if (!vis.length) rows.append(h('div', { class: 'muted' }, 'All seasons are hidden from the radar — click one in the legend below it to bring it back.'));
    vis.forEach(s => {
      const i = seasons.indexOf(s);
      rows.append(h('h3', { style: { marginTop: '10px', color: pal(i) } }, s));
      const ordered = CATEGORIES.filter(c => cats[s][c]).map(c => [c, cats[s][c]]);
      ordered.forEach(([c, v]) => {
        const curTag = (tags.map[a.name] || {})[s]?.[c] || '';
        const dot = h('i', { class: 'tagdot', style: { background: curTag ? tags.tags[curTag]?.color : 'var(--surface3)' } });
        const tagSel = h('select', { style: { width: '150px', padding: '3px 6px', fontSize: '12px' }, onChange: async () => {
          const t = tagSel.value || null; await post('pillars', { show: a.name, season: s, category: c, tag: t }); dot.style.background = t ? tags.tags[t].color : 'var(--surface3)'; } },
          h('option', { value: '' }, '— no tag'), Object.entries(tags.tags).filter(([k]) => !k.startsWith('custom') || k === curTag).map(([k, t]) => h('option', { value: k, selected: k === curTag }, t.label === 'custom' ? 'custom colour' : t.label)));
        // smaller lines under the bar for every overlay score
        const overlayMarks = catOverlays.filter(o => o.values[c] != null).map(o => h('i', { class: 'ov-mark', title: `${o.show} · ${o.season}: ${fmt(o.values[c])}`,
          style: { left: Math.max(0, Math.min(10, o.values[c])) * 10 + '%', background: o.color } }));
        const reviewParts = [];
        if (v.text) reviewParts.push(h('div', { class: 'ep-text' }, v.text));
        catOverlays.forEach(o => { if (o.texts[c]) reviewParts.push(h('div', {}, h('div', { class: 'small muted' }, `Overlay — ${o.show} · ${o.season}`), h('div', { class: 'ep-text' }, o.texts[c]))); });
        rows.append(h('div', {},
          h('div', { class: 'cat-row' }, h('span', {}, dot, c), h('div', { class: 'bar' }, h('i', { style: { width: v.score * 10 + '%', background: scoreColor(v.score) } })), h('b', {}, fmt(v.score))),
          overlayMarks.length ? h('div', { class: 'ov-marks' }, overlayMarks) : null,
          reviewParts.length
            ? h('details', { class: 'raw', style: { marginTop: '2px', padding: '4px 10px' } }, h('summary', { class: 'small' }, 'review text'),
              h('div', { class: 'row', style: { margin: '6px 0' } }, h('span', { class: 'small muted' }, 'Tag:'), tagSel), ...reviewParts)
            : h('div', { class: 'row' }, tagSel)));
      });
    });
  }
  renderChips(); renderRows();

  return collapsible('Categories', 'from the Average review — the legend under the radar shows/hides seasons (a picked tab only greys the rest, never blocks them); overlay another season or show; review text included',
    h('div', { class: 'col' }, overlayControls, chipHost,
      h('div', { class: 'grid g2' }, box ?? h('div', { class: 'empty' }, 'Nothing to plot.'), rows)), { key: 'categories' });
}

/** Episode scores of one installment, split into arc segments (for the arc graph). */
export function installArcItems(inst) {
  const arcs = inst.arcs.arcs, total = inst.scores.length;
  if (!total) return [];
  const mk = (sc, official, arcAvg) => {
    const avg = sc.length ? +(sc.reduce((x, y) => x + y, 0) / sc.length).toFixed(2) : (arcAvg ?? null);
    const deviation = sc.length && avg != null ? +(Math.sqrt(sc.reduce((x, y) => x + (y - avg) ** 2, 0) / sc.length)).toFixed(2) : 0;
    return { name: '', scores: sc, official, avg, deviation };
  };
  if (!arcs.length) return [mk(inst.scores.slice(), inst.score, inst.avg)];
  const gs = inst.globalStart || 0;
  let segs = arcs.map(a => {
    let lo = a.start - 1 - gs, hi = a.end - gs;                        // arc stored as show-global episodes
    if (lo < 0 || hi > total || hi <= lo) { lo = a.start - 1; hi = a.end; }   // fall back to local episode numbers
    return (lo >= 0 && hi <= total && hi > lo) ? { a, lo, hi } : null;
  });
  if (segs.some(s => !s) || segs.some((s, i) => i && s.lo < segs[i - 1].hi)) {
    // data does not line up with the installment: split sequentially in proportion to arc lengths
    const lens = arcs.map(a => Math.max(1, a.end - a.start + 1)), sum = lens.reduce((x, y) => x + y, 0) || 1;
    let pos = 0;
    segs = arcs.map((a, i) => {
      const len = i === arcs.length - 1 ? total - pos : Math.max(0, Math.round(total * lens[i] / sum));
      const seg = { a, lo: pos, hi: pos + len }; pos += len; return seg;
    }).filter(s => s.hi > s.lo);
  } else {
    // fill any uncovered episodes so the whole season is plotted
    const sorted = [...segs].sort((x, y) => x.lo - y.lo), full = [];
    let pos = 0;
    sorted.forEach(s => { if (s.lo > pos) full.push({ a: null, lo: pos, hi: s.lo }); full.push(s); pos = Math.max(pos, s.hi); });
    if (pos < total) full.push({ a: null, lo: pos, hi: total });
    segs = full;
  }
  return segs.map(({ a, lo, hi }) => mk(inst.scores.slice(lo, hi), a ? a.rating : null, a ? a.avg : null)).filter(it => it.scores.length);
}

function arcsCard(cur, arcRows, avgArcs, allInsts) {
  const colorOf = nameColors();
  const rankByName = new Map((avgArcs?.ranking || []).map(r => [r.name, r.rank]));
  const totalArcs = allInsts.reduce((n, i) => n + i.arcs.arcs.length, 0);
  const instOrder = new Map(allInsts.map((i, k) => [i.installment, k]));
  const medal = (x) => {
    const rank = rankByName.get(x.name);
    if (!rank || rank > 3 || totalArcs <= rank) return null;
    const m = rank === 1 ? ['👑', '#ffd700', 'golden crown'] : rank === 2 ? ['🥈', '#c0c0c0', 'silver medal'] : ['🥉', '#cd7f32', 'bronze medal'];
    return h('span', { class: 'arc-medal', title: `Rank #${rank} · ${m[2]}`, style: { filter: `drop-shadow(0 0 4px ${m[1]})` } }, m[0]);
  };
  let arcSort = 'official';
  const tableHost = h('div', {});
  const decorate = (x) => ({ ...x, rank: rankByName.get(x.name) ?? null, seasonNum: (/(\d+)/.exec(x.inst || '') || [])[1] });
  const drawTable = () => {
    const rows = arcRows.map(decorate).sort((x, y) => {
      if (arcSort === 'official') return (y.rating ?? -1) - (x.rating ?? -1) || (instOrder.get(x.inst) ?? 0) - (instOrder.get(y.inst) ?? 0);
      if (arcSort === 'avg') return (y.avg ?? -1) - (x.avg ?? -1) || (instOrder.get(x.inst) ?? 0) - (instOrder.get(y.inst) ?? 0);
      if (arcSort === 'rank') return (x.rank ?? 999) - (y.rank ?? 999) || (instOrder.get(x.inst) ?? 0) - (instOrder.get(y.inst) ?? 0) || x.start - y.start;
      return (instOrder.get(x.inst) ?? 0) - (instOrder.get(y.inst) ?? 0) || x.start - y.start;
    });
    clear(tableHost).append(h('div', { class: 'scroll-x' }, h('table', { class: 't' },
      h('tr', {}, ['Arc', 'Episodes', 'Rating', 'Avg', 'MVP'].map(t => h('th', {}, t))),
      rows.map(x => h('tr', {}, h('td', {}, h('span', { class: 'arc-name' }, medal(x), x.name), h('div', { class: 'small muted' }, x.inst)),
        h('td', {}, `${x.start}–${x.end}`), h('td', {}, scorePill(x.rating)), h('td', { class: 'muted' }, fmt(x.avg)), h('td', {}, x.mvp || '–'))))));
  };
  const sortSel = h('select', { style: { width: 'auto' }, onChange: () => { arcSort = sortSel.value; drawTable(); } },
    [['official', 'Sort: Official rating ↓'], ['avg', 'Sort: Average episode rating ↓'], ['rank', 'Sort: Arc ranking'], ['season', 'Sort: Season number (earlier first)']].map(([v, l]) => h('option', { value: v }, l)));

  // ---- arc episode graph: each arc is a new visual segment; no arc names on the graph
  const graphItems = [], seasonStarts = [];
  let cumEps = 0;
  cur.forEach((inst, k) => {
    const its = installArcItems(inst);
    const startIdx = cumEps;                       // index of this installment's first plotted episode
    graphItems.push(...its);
    cumEps += its.reduce((n, it) => n + it.scores.length, 0);
    if (k > 0) seasonStarts.push({ at: startIdx, name: inst.installment });   // marked at its beginning, through the dot's centre
  });
  const graph = graphItems.length
    ? h('div', { class: 'mt' }, h('h3', {}, 'Episode ratings by arc', h('span', { class: 'small muted', style: { textTransform: 'none', fontWeight: 400, marginLeft: '8px' } }, 'each arc is a new segment · Episode AVG band and Official AVG line as usual' + (cur.length > 1 ? ' · installment starts marked' : ''))),
      episodeView(graphItems, { continuousX: true, seasonStarts }))
    : null;

  const parts = [];
  if (arcRows.length) {
    parts.push(h('div', { class: 'row between mb', style: { gap: '12px' } }, h('span', { class: 'small muted' }, 'Top three ranked arcs get a medal — no matter the sort order.'), sortSel));
    parts.push(tableHost);
  }
  if (graph) parts.push(graph);
  if (arcRows.length) {
    parts.push(h('div', { class: 'mt' }, h('h3', {}, 'MVPs per arc'), h('div', { class: 'arcgrid' }, arcRows.map(x => h('div', { class: 'card flat', style: { padding: '12px' } },
      h('div', { class: 'row between' }, h('b', { class: 'small' }, x.name), scorePill(x.rating)),
      x.mvps && x.mvps.length ? [chartBox(() => mvpPie(x.mvps, colorOf), 'pie'),
        h('div', { class: 'col', style: { gap: '3px', marginTop: '8px' } }, x.mvps.map(m => h('div', { class: 'legend-li' }, h('i', { class: 'tagdot', style: { background: colorOf(m.name) } }), `${m.name} · ${m.count}`)))]
        : h('div', { class: 'small muted', style: { padding: '30px 0', textAlign: 'center' } }, 'no MVP breakdown stored'),
      x.mvp ? h('div', { class: 'small muted', style: { marginTop: '6px' } }, 'Official MVP: ', h('b', { style: { color: 'var(--text)' } }, x.mvp)) : null)))));
  }
  if (avgArcs && avgArcs.mvps.length) {
    const top = avgArcs.mvps.slice(0, 12);
    parts.push(h('div', { class: 'mt' }, h('h3', {}, 'MVPs by episode count' + (avgArcs.official_mvp ? ` · official: ${avgArcs.official_mvp}` : '')),
      chartBox(() => ({ type: 'bar', data: { labels: top.map(m => m.name), datasets: [{ data: top.map(m => m.count), backgroundColor: top.map(m => colorOf(m.name)), borderRadius: 4, maxBarThickness: 26 }] },
        options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { y: { grid: { display: false } }, x: { ticks: { precision: 0 } } } } }), 'short')));
  }
  drawTable();
  return collapsible('Arcs & MVPs', 'sort the table · medals for the top three ranked arcs · episode graph per arc', h('div', { class: 'col' }, parts), { key: 'arcs' });
}
