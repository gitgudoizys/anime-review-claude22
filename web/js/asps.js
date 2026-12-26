// Asps archive: per-category plus/minus tallies over episodes, linked to category and episode scores
import { h, clear, fmt, cssVar } from './ui.js';
import { get } from './api.js';
import { chartBox, CATEGORIES, CAT_SHORT } from './charts.js';
import { collapsible } from './views/common.js';
import { METRICS, stat, trend, pearson, spearman, ranks, points, agreement, episodePoints } from './asps-math.js';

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
  let metric = 'net', cat = CATEGORIES[0];
  const out = h('div'), list = h('div', { class: 'as-cats' });
  const signed = v => v == null ? '–' : (v > 0 ? '+' : '') + two(v);
  const active = c => c ? [c] : CATEGORIES;
  const selectMetric = select(Object.entries(METRICS), v => { metric = v; draw(); });
  selectMetric.setAttribute('aria-label', 'ASPS metric');
  const buttons = [...CATEGORIES, ''].map(c => {
    const button = h('button', { class: 'small', onClick: () => { cat = c; draw(); } });
    list.append(button);
    return { c, button };
  });
  const draw = () => {
    for (const { c, button } of buttons) {
      const pts = points(tables, metric, active(c)), r = pearson(pts);
      button.setAttribute('aria-pressed', String(c === cat));
      button.title = (c || 'All categories pooled') + ' · ' + pts.length + ' pairs';
      button.replaceChildren(h('span', {}, CAT_SHORT[c] || 'All pooled'),
        h('span', { class: 'as-rail' }, h('i', { style: {
          left: 50 + 50 * Math.min(0, r) + '%', width: 50 * Math.abs(r) + '%',
          background: r < 0 ? 'var(--accent2)' : 'var(--accent)',
        } })), h('span', { class: 'mono' }, signed(r)));
    }
    const pts = points(tables, metric, active(cat)), fit = trend(pts), r = pearson(pts);
    const agree = agreement(tables, metric, CATEGORIES);
    const avg = agree.length ? agree.reduce((sum, x) => sum + x.r, 0) / agree.length : null;
    const direction = Math.abs(r) < .2 ? 'There’s little linear association here.' :
      'Higher values tend to go with ' + (r > 0 ? 'higher' : 'lower') + ' scores.';
    const summary = !fit ? (pts.length < 3 ? 'At least three paired scores are needed.' : 'Both measures need to vary.') :
      direction + (pts.length < 10 ? ' A few more reviews could change this substantially.' : '');
    const datasets = [{ data: pts, backgroundColor: cssVar('--accent'), pointRadius: 5, pointHitRadius: 8 }];
    if (fit) datasets.push({ data: fit.line, showLine: true, pointRadius: 0, borderDash: [6, 4], borderWidth: 2, borderColor: cssVar('--accent2') });
    out.querySelector('.chart-box')?.chart?.destroy();
    clear(out).append(
      h('div', { class: 'row between', 'aria-live': 'polite' }, h('b', {}, cat || 'All categories pooled'),
        h('span', { class: 'mono small' }, `Pearson r ${signed(r)} · Rank ρ ${signed(spearman(pts))} · n = ${pts.length}`)),
      h('p', { class: 'small muted' }, summary, cat ? '' : ' Mixing categories can hide differences in how you score each one.'),
      chartBox(() => ({ type: 'scatter', data: { datasets }, options: {
        onClick: (_, hits) => {
          const hit = hits.find(p => p.datasetIndex === 0);
          if (hit && pts[hit.index].show) location.hash = '#/show/' + encodeURIComponent(pts[hit.index].show);
        },
        plugins: { legend: { display: false }, tooltip: { filter: i => i.datasetIndex === 0,
          callbacks: { label: i => [i.raw.label, `${two(i.raw.x)} → score ${two(i.raw.y)}`] } } },
        scales: { x: { title: { display: true, text: METRICS[metric] } },
          y: { suggestedMin: 0, suggestedMax: 10, title: { display: true, text: 'Category score' } } },
      } }), 'short'),
      h('div', { class: 'as-gaps' }),
      h('details', { class: 'small mt' }, h('summary', {}, 'Category rankings within each installment'),
        h('p', { class: 'muted' }, `Average rank correlation across all categories · ${two(avg)}. +1 means identical order and −1 means reversed.`),
        table(['Installment', 'Rank ρ'], agree.sort((a, b) => b.r - a.r).map(x =>
          h('tr', {}, h('td', {}, x.name), h('td', { style: { background: heat(x.r, 1) } }, two(x.r)))))));
    if (!cat || !fit) return;
    const gaps = fit.gaps.filter(p => Math.abs(p.gap) >= .005).slice(0, 3);
    out.querySelector('.as-gaps').append(h('h3', { class: 'mt' }, 'Largest gaps from your trend'),
      h('div', { class: 'small muted' }, gaps.length ? 'The dashed line summarizes your past scores. Compare your score with the trend at the same ASPS value. Select a gap to revisit the review.' : 'All scores follow the line within rounding.'),
      ...gaps.map(p => h('a', { class: 'as-gap', href: '#/show/' + encodeURIComponent(p.show) },
        h('span', {}, p.installment),
        h('span', { class: 'mono' }, two(p.y) + ' vs ' + two(p.fitted)),
        h('b', { style: { color: p.gap > 0 ? 'var(--accent)' : 'var(--accent2)' } }, signed(p.gap)))));
  };
  draw();
  const eps = episodePoints(tables);
  return h('div', {}, h('div', { class: 'row between' }, h('h2', {}, 'ASPS vs category score'), selectMetric),
    h('p', { class: 'small muted' }, 'Each dot pairs one installment’s ASPS with its category score. Pick a category to inspect it. Bars run from −1 to +1, with zero in the middle.'),
    h('div', { class: 'as-analysis' }, list, out),
    h('details', { class: 'small mt' }, h('summary', {}, 'Compare all ASPS metrics'),
      table(['Category', ...Object.values(METRICS)], [...CATEGORIES, ''].map(c =>
        h('tr', {}, h('td', {}, c || 'All pooled'), Object.keys(METRICS).map(m => {
          const pts = points(tables, m, active(c)), r = pearson(pts);
          return h('td', { style: { background: heat(r, 1) } }, two(r), ' (n=', pts.length, ')');
        })))),
      h('p', {}, 'Episode scores vs. net ASPS across all categories · r = ', two(pearson(eps)), ` over ${eps.length} episodes.`)));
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
    host.append(linkSection(tables), h('h2', { class: 'mt' }, 'Episode tallies'), select([['', 'All shows (average)'], ...titles.map(t => [t, t])], show), body, ...notes.map(n => h('p', { class: 'small muted' }, n)));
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
