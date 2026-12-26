import { h, clear, fmt, scorePill, scoreColor, enterNext, field } from '../ui.js';
import { get } from '../api.js';
import { chartBox, CATEGORIES, pal, destroyCharts } from '../charts.js';
import { fluidRadar } from '../radar.js';
import { tugow } from '../tugow.js';
import { closePanel } from '../components.js';
import { DotPlot } from '../dotplot.js';
import { card, loading } from './common.js';

export async function calibrate(root, params) {
  const tab = params.get('tab') || 'ladder';
  const shows = await get('shows');
  clear(root);
  const body = h('div', {});
  const tabs = ['ladder|Rating ladder', 'compare|Compare shows', 'search|Look something up'];
  root.append(h('div', { class: 'page fade' }, h('h1', {}, 'Calibrate'), h('p', { class: 'sub' }, 'Before you commit to a number: what did you give similar shows? (This replaces the old "close to X" screens and search mode.)'),
    h('div', { class: 'tabs' }, tabs.map(t => { const [k, l] = t.split('|'); return h('a', { class: 'tab' + (tab === k ? ' on' : ''), href: '#/calibrate?tab=' + k, style: { textDecoration: 'none' } }, l); })), body));
  if (tab === 'ladder') await ladderTab(body);
  else if (tab === 'compare') compareTab(body, shows);
  else searchTab(body, shows);
}

// ------------------------------------------------------------------ rating ladder: everything, then zoom to your score
const TONE = { higher: '#4ade80', lower: '#f87171', near: '#fbbf24' };
async function ladderTab(body) {
  const rows = await get('ratings');
  const count = {}; rows.forEach(r => { if (!r.overall) count[r.show] = (count[r.show] || 0) + 1; });
  rows.forEach(r => { r.n_installments = Math.max(1, count[r.show] || 0); });   // the Average row is not a season
  const score = h('input', { type: 'number', step: '0.05', min: 0, max: 10, placeholder: 'type a score…', style: { fontSize: '22px', fontWeight: 700, width: '190px' } });
  const thr = h('input', { type: 'range', min: 0.25, max: 2.5, step: 0.25, value: 1 }), thrLabel = h('b', {}, '1');
  const inst = h('input', { type: 'checkbox', checked: true });
  const only = h('input', { type: 'checkbox' });
  const lows = rows.map(r => r.score), full = { x0: Math.floor(Math.min(...lows) * 2) / 2 - 0.25, x1: Math.ceil(Math.max(...lows) * 2) / 2 + 0.25 };
  // "temporarily hidden" titles: click a name in the graph to hide it, click it in the Nearby list (or
  // Unhide all) to bring it back
  const hidden = new Set();
  const keyOf = (r) => `${r.show}::${r.installment}`;
  const plot = new DotPlot({ height: 370, mode: 'line', labelSpan: 3.8, onClick: (p) => { location.hash = '#/show/' + encodeURIComponent(p.data.show); },
    onLabel: (p) => { hidden.add(keyOf(p.data)); update(); } });
  const list = closePanel({ threshold: 1, ladder: false, isHidden: (r) => hidden.has(keyOf(r)), onUnhide: (r) => { hidden.delete(keyOf(r)); update(); } });
  const status = h('div', { class: 'small muted' });
  const unhideBtn = h('button', { class: 'ghost', disabled: true, onClick: () => { hidden.clear(); update(); } }, 'Unhide all');
  let lastTarget = 'init';

  // "only single installments": seasons of multi-season shows, plus the averages of one-season shows
  const rowVisible = (r) => only.checked ? (!r.overall || r.n_installments === 1) : (r.overall || inst.checked);
  // every dot is the same size, except series averages: a one-season show's average grows 1.5x (so it
  // stands out from the single installments), and the average of a 3+ season show has its diameter
  // tripled with the season count (one season = 1.5x, three seasons = 3x the old 3-season size, …)
  const dotR = (r) => r.overall ? 4.5 + 1.5 * (r.n_installments - 1) : 4.5;
  const build = (t, th) => rows.filter(rowVisible).filter(r => !hidden.has(keyOf(r))).map(r => {
    const diff = t == null ? null : r.score - t, within = t == null || Math.abs(diff) <= th;
    const tone = diff == null ? null : Math.abs(diff) < 0.5 ? 'near' : diff <= -0.5 ? 'lower' : 'higher';
    return { x: r.score, r: dotR(r), tier: r.overall ? r.n_installments : 1, fill: tone ? TONE[tone] : scoreColor(r.score), opacity: within ? 1 : 0.22, prio: r.overall ? 2 : 1, bold: r.overall,
      z: r.overall ? 2 : 1, label: within ? (r.overall ? r.title : `${r.title} · ${r.installment}`) : null, title: `${r.show} — ${r.installment}: ${r.score} — click the name to hide it`, data: r };
  });
  const update = () => {
    const t = parseFloat(score.value), th = +thr.value, target = isNaN(t) ? null : t;
    thrLabel.textContent = th;
    const marks = target == null ? [] : [{ type: 'band', x0: target - th, x1: target + th }, { type: 'vline', x: target, label: `your score ${fmt(target)}` }];
    plot.set(build(target, th), marks);
    const dom = target == null ? full : { x0: target - th - 0.35, x1: target + th + 0.35 };
    plot.setDomain(dom, lastTarget !== 'init'); lastTarget = target;
    list.update(target, th);
    unhideBtn.disabled = hidden.size === 0;
    unhideBtn.textContent = hidden.size ? `Unhide all (${hidden.size})` : 'Unhide all';
    status.textContent = target == null ? (only.checked
      ? `${rows.filter(rowVisible).length} dots — seasons of multi-season shows and averages of one-season shows. Type a score and the graph zooms in on it.`
      : `${new Set(rows.map(r => r.show)).size} shows — multi-season averages are bigger and sit above the rest. Type a score and the graph zooms in on it.`) + (hidden.size ? ` ${hidden.size} title${hidden.size === 1 ? '' : 's'} hidden.` : '') : (hidden.size ? `${hidden.size} title${hidden.size === 1 ? '' : 's'} hidden — Unhide all or click one in the Nearby list.` : '');
  };
  score.addEventListener('input', update); thr.addEventListener('input', update); inst.addEventListener('change', update); only.addEventListener('change', update);
  score.addEventListener('keydown', (e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); score.value = ((parseFloat(score.value) || 7.5) + (e.key === 'ArrowUp' ? 0.05 : -0.05)).toFixed(2); update(); } });
  const legend = h('div', { class: 'legend' },
    h('span', {}, h('i', { class: 'tagdot', style: { background: scoreColor(5), borderRadius: '50%', width: '9px', height: '9px' } }), 'every rating · single installments'),
    h('span', {}, h('i', { class: 'tagdot', style: { background: scoreColor(5), borderRadius: '50%', width: '13.5px', height: '13.5px' } }), 'multi-season average (grows with seasons, stacked on top)'),
    h('span', { class: 'tone-higher' }, '● higher than yours'), h('span', { class: 'tone-near' }, '● near'), h('span', { class: 'tone-lower' }, '● lower'),
    h('span', { class: 'muted' }, 'click a name in the graph to hide that title'));
  body.append(card('Where does this score sit?', '↑/↓ nudges the score', h('div', { class: 'row mb', style: { gap: '24px', alignItems: 'flex-end' } }, field('Score', score), field('Range ±', h('div', { class: 'row' }, thr, thrLabel)),
    h('label', { class: 'chk', style: { paddingBottom: '9px' } }, inst, 'include single installments'), h('label', { class: 'chk', style: { paddingBottom: '9px' } }, only, 'only single installments'),
    h('button', { class: 'ghost', onClick: () => { score.value = ''; update(); } }, 'Show all'), unhideBtn),
    plot.el, h('div', { class: 'row between mt' }, status, legend)), h('div', { class: 'mt' }, card('Nearby', 'titles hidden from the graph are struck through — click them to put them back', list)));
  update(); score.focus();
}

// ------------------------------------------------------------------ compare shows (any subset of seasons)
let towPick = null;   // which pick holds the left end of the ropes

function compareTab(body, shows) {
  const entries = []; let uid = 0; const cache = {};
  const out = h('div', { class: 'mt' });
  const q = h('input', { placeholder: 'Add a show (type to filter, Enter to add)…', list: 'showlist' });
  const dl = h('datalist', { id: 'showlist' }, shows.map(s => h('option', { value: s.name })));
  const list = h('div', { class: 'col' });
  const add = async () => {
    const s = shows.find(x => x.name.toLowerCase() === q.value.trim().toLowerCase()); if (!s || entries.length >= 6) return;
    q.value = ''; const data = cache[s.name] ||= await get('show', { name: s.name });
    entries.push({ id: ++uid, data, sel: new Set(data.installments.map(i => i.installment)) }); drawList(); render();
  };
  q.addEventListener('change', add); q.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });

  const color = (e) => pal(entries.indexOf(e));
  const chosen = (e) => e.data.installments.filter(i => e.sel.has(i.installment));
  const isAll = (e) => e.sel.size === e.data.installments.length;
  const label = (e) => e.data.title + (isAll(e) ? '' : ` (${chosen(e).map(i => i.installment).join(' + ')})`);

  function drawList() {
    clear(list).append(...entries.map((e) => h('div', { class: 'pick', style: { borderLeft: `4px solid ${color(e)}` } },
      h('div', { class: 'row between' }, h('b', { style: { color: color(e) } }, e.data.title), h('button', { class: 'ghost small', onClick: () => { entries.splice(entries.indexOf(e), 1); drawList(); render(); } }, '✕ remove')),
      h('div', { class: 'row', style: { gap: '6px', marginTop: '8px' } }, h('span', { class: 'small muted' }, 'Compare:'),
        h('button', { class: 'chip' + (isAll(e) ? ' on' : ''), onClick: () => { e.sel = new Set(e.data.installments.map(i => i.installment)); drawList(); render(); } }, 'whole show'),
        ...e.data.installments.map(i => h('button', { class: 'chip' + (e.sel.has(i.installment) ? ' on' : ''), title: `${i.episodes} episodes · official ${i.score}`, onClick: () => {
          if (e.sel.has(i.installment)) { if (e.sel.size > 1) e.sel.delete(i.installment); } else e.sel.add(i.installment); drawList(); render(); } }, i.installment))))));
  }

  function render() {
    destroyCharts(); clear(out);
    if (!entries.length) { out.append(h('div', { class: 'empty' }, 'Pick up to six shows. For each one you can tick just the seasons you want — you can even add the same show twice to compare its Season 1 with its Season 2.')); return; }
    const curves = entries.map(e => ({ e, scores: chosen(e).flatMap(i => i.scores) }));
    const yMin = Math.max(0, Math.floor(Math.min(...curves.flatMap(c => c.scores), 10)) - 1);
    const radarSets = [], noCats = [];
    entries.forEach((e) => {
      const cats = e.data.average?.categories || {}; const names = new Set(chosen(e).map(i => i.installment));
      const secs = Object.entries(cats).filter(([lab]) => isAll(e) || names.has(lab)).map(([, v]) => v);
      const vals = {}; CATEGORIES.forEach(c => { const v = secs.map(x => x[c]?.score).filter(x => x != null); if (v.length) vals[c] = +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2); });
      if (Object.keys(vals).length) {
        const texts = {};
        CATEGORIES.forEach(c => {
          const t = Object.entries(cats).filter(([lab, v]) => (isAll(e) || names.has(lab)) && v[c]?.text).map(([lab, v]) => `${lab}: ${v[c].text}`);
          if (t.length) texts[c] = t.join('\n\n');
        });
        const parts = {};
        CATEGORIES.forEach(c => { parts[c] = Object.entries(cats).filter(([lab, v]) => (isAll(e) || names.has(lab)) && v[c]?.text).map(([lab, v]) => [lab, v[c].text]); });
        radarSets.push({ title: e.data.title, parts, label: label(e), short: isAll(e) ? e.data.title : chosen(e).map(i => i.installment).join(' + '), values: vals, color: color(e), texts });
      } else noCats.push(label(e));
    });
    const rows = h('div', { class: 'col', style: { minWidth: '0' } });
    const radar = radarSets.length ? fluidRadar(radarSets, { onToggle: () => renderRows() }) : null;
    // the first show still visible is the baseline; the others are compared against it
    function renderRows() {
      const visible = radarSets.filter(s => !radar.isHidden(s.label));
      const first = visible.find(s => s.label === towPick) || visible[0];
      const rest = visible.filter(s => s !== first);
      clear(rows).append(h('h3', {}, 'Category tug-of-war'));
      if (!first) { rows.append(h('div', { class: 'muted' }, 'Everything is hidden. Click a name under the radar to bring it back.')); return; }
      rows.append(h('p', { class: 'small muted' },
          rest.length === 1 ? `${first.label} pulls the left end, ${rest[0].label} the right — every rope settles toward the stronger category.`
        : rest.length ? `${first.label} holds the left end of every rope; each other pick gets one rope per category.`
        : `${first.label} — add a second show to start the tug-of-war.`),
        visible.length > 2 ? h('div', { class: 'row small mb', style: { flexWrap: 'wrap', gap: '6px' } }, h('span', { class: 'muted' }, 'Compare from:'),
          visible.map(s => h('button', { class: 'small', 'aria-pressed': String(s === first), style: { color: s.color, borderColor: s === first ? s.color : 'var(--border)', borderWidth: '2px', fontWeight: s === first ? '700' : '400' }, onClick: () => { towPick = s.label; renderRows(); } }, s.label))) : '',
        tugow(first, rest));
    }
    if (radar) renderRows();
    out.append(h('div', { class: 'card scroll-x' }, h('table', { class: 't' }, h('tr', {}, ['Show / seasons', 'Score', 'Episodes', 'Mean ep.', 'σ', '9+', '10s', 'Music', 'Days', 'Pace'].map(t => h('th', {}, t))),
      entries.map((e) => {
        const ins = chosen(e), sc = ins.flatMap(i => i.scores), n = sc.length, eps = ins.reduce((a, i) => a + (i.episodes || 0), 0);
        const m = sc.reduce((a, b) => a + b, 0) / (n || 1), sd = Math.sqrt(sc.reduce((a, b) => a + (b - m) ** 2, 0) / (n || 1));
        const score = isAll(e) ? e.data.rating : ins.reduce((a, i) => a + (i.score || 0) * (i.episodes || 0), 0) / (eps || 1);
        const tr = ins.flatMap(i => i.tracks), days = ins.map(i => i.history.days);
        const dsum = days.every(x => x != null) ? days.reduce((a, b) => a + b, 0) : null;
        return h('tr', {}, h('td', { style: { color: color(e), fontWeight: 700 } }, h('a', { href: '#/show/' + encodeURIComponent(e.data.name), style: { color: 'inherit' } }, e.data.title), isAll(e) ? null : h('div', { class: 'small muted', style: { fontWeight: 400 } }, ins.map(i => i.installment).join(' + '))),
          h('td', {}, scorePill(score), isAll(e) ? null : h('div', { class: 'small muted' }, 'episode-weighted')), h('td', {}, eps), h('td', {}, fmt(m)), h('td', {}, fmt(sd)),
          h('td', {}, `${ins.reduce((a, i) => a + i.nine_plus.length, 0)} (${fmt(ins.reduce((a, i) => a + i.nine_plus.length, 0) / (eps || 1) * 100, 0)}%)`), h('td', {}, ins.reduce((a, i) => a + i.tens.length, 0)),
          h('td', {}, tr.length ? `${tr.length} tracks · mean ${fmt(tr.reduce((a, t) => a + t.rating, 0) / tr.length)}` : '–'), h('td', {}, dsum ?? '–'), h('td', {}, dsum ? `${fmt(eps / dsum)} eps/day` : '–'));
      }))));
    out.append(
      h('div', { class: 'mt' }, card('Episode curves', 'x = how far through the selected episodes', chartBox(() => ({
        type: 'line', data: { datasets: curves.map((c) => ({ label: label(c.e), data: c.scores.map((s, k) => ({ x: +(((k + 1) / c.scores.length) * 100).toFixed(1), y: s })), borderColor: color(c.e), backgroundColor: color(c.e), tension: 0.3, pointRadius: 2.5, borderWidth: 2 })) },
        options: { parsing: false, layout: { padding: { right: 10, top: 8 } }, scales: { x: { type: 'linear', min: 0, max: 100, title: { display: true, text: '% of runtime' } }, y: { min: yMin, max: 10.5, ticks: { callback: v => v > 10 ? '' : v } } }, plugins: { legend: { position: 'bottom' } }, interaction: { mode: 'nearest', intersect: false } } }), 'tall'))));
    const profile =
      card('Category profile', 'Average review, only the picked seasons', radarSets.length
        ? h('div', { class: 'grid g2' }, h('div', { style: { minWidth: '0' } }, radar.node, noCats.length ? h('p', { class: 'small muted' }, 'No category scores stored for: ' + noCats.join(', ')) : null), rows)
        : h('div', { class: 'empty' }, 'None of the picked seasons has category scores (Main / Story / …) stored.'));
    profile.classList.add('mt'); out.append(profile);
  }
  body.append(card('Compare shows', 'any show, any seasons', h('div', { class: 'row' }, h('div', { class: 'grow' }, q, dl), h('button', { onClick: add }, 'Add')), h('div', { class: 'mt' }, list)), out);
  render(); q.focus();
}

function searchTab(body, shows) {
  const q = h('input', { placeholder: 'In/Spectre; Season 1; Review      (Series; Installment; Column)', list: 'showlist2', style: { fontFamily: 'var(--mono)' } });
  const dl = h('datalist', { id: 'showlist2' }, shows.map(s => h('option', { value: s.name + '; ' })));
  const out = h('pre', { class: 'block', style: { minHeight: '120px', maxHeight: '60vh', overflow: 'auto' } }, 'Results appear here.');
  const examples = h('div', { class: 'small muted' }, 'Columns: Score, Episodes, Ratings, Arcs, 9+ Episodes, 10/10 Episodes, Music, Favourite Scenes, Review, History. "Average" works as an installment. Reviews and music are shown unwound (one {episode} / one track per line).');
  const run = async () => {
    const parts = q.value.split(/;\s*/); if (parts.length < 3) { out.textContent = 'Use the form  Series; Installment; Column'; return; }
    const header = parts.pop(), inst = parts.pop(), series = parts.join('; ');
    try { out.textContent = (await get('field', { series, installment: inst, header })).text; } catch (e) { out.textContent = e.message; }
  };
  q.addEventListener('keydown', e => { if (e.key === 'Enter') run(); });
  body.append(card('Search mode', 'press Enter', h('div', { class: 'col' }, h('div', { class: 'row' }, h('div', { class: 'grow' }, q, dl), h('button', { class: 'primary', onClick: run }, 'Look up')), examples, out)));
  q.focus();
}
