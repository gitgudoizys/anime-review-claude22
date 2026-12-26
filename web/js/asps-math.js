export const METRICS = { net: 'net asps per episode', share: '% of asps that are pluses', plus: 'pluses per episode', minus: 'minuses per episode', total: 'asps per episode (either sign)' };
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;

export function stat(episodes, cat) {
  let p = 0, m = 0; episodes.forEach(e => { const c = e[cat]; if (c) { p += c[0]; m += c[1]; } });
  const n = episodes.length || 1;
  return { p, m, net: (p - m) / n, share: p + m ? 100 * p / (p + m) : null, plus: p / n, minus: m / n, total: (p + m) / n };
}
export function pearson(pairs) {
  if (pairs.length < 3) return null;
  const mx = mean(pairs.map(q => q.x)), my = mean(pairs.map(q => q.y));
  let xy = 0, xx = 0, yy = 0; pairs.forEach(q => { xy += (q.x - mx) * (q.y - my); xx += (q.x - mx) ** 2; yy += (q.y - my) ** 2; });
  return xx && yy ? xy / Math.sqrt(xx * yy) : null;
}
// ties share the average rank (1 = highest)
export const ranks = a => a.map(v => a.filter(w => w > v).length + (a.filter(w => w === v).length + 1) / 2);
export function spearman(pairs) {
  const x = ranks(pairs.map(q => q.x)), y = ranks(pairs.map(q => q.y));
  return pearson(x.map((v, i) => ({ x: v, y: y[i] })));
}
/** One point per (installment, category) that has a category score. */
export const points = (tables, metric, cats) => tables.flatMap(t => cats.filter(c => t.cats[c] != null).map(c => ({
  x: stat(t.episodes, c)[metric], y: t.cats[c], label: `${t.title} · ${t.installment} · ${c}` }))).filter(q => q.x != null);
/** Within one installment: does the category order by asps match the order by score? */
export const agreement = (tables, metric, cats) => tables.map(t => ({ name: `${t.title} · ${t.installment}`, r: spearman(points([t], metric, cats)) })).filter(a => a.r != null);
export const episodePoints = (tables) => tables.flatMap(t => t.scores.map((y, k) => ({
  x: Object.values(t.episodes[k]).reduce((s, [p, m]) => s + p - m, 0), y, label: `${t.title} · ${t.installment} · ep ${k + 1}` })));
