export const METRICS = {
  total: 'ASPs per episode',
  net: 'Net ASPs per episode',
  count: 'ASPs per installment',
};
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;

export function stat(episodes, cat) {
  let p = 0, m = 0;
  for (const episode of episodes) {
    const pair = episode[cat];
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(Number.isFinite)) return null;
    p += pair[0];
    m += pair[1];
  }
  const count = p + m, n = episodes.length;
  return n ? { count, total: count / n, net: (p - m) / n, share: count ? 100 * p / count : null } : null;
}

/** One observation per scored category and installment. A recorded zero is data. */
export function points(tables, metric, cats) {
  const pairs = [];
  for (const t of tables) {
    if (t.complete === false) continue;
    for (const category of cats) {
      const y = t.cats[category];
      if (!Number.isFinite(y) || y < 0 || y > 10) continue;
      const x = stat(t.episodes, category)?.[metric];
      if (Number.isFinite(x)) pairs.push({ x, y, category, show: t.show, season: t.installment, installment: `${t.title} · ${t.installment}` });
    }
  }
  return pairs;
}

export function pearson(pairs) {
  if (pairs.length < 3 || pairs.every(p => p.x === pairs[0].x) || pairs.every(p => p.y === pairs[0].y)) return null;
  const mx = mean(pairs.map(q => q.x)), my = mean(pairs.map(q => q.y));
  let xy = 0, xx = 0, yy = 0;
  for (const { x, y } of pairs) {
    xy += (x - mx) * (y - my);
    xx += (x - mx) ** 2;
    yy += (y - my) ** 2;
  }
  return xy / Math.sqrt(xx * yy);
}
// ties share the average rank (1 = highest)
export const ranks = a => a.map(v => a.filter(w => w > v).length + (a.filter(w => w === v).length + 1) / 2);
export function spearman(pairs) {
  const x = ranks(pairs.map(q => q.x)), y = ranks(pairs.map(q => q.y));
  return pearson(x.map((v, i) => ({ x: v, y: y[i] })));
}

/** Least-squares line over the observed range. Gaps are in score points. */
export function trend(pairs) {
  const r = pearson(pairs);
  if (r == null) return null;
  const xs = pairs.map(p => p.x), mx = mean(xs), my = mean(pairs.map(p => p.y));
  const slope = pairs.reduce((sum, p) => sum + (p.x - mx) * (p.y - my), 0) /
    xs.reduce((sum, x) => sum + (x - mx) ** 2, 0);
  const estimate = x => my + slope * (x - mx);
  const line = [Math.min(...xs), Math.max(...xs)].map(x => ({ x, y: estimate(x) }));
  const gaps = pairs.map(p => ({ ...p, fitted: estimate(p.x), gap: p.y - estimate(p.x) }))
    .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  return { line, gaps, r, estimate };
}

/** Compare a saved or draft installment against other shows, without extrapolating. */
export function compareReview(archive, review, metric, cats) {
  const name = s => s?.replace(/\s*\[DROPPED\]/i, '').trim().toLowerCase();
  const others = archive.filter(t => name(t.show) !== name(review.show));
  return points([review], metric, cats).map(p => {
    const peers = points(others, metric, [p.category]);
    const fit = trend(peers);
    const result = { ...p, n: peers.length, r: fit?.r ?? null };
    if (!fit) return { ...result, reason: peers.length < 3 ? 'Too few reviews' : 'No variation' };
    if (p.x < fit.line[0].x || p.x > fit.line[1].x) return { ...result, reason: 'Outside ASP range' };
    const fitted = fit.estimate(p.x);
    if (fitted < 0 || fitted > 10) return { ...result, reason: 'Outside score range' };
    return { ...result, fitted, gap: p.y - fitted };
  });
}
