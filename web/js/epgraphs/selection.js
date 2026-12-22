import { tagToInstallment, gradeRank } from '../grades.js';
import { classify, reference } from './profile.js';

/** Episode scores of one installment, split into arc segments (for the arc graph). */
export function installArcItems(inst) {
  const arcs = inst.arcs.arcs, total = inst.scores.length;
  if (!total) return [];
  const mk = (sc, official, arcAvg) => {
    const avg = sc.length ? +(sc.reduce((x, y) => x + y, 0) / sc.length).toFixed(2) : (arcAvg ?? null);
    const deviation = sc.length && avg != null ? +(Math.sqrt(sc.reduce((x, y) => x + (y - avg) ** 2, 0) / sc.length)).toFixed(2) : 0;
    return { name: '', scores: sc, official, avg, deviation };
  };
  if (!arcs.length) return [mk(inst.scores.slice(), inst.score, inst.avg)];
  const gs = inst.globalStart || 0;
  let segs = arcs.map(a => {
    let lo = a.start - 1 - gs, hi = a.end - gs;                        // arc stored as show-global episodes
    if (lo < 0 || hi > total || hi <= lo) { lo = a.start - 1; hi = a.end; }   // fall back to local episode numbers
    return (lo >= 0 && hi <= total && hi > lo) ? { a, lo, hi } : null;
  });
  const estimated = segs.some(s => !s) || segs.some((s, i) => i && s.lo < segs[i - 1].hi);
  if (estimated) {
    // data does not line up with the installment: split sequentially in proportion to arc lengths
    const lens = arcs.map(a => Math.max(1, a.end - a.start + 1)), sum = lens.reduce((x, y) => x + y, 0) || 1;
    let pos = 0, covered=0;
    segs = arcs.map((a, i) => {
      covered+=lens[i];
      const len=Math.round(total*covered/sum)-pos;
      const seg = { a, lo: pos, hi: pos + len }; pos += len; return seg;
    }).filter(s => s.hi > s.lo);
  } else {
    // fill any uncovered episodes so the whole season is plotted
    const sorted = [...segs].sort((x, y) => x.lo - y.lo), full = [];
    let pos = 0;
    sorted.forEach(s => { if (s.lo > pos) full.push({ a: null, lo: pos, hi: s.lo }); full.push(s); pos = Math.max(pos, s.hi); });
    if (pos < total) full.push({ a: null, lo: pos, hi: total });
    segs = full;
  }
  return segs.map(({ a, lo, hi }) => ({
    ...mk(inst.scores.slice(lo, hi), a?.rating ?? null, a?.avg),
    isArc: !!a, localStart: lo, estimated
  })).filter(it => it.scores.length);
}

// Both Graph styles and the show reader use the same episode identities.
export function selection(show, library, sel='all', hideScenes=false) {
  const cur=sel==='all'?show.installments:[show.installments[sel]];
  const grades=show.average?.scenes || [];
  const arcItems=[], seasonStarts=[], arcs=[], scenes=[];
  let global=0, offset=0;
  for(const i of show.installments){
    i.globalStart=global;
    global+=i.episodes??i.scores.length;
  }
  const items=cur.map((i,k)=>{
    const stamps={}, sceneGrades={};
    const tagged=grades.filter(sc=>tagToInstallment(sc.tag)===i.installment);
    if(!hideScenes) for(const sc of [...i.scenes,...tagged]){
      const times=stamps[sc.ep] ||= [];
      if(sc.time && !times.includes(sc.time))times.push(sc.time);
      if(gradeRank(sc.grade)>gradeRank(sceneGrades[sc.ep]))sceneGrades[sc.ep]=sc.grade.toUpperCase();
    }
    const item={name:i.installment,scores:i.scores,official:i.score,avg:i.avg,deviation:i.deviation,
      globalStart:i.globalStart,scenes:Object.keys(stamps).map(Number),sceneGrades,stamps,reviews:i.review_episodes,nine:i.nine_plus};
    for(const ep of item.scenes) if(ep>=1 && ep<=i.scores.length)
      scenes.push({idx:offset+ep-1,s:i.scores[ep-1],grade:sceneGrades[ep]});
    if(k>0)seasonStarts.push({at:offset,name:i.installment});
    for(const part of installArcItems(i)){
      const lo=part.localStart||0, length=part.scores.length;
      if(part.isArc && !part.estimated)arcs.push({start:offset+lo,length});
      const within=eps=>eps.filter(e=>e>lo && e<=lo+length).map(e=>e-lo);
      const slice=obj=>Object.fromEntries(within(Object.keys(obj||{}).map(Number)).map(e=>[e,obj[e+lo]]));
      arcItems.push({...part,source:k,lo,scenes:within(item.scenes),sceneGrades:slice(sceneGrades),
        stamps:slice(stamps),reviews:slice(item.reviews),nine:within(item.nine)});
    }
    offset+=i.scores.length;
    return item;
  });
  const groups=items.map(i=>i.scores), ref=reference(library,show.name,sel!=='all');
  const official=sel==='all'?show.rating:cur[0].score;
  const profile=classify(groups.flat(),{groups,ref,arcs,scenes,official,unfinished:show.dropped||cur.some(i=>i.episodes>i.scores.length)});
  const opts={identity:show.name,ref,profile,hideScenes};
  const byArc=onPoint=>({items:arcItems,opts:{...opts,continuousX:true,seasonStarts,
    onPoint:onPoint?((k,ep)=>{
      const part=arcItems[k];
      onPoint(part.source,part.lo+ep);
    }):undefined}});
  return {cur,items,opts,byArc};
}
