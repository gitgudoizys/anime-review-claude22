import { h, clear, toast, field } from '../ui.js';
import { get, post } from '../api.js';
import { card } from './common.js';

export async function settings(root) {
  const c = await get('config'); const cfg = { ...c.config };
  const status = h('div', { class: 'small muted' }, c.database_exists ? `Database found: ${c.database_path}` : `Database NOT found at ${c.database_path} — it will be created when you add your first show.`);
  const mk = (k, label, hint, attrs = {}) => { const i = h('input', { value: cfg[k], ...attrs }); i.oninput = () => { cfg[k] = attrs.type === 'number' ? +i.value : i.value; }; return field(label, i, hint); };
  const bk = h('input', { type: 'checkbox', checked: !!cfg.backup_on_save }); bk.onchange = () => { cfg.backup_on_save = bk.checked; };
  root.append(h('div', { class: 'page fade', style: { maxWidth: '820px' } }, h('h1', {}, 'Settings'), h('p', { class: 'sub' }, 'Replaces the C:\\Users\\Administrator\\… paths that used to be written inside the script.'),
    card('Files', 'relative paths start in the Review-Helper folder', h('div', { class: 'col' }, mk('database', 'Database (your big table file)', 'Anime.txt by default'), mk('output', 'Output file for "Save output.txt"'), mk('listexample', 'Scratch file for the music formatter'), status)),
    h('div', { class: 'mt' }, card('Table', '', h('div', { class: 'col' }, mk('review_width', 'Review column width (display columns)', 'Long review lines are wrapped here; lines that already fit are never touched. Japanese characters count double.', { type: 'number', min: 80 }),
      h('label', { class: 'chk' }, bk, 'Copy the database to the backups/ folder before every change')))),
    h('div', { class: 'row end mt' }, h('button', { class: 'primary', onClick: async () => { try { await post('config', cfg); toast('Settings saved', 'ok'); setTimeout(() => location.reload(), 500); } catch (e) { toast(e.message, 'err'); } } }, 'Save settings'))));
}
