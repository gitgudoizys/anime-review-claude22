import { h, clear, scoreColor, scorePill, fmt } from '../ui.js';
import { get, post } from '../api.js';
import { chartBox, episodeChart, overlayEpisodeChart, musicChart, destroyCharts, pal, CATEGORIES, nameColors } from '../charts.js';
import { fluidRadar, breakdown } from '../radar.js';
import { aspsForShow } from '../asps.js';
import { card, collapsible, bingeMeter, loading } from './common.js';
import { gradeRank, gradeColor, gradeStyle, tagToInstallment } from '../grades.js';
import { episodeView } from '../epgraphs/index.js';

export async function showView(root, name, params) {
  root.append(loading());
  let a, all;
  try { [a, all] = await Promise.all([get('show', { name }), get('shows')]); }
  catch (e) { clear(root).append(h('div', { class: 'page empty' }, 'Could not load this show: ' + e.message, h('p', {}, h('a', { href: '#/library' }, '← Library')))); return; }
  clear(root);
  const avg = a.average || {};
  const insts = a.installments;
  const initial = insts.findIndex(i => i.installment === params.get('installment'));
  const archive = get('asps').catch(() => []);
  let sel = initial < 0 ? 'all' : initial, focusEp = null, sceneOrder = 'episode';
  let hideScenes = false, overlayMode = false, showPrint = false;
  let fingerprint;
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
  const scores = insts.flatMap(i => i.scores);
  const epAvg = scores.length ? scores.reduce((s, x) => s + x, 0) / scores.length : null;
  const bias = a.rating != null && epAvg != null ? +(a.rating - epAvg).toFixed(2) : null;
  const share = f => scores.length ? +(scores.filter(f).length / scores.length * 100).toFixed(1) : 0;
  const z = share(s => s >= 9 && s < 10), v = share(s => s >= 10);
  const square = (label, value, color) => h('div', { class: 'sq' }, h('b', { style: { color: color || 'var(--text)' } }, value), h('span', {}, label));
  const page = h('div', { class: 'page fade' },
    h('div', { class: 'row between' }, h('a', { href: '#/library', class: 'muted' }, '← Library')),
    h('div', { class: 'row between', style: { margin: '6px 0 8px' } }, h('div', { class: 'row', style: { gap: '12px' } }, h('h1', { style: { margin: 0 } }, a.title), a.dropped ? h('span', { class: 'pill dropped' }, 'dropped') : null),
      h('div', { class: 'row', style: { gap: '10px' } }, square('official', a.rating != null ? fmt(a.rating) : '–'),
        square('calibration bias', bias == null ? '–' : (bias > 0 ? '+' : '') + fmt(bias), tone(bias)), square('episode avg', epAvg != null ? fmt(epAvg) : '–'))),
    h('div', { class: 'row between', style: { alignItems: 'flex-start', marginBottom: '18px' } },
      h('div', { class: 'row', style: { gap: '8px' } },
        h('div', { class: 'win' }, 'Episodes: ', h('b', {}, avg.episodes ?? scores.length)),
        h('div', { class: 'win' }, '9+ Density: ', h('b', { style: { color: z ? 'var(--good)' : 'var(--faint)' } }, z + '%'), ' / ',
          h('b', { style: { color: v ? '#f5c542' : 'var(--faint)' } }, v + '%')))),
    tabs, body);
  root.append(page);
  drawTabs();

  function episodeCells(cur) {
    return h('div', { class: 'epcells-wrap' }, cur.map(i => h('div', { class: 'epcells-inst' },
      h('div', { class: 'small muted' }, i.installment),
      h('div', { class: 'epcells' }, i.scores.map((s, k) => h('span', { class: 'epcell', title: `${i.installment} · Episode ${k + 1}: ${s}`, style: { background: scoreColor(s) } }, (+s.toFixed(2)).toString())), h('span', { class: 'ep-sigma' }, `| σ ${fmt(i.deviation)}`)))));
  }

  function draw() {
    destroyCharts(); clear(body);
    const idx = sel === 'all' ? insts.map((_, k) => k) : [sel];
    const cur = idx.map(k => insts[k]);
    const sections = [];

    // ---- episodes (chart) and reviews (reader) are two separate fold-away cards
    const items = cur.map(i => ({ name: i.installment, scores: i.scores, official: i.score, avg: i.avg, deviation: i.deviation, globalStart: i.globalStart,
      scenes: [...new Set([...i.scenes.map(s => s.ep), ...Object.keys(gradeMap[i.installment] || {}).map(Number)])], sceneGrades: gradeMap[i.installment] || {}, reviews: i.review_episodes, nine: i.nine_plus }));
    const reader = h('div', {});
    const reviewCard = collapsible('Reviews', '', reader, { key: 'reviews' });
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
    const useOverlay = !showPrint && overlayMode && cur.length > 1;
    const chartNode = showPrint ? fingerprint(items, {
      library: all, name, bySeason: sel !== 'all', official: sel === 'all' ? a.rating : cur[0].score,
      unfinished: a.dropped || cur.some(i => i.episodes > i.scores.length),
      arcs: cur.flatMap((i, k) => installArcItems(i).filter(part => part.isArc).map(part => ({
        start: cur.slice(0, k).reduce((sum, inst) => sum + inst.scores.length, 0) + part.localStart,
        length: part.scores.length,
      }))),
      hideScenes, onPoint: openEpisode,
    }) : useOverlay
      ? h('div', { class: 'chart-overlay-wrap' },
        chartBox(() => overlayEpisodeChart(items, { hideScenes, onPoint: openEpisode }), 'tall'),
        h('div', { class: 'overlay-side' }, cur.map((i, k) => h('div', { class: 'overlay-item' },
          h('span', { class: 'dot', style: { background: pal(k) } }),
          h('div', {}, h('b', {}, i.installment), h('div', { class: 'small muted' }, `Avg ${fmt(i.avg)} · Official ${fmt(i.score)}`))))))
      : episodeView(items, { hideScenes, onPoint: openEpisode });
    const hideChk = h('input', { type: 'checkbox', checked: hideScenes, onChange: () => { hideScenes = hideChk.checked; draw(); } });
    const overChk = h('input', { type: 'checkbox', checked: useOverlay, disabled: sel !== 'all' || insts.length < 2, onChange: () => { overlayMode = overChk.checked; draw(); } });
    const graphError = h('div', { class: 'small muted', role: 'alert', hidden: true });
    const controls = h('div', { class: 'row between mb', style: { gap: '12px' } },
      h('div', { class: 'row', style: { gap: '16px' } },
        h('label', { class: 'chk small' }, hideChk, 'hide favourite scenes'),
        showPrint ? null : h('label', { class: 'chk small' + (sel !== 'all' || insts.length < 2 ? ' muted' : '') }, overChk, 'overlay installments')),
      h('button', { class: 'small fp-toggle', onClick: async e => {
        // Keep the optional graph out of the startup imports. A blocked
        // module must leave the current graph and review usable.
        const button = e.currentTarget;
        if (!fingerprint) {
          button.disabled = true;
          button.textContent = 'Loading fingerprint…';
          try {
            ({ fingerprint } = await import('../epgraphs/episode-signature.js'));
          } catch (error) {
            if (!button.isConnected) return;
            console.warn('Could not load the episode fingerprint', error);
            button.disabled = false;
            button.textContent = 'Retry fingerprint →';
            graphError.textContent = 'Fingerprint unavailable. The episode graph is still available.';
            graphError.hidden = false;
            return;
          }
          if (!button.isConnected) return; // changed tab or left the review
        }
        showPrint = !showPrint;
        draw();
        body.querySelector('.fp-toggle').focus({ preventScroll: true });
      } }, showPrint ? '← Episode graph' : 'Fingerprint →'));
    const epChart = collapsible('Episode scores', useOverlay ? 'installments overlaid' : '',
      h('div', { class: 'col' }, controls, graphError, chartNode, episodeCells(cur)), { key: 'episodes' });
    sections.push(epChart);

    // ---- stats strip
    sections.push(h('div', { class: 'grid g4' }, cur.slice(0, 4).map(i => h('div', { class: 'card flat' },
      h('div', { class: 'row between', style: { alignItems: 'flex-start' } }, h('b', {}, i.installment), h('div', { class: 'col', style: { gap: '4px', alignItems: 'center' } }, scorePill(i.score),
        i.avg != null && i.score != null ? h('span', { class: 'calbox', title: 'Calibration: official minus episode average', style: { color: tone(+(i.score - i.avg).toFixed(2)) } }, (i.score > i.avg ? '+' : '') + fmt(i.score - i.avg)) : null)),
      h('div', { class: 'small muted', style: { marginTop: '6px' } }, `${i.episodes} eps | Peak density: `,
        h('b', { style: { color: pctOf(i, s => s >= 9 && s < 10) ? 'var(--good)' : 'var(--faint)' } }, pctOf(i, s => s >= 9 && s < 10) + '%'), ' / ', h('b', { style: { color: pctOf(i, s => s >= 10) ? '#f5c542' : 'var(--faint)' } }, pctOf(i, s => s >= 10) + '%'))))));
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
    const paces = insts.map(i => i.history.episodes_per_day).filter(x => x != null);
    const paceAvg = hist.episodes_per_day ?? (paces.length ? paces.reduce((s, x) => s + x, 0) / paces.length : null);
    sections.push(collapsible('Watching history', sel === 'all' && hist.days != null ? `${hist.days} days in total · ${hist.rewatches ?? 0} rewatches${paceAvg != null ? `, ${fmt(paceAvg)} index average` : ''}` : '',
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

    const content = h('div', { class: 'col' }, sections);
    aspsForShow(content, archive, a.name, wanted, params.get('metric'));
    body.append(content);   // no fade here on purpose: tab switches must not blank the page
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

  // ---- the radar is updated in place (no rebuild, no black flash); legend toggles are kept
  const radar = seasons.length ? fluidRadar(allSets(), { onToggle: () => renderRows() }) : null;
  const refreshRadar = () => radar?.update(allSets());
  const visibleSeasons = () => seasons.filter(s => !radar?.isHidden(s));

  // ---- overlay controls
  const pairs = new Map();                       // "Title — Season" -> [show, season]
  const dl = h('datalist', { id: 'ov-list' });
  const showSel = h('input', { list: 'ov-list', placeholder: 'Overlay show… type a name', style: { width: '340px' }, onKeydown: (e) => { if (e.key === 'Enter') addOverlay(); } });
  get('dashboard').then(d => {
    const titles = Object.fromEntries(all.map(s => [s.name, s.title]));
    d.categories.forEach(c => pairs.set(`${titles[c.show] || c.show} — ${c.season}`, [c.show, c.season]));
    dl.append(...[...pairs.keys()].map(value => h('option', { value })));
  }).catch(() => { showSel.placeholder = 'could not load the list'; });
  const addOverlay = async () => {
    const q = showSel.value.trim().toLowerCase(); if (!q) return;
    const hit = [...pairs].find(([l]) => l.toLowerCase() === q) || [...pairs].find(([l]) => l.toLowerCase().includes(q));
    if (!hit) return;
    const [name, season] = hit[1];
    showSel.value = '';
    const data = await get('show', { name });
    const values = {}, texts = {};
    Object.entries(data.average?.categories?.[season] || {}).forEach(([c, v]) => { values[c] = v.score; if (v.text) texts[c] = v.text; });
    catOverlays.push({ show: data.title || data.name, showName: data.name, season,
      color: pal(seasons.length + catOverlays.length + 1), values, texts });
    refreshRadar(); renderChips(); renderRows();
  };
  const overlayControls = h('div', { class: 'row mb', style: { gap: '8px' } }, showSel, dl, h('button', { class: 'small', onClick: addOverlay }, 'Add overlay'));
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
  const rows = h('div', { class: 'col', style: { minWidth: '0' } });
  function renderRows() {
    clear(rows).append(h('h3', {}, '11-category critique breakdown'));
    const vis = visibleSeasons();
    if (!vis.length) rows.append(h('div', { class: 'muted' }, 'All seasons are hidden from the radar — click one in the legend below it to bring it back.'));
    vis.forEach(s => {
      const i = seasons.indexOf(s);
      rows.append(h('h3', { style: { marginTop: '10px', color: pal(i) } }, s));
      // overlays hidden in the radar legend drop their lines and text too
      const overlays = catOverlays.filter(o => !radar.isHidden(`${o.show} · ${o.season} (overlay)`))
        .map(o => ({ name: `${o.show} · ${o.season}`, color: o.color, scores: o.values, texts: o.texts }));
      rows.append(breakdown(cats[s], overlays, c => {
        const curTag = (tags.map[a.name] || {})[s]?.[c] || '';
        const dot = h('i', { class: 'tagdot', style: { background: curTag ? tags.tags[curTag]?.color : 'var(--surface3)' } });
        const tagSel = h('select', { style: { width: '150px', padding: '3px 6px', fontSize: '12px' }, onChange: async () => {
          const t = tagSel.value || null; await post('pillars', { show: a.name, season: s, category: c, tag: t }); dot.style.background = t ? tags.tags[t].color : 'var(--surface3)'; } },
          h('option', { value: '' }, '— no tag'), Object.entries(tags.tags).filter(([k]) => !k.startsWith('custom') || k === curTag).map(([k, t]) => h('option', { value: k, selected: k === curTag }, t.label === 'custom' ? 'custom colour' : t.label)));
        return { dot, tag: h('div', { class: 'row', style: { margin: '6px 0' } }, h('span', { class: 'small muted' }, 'Tag:'), tagSel) };
      }, { name: `${a.title} · ${s}`, color: pal(i) }));
    });
  }
  renderChips(); renderRows();

  return collapsible('Categories', '',
    h('div', { class: 'col' }, overlayControls, chipHost,
      h('div', { class: 'grid g2' }, radar?.node ?? h('div', { class: 'empty' }, 'Nothing to plot.'), rows)), { key: 'categories' });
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
  const estimated = segs.some(s => !s) || segs.some((s, i) => i && s.lo < segs[i - 1].hi);
  if (estimated) {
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
  return segs.map(({ a, lo, hi }) => ({ ...mk(inst.scores.slice(lo, hi), a?.rating, a?.avg), localStart: lo, isArc: !!a && !estimated })).filter(it => it.scores.length);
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
  const agg = {}; arcRows.forEach(x => (x.mvps || []).forEach(m => { agg[m.name] = (agg[m.name] || 0) + m.count; }));
  const totals = avgArcs?.mvps?.length ? avgArcs.mvps : Object.entries(agg).map(([name, count]) => ({ name, count }));
  if (arcRows.length) {
    parts.push(h('div', { class: 'row between mb', style: { gap: '12px' } }, h('span', { class: 'small muted' }, 'Top three ranked arcs get a medal — no matter the sort order.'), sortSel));
    parts.push(tableHost);
  }
  if (graph) parts.push(graph);
  if (arcRows.length) {
    parts.push(h('div', { class: 'mt' }, h('h3', {}, 'MVPs per arc'), h('div', { class: 'piegrid' },
      totals.length ? pieCard('Overall series', 'All arcs combined', totals, colorOf, avgArcs?.official_mvp ? `official MVP: ${avgArcs.official_mvp}` : '', true) : null,
      arcRows.map(x => pieCard(`${x.inst} · E${x.start}–${x.end}`, x.name, x.mvps || [], colorOf,
        [x.rating != null ? `your score: ${x.rating}/10` : '', x.mvp && x.mvp !== 'None' ? `MVP: ${x.mvp}` : ''].filter(Boolean).join(' · '))))));
  }
  if (avgArcs && avgArcs.mvps.length) {
    const top = avgArcs.mvps.slice(0, 12);
    parts.push(h('div', { class: 'mt' }, h('h3', {}, 'MVPs by episode count' + (avgArcs.official_mvp ? ` · official: ${avgArcs.official_mvp}` : '')),
      chartBox(() => ({ type: 'bar', data: { labels: top.map(m => m.name), datasets: [{ data: top.map(m => m.count), backgroundColor: top.map(m => colorOf(m.name)), borderRadius: 4, maxBarThickness: 26 }] },
        options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { y: { grid: { display: false } }, x: { ticks: { precision: 0 } } } } }), 'short')));
  }
  drawTable();
  return collapsible('Arcs & MVPs', '', h('div', { class: 'col' }, parts), { key: 'arcs' });
}

/** Donut with the award total in the middle and a count/percentage legend beside it (ZAI v2.3 style). */
function pieCard(badge, title, mvps, colorOf, foot, overall) {
  const list = [...mvps].sort((a, b) => b.count - a.count), total = list.reduce((s, m) => s + m.count, 0);
  const R = 31, C = 2 * Math.PI * R; let off = 0;
  const donut = h('div', { class: 'piesvg' });
  donut.innerHTML = `<svg viewBox="0 0 86 86" width="86" height="86"><g transform="rotate(-90 43 43)">${total ? '' : '<circle class="pie-none" cx="43" cy="43" r="31"/>'}</g>
    <text class="pie-n" x="43" y="43">${total || 'N/A'}</text><text class="pie-l" x="43" y="54">${total ? 'MVPs' : ''}</text></svg>`;
  const g = donut.querySelector('g');
  list.forEach(m => {
    const len = m.count / total * C, c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'), t = document.createElementNS('http://www.w3.org/2000/svg', 'title');
    Object.entries({ class: 'pie-slice', cx: 43, cy: 43, r: R, stroke: colorOf(m.name), 'stroke-dasharray': `${Math.max(0, len - (list.length > 1 ? 1.5 : 0))} ${C}`, 'stroke-dashoffset': -off }).forEach(([k, v]) => c.setAttribute(k, v));
    t.textContent = `${m.name}: ${m.count} of ${total}`; c.append(t); g.append(c); off += len;
  });
  return h('div', { class: 'piecard' + (overall ? ' overall' : '') }, donut, h('div', { class: 'grow' },
    h('span', { class: 'piebadge' }, badge), h('div', { class: 'pietitle', title }, title),
    list.map(m => h('div', { class: 'pieleg' }, h('span', {}, h('i', { class: 'tagdot', style: { background: colorOf(m.name) } }), m.name), h('span', {}, h('b', {}, m.count), ` (${Math.round(m.count / total * 100)}%)`))),
    foot ? h('div', { class: 'piefoot' }, foot) : null));
}

const tone = n => n > 0 ? 'var(--good)' : n < 0 ? 'var(--bad)' : 'var(--muted)';
const pctOf = (i, f) => i.scores.length ? +(i.scores.filter(f).length / i.scores.length * 100).toFixed(1) : 0;
