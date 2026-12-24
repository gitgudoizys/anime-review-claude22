/** A small animated SVG dot plot.
 *  mode 'line'  : x = value, dots are stacked above the axis, labels hang from the top on leader lines (Calibrate).
 *  mode 'plane' : x and y are both real axes, labels go into a right-hand gutter with connector lines (category plots).
 *  Zooming = animating the visible domain; labels only appear once the view is zoomed in far enough to read them. */
import { h } from './ui.js';

const NS = 'http://www.w3.org/2000/svg';
const S = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v); kids.forEach(c => e.append(c.nodeType ? c : document.createTextNode(c))); return e; };
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const textW = (t, bold) => [...t].reduce((w, ch) => w + (/[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 11.5 : (bold ? 6.6 : 6.0)), 0);
const fit = (t, maxW, bold) => { if (textW(t, bold) <= maxW) return t; let o = ''; for (const ch of t) { if (textW(o + ch + '…', bold) > maxW) break; o += ch; } return o + '…'; };
const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export function niceTicks(lo, hi, target = 9) {
  const raw = (hi - lo) / target, mag = 10 ** Math.floor(Math.log10(raw)), n = raw / mag;
  const step = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag, out = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
  return out;
}

export class DotPlot {
  constructor({ height = 320, mode = 'line', labelSpan = Infinity, xTicks, yTicks, xTickLabel = (v) => String(v), onClick, onLabel, onXTick, lanes = 7 } = {}) {
    Object.assign(this, { H: height, mode, labelSpan, xTicksFn: xTicks, yTicksFn: yTicks, xTickLabel, onClick, onLabel, onXTick, lanes });
    this.m = mode === 'line' ? { l: 24, r: 24, t: 10, b: 50 } : { l: 40, r: 230, t: 12, b: 46 };
    this.svg = S('svg'); this.el = h('div', { class: 'dotplot' }, this.svg);
    this.pts = []; this.marks = []; this.cur = { x0: 0, x1: 10, y0: 0, y1: 10 }; this.raf = 0;
    new ResizeObserver(() => this.render()).observe(this.el);
  }
  set(points, markers = []) { this.pts = points; this.marks = markers; this.render(); }
  setDomain(dom, animate = true, ms = 520) {
    cancelAnimationFrame(this.raf);
    const from = { ...this.cur }, to = { y0: 0, y1: 10, ...dom };
    if (!animate) { this.cur = to; this.render(); return; }
    const t0 = performance.now();
    const step = (now) => { const t = Math.min(1, (now - t0) / ms), k = ease(t);
      for (const key of ['x0', 'x1', 'y0', 'y1']) this.cur[key] = from[key] + (to[key] - from[key]) * k;
      this.render(); if (t < 1) this.raf = requestAnimationFrame(step); };
    this.raf = requestAnimationFrame(step);
  }
  render() {
    const W = this.el.clientWidth || 800, { l, r, t, b } = this.m, d = this.cur;
    let H = this.H;
    const left = l, right = W - r, top = t;
    if (this.mode === 'line' && this.pts.some(p => p.tier)) {
      // upright columns: each ball takes the lowest free spot above its x; bigger ones stay above smaller ones
      const placed = []; let top2 = 0;
      [...this.pts].sort((a, z) => a.tier - z.tier || a.x - z.x).forEach(p => {
        const x = left + (p.x - d.x0) / (d.x1 - d.x0) * (right - left);
        if (x < left - 12 || x > right + 12) return;
        const col = placed.filter(q => Math.abs(q.x - x) < q.r + p.r + 1.5).sort((a, z) => a.y - z.y);
        let y = Math.max(p.r, ...col.filter(q => q.tier < p.tier).map(q => q.y + q.r + p.r + 2));
        col.forEach(q => { if (Math.abs(q.y - y) < q.r + p.r + 2) y = q.y + q.r + p.r + 2; });
        p.rise = y; top2 = Math.max(top2, y + p.r); placed.push({ x, y, r: p.r, tier: p.tier });
      });
      H = Math.max(H, top2 + t + b + 8);
    }
    const bottom = H - b;
    const sx = (v) => left + (v - d.x0) / (d.x1 - d.x0) * (right - left), sy = (v) => bottom - (v - d.y0) / (d.y1 - d.y0) * (bottom - top);
    const muted = css('--muted'), border = css('--border'), text = css('--text');
    const svg = this.svg; svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H);
    const g = (c) => { const e = S('g'); svg.append(e); return e; };
    const gridG = g(), bandG = g(), ptG = g(), lblG = g(), mkG = g(), axG = g();

    // --- axes / grid
    const xt = this.xTicksFn ? this.xTicksFn(d) : niceTicks(d.x0, d.x1).map(v => ({ v, label: this.xTickLabel(v) }));
    xt.forEach(tk => { const x = sx(tk.v); if (x < left - 1 || x > right + 1) return;
      gridG.append(S('line', { x1: x, x2: x, y1: top, y2: bottom, stroke: border, 'stroke-opacity': this.mode === 'line' ? 0.35 : 0.5 }));
      const lab = S('text', { x, y: bottom + 18, 'text-anchor': 'middle', fill: tk.on ? text : muted, 'font-size': 11, style: this.onXTick ? 'cursor:pointer' : '' }, tk.label);
      if (this.onXTick) lab.addEventListener('click', () => this.onXTick(tk.v));
      axG.append(lab); });
    axG.append(S('line', { x1: left, x2: right, y1: bottom, y2: bottom, stroke: border, 'stroke-width': 1.5 }));
    if (this.mode === 'plane') {
      const yt = this.yTicksFn ? this.yTicksFn(d) : niceTicks(d.y0, d.y1, 6);
      yt.forEach(v => { const y = sy(v); if (y < top - 1 || y > bottom + 1) return;
        gridG.append(S('line', { x1: left, x2: right, y1: y, y2: y, stroke: border, 'stroke-opacity': 0.5 }));
        axG.append(S('text', { x: left - 8, y: y + 4, 'text-anchor': 'end', fill: muted, 'font-size': 11 }, +v.toFixed(2))); });
    }

    // --- bands
    this.marks.filter(m => m.type === 'band').forEach(m => { const x0 = Math.max(left, sx(m.x0)), x1 = Math.min(right, sx(m.x1));
      if (x1 > x0) bandG.append(S('rect', { x: x0, y: top, width: x1 - x0, height: bottom - top, fill: m.fill || 'rgba(124,156,255,.10)', rx: 6 })); });

    // --- points
    const showLabels = (d.x1 - d.x0) <= this.labelSpan;
    const pts = this.pts.map(p => ({ ...p })).filter(p => p.x >= d.x0 - (d.x1 - d.x0) * 0.04 && p.x <= d.x1 + (d.x1 - d.x0) * 0.04);
    if (this.mode === 'line') {
      const placed = [];
      [...pts].sort((a, b) => (b.prio || 0) - (a.prio || 0) || a.x - b.x).forEach(p => {
        p.px = sx(p.x); if (p.rise) { p.py = bottom - 4 - p.rise; return; } let lvl = 0;
        while (placed.some(q => q.lvl === lvl && Math.abs(q.px - p.px) < q.r + p.r + 1.5)) lvl++;
        p.lvl = lvl; p.py = bottom - 9 - lvl * 16; placed.push(p); });
    } else pts.forEach(p => { p.px = sx(p.x); p.py = sy(p.y); });
    [...pts].sort((a, b) => (a.z || 0) - (b.z || 0)).forEach(p => {
      if (p.px < left - 12 || p.px > right + 12) return;
      if (p.star) {
        // pillar star with an orbit ring and an orbiting moon (solar-system feel)
        if (p.orbit) {
          const orbR = p.r * 2.15;
          ptG.append(S('circle', { cx: p.px, cy: p.py, r: orbR, fill: 'none', stroke: p.fill, 'stroke-opacity': 0.26, 'stroke-width': 1, 'stroke-dasharray': '2 4' }));
          const moon = S('circle', { class: 'dp dp-moon', cx: p.px + orbR, cy: p.py, r: Math.max(2, p.r * 0.2), fill: p.fill, opacity: 0.95 }, S('title', {}, p.title || p.label || ''));
          moon.style.transformOrigin = `${p.px}px ${p.py}px`;
          moon.style.animationDuration = `${(6 + (p.orbitSeed || 0) * 1.9).toFixed(1)}s`;
          if (this.onClick) moon.addEventListener('click', () => this.onClick(p));
          ptG.append(moon);
        }
        const outer = p.r * 1.4, inner = p.r * 0.62, verts = [];
        for (let i = 0; i < 10; i++) {
          const ang = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? inner : outer;
          verts.push(`${(p.px + Math.cos(ang) * rad).toFixed(2)},${(p.py + Math.sin(ang) * rad).toFixed(2)}`);
        }
        const poly = S('polygon', { class: 'dp dp-star', points: verts.join(' '), fill: p.fill, stroke: p.stroke || css('--surface'), 'stroke-width': p.sw ?? 1.5, opacity: p.opacity ?? 1 }, S('title', {}, p.title || p.label || ''));
        if (this.onClick) poly.addEventListener('click', () => this.onClick(p));
        if (p.glow) poly.setAttribute('style', `filter:drop-shadow(0 0 7px ${p.fill})`);
        ptG.append(poly);
        return;
      }
      const c = S('circle', { class: 'dp', cx: p.px, cy: p.py, r: p.r, fill: p.fill, stroke: p.stroke || css('--surface'), 'stroke-width': p.sw ?? 1.5, opacity: p.opacity ?? 1 }, S('title', {}, p.title || p.label || ''));
      if (this.onClick) c.addEventListener('click', () => this.onClick(p));
      ptG.append(c);
      if (p.glow) c.setAttribute('style', `filter:drop-shadow(0 0 5px ${p.fill})`);
    });

    // --- labels
    {
      const cand = pts.filter(p => p.label && (showLabels || p.always) && p.px >= left && p.px <= right);
      if (this.mode === 'line') {
        const lanes = Array.from({ length: this.lanes }, () => []);
        const free = (k, s, e) => lanes[k].every(([a, z]) => e + 6 < a || s - 6 > z);
        [...cand].sort((a, b) => (b.prio || 0) - (a.prio || 0) || a.px - b.px).forEach(p => {
          const w = textW(p.label, p.bold), s = p.px, e = p.px + 5 + w; if (e > W - 4) return;
          for (let k = 0; k < this.lanes; k++) if (free(k, s, e)) { lanes[k].push([s, e]); const ly = top + 10 + k * 17;
            const lineEl = S('line', { x1: p.px, x2: p.px, y1: ly + 3, y2: p.py - p.r, stroke: p.fill, 'stroke-opacity': 0.45, 'stroke-width': 1 });
            const labelEl = S('text', { class: this.onLabel ? 'dp-label' : null, x: p.px + 4, y: ly, fill: p.bold ? text : muted, 'font-size': 11.5, 'font-weight': p.bold ? 700 : 400 }, p.label);
            if (this.onLabel) labelEl.addEventListener('click', () => this.onLabel(p));
            lblG.append(lineEl, labelEl); break; }
        });
      } else {
        const gx = right + 22, gutterW = W - gx - 6, slots = Math.floor((bottom - top) / 16);
        const chosen = [...cand].sort((a, b) => (b.prio || 0) - (a.prio || 0)).slice(0, slots).sort((a, b) => a.py - b.py);
        let prev = top - 8; chosen.forEach(p => { p.ly = Math.max(p.py, prev + 16); prev = p.ly; });
        let nxt = bottom + 8; for (let i = chosen.length - 1; i >= 0; i--) { chosen[i].ly = Math.min(chosen[i].ly, nxt - 16); nxt = chosen[i].ly; }
        chosen.forEach(p => {
          const pathEl = S('path', { d: `M${p.px + p.r} ${p.py} L${gx - 6} ${p.ly - 4}`, stroke: p.fill, 'stroke-opacity': p.bold ? 0.8 : 0.35, 'stroke-width': p.bold ? 1.4 : 1, fill: 'none' });
          const labelEl = S('text', { class: this.onLabel ? 'dp-label' : null, x: gx, y: p.ly, fill: p.bold ? text : muted, 'font-size': 11.5, 'font-weight': p.bold ? 700 : 400 }, fit(p.label, gutterW, p.bold), S('title', {}, p.title || p.label));
          if (this.onLabel) labelEl.addEventListener('click', () => this.onLabel(p));
          lblG.append(pathEl, labelEl);
        });
      }
    }

    // --- markers (your score)
    this.marks.forEach(m => {
      if (m.type === 'vline') { const x = sx(m.x); if (x < left || x > right) return;
        mkG.append(S('line', { x1: x, x2: x, y1: top, y2: bottom, stroke: m.color || css('--accent'), 'stroke-width': 2.2 }));
        if (m.label) { const w = textW(m.label, true) + 14; mkG.append(S('rect', { x: x - w / 2, y: bottom + 28, width: w, height: 18, rx: 9, fill: m.color || css('--accent') }),
          S('text', { x: x, y: bottom + 41, 'text-anchor': 'middle', fill: '#0b1020', 'font-size': 11.5, 'font-weight': 800 }, m.label)); } }
      if (m.type === 'diamond') { const x = sx(m.x), y = sy(m.y), q = m.r || 10; if (x < left - q || x > right + q || y < top - q || y > bottom + q) return;
        mkG.append(S('polygon', { points: `${x},${y - q} ${x + q},${y} ${x},${y + q} ${x - q},${y}`, fill: m.fill || css('--accent'), stroke: '#fff', 'stroke-width': 2.4 }, S('title', {}, m.label || '')));
        if (m.label && (d.x1 - d.x0) <= this.labelSpan) mkG.append(S('text', { x: x + q + 5, y: y + 4, fill: text, 'font-size': 11.5, 'font-weight': 800 }, m.label)); }
    });
  }
}
