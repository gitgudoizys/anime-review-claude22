// Markov chain over consecutive episode scores (within an installment), all shows vs one show
import { h, clear } from './ui.js';
import { get } from './api.js';

export const STATES = [['<3.5', 0], ['3.5–4', 3.5], ['4–5', 4], ['5–6', 5], ['6–7', 6], ['7–8', 7], ['8–9', 8], ['9–10', 9]];
const N = STATES.length, sum = a => a.reduce((s, v) => s + v, 0), pct = v => (v * 100).toFixed(1) + '%';
// null for a missing score
export const state = s => Number.isFinite(s) ? STATES.reduce((k, [, lo], i) => s >= lo ? i : k, 0) : null;

export function counts(data) {
  const C = STATES.map(() => Array(N).fill(0)), f = Array(N).fill(0);
  data.forEach(d => d.installments.forEach(i => {
    let prev = null;                          // a new installment or a missing score breaks the sequence
    i.scores.forEach(x => {
      const s = state(x);
      if (s != null) { f[s]++; if (prev != null) C[prev][s]++; }
      prev = s;
    });
  }));
  return { C, f, n: sum(f) };
}
// each row is blended with `weight` pseudo-transitions of the prior, so unseen states still lead somewhere
export const chain = (C, prior, weight) => C.map((row, i) => { const n = sum(row); return row.map((c, j) => (c + weight * prior[i][j]) / (n + weight)); });

/** Exact stationary distribution: solves pi = pi P with sum(pi) = 1 (no iteration, so it can't oscillate). */
export function steady(P) {
  const n = P.length;
  if (!n || P.some(r => r.length !== n)) throw new Error('matrix must be square');
  if (P.some(r => r.some(x => !Number.isFinite(x) || x < 0))) throw new Error('entries must be finite and non-negative');
  if (P.some(r => Math.abs(sum(r) - 1) > 1e-9)) throw new Error('rows must sum to 1');
  // rows of (P^T - I); the diagonal is built from the off-diagonals to avoid 1 - 0.999… round-off
  const A = P.map((_, j) => [...P.map((row, i) => i === j ? -sum(row.filter((_, k) => k !== i)) : row[j]), 0]);
  A[n - 1] = Array(n + 1).fill(1);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (!A[p][c]) throw new Error('no unique steady state');
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const m = A[r][c] / A[c][c]; for (let k = c; k <= n; k++) A[r][k] -= m * A[c][k]; }
  }
  return A.map((r, i) => Math.max(0, r[n] / r[i]));
}

export function markovCard(shows) {
  const host = h('div', { class: 'card' }, h('h2', {}, 'Markov chain'), h('div', { class: 'muted small' }, 'Counting transitions…'));
  Promise.all(shows.map(s => get('show', { name: s.name }))).then(data => build(host, data)).catch(e => clear(host).append(h('h2', {}, 'Markov chain'), h('div', {}, 'Could not load: ' + e.message)));
  return host;
}

function build(host, data) {
  const all = counts(data);
  if (!all.n) { clear(host).append(h('h2', {}, 'Markov chain'), h('div', { class: 'muted' }, 'No scored episodes yet.')); return; }
  const share = all.f.map(x => x / all.n);
  const P = chain(all.C, STATES.map(() => share), 0.01), base = steady(P);
  const out = h('div');
  const pick = h('select', { style: { width: 'auto', maxWidth: '100%' }, onChange: () => draw() }, h('option', { value: '' }, 'All episodes'),
    data.map((d, k) => [d.title, k]).sort((a, b) => a[0].localeCompare(b[0])).map(([t, k]) => h('option', { value: String(k) }, t)));
  function draw() {
    const one = pick.value === '' ? null : counts([data[+pick.value]]);
    if (one && !one.n) { clear(out).append(h('p', { class: 'muted' }, 'This show has no episode scores.')); return; }
    const M = one ? chain(one.C, P, 1) : P, v = one ? steady(M) : base, C = one ? one.C : all.C, seen = one || all;
    const change = i => Math.round((v[i] - base[i]) * 1000) / 10;          // in points, as displayed
    const arrow = d => d > 0 ? '▲' : d < 0 ? '▼' : '–';
    const tint = d => d > 0 ? 'var(--good)' : d < 0 ? 'var(--bad)' : 'var(--muted)';
    const top = change(N - 1);
    clear(out).append(
      h('p', {}, 'Long-run chance of a 9+ episode: ', h('b', {}, pct(v[N - 1])),
        one ? h('span', { class: 'small', style: { color: tint(top) } }, ` ${arrow(top)} ${Math.abs(top).toFixed(1)} points vs all episodes (${pct(base[N - 1])})`) : null),
      h('p', { class: 'small muted' }, `Actually scored 9+: ${seen.f[N - 1]} of ${seen.n} episodes (${pct(seen.f[N - 1] / seen.n)}).` +
        (one && !sum(one.C.flat()) ? ' It has no back-to-back episodes, so the chain is just your overall one.' : '')),
      h('div', { class: 'mk-grid' }, h('span', { class: 'muted' }, 'from \\ to'), STATES.map(([l]) => h('b', {}, l)),
        M.map((row, i) => [h('b', {}, STATES[i][0]), row.map((p, j) => h('span', { title: `${C[i][j]} of ${sum(C[i])} observed transitions`, style: { opacity: sum(C[i]) ? 1 : 0.35, background: `rgba(168,85,247,${0.08 + p * 0.85})` } }, Math.round(p * 100) + '%'))])),
      h('h3', { class: 'mt' }, 'Steady state'),
      h('div', {}, STATES.map(([l], i) => {
        const d = change(i);
        return h('div', { class: 'mk-row' }, h('b', {}, l),
          h('div', {}, h('div', { class: 'bar' }, h('i', { style: { width: pct(v[i]), background: '#a855f7' } })),
            one ? h('div', { class: 'mk-base', title: 'all episodes' }, h('i', { style: { width: pct(base[i]) } })) : null),
          h('span', {}, pct(v[i])),
          h('span', { style: { color: one ? tint(d) : 'transparent' } }, `${arrow(d)} ${Math.abs(d).toFixed(1)}`));
      })),
      h('p', { class: 'small muted' }, one ? `Thick bar: this show (${one.n} episodes, blended with your overall habits, more so where it has little data). Thin bar: all episodes. Faded rows are pure estimates.` : `${all.n} episodes. Read a row as: after a score in this band, where does the next episode land? Faded rows have no data and are estimates.`));
  }
  clear(host).append(h('h2', {}, 'Markov chain'), pick, out); draw();
}
