import { S, T, r2, clamp, mean, polyline, monotone, starPts } from './kit.js';
import { fmt, scoreColor } from '../ui.js';

const sweep = (K, svg, pl) => { svg.append(K.axes(pl, { grid: false, ticks: [Math.ceil(K.P.min), 10].filter((v, i, a) => a.indexOf(v) === i) })); };

export const MINIMAL = [
  { id: 'lollipop', group: 'minimal', name: 'Lollipop', blurb: 'Thin stems with a dot on top. Half the ink of a bar chart, which helps when a show has 50+ episodes.', height: 290, compact: true,
    make(K) {
      const { P } = K, svg = K.svg(), pl = K.plot({ lo: K.compact ? 0 : P.lo });
      svg.append(K.axes(pl, { gridOp: 0.35, dash: '2 4' })); svg.append(K.dividers(pl));
      svg.append(K.hline(pl, P.mean, { color: K.c.faint, dash: '2 4', label: `mean ${fmt(P.mean)}`, op: 0.8 }));
      P.pts.forEach((p, i) => {
        const x = pl.x(i), y = pl.y(p.s);
        svg.append(S('line', { x1: r2(x), x2: r2(x), y1: r2(pl.bottom), y2: r2(y), stroke: scoreColor(p.s), 'stroke-width': K.compact ? Math.max(1, Math.min(2, pl.step * 0.5)) : 1.8, 'stroke-linecap': 'round', 'stroke-opacity': 0.85 }));
        svg.append(K.dot(x, y, p, K.compact ? Math.max(1.4, Math.min(3, pl.step * 0.5)) : Math.min(6, Math.max(3, pl.step * 0.28))));
      });
      return svg;
    } },
];
