// "Graph styles": every episode-graph style side by side, on YOUR data. Pick one for the Show/Arcs pages and one for the Library.
import { h, clear, fmt } from '../ui.js';
import { get } from '../api.js';
import { card, loading, spark } from './common.js';
import { installArcItems } from './show.js';
import { gradeRank, tagToInstallment } from '../grades.js';
import { GROUPS, STYLES, SPARK_STYLES, episodeGraph, sparkGraph, getEpisodeStyle, setEpisodeStyle, getSparkStyle, setSparkStyle } from '../epgraphs/index.js';

/** same item shape the Show page builds */
function buildItems(a, sel) {
  const avg = a.average || {}, insts = a.installments; let cum = 0; insts.forEach(i => { i.globalStart = cum; cum += i.episodes || 0; });
  const gradeMap = {};
  (avg.scenes || []).forEach(sc => { const nm = tagToInstallment(sc.tag); if (!nm || !sc.grade || gradeRank(sc.grade) < 0) return;
    const m = (gradeMap[nm] ||= {}); if (!m[sc.ep] || gradeRank(sc.grade) > gradeRank(m[sc.ep])) m[sc.ep] = sc.grade.toUpperCase(); });
  const cur = sel === 'all' ? insts : [insts[sel]];
  return { cur, items: cur.map(i => ({ name: i.installment, scores: i.scores, official: i.score, avg: i.avg, deviation: i.deviation, globalStart: i.globalStart,
    scenes: i.scenes.map(s => s.ep), sceneGrades: gradeMap[i.installment] || {}, reviews: i.review_episodes, nine: i.nine_plus })) };
}

export async function styles(root, params) {
  root.append(loading());
  const shows = await get('shows');
  clear(root);
  const withEps = shows.filter(s => (s.installment_scores || []).some(a => a.length));
  let showName = params.get('show') || (withEps.find(s => s.n_installments > 1 && s.episodes >= 24) || withEps[0] || shows[0] || {}).name;
  let sel = 'all', mode = 'episodes', group = 'all', detail = null, curInsts = [];

  const clicked = h('div', { class: 'sg-clicked muted' }, 'Click any dot, bar or tile in a graph below – this panel shows what the Show page would open (it scrolls to that episode\'s review).');
  const onPoint = (k, ep) => {
    const inst = curInsts[k]; if (!inst) return;
    const rv = inst.review_episodes?.[ep];
    clear(clicked).append(h('div', {}, h('b', {}, `${inst.installment} · Episode ${ep}`), ` — score ${fmt(inst.scores[ep - 1])}`, inst.nine_plus.includes(ep) ? '  ★ 9+' : ''),
      h('div', { class: 'small muted', style: { marginTop: '4px', maxWidth: '900px' } }, rv ? rv : 'No review text stored for this episode.'));
  };

  const showSel = h('select', { style: { width: 'auto', maxWidth: '280px' }, onChange: () => { showName = showSel.value; sel = 'all'; load(); } },
    withEps.map(s => h('option', { value: s.name, selected: s.name === showName }, `${s.title} (${s.episodes} eps)`)));
  const instSel = h('select', { style: { width: 'auto' }, onChange: () => { sel = instSel.value === 'all' ? 'all' : +instSel.value; drawBig(); } });
  const modeSel = h('select', { style: { width: 'auto' }, onChange: () => { mode = modeSel.value; drawBig(); } },
    [['episodes', 'Show-page graph (episodes, clickable)'], ['arcs', 'Arcs-card graph (one segment per arc)']].map(([v, l]) => h('option', { value: v }, l)));
  const tabs = h('div', { class: 'tabs', style: { margin: 0 } });
  const drawTabs = () => clear(tabs).append(...[['all', 'All styles'], ...GROUPS].map(([v, l]) => h('button', { class: 'tab' + (group === v ? ' on' : ''), onClick: () => { group = v; drawTabs(); drawBig(); } }, l)));

  const grid = h('div', { class: 'grid g2' });
  const sparkHost = h('div', {});
  const stamp = () => { root.querySelectorAll('[data-use]').forEach(b => { const on = b.dataset.use === getEpisodeStyle(); b.classList.toggle('on', on); b.textContent = on ? '✓ in use on Show & Arcs' : 'Use on Show & Arcs'; });
    root.querySelectorAll('[data-usesmall]').forEach(b => { const on = b.dataset.usesmall === getSparkStyle(); b.classList.toggle('on', on); b.textContent = on ? '✓ in use in Library' : 'Use in Library'; }); };

  async function load() {
    detail = await get('show', { name: showName });
    clear(instSel).append(h('option', { value: 'all' }, 'All installments'), ...detail.installments.map((i, k) => h('option', { value: k }, i.installment)));
    drawBig(); drawSparks();
  }
  function drawBig() {
    if (!detail) return;
    const { cur, items } = buildItems(detail, sel); curInsts = cur;
    const data = mode === 'arcs' ? (() => { const out = [], starts = []; let n = 0; cur.forEach((inst, k) => { const its = installArcItems(inst); if (k > 0) starts.push({ at: n, name: inst.installment }); out.push(...its); n += its.reduce((s, it) => s + it.scores.length, 0); }); return { items: out, opts: { continuousX: true, seasonStarts: starts } }; })()
      : { items, opts: { onPoint } };
    clear(grid);
    STYLES.filter(s => group === 'all' || s.group === group || (group !== 'all' && s.classic && false)).forEach(st => {
      grid.append(h('div', { class: 'card sg-card' + (st.wide ? ' wide' : '') },
        h('div', { class: 'sg-head' }, h('b', {}, st.name), st.group !== 'classic' ? h('span', { class: 'sg-tag ' + st.group }, GROUPS.find(g => g[0] === st.group)?.[1] || st.group) : h('span', { class: 'sg-tag' }, 'current'),
          h('button', { class: 'small ghost sg-use', 'data-use': st.id, onClick: () => { setEpisodeStyle(st.id); stamp(); } }, 'Use on Show & Arcs')),
        h('p', { class: 'sg-blurb' }, st.blurb),
        episodeGraph(st.id, data.items, data.opts)));
    });
    stamp();
  }
  function drawSparks() {
    // four sample shows: the chosen one, the longest, the best rated, the lowest rated
    const pool = withEps.filter(s => s.rating != null && s.episodes >= 10);
    const longest = [...withEps].sort((a, b) => b.episodes - a.episodes)[0], best = [...pool].sort((a, b) => b.rating - a.rating)[0], worst = [...pool].sort((a, b) => a.rating - b.rating)[0];
    const chosen = withEps.find(s => s.name === showName);
    const samples = [...new Map([chosen, longest, best, worst].filter(Boolean).map(s => [s.name, s])).values()].slice(0, 4);
    clear(sparkHost).append(h('div', { class: 'sg-sparkrow', style: { borderTop: 'none' } }, h('span', {}), ...samples.map(s => h('div', { class: 'small muted' }, `${s.title} · ${s.episodes} eps`))),
      ...SPARK_STYLES.map(st => h('div', { class: 'sg-sparkrow' },
        h('div', { class: 'nm' }, h('span', {}, st.name), h('button', { class: 'small ghost', style: { width: 'fit-content' }, 'data-usesmall': st.id, onClick: () => { setSparkStyle(st.id); stamp(); } }, 'Use in Library')),
        ...samples.map(s => { const inst = s.installment_scores || (s.spark && s.spark.length ? [s.spark] : []);
          return st.classic ? spark(inst) : sparkGraph(st.id, inst, { height: st.compactH || 40 }); }))));
    stamp();
  }

  root.append(h('div', { class: 'page fade' },
    h('h1', {}, 'Graph styles'),
    h('p', { class: 'sub' }, `${STYLES.length - 1} new ways (plus your classic one) to draw episode scores, all on your own data. Every style keeps the same behaviour as the classic graph: hover for score + review text, click to open the episode, ✦ favourite scenes and ringed 9+ episodes. Nothing changes in the app until you press a "Use" button.`),
    h('div', { class: 'sg-top' }, h('label', { class: 'small muted' }, 'Show ', showSel), h('label', { class: 'small muted' }, 'Installment ', instSel), h('label', { class: 'small muted' }, 'Graph ', modeSel), tabs,
      h('button', { class: 'small ghost', onClick: () => { setEpisodeStyle('classic'); setSparkStyle('classic'); stamp(); } }, 'Reset both to Classic')),
    clicked, h('div', { class: 'mt' }, grid),
    h('div', { class: 'mt' }, card('Library thumbnails', 'the small graph on every Library card · four sample shows per style · only styles that stay readable when tiny', sparkHost))));
  drawTabs(); await load();
}
