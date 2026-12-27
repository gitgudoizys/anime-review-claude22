import { $, h, clear, toast } from './ui.js';
import { get } from './api.js';
import { theme, registerPlugins, destroyCharts } from './charts.js';
import { dashboard, library } from './views/dashboard.js';
import { showView } from './views/show.js';
import { calibrate } from './views/calibrate.js';

const NAV = [['#/', '▦', 'Dashboard'], ['#/library', '☰', 'Library'], ['#/calibrate', '⚖', 'Calibrate'], ['#/styles', '🎨', 'Graph styles'], ['#/new', '✎', 'New review'], ['#/tools', '🛠', 'Tools'], ['#/settings', '⚙', 'Settings']];
let views = {};
async function lazy(name) { return (views[name] ||= await import(`./views/${name}.js`)); }

// Keep the gallery in this tab after discovery. Neither gallery has a public hash route.
let glass, currentView, currentHash;
function enterGallery(gallery) {
  if (gallery === 'vesperglass' && !glass) {
    glass = h('iframe', { src: '/static/vesperglass/index.html', title: 'Vesperglass' });
    glass.addEventListener('thinker', () => {
      if (!glass.hidden) enterGallery('rating-garden');
    });
    $('#main').append(glass);
  }
  history.pushState({ gallery }, '');
  route();
}

async function route() {
  destroyCharts();
  currentHash = location.hash;
  const [path, qs] = (currentHash || '#/').split('?');
  const params = new URLSearchParams(qs || '');
  const main = $('#main');
  currentView?.remove();
  currentView = null;
  main.scrollTop = 0;
  const gallery = glass && history.state?.gallery;
  const selected = path.startsWith('#/show/') ? '#/library' : path;
  $('#nav').querySelectorAll('a').forEach(a => a.classList.toggle('on', !gallery && a.getAttribute('href') === selected));
  main.classList.toggle('gallery', !!gallery);
  if (glass) {
    glass.hidden = gallery !== 'vesperglass';
    glass.dispatchEvent(new Event('galleryvisibility'));
  }
  if (gallery === 'vesperglass') return;
  if (gallery === 'rating-garden') {
    currentView = h('iframe', { src: '/static/rating-garden/index.html', title: 'Rating Garden' });
    main.append(currentView);
    return;
  }
  const root = h('div', {});
  currentView = root;
  main.append(root);
  try {
    if (path === '#/' || path === '') await dashboard(root, () => enterGallery('vesperglass'));
    else if (path === '#/library') await library(root);
    else if (path.startsWith('#/show/')) await showView(root, decodeURIComponent(path.slice(7)), params);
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
  // A full reload returns to the dashboard. Do not resurrect its old history
  // entry when the user discovers the gallery again and then presses Back.
  if (history.state?.gallery) history.replaceState(null, '');
  registerPlugins(); theme();
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { theme(); route(); });
  $('#nav').append(...NAV.map(([href, ico, label]) => h('a', { href }, h('span', { class: 'ico' }, ico), label)));
  try {
    const c = await get('config');
    $('#dbstatus').replaceChildren(h('div', {}, c.database_exists ? '● database' : '○ database missing'), h('div', { style: { opacity: .7 } }, c.database_path));
  } catch (e) { toast('Cannot reach the server: ' + e.message, 'err'); }
  // Back and Forward between the two discoveries leave the dashboard URL unchanged.
  window.addEventListener('popstate', () => { if (location.hash === currentHash) route(); });
  window.addEventListener('hashchange', route);
  $('#nav a[href="#/"]').addEventListener('click', e => {
    if (!glass || !history.state?.gallery) return;
    e.preventDefault();
    history.replaceState(null, '', '#/');
    route();
  });
  document.addEventListener('keydown', (e) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
    if (e.key === '/' && !typing) { const q = $('#libq'); if (q) { e.preventDefault(); q.focus(); } else { location.hash = '#/library'; setTimeout(() => $('#libq')?.focus(), 250); e.preventDefault(); } }
  });
  route();
}
init();
