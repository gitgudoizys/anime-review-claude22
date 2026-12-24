// Markov chain over consecutive episode scores (within an installment), all shows vs one show
import { h, clear } from './ui.js';
import { get } from './api.js';

const STATES = [['<3.5', 0], ['3.5–4', 3.5], ['4–5', 4], ['5–6', 5], ['6–8', 6], ['8–9', 8], ['9–10', 9]];
const N = STATES.length, sum = a => a.reduce((s, v) => s + v, 0), pct = v => (v * 100).toFixed(1) + '%';
const state = s => STATES.reduce((k, [, lo], i) => s >= lo ? i : k, 0);

function counts(data) {
  const C = STATES.map(() => Array(N).fill(0)), f = Array(N).fill(0);
  data.forEach(d => d.installments.forEach(i => {
    const q = i.scores.filter(x => x != null).map(state);
    q.forEach((s, k) => { f[s]++; if (k) C[q[k - 1]][s]++; });
  }));
  return { C, f, n: sum(f) };
}
// each row is blended with `weight` pseudo-transitions of the prior, so unseen states still lead somewhere
const chain = (C, prior, weight) => C.map((row, i) => { const n = sum(row); return row.map((c, j) => (c + weight * prior[i][j]) / (n + weight)); });
function steady(P) {
  let v = Array(N).fill(1 / N);
  for (let k = 0; k < 600; k++) v = v.map((_, j) => v.reduce((s, x, i) => s + x * P[i][j], 0));
  return v;
}

export function markovCard(shows) {
  const host = h('div', { class: 'card' }, h('h2', {}, 'Markov chain'), h('div', { class: 'muted small' }, 'Counting transitions…'));
  Promise.all(shows.map(s => get('show', { name: s.name }))).then(data => build(host, data)).catch(e => host.append(h('div', {}, 'Could not load: ' + e.message)));
  return host;
}

function build(host, data) {
  const all = counts(data), share = all.f.map(x => x / all.n);
  const P = chain(all.C, STATES.map(() => share), 0.01), base = steady(P);
  const out = h('div');
  const pick = h('select', { style: { width: 'auto', maxWidth: '100%' }, onChange: () => draw() }, h('option', { value: '' }, 'All episodes'),
    data.map((d, k) => [d.title, k]).sort((a, b) => a[0].localeCompare(b[0])).map(([t, k]) => h('option', { value: String(k) }, t)));
  function draw() {
    const one = pick.value === '' ? null : counts([data[+pick.value]]);
    const M = one ? chain(one.C, P, 1) : P, v = one ? steady(M) : base, C = one ? one.C : all.C;
    const top = v[N - 1], diff = (top - base[N - 1]) * 100;
    clear(out).append(
      h('p', {}, 'Long-run chance of a 9+ episode: ', h('b', {}, pct(top)),
        one ? h('span', { class: 'small', style: { color: diff >= 0 ? 'var(--good)' : 'var(--bad)' } }, ` ${diff >= 0 ? '▲' : '▼'} ${Math.abs(diff).toFixed(1)} points vs all episodes (${pct(base[N - 1])})`) : null),
      h('div', { class: 'mk-grid' }, h('span', { class: 'muted' }, 'from \\ to'), STATES.map(([l]) => h('b', {}, l)),
        M.map((row, i) => [h('b', {}, STATES[i][0]), row.map((p, j) => h('span', { title: `${C[i][j]} of ${sum(C[i])} observed transitions`, style: { background: `rgba(168,85,247,${0.08 + p * 0.85})` } }, Math.round(p * 100) + '%'))])),
      h('h3', { class: 'mt' }, 'Steady state'),
      h('div', {}, STATES.map(([l], i) => {
        const d = (v[i] - base[i]) * 100;
        return h('div', { class: 'mk-row' }, h('b', {}, l),
          h('div', {}, h('div', { class: 'bar' }, h('i', { style: { width: pct(v[i]), background: '#a855f7' } })),
            one ? h('div', { class: 'mk-base', title: 'all episodes' }, h('i', { style: { width: pct(base[i]) } })) : null),
          h('span', {}, pct(v[i])),
          h('span', { style: { color: !one ? 'transparent' : d >= 0 ? 'var(--good)' : 'var(--bad)' } }, `${d >= 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}`));
      })),
      h('p', { class: 'small muted' }, one ? `Thick bar: this show (${one.n} episodes, blended lightly with your overall habits). Thin bar: all episodes.` : `${all.n} episodes. Read a row as: after a score in this band, where does the next episode land?`));
  }
  clear(host).append(h('h2', {}, 'Markov chain'), pick, out); draw();
}
