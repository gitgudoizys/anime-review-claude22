import { $, h, clear, toast } from './ui.js';
import { get } from './api.js';
import { theme, registerPlugins, destroyCharts } from './charts.js';
import { dashboard, library } from './views/dashboard.js';
import { showView } from './views/show.js';
import { calibrate } from './views/calibrate.js';

const NAV = [['#/', '▦', 'Dashboard'], ['#/library', '☰', 'Library'], ['#/vesperglass', '◈', 'Vesperglass'], ['#/rating-garden', '✿', 'Rating Garden'], ['#/calibrate', '⚖', 'Calibrate'], ['#/styles', '🎨', 'Graph styles'], ['#/new', '✎', 'New review'], ['#/tools', '🛠', 'Tools'], ['#/settings', '⚙', 'Settings']];
let views = {};
async function lazy(name) { return (views[name] ||= await import(`./views/${name}.js`)); }

async function route() {
  destroyCharts();
  const raw = location.hash || '#/';
  const [path, qs] = raw.split('?');
  const params = new URLSearchParams(qs || '');
  const main = $('#main'); clear(main); main.scrollTop = 0;
  $('#nav').querySelectorAll('a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === (path.startsWith('#/show/') ? '#/library' : path)));
  const gallery = path === '#/vesperglass' || path === '#/rating-garden';
  main.classList.toggle('gallery', gallery);
  if (gallery) {
    $('#nav a.on').scrollIntoView({ block: 'nearest', inline: 'nearest' });
    main.append(h('iframe', { src: '/static/' + path.slice(2) + '/index.html', title: NAV.find(([href]) => href === path)[2] }));
    return;
  }
  const root = h('div', {}); main.append(root);
  try {
    if (path === '#/' || path === '') await dashboard(root);
    else if (path === '#/library') await library(root);
    else if (path.startsWith('#/show/')) await showView(root, decodeURIComponent(path.slice(7)));
    else if (path === '#/calibrate') await calibrate(root, params);
    else if (path === '#/styles') await (await lazy('styles')).styles(root, params);
    else if (path === '#/new') (await lazy('wizard')).wizard(root);
    else if (path === '#/tools') (await lazy('tools')).tools(root, params);
    else if (path === '#/settings') (await lazy('settings')).settings(root);
    else root.append(h('div', { class: 'page empty' }, 'Page not found.'));
  } catch (e) {
    console.error(e);
    clear(root).append(h('div', { class: 'page' }, h('div', { class: 'alert err' }, 'Something went wrong: ' + e.message)));
  }
}

async function init() {
  registerPlugins(); theme();
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { theme(); route(); });
  $('#nav').append(...NAV.map(([href, ico, label]) => h('a', { href }, h('span', { class: 'ico' }, ico), label)));
  try {
    const c = await get('config');
    $('#dbstatus').replaceChildren(h('div', {}, c.database_exists ? '● database' : '○ database missing'), h('div', { style: { opacity: .7 } }, c.database_path));
  } catch (e) { toast('Cannot reach the server: ' + e.message, 'err'); }
  window.addEventListener('hashchange', route);
  document.addEventListener('keydown', (e) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
    if (e.key === '/' && !typing) { const q = $('#libq'); if (q) { e.preventDefault(); q.focus(); } else { location.hash = '#/library'; setTimeout(() => $('#libq')?.focus(), 250); e.preventDefault(); } }
  });
  route();
}
init();
