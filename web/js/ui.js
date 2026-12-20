export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/** Tiny hyperscript: h('div', {class:'x', onClick:fn}, child, 'text', [more]) */
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'for') el.htmlFor = v;
    else if (['value', 'checked', 'disabled', 'selected', 'type', 'placeholder', 'rows', 'min', 'max', 'step', 'title', 'id', 'href', 'name', 'colSpan'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
export const clear = (el) => { el.replaceChildren(); return el; };

/** score -> colour (red -> amber -> green -> cyan) */
export function scoreColor(s, alpha = 1) {
  if (s == null || isNaN(s)) return 'var(--surface3)';
  const t = Math.max(0, Math.min(1, (s - 3) / 7));
  const hue = t < 0.85 ? t / 0.85 * 130 : 130 + (t - 0.85) / 0.15 * 50;
  return `hsl(${hue.toFixed(0)} 72% ${t < 0.5 ? 58 : 52}% / ${alpha})`;
}
export const scorePill = (s, text) => h('span', { class: 'pill score', style: { background: scoreColor(s) } }, text ?? (s == null ? '–' : fmt(s)));
export const fmt = (n, d = 2) => n == null || isNaN(n) ? '–' : (+n).toFixed(d).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '.0');

export function toast(msg, kind = '') {
  const t = h('div', { class: 'toast ' + kind }, msg);
  $('#toasts').append(t);
  setTimeout(() => t.remove(), kind === 'err' ? 7000 : 3200);
}
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch (_) {
    const ta = h('textarea', { value: text, style: { position: 'fixed', opacity: 0 } });
    document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  toast('Copied to clipboard', 'ok');
}
export function download(name, text) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' })), download: name });
  document.body.append(a); a.click(); a.remove();
}
export const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
export const slug = (s) => encodeURIComponent(s);
export function highlight(text, q) {
  if (!q) return document.createTextNode(text);
  const frag = document.createDocumentFragment(); const low = text.toLowerCase(); let i = 0, j;
  while ((j = low.indexOf(q.toLowerCase(), i)) >= 0) { frag.append(text.slice(i, j), h('mark', { class: 'hl' }, text.slice(j, j + q.length))); i = j + q.length; }
  frag.append(text.slice(i)); return frag;
}
/** Enter inside a single-line input moves to the next field (keyboard-first workflow) */
export function enterNext(root) {
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.ctrlKey || e.shiftKey) return;
    const fields = $$('input:not([type=checkbox]),select,textarea,button.primary', root).filter(x => !x.disabled && x.offsetParent);
    const i = fields.indexOf(e.target);
    if (i >= 0 && fields[i + 1]) { e.preventDefault(); fields[i + 1].focus(); if (fields[i + 1].select) fields[i + 1].select(); }
  });
}
export function field(label, input, hint) {
  return h('label', { class: 'f' }, label, input, hint ? h('span', { class: 'small', style: { fontWeight: 400 } }, hint) : null);
}
export function tagLegend(tags) {
  return h('div', { class: 'legend' }, Object.entries(tags).filter(([k]) => !k.startsWith('custom')).map(([k, t]) =>
    h('span', {}, h('i', { class: 'tagdot', style: { background: t.color } }), t.label)));
}
