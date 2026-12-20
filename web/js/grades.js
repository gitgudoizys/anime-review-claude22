/** Favourite-scene grades, C- … S++ : cool slate (C) → green (B) → amber (A) → pink/red (S) → gold (S++). */
export const GRADES = ['C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+', 'S-', 'S', 'S+', 'S++'];
const COLORS = {
  'C-': '#5d6b86', 'C': '#7185a6', 'C+': '#8fa5c9',
  'B-': '#2f9e6b', 'B': '#40c183', 'B+': '#72e3a6',
  'A-': '#e58f24', 'A': '#f5ae2c', 'A+': '#ffd25c',
  'S-': '#c084fc', 'S': '#a855f7', 'S+': '#7c3aed', 'S++': '#ffd700',
};
export const gradeRank = (g) => GRADES.indexOf((g || '').trim().toUpperCase());
export const gradeColor = (g) => COLORS[(g || '').trim().toUpperCase()] || null;
export function gradeInk(g) { const c = gradeColor(g); if (!c) return 'inherit'; const n = parseInt(c.slice(1), 16); const l = ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000; return l > 150 ? '#161922' : '#fff'; }
export function gradeStyle(g) {
  const c = gradeColor(g); if (!c) return {};
  return g === 'S++' ? { background: 'linear-gradient(135deg,#ffe27a,#ff7ac8)', color: '#2a1030', boxShadow: '0 0 12px #ffd70099', fontWeight: 800 }
    : { background: c, color: gradeInk(g), fontWeight: 700 };
}
/** 's1' -> 'Season 1', 's2p1' -> 'Season 2 Part 1', 'ova1' -> 'OVA 1', 'mov1' -> 'Movie 1' */
export function tagToInstallment(tag) {
  if (!tag) return null; let m;
  if ((m = /^s(\d+)p(\d+)$/i.exec(tag))) return `Season ${m[1]} Part ${m[2]}`;
  if ((m = /^s(\d+)$/i.exec(tag))) return `Season ${m[1]}`;
  if ((m = /^ova(\d+)$/i.exec(tag))) return `OVA ${m[1]}`;
  if ((m = /^mov(\d+)$/i.exec(tag))) return `Movie ${m[1]}`;
  return null;
}
