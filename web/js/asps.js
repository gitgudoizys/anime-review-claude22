// Link the ASPs in each installment to the same category in its Average review.
import { h, clear, cssVar } from './ui.js';
import { get } from './api.js';
import { chartBox, CATEGORIES, CAT_SHORT } from './charts.js';
import { collapsible } from './views/common.js';
import { METRICS, trend, pearson, spearman, points, compareReview } from './asps-math.js';

const two = v => v == null ? '–' : v.toFixed(2);
const signed = v => v == null ? '–' : Math.abs(v) < .005 ? '0.00' : (v > 0 ? '+' : '') + two(v);
const reviewLink = (p, metric) => '#/show/' + encodeURIComponent(p.show) + '?' + new URLSearchParams({ installment: p.season, metric });
const metricHelp = {
  total: 'Each ASP counts once, regardless of sign. Dividing by episodes makes different lengths comparable.',
  net: 'Positive ASPs add one and negative ASPs subtract one. The result is divided by episodes.',
  count: 'Each ASP counts once, regardless of sign. Longer installments have more chances to earn ASPs.',
};
function select(label, options, onChange) {
  return h('select', { 'aria-label': label, style: { width: 'auto', maxWidth: '100%' }, onChange: e => onChange(e.target.value) },
    options.map(([v, l]) => h('option', { value: v }, l)));
}

function scatter(pts, fit, metric, category) {
  const box = chartBox(() => {
    const datasets = [{ data: pts, backgroundColor: cssVar('--accent'), pointRadius: 5, pointHitRadius: 8, clip: false }];
    if (fit) datasets.push({ data: fit.line, showLine: true, pointRadius: 0, pointHitRadius: 0,
      borderDash: [6, 4], borderWidth: 2, borderColor: cssVar('--accent2') });
    return { type: 'scatter', data: { datasets }, options: {
      onClick: (_, hits) => {
        const hit = hits.find(p => p.datasetIndex === 0);
        if (hit && pts[hit.index].show) location.hash = reviewLink(pts[hit.index], metric);
      },
      plugins: { legend: { display: false }, tooltip: { filter: i => i.datasetIndex === 0,
        callbacks: { label: ({ raw }) => [raw.installment, METRICS[metric] + ' · ' + two(raw.x), category + ' · ' + two(raw.y) + '/10'] } } },
      scales: { x: { title: { display: true, text: METRICS[metric] } },
        y: { min: 0, max: 10, title: { display: true, text: 'Average review score' } } },
    } };
  }, 'short');
  const canvas = box.querySelector('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', category + ' score vs ' + METRICS[metric] + ' across ' + pts.length + ' installments');
  return box;
}

function gaps(fit, metric) {
  const rows = fit.gaps.filter(p => Math.abs(p.gap) >= .005 && p.fitted >= 0 && p.fitted <= 10).slice(0, 3);
  if (!rows.length) return h('p', { class: 'small muted' }, 'No gaps to show within the rating scale.');
  return h('div', { class: 'mt' },
    h('h3', {}, 'Largest gaps from the trend'),
    h('div', { class: 'as-gap muted' }, ['Installment', 'Score', 'Trend', 'Gap'].map(v => h('span', {}, v))),
    rows.map(p => h('a', { class: 'as-gap', href: reviewLink(p, metric) },
      h('span', {}, p.installment), h('span', {}, two(p.y)), h('span', {}, two(p.fitted)),
      h('b', { style: { color: p.gap > 0 ? 'var(--accent)' : 'var(--accent2)' } }, signed(p.gap)))));
}

function linkSection(tables) {
  let metric = 'total', cat = CATEGORIES[0];
  const out = h('div'), list = h('div', { class: 'as-cats' }), help = h('p', { class: 'small muted' });
  const buttons = CATEGORIES.map(c => {
    const button = h('button', { class: 'small', onClick: () => { cat = c; draw(); } });
    list.append(button);
    return { c, button };
  });
  const draw = () => {
    help.textContent = metricHelp[metric];
    for (const { c, button } of buttons) {
      const pts = points(tables, metric, [c]), r = pearson(pts);
      button.setAttribute('aria-pressed', String(c === cat));
      button.title = c + ' · ' + pts.length + ' paired reviews';
      button.replaceChildren(h('span', {}, CAT_SHORT[c]),
        h('span', { class: 'as-rail' }, r == null ? null : h('i', { style: {
          left: 50 + 50 * Math.min(0, r) + '%', width: 50 * Math.abs(r) + '%',
          background: r < 0 ? 'var(--accent2)' : 'var(--accent)',
        } })), h('span', { class: 'mono' }, signed(r)));
    }
    const pts = points(tables, metric, [cat]), fit = trend(pts);
    const summary = !fit ? (pts.length < 3 ? 'At least three paired reviews are needed.' : 'Both measures need to vary.') :
      Math.abs(fit.r) < .2 ? 'There’s little linear association here.' :
      (metric === 'net' ? 'A higher net ASP rate tends' : 'More ASPs tend') + ' to go with ' + (fit.r > 0 ? 'higher' : 'lower') + ' scores.';
    out.querySelector('.chart-box')?.chart?.destroy();
    clear(out).append(
      h('div', { class: 'row between', 'aria-live': 'polite' }, h('b', {}, cat),
        h('span', { class: 'mono small' }, `Pearson r ${signed(fit?.r)} · Rank ρ ${signed(spearman(pts))} · n = ${pts.length}`)),
      h('p', { class: 'small muted' }, summary),
      ...(pts.length ? [scatter(pts, fit, metric, cat)] : []),
      ...(fit ? [gaps(fit, metric)] : []));
  };
  draw();
  return h('div', {},
    h('div', { class: 'row between' }, h('b', {}, 'How closely do ASPs track your category scores?'),
      select('ASP measure', Object.entries(METRICS), v => { metric = v; draw(); })),
    help,
    h('div', { class: 'as-analysis' },
      h('div', {}, h('h3', {}, 'Category · Pearson r'), list), out),
    h('p', { class: 'small muted' }, 'Each dot is one installment. The dashed line shows the trend for that category. Open a dot or gap to reread the review.'),
    h('details', { class: 'small raw' }, h('summary', {}, 'Reading the correlations'),
      h('p', {}, 'Pearson r measures how closely the scores follow a straight line. Rank ρ compares their order. +1 means they rise together, −1 means they move in opposite directions, and near zero means little association of that kind.'),
      h('p', {}, 'Only installments with ASPs and a matching category score in the Average review count toward n. Each counts once. A dash means fewer than three pairs or no variation.'),
      h('p', {}, 'Gap = your score minus the score on the line at the same ASP value. Small samples and several seasons of one show can sway the line. A gap alone cannot establish bias.')));
}

export function aspsCard() {
  const host = h('div');
  const card = collapsible('ASP rating trends', 'category scores from the Average review', host, { key: 'asps' });
  card.classList.add('mt');
  get('asps').then(tables => {
    if (!tables.length) { host.append(h('div', { class: 'muted' }, 'No ASP tables found in Furui.txt.')); return; }
    const notes = tables.flatMap(t => {
      const label = t.title + ' · ' + t.installment;
      const messages = t.mismatch.map(m => label + ' · ' + m);
      if (t.complete === false) messages.push(label + ' was skipped. Check for missing or repeated episode rows.');
      if (!Object.keys(t.cats).length) messages.push(label + (t.show ? ' has no matching category scores.' : ' has no matching show in Anime.txt.'));
      return messages;
    });
    host.append(linkSection(tables));
    if (notes.length) host.append(h('details', { class: 'small raw' }, h('summary', {}, 'Archive notes (' + notes.length + ')'),
      notes.map(n => h('p', {}, n))));
  }).catch(e => host.append(h('div', {}, 'Could not load ASPs: ' + e.message)));
  return card;
}

/** A review cannot influence its own comparison, even via another season. */
export function reviewComparison(archive, reviews, initialMetric) {
  let metric = Object.hasOwn(METRICS, initialMetric) ? initialMetric : 'total';
  let review = reviews[0];
  const measure = select('ASP measure', Object.entries(METRICS), m => { metric = m; draw(); });
  measure.value = metric;
  const body = h('div');
  const draw = () => {
    const rows = compareReview(archive, review, metric, CATEGORIES);
    clear(body);
    if (!rows.length) {
      body.append(h('p', { class: 'small muted' }, review.complete === false
        ? 'Add an aspsN row for each episode, including episodes with no ASPs. Check for duplicate episode numbers.'
        : 'No ASPs with matching Average review scores for this installment.'));
      return;
    }
    body.append(h('p', { class: 'small muted' }, metricHelp[metric]),
      h('div', { class: 'as-scroll' }, h('table', { class: 't as-t' },
        h('tr', {}, ['Category', 'Score', 'Trend', 'Gap', 'Pearson r', 'n'].map(label => h('th', {}, label))),
        rows.map(p => h('tr', {}, h('td', {}, p.category), h('td', {}, two(p.y)),
          p.reason ? h('td', { colSpan: 2, class: 'muted' }, p.reason) :
            [h('td', {}, two(p.fitted)), h('td', { class: 'mono' }, signed(p.gap))],
          h('td', {}, signed(p.r)), h('td', {}, p.n))))),
      h('p', { class: 'small muted' }, 'Trend uses the same category across n installments of other shows. A positive gap means you scored higher than that trend. Small samples or weak correlations make this comparison less reliable.'));
  };
  draw();
  return h('div', {}, h('div', { class: 'row between' },
    reviews.length > 1 ? select('ASP installment', reviews.map((t, i) => [i, t.installment]), i => { review = reviews[i]; draw(); }) : h('b', {}, review.installment),
    measure), body);
}

export async function aspsForShow(host, archive, name, installment, metric) {
  const all = await archive;
  const mine = all.filter(t => t.show === name && (!installment || t.installment === installment));
  if (!mine.length || !host.isConnected) return;
  host.append(collapsible('ASP rating trends', 'compared with other shows',
    reviewComparison(all, mine, metric), { key: 'asps-show' }));
}
