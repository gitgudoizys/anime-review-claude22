import { h, clear, fmt, toast, copyText, field, enterNext } from '../ui.js';
import { get, post } from '../api.js';
import { card } from './common.js';

const TABS = [['files', 'File renamers'], ['templates', 'Review templates'], ['music', 'Music formatter'], ['scenes', 'Format scenes'], ['unwind', 'Unwinder']];

export function tools(root, params) {
  const tab = params.get('tab') || 'files';
  const body = h('div', { class: 'col' });
  root.append(h('div', { class: 'page fade' }, h('h1', {}, 'Tools'), h('p', { class: 'sub' }, 'The smaller commands of the old menu, each as its own page.'),
    h('div', { class: 'tabs' }, TABS.map(([k, l]) => h('a', { class: 'tab' + (tab === k ? ' on' : ''), href: '#/tools?tab=' + k, style: { textDecoration: 'none' } }, l))), body));
  enterNext(body);
  ({ files, templates, music, scenes, unwind }[tab] || files)(body);
}

// ---------------------------------------------------------------- folder picker + plan/apply
function folderPicker(state, key, placeholder) {
  const input = h('input', { placeholder, value: state[key] || '' });
  const list = h('div', { class: 'filelist', style: { display: 'none', marginTop: '6px' } });
  const show = async (p) => {
    try {
      const r = await get('fs', { path: p ?? '' }); list.style.display = 'block'; clear(list);
      list.append(h('div', { class: 'muted' }, h('b', {}, r.path || 'Drives'), h('span', { class: 'grow' }), h('span', {}, `${r.files} files here`)),
        r.parent != null && r.path ? h('div', { onClick: () => show(r.parent) }, '⬑ ..') : null,
        ...r.dirs.map(d => h('div', { onClick: () => show((r.path ? r.path.replace(/[\\/]$/, '') + (r.path.includes('\\') ? '\\' : '/') : '') + d) }, '📁 ' + d)),
        r.path ? h('div', { style: { position: 'sticky', bottom: 0, background: 'var(--surface)' } }, h('button', { class: 'small primary', onClick: () => { input.value = r.path; state[key] = r.path; list.style.display = 'none'; } }, 'Use this folder')) : null);
    } catch (e) { toast(e.message, 'err'); }
  };
  input.addEventListener('input', () => { state[key] = input.value; });
  return h('div', {}, h('div', { class: 'row', style: { flexWrap: 'nowrap' } }, input, h('button', { onClick: () => show(input.value.replace(/^["']|["']$/g, '')) }, 'Browse…')), list);
}
function planView(state, run) {
  const out = h('div', {});
  state.error = (msg) => { clear(out).append(h('div', { class: 'alert err mt', style: { whiteSpace: 'pre-wrap' } }, msg)); };
  state.render = (r, applied) => {
    clear(out); if (!r) return;
    out.append(h('div', { class: 'col mt' }, ...(r.warnings || []).map(w => h('div', { class: 'alert warn' }, w)),
      h('div', { class: 'scroll-x' }, h('table', { class: 't' }, h('tr', {}, ['Now', '→', 'New name', applied ? 'Result' : 'Status'].map(t => h('th', {}, t))),
        (applied || r.items).map(i => h('tr', {}, h('td', { class: 'mono small' }, i.old), h('td', {}, '→'), h('td', { class: 'mono small', style: { color: i.status === 'same' ? 'var(--muted)' : '' } }, i.new),
          h('td', { class: 'small ' + (['ok', 'renamed'].includes(i.result || i.status) ? 'tone-higher' : 'tone-near') }, i.result || i.status)))))));
  };
  return out;
}

function files(body) {
  const V = { folder: '', show: '', season: 1, language: '' };
  const vOut = planView(V); let vPlan = null;
  const vFolder = folderPicker(V, 'folder', 'C:\\Users\\You\\Downloads\\Some Show Season 1');
  const vShow = h('input', { value: V.show, placeholder: 'Show name' }); vShow.oninput = () => { V.show = vShow.value; };
  const vSeason = h('input', { type: 'number', min: 0, value: 1 }); vSeason.oninput = () => { V.season = +vSeason.value; };
  const vLang = h('input', { placeholder: 'e.g. English (leave empty if none)' }); vLang.oninput = () => { V.language = vLang.value; };
  const vApply = h('button', { class: 'primary', disabled: true }, 'Rename');
  const vNext = h('button', { style: { display: 'none' } }, 'Next season →');
  const doPlan = async () => { try { vPlan = await post('rename/plan', { kind: 'video', folder: V.folder, show: V.show, season: V.season, language: V.language }); V.render(vPlan); vApply.disabled = !vPlan.items.some(i => i.status === 'ok'); vApply.textContent = `Rename ${vPlan.items.filter(i => i.status === 'ok').length} files`; } catch (e) { V.error(e.message); vApply.disabled = true; } };
  vApply.onclick = async () => { const r = await post('rename/apply', { folder: vPlan.folder, items: vPlan.items }); V.render(vPlan, r.results); vApply.disabled = true; vNext.style.display = ''; toast(`${r.results.filter(x => x.result === 'renamed').length} files renamed`, 'ok'); };
  vNext.onclick = () => { V.season += 1; vSeason.value = V.season; V.folder = ''; vFolder.querySelector('input').value = ''; V.render(null); vNext.style.display = 'none'; vFolder.querySelector('input').focus(); };

  const M = { folder: '', mode: '1', ost: '' }; const mOut = planView(M); let mPlan = null;
  const mFolder = folderPicker(M, 'folder', 'C:\\Users\\You\\Music\\Some Soundtrack');
  const mMode = h('select', {}, h('option', { value: '1' }, 'Solo mission – pair files (sorted) with the list, in order'), h('option', { value: '2' }, 'Co-op replay – only files that start with the track number')); mMode.onchange = () => { M.mode = mMode.value; };
  const mOst = h('textarea', { rows: 8, placeholder: 'OST 1 : Title - 8.5/10\nOST 2 : 変なタイトル - 9.0/10' }); mOst.oninput = () => { M.ost = mOst.value; };
  const mApply = h('button', { class: 'primary', disabled: true }, 'Rename');
  const mPlanBtn = h('button', { onClick: async () => { try { mPlan = await post('rename/plan', { kind: 'music', folder: M.folder, mode: M.mode, ost: M.ost }); M.render(mPlan); mApply.disabled = !mPlan.items.some(i => i.status === 'ok'); mApply.textContent = `Rename ${mPlan.items.filter(i => i.status === 'ok').length} files`; } catch (e) { M.error(e.message); mApply.disabled = true; } } }, 'Preview');
  mApply.onclick = async () => { const r = await post('rename/apply', { folder: mPlan.folder, items: mPlan.items }); M.render(mPlan, r.results); mApply.disabled = true; toast(`${r.results.filter(x => x.result === 'renamed').length} files renamed`, 'ok'); };

  body.append(
    card('Episode files', 'Show [1x03].mkv · [Language] Show [1x03].srt', h('div', { class: 'col' }, field('Folder', vFolder), h('div', { class: 'grid g3' }, field('Show name', vShow), field('Season number', vSeason), field('Subtitle language', vLang)),
      h('div', { class: 'row' }, h('button', { onClick: doPlan }, 'Preview'), vApply, vNext), vOut, h('p', { class: 'small muted' }, 'Nothing is renamed until you press the Rename button. Files are numbered in natural order (Episode 2 before Episode 10); subtitles (.srt .ass .ssa .vtt) and videos (.mkv .mp4 .avi .webm .m4v) are counted separately.'))),
    card('Soundtrack files', '[8.50] Title, #03.flac', h('div', { class: 'col' }, field('Folder', mFolder), field('Mode', mMode), field('Your OST lines (as in the table; "Opening"/"Ending" lines are ignored)', mOst), h('div', { class: 'row' }, mPlanBtn, mApply), mOut)));
}

function templates(body) {
  const st = { start: 0, count: 12, songs: 0, names: 'Season 1' };
  const out = h('div', { class: 'col' });
  const draw = async () => {
    try {
      const t = await get('template', { start: st.start, count: st.count, songs: st.songs, names: st.names.split(',').map(x => x.trim()).join('|') });
      clear(out).append(...[['Per-episode skeleton', t.episodes], ['Average review skeleton', t.average], ['Song list', t.songs]].filter(x => x[1]).map(([title, txt]) =>
        h('div', {}, h('div', { class: 'row between' }, h('h3', {}, title), h('button', { class: 'small', onClick: () => copyText(txt) }, 'Copy')), h('pre', { class: 'block', style: { maxHeight: '300px', overflow: 'auto' } }, txt))));
    } catch (e) { toast(e.message, 'err'); }
  };
  const mk = (k, label, type = 'number') => field(label, h('input', { type, value: st[k], oninput: (e) => { st[k] = type === 'number' ? +e.target.value : e.target.value; draw(); } }));
  body.append(card('Review formatting', 'the old "f" mode', h('div', { class: 'grid g4' }, mk('start', 'Episodes before this installment'), mk('count', 'Episodes in it'), mk('songs', 'Number of songs'), mk('names', 'Installment names (comma separated)', 'text')), h('div', { class: 'mt' }, out)));
  draw();
}

function music(body) {
  const F = { platform: 'y', tracks: '', ratings: '', remove: '', count: '', strip: false };
  const out = h('div', {});
  const area = (k, rows, ph) => { const t = h('textarea', { rows, placeholder: ph, value: F[k] }); t.oninput = () => { F[k] = t.value; }; t.id = 'mf-' + k; return t; };
  const sel = h('select', {}, [['y', 'YouTube Music'], ['s', 'Spotify'], ['f', 'Fandom']].map(([v, l]) => h('option', { value: v }, l))); sel.onchange = () => { F.platform = sel.value; };
  const run = async () => {
    try {
      const r = await post('wizard/music-format', { platform: F.platform, tracks: F.tracks, ratings: F.ratings, remove: F.remove, song_count: F.count, strip_numbers: F.strip });
      clear(out).append(h('div', { class: 'alert ok mt' }, `${r.count} of ${r.tracks} tracks rated 7.0+`), ...r.warnings.map(w => h('div', { class: 'alert warn mt' }, w)),
        h('div', { class: 'row between mt' }, h('h3', {}, 'Result'), h('button', { class: 'small', onClick: () => copyText(r.lines.join('\n')) }, 'Copy')), h('pre', { class: 'block' }, r.lines.join('\n')));
    } catch (e) { clear(out).append(h('div', { class: 'alert err mt' }, e.message)); }
  };
  const remove = h('input', { placeholder: 'separate with " , "' }); remove.oninput = () => { F.remove = remove.value; };
  const cnt = h('input', { type: 'number', min: 1, style: { width: '110px' } }); cnt.oninput = () => { F.count = cnt.value; };
  const strip = h('input', { type: 'checkbox' }); strip.onchange = () => { F.strip = strip.checked; };
  const load = h('button', { onClick: async () => { try { const r = await get('file', { kind: 'listexample' }); F.tracks = r.text; document.getElementById('mf-tracks').value = r.text; toast('Loaded ' + r.path, 'ok'); } catch (e) { toast(e.message, 'err'); } } }, 'Load listexample.txt');
  body.append(card('Music formatter', 'tracks rated 7.0+ become "OST n : Title - x/10"', h('div', { class: 'col' },
    h('div', { class: 'grid g3' }, field('Platform', sel), field('Words to remove', remove), field('Song count (for 01 / 1)', cnt)),
    h('div', { class: 'grid g2' }, field('Track list  (or "track list --- ratings" in one box, like listexample.txt)', area('tracks', 10, 'Paste here')), field('Ratings: "number - score" per line', area('ratings', 10, '1 - 8.5\n2 - X\n3 - 10'))),
    h('div', { class: 'row' }, h('button', { class: 'primary', onClick: run }, 'Format'), load, h('label', { class: 'chk' }, strip, 'strip leading numbers')), out)));
}

function scenes(body) {
  const st = { text: '', name: '', installments: 'Season 1' }; const out = h('div', {});
  const run = async () => {
    try {
      const r = await post('wizard/scenes', { text: st.text, name: st.name || 'Anime', installments: st.installments.split(',').map(x => x.trim()).filter(Boolean) });
      clear(out).append(...(r.errors.length ? [h('div', { class: 'alert warn' }, r.errors.map(e => h('div', {}, e)))] : []),
        h('div', { class: 'row between mt' }, h('h3', {}, 'Formatted'), h('button', { class: 'small', onClick: () => copyText(r.formatted.join('\n')) }, 'Copy')), h('pre', { class: 'block' }, r.formatted.join('\n') || '–'),
        h('h3', { class: 'mt' }, 'Table cells'), h('pre', { class: 'block' }, Object.entries(r.per_installment).map(([k, v]) => `${k}: ${v}`).join('\n') + `\nAverage: ${r.average}`));
    } catch (e) { clear(out).append(h('div', { class: 'alert err' }, e.message)); }
  };
  const t = h('textarea', { rows: 6, placeholder: 's1e1 - 13:47 {A+}, s1e6 - 54:22 {X}, mov1e1 - 40:00 {S}' }); t.oninput = () => { st.text = t.value; run(); };
  const n = h('input', { placeholder: 'Show name' }); n.oninput = () => { st.name = n.value; run(); };
  const i = h('input', { value: st.installments }); i.oninput = () => { st.installments = i.value; run(); };
  body.append(card('Format scenes', 'turns your notes into the numbered scene list', h('div', { class: 'col' }, h('div', { class: 'grid g2' }, field('Show name', n), field('Installment names (comma separated)', i)), field('Scenes', t), out)));
}

function unwind(body) {
  const out = h('div', { class: 'col mt' }); const t = h('textarea', { rows: 8, placeholder: 'Paste a table (or load output.txt) to read it unwound: one {episode} / one track per line.' });
  const run = async () => {
    try { const r = await post('unwind', { text: t.value }); clear(out).append(...r.rows.map(row => h('details', { class: 'raw', open: row.installment === 'Average' ? undefined : true }, h('summary', {}, row.installment),
      h('div', { class: 'col', style: { marginTop: '10px' } }, Object.entries(row.cells).filter(([k, v]) => k !== 'Installment' && v).map(([k, v]) => h('div', {}, h('h3', {}, k), h('pre', { class: 'block' }, v))))))); }
    catch (e) { clear(out).append(h('div', { class: 'alert err' }, e.message)); }
  };
  const load = h('button', { onClick: async () => { try { const r = await get('file', { kind: 'output' }); t.value = r.text; run(); } catch (e) { toast(e.message, 'err'); } } }, 'Load output.txt');
  body.append(card('Unwinder', 'works on any pasted table, not only on shows already in Anime.txt', t, h('div', { class: 'row mt' }, h('button', { class: 'primary', onClick: run }, 'Unwind'), load), out));
}
