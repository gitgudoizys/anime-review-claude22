// Asps archive: per-category plus/minus tallies over episodes, linked to category and episode scores
import { h, clear, fmt } from './ui.js';
import { get } from './api.js';
import { chartBox, CATEGORIES } from './charts.js';
import { collapsible } from './views/common.js';
import { METRICS, stat, pearson, spearman, ranks, points, agreement, episodePoints } from './asps-math.js';

const two = v => v == null ? '–' : (+v).toFixed(2);
const heat = (v, scale = 2) => v ? `rgba(${v > 0 ? '34,197,94' : '244,63,94'},${0.12 + 0.6 * Math.min(1, Math.abs(v) / scale)})` : 'transparent';
const table = (head, rows) => h('div', { class: 'as-scroll' }, h('table', { class: 't as-t' }, h('tr', {}, head.map(c => h('th', {}, c))), rows));
const select = (options, onChange) => h('select', { style: { width: 'auto', maxWidth: '100%' }, onChange: e => onChange(e.target.value) }, options.map(([v, l]) => h('option', { value: v }, l)));

/** Category summary + category × episode map. `average` pools all shows by stage of the run. */
function panel(tables, average) {
  const eps = tables.flatMap(t => t.episodes);
  const rows = CATEGORIES.map(c => {
    const scored = tables.filter(t => t.cats[c] != null), w = scored.reduce((s, t) => s + t.episodes.length, 0);
    return { c, ...stat(eps, c), score: w ? scored.reduce((s, t) => s + t.cats[c] * t.episodes.length, 0) / w : null };
  });
  const both = rows.filter(r => r.score != null), a = ranks(both.map(r => r.net)), s = ranks(both.map(r => r.score));
  const columns = average
    ? Array.from({ length: 10 }, (_, k) => ({ label: `${k * 10}%`, eps: tables.flatMap(t => t.episodes.filter((_, i) => Math.floor(i / t.episodes.length * 10) === k)) }))
    : tables.flatMap(t => t.episodes.map((e, i) => ({ label: `${tables.length > 1 ? t.installment.replace('Season ', 'S') + ' ' : ''}${i + 1}`, eps: [e], score: t.scores[i] })));
  return h('div', {},
    table(['Category', '+', '−', 'net / ep', '% plus', 'score', 'asps rank', 'score rank'], rows.map(r => {
      const k = both.indexOf(r);
      return h('tr', {}, [r.c, r.p, r.m].map(v => h('td', {}, v)), h('td', { style: { background: heat(r.net, 1) } }, two(r.net)),
        [r.share == null ? '–' : Math.round(r.share) + '%', r.score == null ? '–' : two(r.score), k < 0 ? '–' : a[k], k < 0 ? '–' : s[k]].map(v => h('td', {}, v)));
    })),
    h('h3', { class: 'mt' }, average ? 'Across the run (average net per episode, by how far in)' : 'Episode map (pluses / minuses)'),
    table(['', ...columns.map(c => c.label)], [
      ...CATEGORIES.map(c => h('tr', {}, h('td', {}, c), columns.map(col => {
        const x = stat(col.eps, c);
        return h('td', { style: { background: heat(x.net) }, title: `${x.p} plus, ${x.m} minus` }, !x.p && !x.m ? '' : average ? x.net.toFixed(1) : `${x.p}/${x.m}`);
      }))),
      average ? null : h('tr', {}, h('td', {}, h('b', {}, 'Episode score')), columns.map(c => h('td', {}, c.score == null ? '' : fmt(c.score))))]));
}

function linkSection(tables) {
  let metric = 'net', cat = '';
  const out = h('div');
  const draw = () => {
    const cats = cat ? [cat] : CATEGORIES, pts = points(tables, metric, cats), agree = agreement(tables, metric, CATEGORIES);
    const avg = agree.reduce((s, x) => s + x.r, 0) / (agree.length || 1), eps = episodePoints(tables);
    out.querySelector('.chart-box')?.chart?.destroy();   // free the old plot before redrawing
    clear(out).append(
      h('p', {}, 'Correlation r = ', h('b', {}, two(pearson(pts))), ` · rank correlation ${two(spearman(pts))} · ${pts.length} points`),
      chartBox(() => ({ type: 'scatter', data: { datasets: [{ data: pts, backgroundColor: '#a855f7', pointRadius: 4 }] },
        options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: i => `${pts[i.dataIndex].label}: ${two(pts[i.dataIndex].x)} → ${pts[i.dataIndex].y}` } } },
          scales: { x: { title: { display: true, text: METRICS[metric] } }, y: { title: { display: true, text: 'category score' } } } } }), 'short'),
      h('h3', { class: 'mt' }, 'Which asps number tracks each category’s score? (r)'),
      table(['Category', ...Object.values(METRICS), 'n'], ['', ...CATEGORIES].map(c => {
        const cs = c ? [c] : CATEGORIES;
        return h('tr', {}, h('td', {}, c || h('b', {}, 'All categories')), Object.keys(METRICS).map(m => { const r = pearson(points(tables, m, cs)); return h('td', { style: { background: heat(r, 1) } }, two(r)); }),
          h('td', {}, points(tables, 'net', cs).length));
      })),
      h('h3', { class: 'mt' }, `Do the two category rankings agree? Average ${two(avg)}`),
      h('p', { class: 'small muted' }, `+1 = same order by ${METRICS[metric]} as by score, 0 = unrelated, −1 = reversed.`),
      table(['Installment', 'rank correlation'], agree.sort((a, b) => b.r - a.r).map(x => h('tr', {}, h('td', {}, x.name), h('td', { style: { background: heat(x.r, 1) } }, two(x.r))))),
      h('p', { class: 'mt' }, 'Episode level: an episode’s net asps (all categories) against its score gives r = ', h('b', {}, two(pearson(eps))), ` over ${eps.length} episodes.`));
  };
  const box = h('div', {}, h('h2', { class: 'mt' }, 'Asps vs category score'),
    h('div', { class: 'row', style: { gap: '8px' } }, select(Object.entries(METRICS), v => { metric = v; draw(); }),
      select([['', 'All categories'], ...CATEGORIES.map(c => [c, c])], v => { cat = v; draw(); })), out);
  draw();
  return box;
}

export function aspsCard() {
  const host = h('div');
  const card = collapsible('Asps archive', 'per-episode pluses and minuses against category scores', host, { key: 'asps' });
  card.classList.add('mt');
  get('asps').then(tables => {
    if (!tables.length) { host.append(h('div', { class: 'muted' }, 'Furui.txt was not found.')); return; }
    const body = h('div'), titles = [...new Set(tables.map(t => t.title))].sort();
    const show = v => clear(body).append(panel(v ? tables.filter(t => t.title === v) : tables, !v));
    const notes = [...tables.filter(t => !t.show).map(t => `${t.title} (${t.installment}, ${t.episodes.length} eps) isn’t matched to a show in Anime.txt, so it has no scores.`),
      ...tables.flatMap(t => t.mismatch.map(m => `${t.title} · ${t.installment}: ${m} (rows used).`))];
    host.append(select([['', 'All shows (average)'], ...titles.map(t => [t, t])], show), body, linkSection(tables), ...notes.map(n => h('p', { class: 'small muted' }, n)));
    show('');
  }).catch(e => host.append(h('div', {}, 'Could not load: ' + e.message + ' (restart the program after updating).')));
  return card;
}

/** Library: the same map for one show, whole or per installment. */
export function aspsForShow(page, name) {
  get('asps').then(all => {
    const mine = all.filter(t => t.show === name);
    if (!mine.length || !page.isConnected) return;   // the reader may have moved on
    const body = h('div');
    const show = v => clear(body).append(panel(v === '' ? mine : [mine[+v]], false));
    const card = collapsible('Asps', '', [select([...(mine.length > 1 ? [['', 'Whole show']] : [['0', mine[0].installment]]), ...(mine.length > 1 ? mine.map((t, k) => [String(k), t.installment]) : [])], show), body], { key: 'asps-show' });
    card.classList.add('mt');
    page.append(card);
    show(mine.length > 1 ? '' : '0');
  }).catch(() => {});
}
