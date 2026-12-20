import { h, clear, fmt, scorePill, scoreColor, toast, copyText, download, enterNext, field, $, $$ } from '../ui.js';
import { get, post, debounce } from '../api.js';
import { chartBox, episodeChart, destroyCharts, CATEGORIES, CAT_SHORT, pal } from '../charts.js';
import { closePanel } from '../components.js';
import { card } from './common.js';

const STEPS = ['Scores', 'Ratings', 'Watching', 'Scenes', 'Music', 'Reviews', 'Arcs', 'Finish'];
const KEY = 'rh.draft.v2';
const TYPES = ['Season', 'Season Part', 'OVA', 'Movie'];

// ------------------------------------------------------------------ state
const blank = () => ({
  name: '', dropped: false, scoresText: '', installments: [{ type: 'Season', season: 1, part: 1, episodes: 0 }],
  ratings: [''], overall: '', rewatches: '', show_watches: [], history: [{ start: '', end: '', watches: [] }], scenes: '',
  music: [{ mode: 'n', text: '' }], music_total: '', composers: '', reviews: [''], average_review: '',
  arcs: { enabled: false, items: [{ counts: '', ratings: '', names: '', mvps: '', reviews: '', arcs: [] }], ranking: '', mvp: '' }, step: 0,
});
let S, struct = { names: [], stats: [] };
const save = debounce(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) { /* storage may be unavailable */ } }, 250);
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (_) { return null; } };
const parseScores = (t) => (t || '').split(/[\s;,]+/).filter(Boolean).map(Number).filter(x => !isNaN(x));
const num = (v) => (v === '' || v == null) ? null : parseFloat(String(v).replace(',', '.'));
const scores = () => parseScores(S.scoresText);
const counts = () => S.installments.map(i => +i.episodes || 0);
const offsets = () => { let o = 0; return counts().map(c => { const r = o; o += c; return r; }); };
const n = () => S.installments.length;
const instName = (i) => struct.names[i] || `Installment ${i + 1}`;
const statOf = (i) => struct.stats[i];

function ensureLen() {
  const N = n(), fill = (arr, mk) => { while (arr.length < N) arr.push(mk()); arr.length = N; };
  fill(S.ratings, () => ''); fill(S.history, () => ({ start: '', end: '', watches: [] })); fill(S.music, () => ({ mode: 'n', text: '' }));
  fill(S.reviews, () => ''); fill(S.arcs.items, () => ({ counts: '', ratings: '', names: '', mvps: '', reviews: '', arcs: [] }));
}
const bind = (obj, key, attrs = {}, after) => {
  const el = h(attrs.tag || 'input', attrs);
  if (attrs.type === 'checkbox') { el.checked = !!obj[key]; el.addEventListener('change', () => { obj[key] = el.checked; save(); after && after(el.checked); }); }
  else { el.value = obj[key] ?? ''; el.addEventListener('input', () => { obj[key] = el.value; save(); after && after(el.value); }); }
  return el;
};

// ------------------------------------------------------------------ shell
export function wizard(root) {
  const saved = load();
  S = Object.assign(blank(), saved || {});
  const fresh = !saved || (!saved.scoresText && !saved.name);
  ensureLen();
  const stepper = h('div', { class: 'stepper' });
  const body = h('div', {});
  const foot = h('div', { class: 'footnav' });
  const banner = h('div', {});
  root.append(h('div', { class: 'page fade' }, h('div', { class: 'row between' }, h('div', {}, h('h1', {}, 'New review'),
    h('p', { class: 'sub' }, 'The whole old questionnaire on one screen at a time. Everything is saved as a draft while you type.')),
    h('button', { class: 'ghost small', onClick: () => { if (confirm('Throw away this draft and start a new review?')) ctx.restart(); } }, 'Start fresh')),
    banner, stepper, body, foot));
  if (!fresh) banner.append(h('div', { class: 'alert ok mb' }, `Draft restored${S.name ? ': ' + S.name : ''}. Continue where you left off.`));

  const go = async (k) => {
    if (S.step !== k && banner.firstChild) clear(banner);
    S.step = Math.max(0, Math.min(STEPS.length - 1, k)); save(); destroyCharts();
    if (S.step > 0) await refreshStructure();
    ensureLen(); drawStepper(); clear(body);
    await STEP_FNS[S.step](body);
    drawFoot(); window.scrollTo?.(0, 0); $('#main').scrollTop = 0;
    const first = $('[data-autofocus]', body) || $('input:not([type=checkbox]),textarea', body); first?.focus();
  };
  ctx.go = go;
  ctx.restart = () => { localStorage.removeItem(KEY); S = blank(); struct = { names: [], stats: [] }; go(0); };
  const drawStepper = () => clear(stepper).append(...STEPS.map((t, i) => h('div', { class: 'step' + (i === S.step ? ' on' : '') + (i < S.step ? ' done' : ''), onClick: () => go(i) }, h('i', {}, i < S.step ? '✓' : i + 1), t)));
  const drawFoot = () => clear(foot).append(
    h('button', { disabled: S.step === 0, onClick: () => go(S.step - 1) }, '← Back ', h('span', { class: 'kbd' }, 'Alt ←')),
    h('span', { class: 'small muted' }, 'Enter = next field · ', h('span', { class: 'kbd' }, 'Ctrl'), '+', h('span', { class: 'kbd' }, 'Enter'), ' = next step'),
    S.step < STEPS.length - 1 ? h('button', { class: 'primary', onClick: () => go(S.step + 1) }, 'Next → ') : h('span'));
  const keys = (e) => {
    if ((e.ctrlKey && e.key === 'Enter') || (e.altKey && e.key === 'ArrowRight')) { e.preventDefault(); go(S.step + 1); }
    else if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); go(S.step - 1); }
    else if (e.altKey && e.key.toLowerCase() === 'v' && S.step === 0) { e.preventDefault(); $('#pasteScores')?.click(); }
  };
  document.addEventListener('keydown', keys);
  window.addEventListener('hashchange', () => document.removeEventListener('keydown', keys), { once: true });
  enterNext(body);
  go(S.step);
}

async function refreshStructure() {
  const sc = scores();
  if (!sc.length) { struct = { names: S.installments.map((_, i) => `Installment ${i + 1}`), stats: [] }; return null; }
  try {
    const r = await post('wizard/structure', { scores: sc, installments: S.installments.map(i => ({ type: i.type, season: +i.season || 1, part: +i.part || 1, episodes: +i.episodes || 0 })) });
    if (r.error) { struct = { names: r.names || [], stats: [], error: r.error }; return r.error; }
    struct = { names: r.names, stats: r.stats }; return null;
  } catch (e) { struct = { names: [], stats: [], error: e.message }; return e.message; }
}

// ------------------------------------------------------------------ step 1: scores & structure
async function step1(body) {
  const info = h('div', { class: 'small muted' });
  const alertBox = h('div', {});
  const preview = h('div', {});
  const insts = h('div', {});
  const structure = h('input', { placeholder: 'Episodes per installment, e.g. 12, 12   (the old "0, 12, 24" works too)', id: 'structure' });
  const syncStructure = () => { structure.value = counts().join(', '); };

  const applyStructure = (text) => {
    const nums = (text.match(/\d+/g) || []).map(Number);
    let cs = nums.length >= 2 && nums[0] === 0 ? nums.slice(1).map((v, i) => v - nums[i]) : nums;
    cs = cs.filter(c => c > 0);
    if (!cs.length) cs = [scores().length || 0];
    S.installments = cs.map((c, i) => Object.assign(S.installments[i] ? { ...S.installments[i] } : { type: 'Season', season: 1, part: 1 }, { episodes: c }));
    ensureLen(); save();
  };
  const refresh = debounce(async () => {
    const sc = scores();
    const raw = S.scoresText.split(/[\s;,]+/).filter(Boolean);
    info.textContent = sc.length ? `${sc.length} scores read` + (raw.length !== sc.length ? ` · ${raw.length - sc.length} unreadable token(s) ignored` : '') : 'Paste your per-episode scores (comma separated).';
    if (sc.length && counts().reduce((a, b) => a + b, 0) === 0) { S.installments[0].episodes = sc.length; syncStructure(); }
    const err = await refreshStructure();
    clear(alertBox); if (err) alertBox.append(h('div', { class: 'alert warn' }, err));
    drawInsts(); drawPreview();
  }, 180);

  const scoresBox = bind(S, 'scoresText', { tag: 'textarea', rows: 3, placeholder: '8.5, 9.0, 7.75, 10.0, …', 'data-autofocus': '1' }, refresh);
  const pasteBtn = h('button', { id: 'pasteScores', onClick: async () => {
    let t = '';
    try { t = await navigator.clipboard.readText(); } catch (_) { try { t = (await get('clipboard')).text; } catch (e) { toast(e.message, 'err'); return; } }
    scoresBox.value = t.trim(); S.scoresText = scoresBox.value; save(); refresh(); toast('Scores pasted from the clipboard', 'ok');
  } }, '📋 Paste from clipboard ', h('span', { class: 'kbd' }, 'Alt V'));
  structure.addEventListener('input', () => { applyStructure(structure.value); refresh(); });

  function drawInsts() {
    clear(insts);
    const sc = scores(), sum = counts().reduce((a, b) => a + b, 0);
    insts.append(h('table', { class: 't' }, h('tr', {}, ['#', 'Type', 'Episodes', 'Becomes', 'Avg', 'σ', '9+', '10s'].map(t => h('th', {}, t))),
      S.installments.map((it, i) => {
        const st = statOf(i);
        return h('tr', {}, h('td', { class: 'muted' }, i + 1),
          h('td', {}, h('div', { class: 'row', style: { gap: '6px', flexWrap: 'nowrap' } }, bind(it, 'type', { tag: 'select', style: { width: '130px' } }, () => { refresh(); drawInsts(); }),
            ...(TYPES.includes(it.type) && it.type === 'Season Part' ? [h('span', { class: 'small muted' }, 'S'), bind(it, 'season', { type: 'number', min: 1, style: { width: '58px' } }, refresh), h('span', { class: 'small muted' }, 'P'), bind(it, 'part', { type: 'number', min: 1, style: { width: '58px' } }, refresh)] : []))),
          h('td', {}, bind(it, 'episodes', { type: 'number', min: 1, style: { width: '80px' } }, () => { syncStructure(); refresh(); })),
          h('td', {}, h('b', {}, instName(i))), h('td', {}, st ? scorePill(st.avg) : '–'), h('td', { class: 'muted' }, st ? fmt(st.deviation) : '–'),
          h('td', { class: 'muted' }, st ? st.nine_plus.length : '–'), h('td', { class: 'muted' }, st ? st.tens.length : '–'));
      })));
    // fill the <select> options (bind() created empty selects)
    $$('select', insts).forEach((sel, i) => { TYPES.forEach(t => sel.append(h('option', { value: t }, t))); sel.value = S.installments[i].type; });
    if (sc.length && sum !== sc.length) insts.append(h('div', { class: 'alert warn mt' }, `The installments add up to ${sum} episodes but there are ${sc.length} scores.`));
  }
  function drawPreview() {
    clear(preview); const sc = scores(); if (!sc.length || !struct.stats.length) return;
    const o = offsets();
    const items = S.installments.map((it, i) => ({ name: instName(i), scores: sc.slice(o[i], o[i] + (+it.episodes || 0)), official: null, avg: statOf(i)?.avg, deviation: statOf(i)?.deviation, nine: statOf(i)?.nine_plus }));
    if (items.some(i => !i.scores.length)) return;
    preview.append(chartBox(() => { const c = episodeChart(items); c.data.datasets.splice(1, 1); return c; }, 'short'));
  }

  body.append(h('div', { class: 'grid g-side' },
    h('div', { class: 'col' },
      card('The show', '', h('div', { class: 'row' }, h('div', { class: 'grow' }, field('Anime name', bind(S, 'name', { placeholder: 'e.g. Goblin Slayer' }))), h('label', { class: 'chk', style: { paddingTop: '20px' } }, bind(S, 'dropped', { type: 'checkbox' }), 'dropped'))),
      card('Episode scores', 'one number per episode, in order', scoresBox, h('div', { class: 'row between mt' }, info, pasteBtn)),
      card('Installments', 'how the episodes split into seasons / movies / OVAs', field('Episodes per installment', structure), alertBox, h('div', { class: 'mt scroll-x' }, insts))),
    h('div', { class: 'col' }, card('Preview', 'ringed dots = 9+ episodes', preview, h('p', { class: 'small muted' }, 'Averages and deviations use the exact formulas of the old script. "Becomes" is the installment name that will appear in the table.')))));
  syncStructure(); refresh();
}

// ------------------------------------------------------------------ step 2: ratings
function step2(body) {
  const panel = closePanel({ compact: true });
  const wAvg = () => { const c = counts(); const vals = S.installments.map((_, i) => num(S.ratings[i]) ?? statOf(i)?.avg ?? 0); const tot = c.reduce((a, b) => a + b, 0); return tot ? +(vals.reduce((s, v, i) => s + v * c[i], 0) / tot).toFixed(2) : null; };
  const overallInput = bind(S, 'overall', { type: 'number', step: '0.01', min: 0, max: 10, placeholder: fmt(wAvg()) }, v => panel.update(num(v)));
  const avgHint = h('span', {}); const upd = () => { overallInput.placeholder = fmt(wAvg()); avgHint.textContent = fmt(wAvg()); };
  const rows = S.installments.map((_, i) => {
    const st = statOf(i);
    const inp = bind(S.ratings, i, { type: 'number', step: '0.05', min: 0, max: 10, placeholder: st ? fmt(st.avg) : '', style: { fontSize: '18px', fontWeight: 700 } }, (v) => { panel.update(num(v)); upd(); });
    inp.addEventListener('focus', () => panel.update(num(inp.value) ?? st?.avg));
    return h('div', { class: 'card flat' }, h('div', { class: 'row between' }, h('b', {}, instName(i)), h('span', { class: 'small muted' }, st ? `${st.episodes} eps · avg ${fmt(st.avg)} · σ ${fmt(st.deviation)} · range ${st.min}–${st.max}` : '')),
      field('Your official score for it', inp, st ? `Leave empty to use the average (${fmt(st.avg)}).` : ''));
  });
  const q = h('input', { placeholder: 'Series; Season 1; Review', style: { fontFamily: 'var(--mono)' } });
  const out = h('pre', { class: 'block', style: { maxHeight: '260px', overflow: 'auto', display: 'none' } });
  q.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter') return; e.stopPropagation();
    const parts = q.value.split(/;\s*/); if (parts.length < 3) { out.style.display = 'block'; out.textContent = 'Use:  Series; Installment; Column'; return; }
    const header = parts.pop(), inst = parts.pop();
    try { out.style.display = 'block'; out.textContent = (await get('field', { series: parts.join('; '), installment: inst, header })).text; } catch (er) { out.textContent = er.message; }
  });
  body.append(h('div', { class: 'grid g-side' },
    h('div', { class: 'col' }, ...rows,
      n() > 1 ? card('Overall score', '', field('Final score for the whole show', overallInput, h('span', {}, 'Leave empty to use the episode-weighted mean of your scores above: ', avgHint))) : h('p', { class: 'small muted' }, 'One installment: its score is also the overall score.')),
    h('div', { class: 'col', style: { position: 'sticky', top: '0', alignSelf: 'start' } }, card('Close to…', 'what you gave nearby shows', panel),
      card('Look something up', 'old search mode', q, out))));
  upd(); const f0 = num(S.ratings[0]) ?? statOf(0)?.avg; panel.update(f0);
}

// ------------------------------------------------------------------ step 3: watching
let calcSWref = null;
const parseDMY = (t) => { const [d, m, y] = (t || '').trim().replace(/[.\-\s]+/g, '/').split('/').map(Number); return new Date(y, m - 1, d); };
function overallGuess() { const c = counts(); const tot = c.reduce((a, b) => a + b, 0); if (!tot) return null; return +(S.installments.reduce((sum, _, i) => sum + (num(S.ratings[i]) ?? statOf(i)?.avg ?? 0) * c[i], 0) / tot).toFixed(2); }
function step3(body) {
  const cards = S.installments.map((_, i) => {
    const H = S.history[i]; const result = h('div', { class: 'small', style: { whiteSpace: 'pre-wrap', fontFamily: 'var(--mono)' } });
    const list = h('div', { class: 'col', style: { gap: '8px' } });
    const calc = debounce(async () => {
      if (!H.start && !H.watches.some(w => w.date)) { result.textContent = 'No dates → "No data available." and the days total becomes unknown.'; result.className = 'small muted'; return; }
      try {
        const r = await post('wizard/history', { episodes: counts()[i], start: H.start, end: H.end, watches: H.watches.filter(w => w.date && w.score !== ''), newest: num(S.ratings[i]) ?? statOf(i)?.avg });
        result.className = 'small'; result.textContent = r.text;
      } catch (e) { result.className = 'small tone-lower'; result.textContent = e.message; }
      calcSWref && calcSWref();
    }, 250);
    const drawW = () => { clear(list).append(...H.watches.map((w, k) => h('div', { class: 'row', style: { gap: '8px', flexWrap: 'nowrap' } },
      bind(w, 'score', { type: 'number', step: '0.05', placeholder: 'earlier score', style: { width: '130px' } }, calc), bind(w, 'date', { placeholder: 'date of that watch DD/MM/YYYY' }, calc),
      h('button', { class: 'ghost small danger', onClick: () => { H.watches.splice(k, 1); save(); drawW(); calc(); } }, '✕')))); };
    drawW();
    const c = card(instName(i), `${counts()[i]} episodes`,
      h('div', { class: 'grid g2' }, field('Started watching', bind(H, 'start', { placeholder: 'DD/MM/YYYY', ...(i === 0 ? { 'data-autofocus': '1' } : {}) }, calc)), field('Finished watching', bind(H, 'end', { placeholder: 'DD/MM/YYYY' }, calc))),
      h('div', { class: 'mt' }, h('h3', {}, 'Earlier watches (rewatch)'), list, h('button', { class: 'small mt', onClick: () => { H.watches.push({ score: '', date: '' }); save(); drawW(); } }, '+ add an earlier watch')),
      h('div', { class: 'mt' }, h('h3', {}, 'Becomes the History cell'), result));
    calc(); return c;
  });
  // ---- whole show: earlier overall ratings + a rewatchability factor for the series as a whole
  const SW = S.show_watches; const swResult = h('div', { class: 'small', style: { whiteSpace: 'pre-wrap', fontFamily: 'var(--mono)' } }); const swList = h('div', { class: 'col', style: { gap: '8px' } });
  const calcSW = debounce(async () => {
    const valid = SW.filter(w => w.date && w.score !== '');
    if (!valid.length) { swResult.className = 'small muted'; swResult.textContent = 'No earlier whole-show watch → the Average History has no rewatchability line.'; return; }
    const ends = S.history.map(x => x.end).filter(Boolean);
    if (ends.length < n() || S.history.some(x => !x.start)) { swResult.className = 'small tone-near'; swResult.textContent = 'Fill in the start and finish dates of every installment above – the finish date of the last one is when this watch of the whole show ended.'; return; }
    const last = ends.reduce((a, b) => parseDMY(b) > parseDMY(a) ? b : a);
    try { const r = await post('wizard/rewatch', { newest: num(S.overall) ?? overallGuess(), end_date: last, watches: valid });
      swResult.className = 'small'; swResult.textContent = `${r.label} [${r.factor}]\n(new overall ${fmt(num(S.overall) ?? overallGuess())} vs. ${valid.map(w => `${w.score} on ${w.date}`).join(', ')}; finished ${last})`; }
    catch (e) { swResult.className = 'small tone-lower'; swResult.textContent = e.message; }
  }, 250);
  calcSWref = calcSW;
  const drawSW = () => { clear(swList).append(...SW.map((w, k) => h('div', { class: 'row', style: { gap: '8px', flexWrap: 'nowrap' } },
    bind(w, 'score', { type: 'number', step: '0.05', min: 0, max: 10, placeholder: 'overall rating then', style: { width: '170px' } }, calcSW), bind(w, 'date', { placeholder: 'when that watch ended DD/MM/YYYY' }, calcSW),
    h('button', { class: 'ghost small danger', onClick: () => { SW.splice(k, 1); save(); drawSW(); calcSW(); } }, '✕')))); };
  drawSW(); calcSW();
  body.append(h('div', { class: 'col' }, ...cards, card('Whole show', 'rewatching the series as a whole', field('Number of series rewatches', bind(S, 'rewatches', { type: 'number', min: 0, placeholder: 'auto: ' + Math.max(0, ...S.history.map(x => x.watches.length), SW.length) }), 'Written into the Average row.'),
    h('div', { class: 'mt' }, h('h3', {}, 'Earlier watches of the whole show'), swList, h('button', { class: 'small mt', onClick: () => { SW.push({ score: '', date: '' }); save(); drawSW(); } }, '+ add an earlier watch of the whole show')),
    h('div', { class: 'mt' }, h('h3', {}, 'Rewatchability of the whole show'), swResult))));
}

// ------------------------------------------------------------------ step 4: scenes
function step4(body) {
  const out = h('div', {});
  const draw = debounce(async () => {
    try {
      const r = await post('wizard/scenes', { text: S.scenes, name: S.name || 'Anime', installments: struct.names });
      clear(out);
      if (!S.scenes.trim()) { out.append(h('div', { class: 'muted' }, 'No scenes → every Favourite Scenes cell becomes "N/A".')); return; }
      if (r.errors.length) out.append(h('div', { class: 'alert warn mb' }, r.errors.map(e => h('div', {}, e))));
      out.append(h('div', { class: 'grid g2' },
        h('div', {}, h('div', { class: 'row between' }, h('h3', {}, 'Formatted list (X scenes left out)'), h('button', { class: 'small', onClick: () => copyText(r.formatted.join('\n')) }, 'Copy')), h('pre', { class: 'block' }, r.formatted.join('\n') || '–')),
        h('div', {}, h('h3', {}, 'Goes into the table'), h('div', { class: 'col' },
          Object.entries(r.per_installment).map(([k, v]) => h('div', {}, h('b', {}, `${k} · {X} scenes`), h('div', { class: 'small mono muted' }, v || '(none)'))),
          h('div', {}, h('b', {}, 'Average · rated scenes'), h('div', { class: 'small mono muted' }, r.average || '(none)'))))));
    } catch (e) { clear(out).append(h('div', { class: 'alert err' }, e.message)); }
  }, 250);
  body.append(card('Favourite scenes', 'optional', h('p', { class: 'small muted' }, 'Format: ', h('code', {}, 's1e1 - 13:47 {A+}, s1e6 - 54:22 {X}, s2p1e3 - 19:44 {B}, ova1e2 - 03:10 {S}, mov1e1 - 40:00 {A}'),
    ' — {X} means "list it in the installment but do not grade it". Commas or new lines both work.'),
    bind(S, 'scenes', { tag: 'textarea', rows: 5, 'data-autofocus': '1' }, draw), h('div', { class: 'mt' }, out)));
  draw();
}

const STEP_FNS = [step1, step2, step3, step4, (b) => import('./wizard2.js').then(m => m.step5(b, ctx)), (b) => import('./wizard2.js').then(m => m.step6(b, ctx)),
  (b) => import('./wizard2.js').then(m => m.step7(b, ctx)), (b) => import('./wizard2.js').then(m => m.step8(b, ctx))];
const ctx = { overallGuess, get S() { return S; }, get struct() { return struct; }, counts, offsets, n, instName, statOf, scores, num, bind, save, STEPS, KEY, blank,
  reset() { localStorage.removeItem(KEY); } };
