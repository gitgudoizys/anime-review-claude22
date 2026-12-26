// Dashboard: "Anatomy of a Fall" and "What if you dropped them?"
import { h, fmt, scoreColor, cssVar } from './ui.js';
import { card } from './views/common.js';
import { mean, S, T, clamp } from './epgraphs/kit.js';

const open = s => { location.hash = '#/show/' + encodeURIComponent(s.name); };
const pct = fraction => +(100 * fraction).toFixed(1) + '%';

// The legacy Episodes field counts watched episodes. These are the full
// first-season lengths for the partial runs in the bundled database.
const seasonLengths = new Map([
  ['The Misfit of Demonking Academy', 13],
  ['Lucifer and the Biscuit Hammer', 24],
  ['RErideD: Derrida, Who Leaps Through Time', 12],
  ['Isekai Shikkaku', 12],
  ['I May Be A Guild Receptionist...', 12],
  ['Please Put Them On; Takamine-san', 12],
]);

export function runLength(s, override) {
  const n = s.scores.length;
  if (!s.dropped) return n;
  const total = override || (s.episodes > n ? s.episodes : seasonLengths.get(s.title));
  return Number.isInteger(total) && total >= n ? total : null;
}

export function droppedCards(shows) {
  const all = shows.map(s => ({ ...s, scores: s.watched || [] })).filter(s => s.scores.length);
  const dropped = all.filter(s => s.dropped), kept = all.filter(s => !s.dropped);
  const border = dropped.length ? Math.round(mean(dropped.map(s => s.scores.length))) : 3;
  return [fall(all, dropped, border), whatIf(kept, border)];
}

function fall(all, dropped, border) {
  const title = 'Anatomy of a Fall';
  if (!all.length) return card(title, '', h('div', { class: 'empty' }, 'No episode scores yet.'));
  const canvas = h('canvas', { class: 'fall-plot', role: 'img' });
  const note = h('div', { class: 'small muted' });
  const surface = cssVar('--surface');
  const paths = [...all].sort((a, b) => Number(a.dropped) - Number(b.dropped)).map(s => {
    let sum = 0;
    const avg = s.scores.map((v, i) => (sum += v) / (i + 1));
    const key = 'rh.length.' + s.name;
    return { s, avg, key, total: runLength(s, +localStorage.getItem(key)) };
  });
  const drops = paths.filter(p => p.s.dropped);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dots, frame;
  function draw(progress) {
    const w = canvas.clientWidth, H = 330, r = window.devicePixelRatio || 1;
    if (!w) return;
    canvas.width = w * r; canvas.height = H * r;
    const g = canvas.getContext('2d');
    g.scale(r, r); g.font = '11px sans-serif'; g.textAlign = 'center';
    const X = v => 26 + v * (w - 50), Y = v => 14 + (10 - v) * 20, floor = H - 28;
    const muted = cssVar('--muted'), line = cssVar('--border'), red = cssVar('--bad');
    g.strokeStyle = line; g.fillStyle = muted;
    for (const f of [0, .25, .5, .75, 1]) {
      g.beginPath(); g.moveTo(X(f), 10); g.lineTo(X(f), floor); g.stroke(); g.fillText(pct(f), X(f), H - 7);
    }
    for (let v = 0; v <= 10; v += 2) g.fillText(v, 10, Y(v) + 4);
    g.strokeStyle = red; g.beginPath(); g.moveTo(X(0), floor); g.lineTo(X(1), floor); g.stroke();
    dots = [];
    const labels = [];
    const duplicates = new Map();
    for (const { s, avg, total } of paths) {
      if (!total) continue;
      const end = avg.length / total, f = Math.min(progress, end);
      const pos = Math.max(0, f * total - 1), i = Math.min(avg.length - 1, Math.floor(pos));
      const score = avg[i] + ((avg[i + 1] ?? avg[i]) - avg[i]) * (pos - i);
      const x = X(f), y = Y(score), color = s.dropped ? red : scoreColor(score);
      g.beginPath(); g.moveTo(X(0), Y(avg[0]));
      for (let j = 0; j <= i; j++) g.lineTo(X(Math.min(f, (j + 1) / total)), Y(avg[j]));
      g.lineTo(x, y);
      g.strokeStyle = color; g.globalAlpha = s.dropped ? .68 : .16;
      g.stroke(); g.globalAlpha = 1;
      const fall = s.dropped ? clamp((progress - end) * 5, 0, 1) : 0;
      const cy = y + (floor - y) * fall ** 2;
      if (fall) {
        g.setLineDash([2, 4]); g.globalAlpha = .5; g.beginPath(); g.moveTo(x, y); g.lineTo(x, cy);
        g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      }
      g.fillStyle = color;
      g.beginPath(); g.arc(x, cy, s.dropped ? 5 : 3.5, 0, 7); g.fill();
      const text = `Ep ${avg.length} · ${pct(end)}`;
      dots.push({ x, y: cy, s, text });
      if (fall === 1) {
        // Coincident drops share a marker but each label opens its own review.
        const rank = (duplicates.get(text) || 0) + 1;
        duplicates.set(text, rank);
        const caption = rank === 1 ? text : text + ' (' + rank + ')';
        const width = g.measureText(caption).width + 8;
        const cx = clamp(x, width / 2, w - width / 2);
        let ly = floor - 14;
        while (labels.some(l => l.y === ly && Math.abs(l.x - cx) < (width + l.width) / 2)) ly -= 15;
        labels.push({ x: cx, y: ly, width, text: caption, s });
      }
    }
    for (const label of labels) {
      const { x, y, width, text } = label;
      g.fillStyle = surface; g.fillRect(x - width / 2, y - 10, width, 14);
      g.fillStyle = red; g.fillText(text, x, y);
      dots.unshift(label);
    }
  }
  function play() {
    cancelAnimationFrame(frame);
    const start = performance.now();
    function tick(now) {
      if (!canvas.isConnected) return;
      const progress = still ? 1.25 : (now - start) / 3300;
      draw(progress);
      if (progress < 1.25) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  new ResizeObserver(() => draw(1.25)).observe(canvas);
  const near = e => dots?.find(d => Math.abs(e.offsetX - d.x) < (d.width || 18) / 2 && Math.abs(e.offsetY - d.y) < 10);
  canvas.onmousemove = e => {
    const d = near(e);
    canvas.title = d ? `${d.s.title} · ${d.text} · mean ${fmt(mean(d.s.scores))}` : '';
    canvas.style.cursor = d ? 'pointer' : 'default';
  };
  canvas.onclick = e => { const d = near(e); if (d) open(d.s); };

  // Missing lengths stay unplaced until supplied, never treated as a full run.
  function explain() {
    const missing = drops.filter(p => !p.total);
    note.textContent = 'Runtime estimated from episode count.' + (missing.length ?
      ' Set lengths to plot ' + missing.map(p => 'Ep ' + p.avg.length).join(', ') + '.' : '');
    canvas.setAttribute('aria-label', 'Running averages by estimated runtime. ' +
      drops.map(p => p.s.title + ' dropped at episode ' + p.avg.length + (p.total ? ' (' + pct(p.avg.length / p.total) + ')' : '')).join('. '));
  }
  const picker = h('select', { 'aria-label': 'Dropped show', onChange: loadLength },
    drops.map((p, i) => h('option', { value: i }, p.s.title)));
  const length = h('input', { type: 'number', required: true, 'aria-label': 'Full episode count' });
  function loadLength() {
    const p = drops[picker.value];
    length.min = p.avg.length;
    length.value = p.total ?? '';
  }
  const editor = h('form', { class: 'fall-editor', hidden: true, onSubmit: e => {
    e.preventDefault();
    const p = drops[picker.value];
    p.total = +length.value;
    localStorage.setItem(p.key, p.total);
    editor.hidden = true;
    explain(); play();
  } }, picker, h('label', {}, 'Full run (episodes)', length), h('button', { class: 'small' }, 'Save'));
  if (drops.length) loadLength();
  explain(); play();
  const rated = dropped.filter(s => s.rating != null);
  return card(title, 'Running episode average', h('div', { class: 'row between small' },
    h('span', {}, h('b', { class: 'fall-rate' }, pct(dropped.length / all.length)), ` dropped · ${dropped.length} of ${all.length}`),
    dropped.length ? h('span', {}, 'Drop border ', h('b', {}, 'Ep ' + border)) : null,
    h('button', { class: 'small', onClick: play }, '↻ Replay')),
    h('div', { class: 'row between small muted' }, rated.length ? 'Dropped average ' + fmt(mean(rated.map(s => s.rating))) : '',
      drops.length ? h('button', { class: 'small ghost', onClick: () => { editor.hidden = !editor.hidden; } }, 'Set lengths') : null),
    editor, canvas, note);
}

// Compare disjoint groups. Including seen episodes on both sides dilutes the difference.
export function splitRun(scores, at) {
  const seen = mean(scores.slice(0, at)), missed = mean(scores.slice(at));
  return { seen, missed, delta: +(missed - seen).toFixed(8) };
}

function whatIf(kept, border) {
  const title = 'What if you dropped them?';
  const shows = kept.filter(s => s.scores.length > 1).sort((a, b) => a.title.localeCompare(b.title));
  if (!shows.length) return card(title, '', h('div', { class: 'empty' }, 'A kept show needs at least two scores.'));
  const picker = h('select', { 'aria-label': 'Kept show', onChange: choose },
    shows.map((s, i) => h('option', { value: i }, s.title)));
  const plot = h('div', { class: 'cut-plot' }), report = h('output', { class: 'row between' });
  const slider = h('input', { type: 'range', min: 1, 'aria-label': 'Stop after episode', onInput: update });
  const comparison = h('div', { class: 'cut-list' });
  const stop = h('b'), cohort = h('div', { class: 'small muted' });
  const reset = h('button', { class: 'small', onClick: () => { slider.value = 3; update(); } }, 'Ep 3');
  let show, bars, guide, x, y;
  function choose() {
    show = shows[picker.value];
    slider.max = show.scores.length - 1;
    slider.value = Math.min(+slider.value, +slider.max);
    reset.disabled = show.scores.length <= 3;
    draw();
  }
  function draw() {
    const w = plot.clientWidth || 440, n = show.scores.length, step = (w - 36) / n;
    x = i => 22 + step * i;
    y = score => 218 - 20 * score;
    const svg = S('svg', { viewBox: `0 0 ${w} 245`, role: 'img', 'aria-label': 'Episode scores before and after stopping' });
    for (const tick of [0, 5, 10]) {
      svg.append(T(1, y(tick) + 4, tick), S('path', { d: `M22 ${y(tick)}H${w - 14}`, stroke: 'var(--border)' }));
    }
    bars = show.scores.map((v, i) => {
      const width = Math.max(.5, step - 1);
      const bar = S('g', { style: { cursor: 'pointer' } }, S('title', {}, `Ep ${i + 1} · ${fmt(v)}`),
        S('rect', { x: x(i), y: y(v), width, height: y(0) - y(v), opacity: .35 }),
        S('rect', { x: x(i), y: y(v), width, height: 2 }),
        S('rect', { x: x(i), y: 10, width: step, height: 208, fill: '#000', 'fill-opacity': 0 }));
      bar.onclick = () => { slider.value = Math.min(i + 1, n - 1); update(); };
      svg.append(bar);
      if (i === 0 || i === n - 1 || (i % Math.ceil(30 / step) === 0 && step * (n - 1 - i) > 26))
        svg.append(T(x(i + .5), 237, i + 1, { 'text-anchor': 'middle' }));
      return bar;
    });
    guide = S('g', { 'pointer-events': 'none' });
    svg.append(guide); plot.replaceChildren(svg); update();
  }
  function update() {
    const j = +slider.value, { seen, missed, delta } = splitRun(show.scores, j);
    const left = 'var(--accent2)', right = 'var(--accent)';
    bars.forEach((bar, i) => bar.setAttribute('fill', i < j ? left : right));
    const line = (d, stroke, width = 3) => S('path', { d, stroke, 'stroke-width': width });
    guide.replaceChildren(line(`M22 ${y(seen)}H${x(j)}`, left),
      line(`M${x(j)} ${y(missed)}H${x(bars.length)}`, right), line(`M${x(j)} 8V218`, 'var(--text)', 1.5));
    stop.textContent = 'Stop after Ep ' + j;
    report.replaceChildren(h('b', { style: { color: left } }, 'Seen ' + seen.toFixed(2)),
      h('span', { class: 'mono small' }, 'Δ ' + (delta > 0 ? '+' : '') + delta.toFixed(2) + ' · ' + (bars.length - j) + ' left'),
      h('b', { style: { color: right } }, 'Missed ' + missed.toFixed(2)));
    const others = shows.filter(s => s !== show && s.scores.length > j);
    const rows = others.map(s => ({ s, ...splitRun(s.scores, j) })).sort((a, b) => b.delta - a.delta);
    const up = rows.filter(row => row.delta > 0).length;
    comparison.replaceChildren(...rows.map(({ s, delta }) =>
      h('button', { class: 'small ghost row between', onClick: () => {
        picker.value = shows.indexOf(s);
        choose();
        picker.focus();
      } }, h('span', {}, s.title), h('b', { class: 'mono', style: { color: delta < 0 ? 'var(--bad)' : 'var(--good)' } },
        (delta > 0 ? '+' : '') + delta.toFixed(2)))));
    comparison.parentElement?.toggleAttribute('hidden', !rows.length);
    cohort.textContent = others.length ? `After Ep ${j}, ${up} of ${others.length} other shows improved (${pct(up / others.length)}).` : 'No other kept shows reached the next episode.';
  }
  slider.max = Math.max(1, border);
  slider.value = border;
  choose();
  new ResizeObserver(draw).observe(plot);
  return card(title, 'Seen vs. missed', h('div', { class: 'col cut' }, picker, report, plot,
    h('div', { class: 'row between small' }, stop, reset), slider, cohort,
    h('div', { class: 'row between small' }, h('details', {}, h('summary', {}, 'Compare other shows'), comparison),
      h('button', { class: 'small ghost', onClick: () => open(show) }, 'Open review →'))));
}
