import { h, clear, fmt } from './ui.js';
import { get } from './api.js';

/** "Close to X" list + a number-line ladder, as in the old confirm loop – but live.
 *  isHidden/onUnhide: entries the user hid from the Calibrate graph appear struck-through here and
 *  clicking them puts them back on the graph. */
export function closePanel({ threshold = 1.0, compact = false, ladder: withLadder = true, isHidden, onUnhide } = {}) {
  const ladder = h('div', { class: 'ladder' });
  const list = h('div', { style: { maxHeight: compact ? '300px' : '480px', overflow: 'auto' } });
  const head = h('div', { class: 'row between small muted' });
  const el = h('div', { class: 'col' }, head, ladder, list);
  let seq = 0;
  el.update = async (score, thr = threshold) => {
    const my = ++seq;
    if (score == null || isNaN(score)) { clear(head).append('Type a score to see what you rated nearby.'); clear(ladder); clear(list); return; }
    let rows;
    try { rows = await get('close', { score, threshold: thr }); } catch (e) { clear(list).append(String(e.message)); return; }
    if (my !== seq) return;
    clear(head).append(h('span', {}, `Within ±${thr} of `, h('b', {}, fmt(score)), ` — ${rows.length} installment${rows.length === 1 ? '' : 's'}`),
      h('span', { class: 'row small' }, h('span', { class: 'tone-higher' }, '● higher'), h('span', { class: 'tone-near' }, '● near'), h('span', { class: 'tone-lower' }, '● lower')));
    // ladder
    if (withLadder) {
    const lo = score - thr - 0.25, hi = score + thr + 0.25, pos = v => ((v - lo) / (hi - lo) * 100) + '%';
    clear(ladder).append(h('div', { class: 'axis' }));
    for (let t = Math.ceil(lo * 2) / 2; t <= hi; t += 0.5) ladder.append(h('div', { class: 'tick', style: { left: pos(t) } }, fmt(t, 1)));
    const lanes = {};
    rows.forEach(r => {
      const key = r.score.toFixed(2); const n = lanes[key] = (lanes[key] || 0) + 1;
      ladder.append(h('div', { class: 'pt', title: `${r.show} – ${r.installment}: ${r.score}`, style: { left: pos(r.score), top: (26 - (n - 1) * 15) + 'px', background: { higher: 'var(--good)', lower: 'var(--bad)', near: 'var(--warn)' }[r.tone] },
        onClick: () => location.hash = '#/show/' + encodeURIComponent(r.show) }));
    });
    ladder.append(h('div', { class: 'pt me', title: 'Your score', style: { left: pos(score), top: '40px' } }));
    } else ladder.style.display = 'none';
    // list with the target inserted
    const all = [...rows.map(r => ({ ...r })), { me: true, score }].sort((a, b) => b.score - a.score);
    clear(list).append(...all.map(r => r.me
      ? h('div', { class: 'close-row target' }, h('span', { class: 'nm' }, '▶ your score'), h('span', {}), h('span', {}, fmt(r.score)))
      : isHidden && isHidden(r)
        ? h('div', { class: 'close-row clickable hidden-row', title: 'Hidden from the graph — click to show it there again', onClick: () => onUnhide && onUnhide(r) },
            h('span', { class: 'nm', title: r.show }, r.show), h('small', {}, r.installment + ' · hidden'), h('span', { class: 'tone-' + r.tone }, fmt(r.score)))
        : h('div', { class: 'close-row clickable', onClick: () => location.hash = '#/show/' + encodeURIComponent(r.show) },
            h('span', { class: 'nm', title: r.show }, r.show), h('small', {}, r.installment), h('span', { class: 'tone-' + r.tone }, fmt(r.score)))));
  };
  return el;
}
