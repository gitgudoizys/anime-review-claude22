import { clamp, mean, quant, sdev } from './kit.js';
import { gradeRank } from '../grades.js';

// Order-sensitive matches from the graph study. Strength ranks evidence, not probability.
export const patterns = {
  'Slow Burn': 'Scores climb gradually across the run.',
  'Second Wind': 'A sudden lift carries through the later episodes.',
  'Late Bloomer': 'The strongest sustained lift comes near the end.',
  'Staircase': 'Scores rise in distinct steps and hold their gains.',
  'Final Boss': 'The finale stands alone above the rest.',
  'False Dawn': 'An unusually strong opening gives way to lower scores.',
  'Long Goodbye': 'Scores gradually slide as the show progresses.',
  'The Collapse': 'Scores fall abruptly and stay lower.',
  'Midseason Abyss': 'The middle trails both the opening and the ending.',
  'Shooting Star': 'A standout stretch outshines both ends of the run.',
  'Twin Peaks': 'Two high stretches are separated by a dip.',
  'Heart Monitor': 'Big changes repeatedly reverse direction.',
  'Sawtooth': 'Repeated climbs end in sharp drops.',
  'Fortress': 'Scores stay consistently high.',
  'Flatline': 'Scores stay close together.',
  'Anthology': 'Scores vary more between arcs than within them.',
  'Mixed run': 'No single pattern stands out.',
  'Too early to call': 'A pattern needs at least six scored episodes.',
};
const sorted = a => [...a].sort((x,y) => x-y);
const jumps = a => a.slice(1).map((s,i) => s-a[i]);
const absMean = a => mean(a.map(Math.abs));
const fixed = s => s.toFixed(2);
const delta = s => (s > 0 ? '+' : '') + fixed(s);
const ep = i => 'E' + String(i+1).padStart(2, '0');

function windows(a) {
  const sum = [0];
  a.forEach(v => sum.push(sum.at(-1) + v));
  const value = (i, length) => (sum[i+length]-sum[i])/length;
  function best(length) {
    let start = 0;
    for (let i=1; i+length<=a.length; i++)
      if (value(i,length)>value(start,length)+1e-9) start=i;
    return start;
  }
  return { value, best };
}

// A comparable unit gets one vote. Exclude the current title and unfinished shows.
export function reference(library, name, bySeason) {
  const pool = library.filter(s => s.name!==name && !s.dropped)
    .flatMap(s => bySeason ? s.installment_scores || [] : [(s.installment_scores || []).flat()])
    .filter(v => v.length>=6);
  return { count: pool.length, unit: bySeason ? 'installments' : 'shows',
    movement: sorted(pool.map(v => absMean(jumps(v)))), levels: sorted(pool.map(mean)),
    spread: sorted(pool.map(sdev)) };
}

export function classify(a, { ref, scenes=[], groups=[], arcs=[], official, unfinished=false }={}) {
  const n=a.length, m=mean(a), ds=jumps(a), movement=absMean(ds);
  const personal=ref?.count>=8;
  const base=personal ? clamp(quant(ref.movement,.5),.35,1.4) : .7;
  const high=personal ? quant(ref.levels,.75) : 8;
  const quiet=personal ? clamp(quant(ref.movement,.25),.16,.65) : .38;
  const diff=personal ? clamp(quant(ref.spread,.5),.45,1.25) : .75;
  const matches=[], traits=[];
  const out={matches,traits,movement,personal,base,mean:m,ref};
  if (n<6) return {...out,name:'Too early to call',why:n+' of 6 episodes scored',indices:a.map((_,i)=>i)};
  const {value,best}=windows(a), k=Math.max(2,Math.round(n/4)), tail=n-k;
  const start=value(0,k), end=value(tail,k), shift=end-start;
  const middle=value(k,n-2*k), spread=sdev(a), order=sorted(a);
  const dirs=ds.filter(d=>Math.abs(d)>=.25).map(Math.sign);
  const reversals=dirs.slice(1).filter((v,i)=>v!==dirs[i]).length;
  const rate=reversals/Math.max(1,n-2);
  const beforeLast=value(0,n-1), last=a[n-1]-beforeLast;
  const bestStart=best(k), top=value(bestStart,k);
  const recent=value(n-1-k,k), peak=order.at(-1);
  const marks = (name,strength,why,indices) => {
    if (strength>=.55) matches.push({name,strength,why,indices});
  };
  const trait = (name,why,indices) => traits.push({name,why,indices});
  const range=(i,l)=>Array.from({length:l},(_,j)=>j+i);
  const ends=[...range(0,k),...range(tail,k)];
  const trend=`First ${k} · ${fixed(start)}   /   Last ${k} · ${fixed(end)}`;
  const change=`${reversals} reversals · mean step ${fixed(movement)}`;
  const jumpsAt=ds.flatMap((d,i)=>Math.abs(d)>=base ? [i+1] : []);
  const root=range(0,n);
  const chronology=mean(a.map((s,i)=>(s-m)*(i-(n-1)/2))) /
    (Math.sqrt((n*n-1)/12)*spread || 1);
  const direction=chronology>=0?1:-1;
  // Find sustained level changes. Abrupt local jumps separate steps from ramps.
  let cut=k, gap=0;
  for(let i=k;i<=n-k;i++){
    const g=value(i,n-i)-value(0,i);
    if (Math.abs(g)>Math.abs(gap)) {gap=g;cut=i;}
  }
  // A single spike can move a two-episode average by a whole point.
  // Require at least two episodes to support a sustained change.
  const held = (from, length, baseline, direction) =>
    a.slice(from, from + length).filter(score => (score - baseline) * direction > diff * .5).length >= Math.max(2, Math.ceil(length / 2));
  const abrupt=(a[cut]-a[cut-1])*Math.sign(gap);
  const local=value(cut,k)-value(cut-k,k);
  const shiftText=`${ep(cut)} onward · ${delta(gap)} vs earlier episodes`;
  if (Math.sign(gap)*shift>diff*.5 && Math.abs(gap)>diff && Math.abs(local)>.8*diff && abrupt>Math.abs(gap)*.48
      && held(cut, n-cut, value(0,cut), Math.sign(gap)) && held(0,cut,value(cut,n-cut),-Math.sign(gap))) {
    const strength=Math.min(1.7, Math.abs(gap)/(diff+spread*.5));
    marks(gap<0?(cut<=n*.33?'False Dawn':'The Collapse'):cut>=n*.66?'Late Bloomer':'Second Wind',strength,shiftText,range(cut,n-cut));
  }
  if (Math.abs(shift)>.7*diff && direction*shift>0)
    marks(direction===1?'Slow Burn':'Long Goodbye',Math.abs(chronology)*1.22,trend,ends);
  if (start-Math.max(middle,end)>diff*.7 && cut<=n*.4 && Math.abs(middle-end)<diff && held(0,k,middle,1))
    marks('False Dawn',Math.min(1.4,(start-Math.max(middle,end))/diff),trend,range(0,k));
  if(end-Math.max(start,middle)>diff && recent-middle>diff*.45 && Math.abs(start-middle)<diff*.65 && held(tail,k,middle,1))
    marks('Late Bloomer',1.2,trend,range(tail,k));
  const sag=Math.min(start,end)-middle;
  if (sag>diff*.65) marks('Midseason Abyss',Math.min(1.35,sag/diff),`Middle ${fixed(middle)} · edges ${fixed((start+end)/2)}`,range(k,n-2*k));
  if(top-m>diff*.7 && bestStart>0 && bestStart+k<n && top-Math.max(start,end)>.6*diff)
    marks('Shooting Star',Math.min(1.32,(top-m)/diff),`${ep(bestStart)}–${ep(bestStart+k-1)} · ${fixed(top)}`,range(bestStart,k));
  // Reserve Final Boss for a finale that breaks the prior pace of change.
  if(!unfinished && last>diff*1.55 && a[n-1]-order.at(-2)>Math.max(diff*.75, 1.25*absMean(ds.slice(0,-1))))
    marks('Final Boss',1.65,`Finale ${delta(last)} vs preceding mean`,[n-1]);
  if (rate>=.55 && movement>base*1.2)
    marks('Heart Monitor',Math.min(1.8,rate*movement/base),change,jumpsAt);
  if (spread<.52*diff || (m>=high && order[0]>=m-diff && movement<=quiet))
    marks(m>=high?'Fortress':'Flatline',1.1-spread*.4,`Range ${fixed(order[0])}–${fixed(peak)} · mean ${fixed(m)}`,root);
  // Separated, sustained high passages, with lower material in between.
  const w=Math.max(2,Math.floor(n/6));
  const peaks=[];
  for(let i=0;i+w<=n;i++) {
    const v=value(i,w);
    if(v>=m+.55*diff && (!i || v>value(i-1,w)) && (i+w===n || v>=value(i+1,w))) peaks.push(i);
  }
  if(peaks.length===2){
    const [l,r]=peaks;
    if((l>0||r+w<tail) && r-l>=2*w && value(l+w,r-l-w)<m-.3*diff)
      marks('Twin Peaks',1.4,`Two peaks · ${ep(l)} and ${ep(r)} (${w}-episode runs)`,[...range(l,w),...range(r,w)]);
  }
  const resets=[];
  for(let i=2;i<n-1;i++)
    if(a[i]>a[i-1] && a[i-1]>a[i-2] && a[i]-a[i+1]>=diff) resets.push(i);
  if(resets.length>=2 && resets.length*6>=n)
    marks('Sawtooth',1.85,`${resets.length} climbs followed by a sharp reset`,resets);
  const steps=ds.flatMap((d,i)=>d>diff*.75?[i+1]:[]);
  if(steps.length>=2 && steps.length<=n/3 && steps.every((v,i)=>v-(steps[i-1]??0)>=2)
    && ds.every(d=>d>=-.5) && steps.at(-1)<n-1)
    marks('Staircase',1.75,`${steps.length} upward steps · no drop over 0.50`,steps);
  const sections=arcs.filter(g=>g.length>=2 && g.start>=0 && g.start+g.length<=n);
  const arcMeans=sections.map(g=>value(g.start,g.length));
  if(sections.length>=3 && sdev(arcMeans)>diff*.8 && sdev(arcMeans)>spread*.8)
    marks('Anthology',1.55,`${sections.length} arcs · between-arc σ ${fixed(sdev(arcMeans))}`,sections.map(g=>g.start));
  const hot=scenes.filter(p=>gradeRank(p.grade)>=gradeRank('S-') && p.s<m-.5*diff);
  if(hot.length) trait('Scene merchant',`${hot.length} below-average episodes with S− or better scenes`,hot.map(p=>p.idx));
  const strongEnds=sections.filter(g=>a[g.start+g.length-1]-value(g.start,g.length-1)>=diff*.7);
  if(sections.length>=3 && strongEnds.length/sections.length>=2/3)
    trait('Clutch finisher',`${strongEnds.length} of ${sections.length} arc endings beat their buildup`,strongEnds.map(g=>g.start+g.length-1));
  if(quant(order,.9)>=9 && quant(order,.1)<m-1.3*diff && spread>diff)
    trait('Glass cannon',`10th–90th percentile · ${fixed(quant(order,.1))}–${fixed(quant(order,.9))}`,root.filter(i=>a[i]>=9||a[i]<=quant(order,.1)));
  if(a[0]-value(1,n-1)>diff*1.5 && a[0]===peak)
    trait('Pilot merchant',`Premiere ${delta(a[0]-value(1,n-1))} vs the rest`,[0]);
  if(movement<=quiet && spread<diff)
    trait('Comfort watch',`Typical step in your ratings here · ${fixed(movement)}`,root);
  const above=root.filter(i=>a[i]>=high);
  if(above.length>=.8*n)
    trait('All killer',`${above.length} of ${n} scored at least ${fixed(high)}`,above);
  const trim=Math.max(1,Math.round(n*.1)), loss=m-mean(order.slice(0,n-trim));
  if(loss>=.22*diff) trait('Carried by peaks',`Removing the top ${trim} lowers the mean by ${fixed(loss)}`,
    root.slice().sort((i,j)=>a[j]-a[i]).slice(0,trim));
  if(Number.isFinite(official) && official-m>=diff)
    trait('Stronger together',`Official rating ${delta(official-m)} vs episodes`,root);
  const means=groups.filter(g=>g.length).map(mean);
  if(means.length>=3 && jumps(means).every(v=>v<-.1) && means[0]-means.at(-1)>=diff)
    trait('Sequel syndrome',`${means.length} declining installments · ${delta(means.at(-1)-means[0])} overall`,root);
  const crashes=ds.flatMap((d,i)=>a[i]>=m+diff && d<=-1.5*diff?[i+1]:[]);
  if(crashes.length>=2) trait('Post-climax hangover',`${crashes.length} sharp drops after standout episodes`,crashes);
  if(movement>base*1.5 && rate<.5) trait('Big swings',change,jumpsAt);
  matches.sort((x,y)=>y.strength-x.strength);
  const unique=matches.filter((v,i)=>matches.findIndex(q=>q.name===v.name)===i);
  const winner=unique[0]||{name:'Mixed run',why:change,indices:root};
  return {...out,...winner,matches:unique,rate,spread,chronology};
}
