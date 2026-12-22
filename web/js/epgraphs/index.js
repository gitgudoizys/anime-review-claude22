// Episode-graph styles: registry + the two functions the rest of the app calls.
//   episodeView(items, opts)       -> the big graph on the Show page and in the Arcs card
//   sparkGraph(styleId, installments) -> the small graph on the Library cards
// The classic Chart.js graph stays the default, so nothing changes until a style is chosen in "Graph styles".
import { h } from '../ui.js';
import { chartBox, episodeChart } from '../charts.js';
import { makeHost, mean, sdev } from './kit.js';
import { MINIMAL } from './minimal.js';
import { STYLISH } from './stylish.js';
import { FRESH } from './fresh.js';
import { STUDIES } from './studies.js';
import { NICHE } from './niche.js';

export const GROUPS = [['stylish', 'Stylish'], ['niche', 'Analytical & creative']];
const CLASSIC = { id: 'classic', group: 'classic', name: 'Classic', classic: true, compact: true,
  blurb: 'The Chart.js line you have today: ±σ band, official/average lines, favourite-scene stars, 9+ rings.' };
const ALL = [CLASSIC, ...STUDIES, ...MINIMAL, ...STYLISH, ...NICHE, ...FRESH];
const SMALL = ['classic', 'fingerprint', 'lollipop', 'mountains', 'spiral', 'dartboard', 'river'];
export const STYLES = ALL.filter(s => s.id !== 'lollipop');
export const SPARK_STYLES = ALL.filter(s => SMALL.includes(s.id));
export const styleById = (id) => ALL.find(s => s.id === id) || CLASSIC;

const KEY = { big: 'rh.epstyle', small: 'rh.sparkstyle' };
const read = (k, list) => { try { const v = localStorage.getItem(k); return list.some(s => s.id === v) ? v : 'classic'; } catch (_) { return 'classic'; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
export const getEpisodeStyle = () => read(KEY.big, STYLES);
export const setEpisodeStyle = (id) => write(KEY.big, id);
export const getSparkStyle = () => read(KEY.small, SPARK_STYLES);
export const setSparkStyle = (id) => write(KEY.small, id);

/** one episode graph in a given style. items = [{name, scores, official, avg, deviation, scenes, sceneGrades, reviews, nine}]
 *  opts = {onPoint(installmentIndex, episode), hideScenes, continuousX, seasonStarts, height} – same as the classic chart. */
export function episodeGraph(styleId, items, opts = {}) {
  const st = styleById(styleId);
  if (st.classic) return chartBox(() => episodeChart(items, opts), 'tall');
  return makeHost(st, items, opts);
}
export const episodeView = (items, opts = {}) => episodeGraph(getEpisodeStyle(), items, opts);

/** tiny graph for the Library cards. installments = [[scores of season 1], [scores of season 2], …] */
export function sparkGraph(styleId, installments, opts = {}) {
  const st = styleById(styleId);
  const items = (installments || []).filter(a => a && a.length).map((sc, k) => ({ name: `S${k + 1}`, scores: sc, official: null, avg: mean(sc), deviation: sdev(sc), scenes: [], nine: [] }));
  if (!items.length) return h('div', { class: 'epg-empty' });
  return makeHost(st.classic ? styleById('lollipop') : st, items, { compact: true, ...opts });
}
