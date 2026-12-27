import { h, clear, fmt, scorePill, scoreColor, toast, copyText, download, field, $ } from '../ui.js';
import { get, post, debounce } from '../api.js';
import { chartBox, episodeChart, radarChart, mvpPie, nameColors, CATEGORIES, CAT_SHORT, pal } from '../charts.js';
import { DotPlot } from '../dotplot.js';
import { reviewComparison } from '../asps.js';
import { card } from './common.js';

const lines = (t) => (t || '').split('\n').filter(x => x.trim() && x.trim() !== 'stop').length;

// ------------------------------------------------------------------ step 5: music
export function step5(body, c) {
  const { S } = c;
  const totals = h('div', { class: 'small muted' });
  const updTotals = () => {
    const worthy = S.music.reduce((a, m) => a + (m.mode === 'y' ? lines(m.text) : 0), 0), tot = parseInt(S.music_total);
    const anyY = S.music.some(m => m.mode === 'y');
    totals.textContent = !anyY ? 'No installment marked worth it → Music becomes "Unworthy." and the composers "Irrelevant."' : `${worthy} worthy track(s)` + (tot ? ` of ${tot} → ${worthy}/${tot} worthy, or ${Math.round(worthy * 10000 / tot) / 100}%.` : ' — enter the total below.');
  };
  const cards = S.installments.map((_, i) => {
    const M = S.music[i]; M.fmt ||= { platform: 'y', tracks: '', ratings: '', remove: '', count: '', strip: false };
    const F = M.fmt; const wrap = h('div', {}); const count = h('div', { class: 'small muted' });
    const area = c.bind(M, 'text', { tag: 'textarea', rows: 7, placeholder: 'Opening 1 : Song name - 9.0/10\nOST 3 : Another track - 8.5/10' }, () => { count.textContent = `${lines(M.text)} line(s)`; updTotals(); });
    const msg = h('div', {});
    const gen = async () => {
      try {
        const r = await post('wizard/music-format', { platform: F.platform, tracks: F.tracks, ratings: F.ratings, remove: F.remove, song_count: F.count, strip_numbers: F.strip });
        M.text = (M.text.trim() ? M.text.replace(/\s+$/, '') + '\n' : '') + r.lines.join('\n'); area.value = M.text; c.save(); count.textContent = `${lines(M.text)} line(s)`; updTotals();
        clear(msg).append(h('div', { class: 'alert ok' }, `${r.count} of ${r.tracks} tracks are rated 7.0 or higher and were added above.`), ...r.warnings.map(w => h('div', { class: 'alert warn mt' }, w)));
      } catch (e) { clear(msg).append(h('div', { class: 'alert err' }, e.message)); }
    };
    const plat = c.bind(F, 'platform', { tag: 'select' }); [['y', 'YouTube Music (number / duration / title / artist)'], ['s', 'Spotify (number / title / views)'], ['f', 'Fandom (number ⇥ title)']].forEach(([v, l]) => plat.append(h('option', { value: v }, l))); plat.value = F.platform;
    const formatter = h('details', { class: 'raw mt' }, h('summary', {}, 'Format a track list (the old "f" mode)'), h('div', { class: 'col', style: { marginTop: '10px' } },
      h('p', { class: 'small muted' }, 'Paste the soundtrack track list, then your ratings as "track number - score" per line (leave blank or write X to skip). Tracks rated 7.0 and up are added as "OST n : Title - score/10". Kanji titles are fine.'),
      h('div', { class: 'grid g2' }, field('Platform', plat), field('Words to remove from titles', c.bind(F, 'remove', { placeholder: 'separate with " , "   e.g.  - Topic , (TV Size)' }), 'Typing 01 or 1 here also strips track numbers 1…N (set N below).')),
      h('div', { class: 'grid g2' }, field('Track list', c.bind(F, 'tracks', { tag: 'textarea', rows: 6 })), field('Your ratings', c.bind(F, 'ratings', { tag: 'textarea', rows: 6, placeholder: '1 - \n2 - 8.5\n3 - 10.0' }))),
      h('div', { class: 'row' }, field('Number of songs (for 01 / 1)', c.bind(F, 'count', { type: 'number', min: 1, style: { width: '120px' } })), h('label', { class: 'chk', style: { paddingTop: '18px' } }, c.bind(F, 'strip', { type: 'checkbox' }), 'also strip leading numbers like "01 " / "1. "'),
        h('button', { class: 'primary', style: { marginTop: '18px' }, onClick: gen }, 'Generate OST lines')), msg));
    const draw = () => { clear(wrap); if (M.mode === 'y') wrap.append(area, count, formatter); };
    const toggle = h('div', { class: 'tabs', style: { margin: 0 } }, [['y', 'Worth checking out'], ['n', 'Not worth it']].map(([v, l]) => h('button', { class: 'tab' + (M.mode === v ? ' on' : ''), onClick: (e) => { M.mode = v; c.save(); [...e.target.parentNode.children].forEach(b => b.classList.toggle('on', b === e.target)); draw(); updTotals(); } }, l)));
    count.textContent = `${lines(M.text)} line(s)`; draw();
    return card(c.instName(i), 'is its music worth checking out?', toggle, h('div', { class: 'mt' }, wrap));
  });
  body.append(h('div', { class: 'col' }, ...cards, card('Totals', '', h('div', { class: 'grid g2' },
    field('How many OPs, OSTs and EDs were there altogether?', c.bind(S, 'music_total', { type: 'number', min: 1 }, updTotals)),
    field('Who composed the music?', c.bind(S, 'composers', { placeholder: 'Yoko Kanno (OP1), Hitoshi Fujima (OST1)' }))), h('div', { class: 'mt' }, totals))));
  updTotals();
}

// ------------------------------------------------------------------ step 6: reviews
export function step6(body, c) {
  const { S } = c;
  const tallies = S.installments.map(() => h('div', {}));
  const fullBox = h('div', {});
  const reviewInput = () => ({ texts: S.reviews, counts: c.counts(), names: c.struct.names, show_name: S.name });
  const comparison = h('div', { class: 'mt' });
  const checkTrends = async () => {
    const output = h('div', { class: 'mt' }, 'Checking trends…');
    comparison.replaceChildren(output);
    try {
      const [{ drafts }, archive] = await Promise.all([
        post('wizard/reviews', { ...reviewInput(), average_review: S.average_review }), get('asps'),
      ]);
      if (!drafts.length) output.textContent = 'Enter a category score under the matching installment heading first.';
      else if (!archive.length) output.textContent = 'No ASP tables found in Furui.txt.';
      else output.replaceChildren(reviewComparison(archive, drafts));
    } catch (e) { output.textContent = 'Could not check ASP trends: ' + e.message; }
  };
  const refresh = debounce(async () => {
    try {
      const r = await post('wizard/reviews', reviewInput());
      tallies.forEach((t, i) => { clear(t); r.tables.filter(x => x.installment_index === i).forEach(tb => t.append(
        h('div', { class: 'row between', style: { margin: '4px 0 6px' } }, h('span', { class: 'small muted' }, tb.title), h('button', { class: 'small', onClick: () => copyText(tb.text) }, 'Copy this table')), tallyTable(tb))); });
      clear(fullBox);
      if (r.full_text.trim() && r.tables.length) fullBox.append(h('div', { class: 'row between' }, h('h3', { style: { margin: 0 } }, 'Preliminary tables as text'), h('button', { class: 'primary small', onClick: () => copyText(r.full_text) }, 'Copy all tables')),
        h('pre', { class: 'block mt', style: { maxHeight: '380px', overflow: 'auto', whiteSpace: 'pre' } }, r.full_text));
      else fullBox.append(h('div', { class: 'small muted' }, 'Write some "aspsN:" lines above and the preliminary tables appear here, ready to copy into your .txt file.'));
    } catch (e) { tallies.forEach(t => clear(t).append(h('div', { class: 'small tone-lower' }, e.message))); }
  }, 350);

  const insertTemplate = async (area, key, setter, params) => {
    const t = await get('template', params);
    const txt = t[key]; const cur = setter.get();
    setter.set(cur.trim() ? cur.replace(/\s+$/, '') + '\n' + txt : txt); area.value = setter.get(); c.save(); area.focus(); refresh();
    clear(comparison);
  };
  const cards = S.installments.map((_, i) => {
    const area = c.bind(S.reviews, i, { tag: 'textarea', rows: 10, placeholder: '{1} your thoughts on episode 1…\nmvp1: Hero. Villain\nasps1: sp, np, dia, wb, char, humor, sound, vis, fs, enj, main\n{2} …' }, refresh);
    return card(c.instName(i), `${c.counts()[i]} episodes`, area,
      h('div', { class: 'row between mt' }, h('button', { class: 'small', onClick: () => insertTemplate(area, 'episodes', { get: () => S.reviews[i], set: v => { S.reviews[i] = v; } }, { start: c.offsets()[i], count: c.counts()[i] }) }, '＋ Insert episode template'),
        h('span', { class: 'small muted' }, '{n} starts an episode · mvpN: names separated by "." · aspsN: category + and − (sp, np, dia, wb, char, humor, sound, vis, fs, enj, main; "humour" also counts as humor)')),
      h('div', { class: 'mt scroll-x' }, tallies[i]));
  });

  // ---- average review + calibration against past shows
  const calOut = h('div', {});
  const avgArea = c.bind(S, 'average_review', { tag: 'textarea', rows: 14, placeholder: '=== Season 1 ===\nStory / Plot: 7.5 / 10 …\nNon-plot: 8.0 / 10 …' }, () => cal());
  const thr = h('input', { type: 'range', min: 0.25, max: 2, step: 0.25, value: 1, style: { width: '140px' } });
  const thrL = h('b', {}, '1'); thr.addEventListener('input', () => { thrL.textContent = thr.value; cal(); });
  const cal = debounce(async () => {
    clear(calOut);
    if (!/\d\s*\/\s*10/.test(S.average_review)) { calOut.append(h('div', { class: 'muted' }, 'Write the category scores ("Main: 8.0 / 10 …") and past shows scored within the range will appear here.')); return; }
    try { const r = await post('wizard/calibration', { text: S.average_review, threshold: +thr.value, exclude: S.name }); calOut.append(...r.seasons.map(se => calibrationBlock(se, r.tags, +thr.value))); }
    catch (e) { calOut.append(h('div', { class: 'alert err' }, e.message)); }
  }, 450);
  const avgCard = card('Average review', 'category scores per season', avgArea,
    h('div', { class: 'row between mt' }, h('button', { class: 'small', onClick: () => insertTemplate(avgArea, 'average', { get: () => S.average_review, set: v => { S.average_review = v; } }, { names: c.struct.names.join('|') }) }, '＋ Insert category template'),
      h('button', { class: 'small', onClick: checkTrends }, 'Check ASP trends'),
      h('label', { class: 'row small muted' }, 'Compare within ±', thr, thrL)),
    comparison, h('div', { class: 'mt' }, calOut));
  body.append(h('div', { class: 'col', onInput: e => { if (e.target.tagName === 'TEXTAREA') clear(comparison); } },
    ...cards, h('div', { class: 'card flat' }, fullBox), avgCard));
  refresh(); cal();
}

function tallyTable(tb) {
  return h('table', { class: 'tally' }, h('tr', {}, h('th', {}, `Episodes ${tb.start}–${tb.end}`), tb.keys.map(k => h('th', {}, k))),
    tb.rows.map(r => h('tr', { class: r.label === 'OVR' ? 'ovr' : '' }, h('td', { style: { textAlign: 'left' } }, r.label),
      r.cells.map(x => h('td', { class: x.plus && x.minus ? 'pm' : x.plus ? 'p' : x.minus ? 'm' : '' }, x.text)))));
}

/** Category consistency plot. Pillars (shows you tagged in that category) are drawn big, outlined and labelled;
 *  click a category (chip or axis label) to zoom into it and see every match named. */
function calibrationBlock(se, tags, th) {
  const TONE = { higher: '#4ade80', lower: '#f87171', same: '#fbbf24' };
  const cats = se.categories.filter(x => x.matches.length || x.score != null);
  const allY = se.categories.flatMap(x => [x.score, ...x.matches.map(m => m.score)]);
  const over = { x0: -0.6, x1: CATEGORIES.length - 0.4, y0: Math.max(0, Math.floor(Math.min(...allY, 9)) - 1), y1: 10.4 };
  let zoomIdx = null;
  const plot = new DotPlot({ height: 440, mode: 'plane', labelSpan: 3, onXTick: (v) => zoom(v), lanes: 7,
    xTicks: () => CATEGORIES.map((cat, i) => ({ v: i, label: CAT_SHORT[cat], on: i === zoomIdx })),
    onClick: (p) => { if (p.data?.show) window.open('#/show/' + encodeURIComponent(p.data.show), '_blank'); } });
  const marks = []; const usedTags = new Set(); let nPillars = 0;
  const buildPts = (big) => { const k = big ? 1.5 : 1, pts = [];
    se.categories.forEach((cat) => {
      const xi = CATEGORIES.indexOf(cat.category);
      cat.matches.forEach((m, j) => {
        const pillar = !!(m.tag && tags[m.tag]);
        const col = pillar ? tags[m.tag].color : TONE[m.dir];
        pts.push({ x: xi + ((j % 9) - 4) * 0.07, y: m.score, r: (pillar ? 9 : 5) * k, fill: col, stroke: pillar ? '#ffffff' : null, sw: pillar ? 2.6 : 1, opacity: pillar ? 1 : (big ? 0.8 : 0.55), glow: pillar,
          z: pillar ? 3 : 1, prio: pillar ? 3 : 1, bold: pillar, star: pillar, orbit: pillar, orbitSeed: j % 4, label: `${m.show} · ${m.season} ${m.score}`,
          title: `${m.show} – ${m.season}: ${m.score} (${m.dir === 'higher' ? '+' : m.dir === 'lower' ? '−' : '±'}${m.diff})${pillar ? ' · pillar star: ' + tags[m.tag].label : ''}`, data: m });
      }); });
    return pts; };
  se.categories.forEach((cat) => {
    const xi = CATEGORIES.indexOf(cat.category);
    marks.push({ type: 'diamond', x: xi, y: cat.score, r: 10, fill: '#7c9cff', label: `your ${fmt(cat.score)}` });
    cat.matches.forEach(m => { if (m.tag && tags[m.tag]) { usedTags.add(m.tag); nPillars++; } });
  });
  plot.set(buildPts(false), marks); plot.setDomain(over, false);
  const chips = h('div', { class: 'chips' });
  const drawChips = () => clear(chips).append(h('button', { class: 'chip' + (zoomIdx == null ? ' on' : ''), onClick: () => zoom(null) }, 'All categories'),
    ...se.categories.map(cat => { const i = CATEGORIES.indexOf(cat.category); const np = cat.matches.filter(m => m.tag && tags[m.tag]).length;
      return h('button', { class: 'chip' + (zoomIdx === i ? ' on' : '') + (cat.matches.length ? '' : ' dim'), onClick: () => zoom(i) }, `${CAT_SHORT[cat.category]} ${cat.score} · ${cat.matches.length}${np ? ` (${np}★)` : ''}`); }));
  function zoom(i) {
    if (i == null || i === zoomIdx || !se.categories.some(x => CATEGORIES.indexOf(x.category) === i)) { zoomIdx = null; plot.set(buildPts(false), marks); plot.setDomain(over); }
    else { zoomIdx = i; plot.set(buildPts(true), marks); const sc = se.categories.find(x => CATEGORIES.indexOf(x.category) === i).score; plot.setDomain({ x0: i - 0.55, x1: i + 0.55, y0: sc - th - 0.4, y1: sc + th + 0.4 }); }
    drawChips();
  }
  drawChips();
  return h('div', { class: 'mb' }, h('h3', {}, se.label), chips,
    h('div', { class: 'legend', style: { margin: '10px 0' } }, h('span', {}, h('i', { class: 'tagdot', style: { background: '#7c9cff', transform: 'rotate(45deg)' } }), 'your new score'),
      h('span', { style: { color: TONE.higher } }, '● past show scored higher'), h('span', { style: { color: TONE.same } }, '● same'), h('span', { style: { color: TONE.lower } }, '● lower'),
      ...Object.entries(tags).filter(([k]) => usedTags.has(k)).map(([k, t]) => h('span', {}, h('i', { class: 'tagdot', style: { background: t.color, boxShadow: '0 0 6px ' + t.color } }), `★ pillar: ${t.label}`))),
    plot.el, h('p', { class: 'small muted' }, nPillars ? `Pillars are stars with orbiting matches. Their names appear only when you zoom into a category (they are too crowded zoomed out). Click a category above or on the axis to zoom in; click a dot to open that show in a new tab.` : 'Tag reference shows on a show\'s page (Categories → Tag) and they will stand out here as pillar stars. Click a category to zoom in.'));
}

// ------------------------------------------------------------------ step 7: arcs
function arcCounts(text, off, eps) {
  const nums = (text.match(/\d+/g) || []).map(Number);
  if (nums.length >= 2 && nums.every((v, i) => !i || v > nums[i - 1]) && [0, off].includes(nums[0]) && [eps, off + eps].includes(nums[nums.length - 1])) return nums.slice(1).map((v, i) => v - nums[i]);
  return nums;
}
export function step7(body, c) {
  const { S } = c; const A = S.arcs;
  const inner = h('div', { class: 'col' });
  let updateNames = () => {};
  const draw = () => {
    clear(inner); if (!A.enabled) { inner.append(h('div', { class: 'muted' }, 'Arcs off → the Arcs column says "No information available." everywhere.')); return; }
    const sc = c.scores();
    S.installments.forEach((_, i) => {
      const I = A.items[i];
      if (I.names == null && I.mvps == null && I.reviews == null && I.arcs?.length) {
        // migrate an older draft that stored one object per arc
        I.names = I.arcs.map(a => a.name || '').join(', ');
        I.mvps = I.arcs.map(a => a.mvp || '').join(', ');
        I.reviews = I.arcs.map(a => (a.review || '').trim()).join('\n---\n');
      }
      I.names ??= ''; I.mvps ??= ''; I.reviews ??= '';
      const off = c.offsets()[i], eps = c.counts()[i];
      const out = h('div', { class: 'col' }), status = h('div', {});
      const sync = () => {
        const cs = arcCounts(I.counts, off, eps);
        const names = I.names.split(',').map(x => x.trim());
        const mvps = I.mvps.split(',').map(x => x.trim());
        const reviews = I.reviews.split(/\n?\s*---\s*\n?/).map(x => x.trim());
        I.arcs.length = cs.length;
        for (let k = 0; k < cs.length; k++) I.arcs[k] = { name: names[k] || '', mvp: mvps[k] || '', review: reviews[k] || '' };
        c.save();
        clear(out);
        const given = (I.ratings.match(/\d+(?:\.\d+)?/g) || []).map(Number);
        let pos = off;
        const rows = cs.map((len, k) => {
          const seg = sc.slice(pos, pos + len), avg = seg.length ? seg.reduce((x, y) => x + y, 0) / seg.length : 0;
          const lo = pos + 1, hi = pos + len; pos += len;
          return h('tr', {}, h('td', {}, `Arc ${k + 1}`), h('td', { class: 'muted' }, `${lo}–${hi}`), h('td', {}, fmt(avg)),
            h('td', {}, given[k] != null ? fmt(given[k]) : h('span', { class: 'muted' }, 'avg')),
            h('td', {}, I.arcs[k].name || h('span', { class: 'muted' }, `Arc ${k + 1}`)), h('td', {}, I.arcs[k].mvp || '–'));
        });
        if (cs.length) out.append(h('div', { class: 'scroll-x' }, h('table', { class: 't' }, h('tr', {}, ['Arc', 'Episodes', 'Avg', 'Official', 'Name', 'Official MVP'].map(t => h('th', {}, t))), rows)));
        if (cs.length && cs.reduce((x, y) => x + y, 0) !== eps) out.prepend(h('div', { class: 'alert warn' }, `These arcs add up to ${cs.reduce((x, y) => x + y, 0)} episodes but ${c.instName(i)} has ${eps}.`));
        clear(status);
        if (cs.length) {
          const warn = [];
          const named = names.filter(Boolean).length, mvpN = mvps.filter(Boolean).length;
          if (named < cs.length) warn.push(`only ${named} arc name(s) for ${cs.length} arc(s)`);
          if (mvpN < cs.length) warn.push(`only ${mvpN} official MVP(s) for ${cs.length} arc(s)`);
          if (given.length && given.length < cs.length) warn.push(`only ${given.length} rating(s) for ${cs.length} arc(s)`);
          if (warn.length) status.append(h('div', { class: 'alert warn mt' }, 'Check the lists: ' + warn.join('; ') + '.'));
        }
        updateNames();
      };
      const countsInp = c.bind(I, 'counts', { placeholder: '4, 8   (old form 0, 4, 12 also works)' }, sync);
      const ratingsInp = c.bind(I, 'ratings', { placeholder: '8.5, 9.0 — empty = averages' }, sync);
      const namesInp = c.bind(I, 'names', { placeholder: `${c.instName(i)} arc 1, ${c.instName(i)} arc 2` }, sync);
      const mvpsInp = c.bind(I, 'mvps', { placeholder: 'Slayer, Elf Girl' }, sync);
      const reviewsInp = c.bind(I, 'reviews', { tag: 'textarea', rows: 6, placeholder: 'Review of arc 1…\n---\nReview of arc 2…' }, sync);
      inner.append(card(c.instName(i), `${eps} episodes · whole season in one go`,
        h('div', { class: 'grid g2' },
          field('Episodes per arc', countsInp),
          field('Official ratings per arc (comma separated)', ratingsInp),
          field('Arc names (comma separated)', namesInp),
          field('Official MVPs of the arcs (comma separated)', mvpsInp)),
        h('div', { class: 'mt' }, field('Arc reviews — one box; separate each review with ---', reviewsInp)),
        status, h('div', { class: 'mt' }, out)));
      sync();
    });
    const nameList = h('ol', { class: 'small muted' });
    const rankInput = c.bind(A, 'ranking', { placeholder: '' });
    updateNames = () => {
      const names = [];
      S.installments.forEach((_, i) => { const cs = arcCounts(A.items[i].counts, c.offsets()[i], c.counts()[i]); let pos = c.offsets()[i];
        cs.forEach((len, k) => { names.push(`${A.items[i].arcs?.[k]?.name || `Arc ${k + 1}`} [${pos + 1} - ${pos + len}]`); pos += len; }); });
      clear(nameList).append(...names.map(x => h('li', {}, x)));
      rankInput.placeholder = names.length ? names.map((_, k) => k + 1).join(', ') : '1, 2, 3';
    };
    inner.append(card('Overall', 'ranking of all arcs', nameList, h('div', { class: 'grid g2 mt' },
      field('Rank them (numbers, best first)', rankInput), field('MVP of the show', c.bind(A, 'mvp')))));
    updateNames();
  };
  const mvpBox = h('div', {});
  body.append(h('div', { class: 'col' }, card('MVPs so far', 'counted from the mvpN lines in your reviews', mvpBox), card('Arcs', 'optional', h('label', { class: 'chk' }, c.bind(A, 'enabled', { type: 'checkbox' }, draw), 'This show has arc-by-arc information to record')), inner));
  draw();
  post('wizard/reviews', { texts: S.reviews, counts: c.counts(), names: c.struct.names, show_name: S.name }).then(r => {
    const top = Object.entries(r.mvp_counts).sort((x, y) => y[1] - x[1]).slice(0, 12), colorOf = nameColors();
    if (!top.length) { mvpBox.append(h('div', { class: 'muted' }, 'No mvpN lines found in the reviews yet.')); return; }
    mvpBox.append(chartBox(() => ({ type: 'bar', data: { labels: top.map(x => x[0]), datasets: [{ data: top.map(x => x[1]), backgroundColor: top.map(x => colorOf(x[0])), borderRadius: 4, maxBarThickness: 26 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { y: { grid: { display: false } }, x: { ticks: { precision: 0 } } } } }), 'short'));
  }).catch(e => mvpBox.append(h('div', { class: 'small tone-lower' }, e.message)));
}

// ------------------------------------------------------------------ step 8: finish
export async function step8(body, c) {
  const { S } = c; const out = h('div', {}); body.append(out);
  out.append(h('div', { class: 'empty' }, 'Building the table…'));
  const payload = {
    name: S.name, dropped: S.dropped, scores: c.scores(), installments: S.installments.map(i => ({ type: i.type, season: +i.season || 1, part: +i.part || 1, episodes: +i.episodes })),
    ratings: S.ratings.map(c.num), overall: c.num(S.overall), rewatches: c.num(S.rewatches),
    history: S.history.map(x => ({ start: x.start, end: x.end, watches: x.watches.filter(w => w.date && w.score !== '').map(w => ({ score: +w.score, date: w.date })) })),
    show_watches: (S.show_watches || []).filter(w => w.date && w.score !== '').map(w => ({ score: +w.score, date: w.date })),
    scenes: S.scenes, music: S.music.map(m => ({ mode: m.mode, text: m.text })), music_total: c.num(S.music_total), composers: S.composers,
    reviews: S.reviews, average_review: S.average_review,
    arcs: { enabled: S.arcs.enabled, ranking: S.arcs.ranking, mvp: S.arcs.mvp, installments: S.arcs.items.slice(0, c.n()).map(it => ({ counts: it.counts, ratings: it.ratings, arcs: it.arcs })) },
  };
  let r;
  try { r = await post('wizard/build', payload); }
  catch (e) { clear(out).append(h('div', { class: 'alert err' }, [h('b', {}, 'Cannot build the table yet: '), e.message]), h('p', { class: 'muted' }, 'Go back to the step it mentions, fix it, and come back here.')); return; }
  clear(out);
  const D = r.derived, o = c.offsets(), sc = c.scores();
  const items = S.installments.map((it, i) => ({ name: D.names[i], scores: sc.slice(o[i], o[i] + c.counts()[i]), official: D.ratings[i], avg: D.stats[i].avg, deviation: D.stats[i].deviation, nine: D.stats[i].nine_plus,
    globalStart: o[i], arcs: D.arcs.filter(a => a.installment === D.names[i]) }));
  const act = async (target) => { try { const res = await post('save', { target, name: r.name, rating: r.rating, table: r.table }); toast(target === 'output' ? `Saved to ${res.saved}` : `Database ${res.action}${res.backup ? ' · backup made' : ''}`, 'ok'); } catch (e) { toast(e.message, 'err'); } };
  const colorOf = nameColors();
  const catSets = Object.entries(D.categories || {}).map(([label, cats], i) => ({ label, values: Object.fromEntries(Object.entries(cats).map(([k, v]) => [k, v.score])), color: pal(i) })).filter(x => Object.keys(x.values).length);
  const A = D.all_stats;

  out.append(h('div', { class: 'col' },
    r.warnings.length ? h('div', { class: 'alert warn' }, r.warnings.map(w => h('div', {}, w))) : null,
    h('div', { class: 'card' }, h('div', { class: 'row between' }, h('div', { class: 'row' }, h('h2', { style: { margin: 0 } }, r.name), scorePill(r.rating, `${r.rating}/10`)),
      r.exists ? h('span', { class: 'pill dropped' }, 'already in the database') : h('span', { class: 'pill' }, 'new')),
      h('div', { class: 'row mt' },
        h('button', { class: 'primary', onClick: () => copyText(r.table) }, 'Copy table'), h('button', { onClick: () => copyText(r.block) }, 'Copy with NAME / RATING lines'),
        h('button', { onClick: () => act('output') }, 'Save output.txt'), h('button', { onClick: () => download('output.txt', r.table) }, 'Download'),
        h('button', { class: r.exists ? 'danger' : 'primary', onClick: () => { if (!r.exists || confirm(`"${r.name}" is already in the database. Replace it?`)) act(r.exists ? 'replace' : 'append'); } }, r.exists ? 'Replace in Anime.txt' : 'Add to Anime.txt'),
        h('button', { class: 'ghost', onClick: () => { if (confirm('Clear the draft and start a new review?')) c.restart(); } }, 'Start a new review'))),
    h('div', { class: 'grid g2' }, card('How it looks as a graph', 'arcs shaded when you entered them', chartBox(() => episodeChart(items), 'short')),
      card('Summary', '', h('table', { class: 't' }, h('tr', {}, ['Installment', 'Official', 'Avg', 'σ', 'Eps'].map(t => h('th', {}, t))),
        D.names.map((nm, i) => h('tr', {}, h('td', {}, nm), h('td', {}, scorePill(D.ratings[i])), h('td', { class: 'muted' }, fmt(D.stats[i].avg)), h('td', { class: 'muted' }, fmt(D.stats[i].deviation)), h('td', { class: 'muted' }, D.stats[i].episodes))),
        h('tr', {}, h('td', {}, h('b', {}, 'Average')), h('td', {}, scorePill(D.user_weighted_avg)), h('td', { class: 'muted' }, fmt(D.weighted_avg)), h('td', { class: 'muted' }, fmt(A.deviation)), h('td', { class: 'muted' }, A.episodes))),
        h('p', { class: 'small muted' }, `Average σ is over all ${A.episodes} episodes together (range ${A.min}–${A.max}).`))),
    catSets.length || D.arcs.length ? h('div', { class: 'grid g2' },
      catSets.length ? card('Average review', 'category scores per season', chartBox(() => radarChart(CATEGORIES, catSets), 'tall')) : null,
      D.arcs.length ? card('Arcs', 'ranking and ratings', h('table', { class: 't' }, h('tr', {}, ['Arc', 'Eps', 'Rating', 'Avg', 'MVP'].map(t => h('th', {}, t))),
        D.arcs.map(x => h('tr', {}, h('td', {}, x.name, h('div', { class: 'small muted' }, x.installment)), h('td', {}, `${x.start}–${x.end}`), h('td', {}, scorePill(x.rating)), h('td', { class: 'muted' }, fmt(x.avg)), h('td', {}, x.mvp || '–')))),
        D.arc_ranking.length ? h('div', { class: 'mt' }, h('h3', {}, 'Your ranking'), h('ol', { style: { margin: 0, paddingLeft: '20px' } }, D.arc_ranking.map(x => h('li', {}, x.name)))) : null) : null) : null,
    D.arcs.length ? card('MVPs per arc', 'every MVP counted (the table itself keeps the top four)', h('div', { class: 'arcgrid' }, D.arcs.map(x => h('div', { class: 'card flat', style: { padding: '12px' } },
      h('div', { class: 'row between' }, h('b', { class: 'small' }, x.name), scorePill(x.rating)),
      x.mvps.length ? [chartBox(() => mvpPie(x.mvps, colorOf), 'pie'), h('div', { class: 'col', style: { gap: '3px', marginTop: '8px' } }, x.mvps.map(m => h('div', { class: 'legend-li' }, h('i', { class: 'tagdot', style: { background: colorOf(m.name) } }), `${m.name} · ${m.count}`)))]
        : h('div', { class: 'small muted', style: { padding: '30px 0', textAlign: 'center' } }, 'no mvpN lines in this arc'))))) : null,
    card('The table', 'exactly what goes into Anime.txt · scroll sideways', h('pre', { class: 'table' }, r.table))));
}
