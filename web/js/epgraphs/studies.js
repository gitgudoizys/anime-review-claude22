import { h, clear } from '../ui.js';
import { S, T, clamp, r2, polyline, quant } from './kit.js';
import { windows, returns, classify } from './profile.js';
import { fingerprint } from './print.js';

const num=i=>String(i+1).padStart(2,'0');
const ep=i=>'E'+num(i);
const f=x=>x.toFixed(2);
const sign=x=>(x>0?'+':'')+f(x);
const line=(x1,y1,x2,y2,stroke,width=1)=>S('line',{x1,y1,x2,y2,stroke,'stroke-width':width});
const slider=(name,max,value)=>h('input',{type:'range',min:1,max,value,'aria-label':name,disabled:max===1});
const label=(text,node)=>h('label',{class:'rh-control'},text,node);
const panel=(...nodes)=>h('div',{class:'rh-study'},nodes);
const row=(...nodes)=>h('div',{class:'rh-tools'},nodes);
const output=()=>h('output',{class:'rh-result','aria-live':'polite'});
const action=(text,fn)=>h('button',{class:'small',type:'button',onClick:fn},text);
const points=K=>K.P.pts.map(p=>p.s);

// Show arc divisions and emphasize installment breaks on the same ruler.
function cuts(K,svg,x,y1,y2) {
  const strong=new Set((K.opts.seasonStarts||[]).map(s=>s.at));
  for(const i of K.P.offsets.slice(1)){
    if(i<1 || i>=K.P.n)continue;
    const mark=line(x(i),y1,x(i),y2,strong.has(i)?K.c.accent:K.c.muted,strong.has(i)?2:1);
    mark.setAttribute('pointer-events','none');
    mark.setAttribute('stroke-dasharray','3 3');
    svg.append(mark);
  }
}

function curve(K, highlight=null, height=192) {
  const {P,c}=K,svg=K.svg(height,{'aria-label':'Episode scores · '+points(K).join(', ')}), pl=K.plot({h:height,t:14,b:25});
  const set=new Set(highlight||[]);
  svg.append(K.axes(pl,{continuous:true,gridOp:.65}));
  cuts(K,svg,i=>pl.l+i*pl.step,pl.t,pl.bottom);
  if(highlight) for(const i of set) svg.append(S('rect',{x:pl.l+i*pl.step,y:pl.t,width:pl.step,height:pl.ph,fill:c.accent,opacity:.13}));
  svg.append(S('path',{d:polyline(P.pts.map((p,i)=>({x:pl.x(i),y:pl.y(p.s)}))),fill:'none',stroke:c.text,'stroke-width':1.6}));
  P.pts.forEach((p,i)=>{
    if(pl.step>=6||p.scene||p.nine)svg.append(K.dot(pl.x(i),pl.y(p.s),p,Math.min(4,pl.step*.36),{fill:set.has(i)?c.accent:c.text}));
  });
  svg.append(K.hits(pl));
  return svg;
}

function stretch(K) {
  const {P,c,w}=K, n=P.n, {best,value}=windows(points(K));
  if(n===1)return panel(curve(K),h('span',{class:'rh-mono'},'One scored episode'));
  const H=Math.round(clamp(w*.43,230,410));
  const svg=K.svg(H,{'aria-label':'Run averages · single episodes along the base, whole selection at the top'});
  // Keep exact range lookup even when the image has to be sampled for a very long show.
  const bins=Math.min(n,Math.max(12,Math.min(92,Math.floor(w/8))));
  const dx=w/bins, dy=(H-34)/(bins+1);
  const low=P.mean, scale=Math.max(.45,P.sd*1.35);
  const start=slider('Start episode',n,1),length=h('input',{type:'number',min:1,max:n,step:1,value:Math.min(n,3)});
  const report=output(), pointer=S('g',{'pointer-events':'none'}), detail=h('div',{class:'rh-mono'});
  const cells=S('g');
  for(let j=1;j<=bins;j++){
    const size=1+Math.round((n-1)*(j-1)/(bins-1)), y=H-22-j*dy;
    const cols=bins-j+1;
    for(let i=0;i<cols;i++){
      const first=Math.round(i*(n-size)/Math.max(1,cols-1));
      const v=value(first,size), x=(i+j/2)*dx, t=clamp(Math.abs(v-low)/scale,0,1);
      const a=dx*.49,b=dy*.49;
      const tile=S('path',{d:`M${x},${y-b}l${a},${b}l${-a},${b}l${-a},${-b}Z`,
        fill:`color-mix(in srgb, ${v<low?c.accent2:c.accent} ${r2(t*100)}%, ${c.surface3})`,style:{cursor:'pointer'}});
      const info={title:`${ep(first)}–${num(first+size-1)} · ${f(v)}`,lines:[`${size} ep · ${sign(v-low)} vs mean`]};
      cells.append(K.hover(tile,info,()=>{length.value=size;choose(first)}));
    }
  }
  svg.append(cells,pointer,T(0,15,'All '+n,{fill:c.text}),T(w,15,'Mean '+f(low),{'text-anchor':'end'}));
  cuts(K,svg,i=>i*w/n,H-24-2*dy,H-6);
  const stride=Math.max(1,Math.ceil(33*n/w));
  for(let i=0;i<n;i+=stride)svg.append(T(clamp((i+.5)*w/n,13,w-13),H-4,num(i),{'text-anchor':'middle'}));
  function choose(i) {
    const len=clamp(Math.round(+length.value||1),1,n);
    length.value=len;
    start.max=n-len+1;start.disabled=len===n;
    i=clamp(i,0,n-len);start.value=i+1;
    const avg=value(i,len), x=(i+len/2)*w/n;
    const y=H-22-(1+(len-1)*(bins-1)/(n-1))*dy;
    const base=H-21;
    clear(pointer).append(line(i*w/n,base,(i+len)*w/n,base,c.text,2),
      line((i+.5)*w/n,base-dy,x,y,c.text,1.3),line(x,y,(i+len-.5)*w/n,base-dy,c.text,1.3),
      S('circle',{cx:x,cy:y,r:4,fill:c.bg,stroke:c.text,'stroke-width':2}));
    report.textContent=`${ep(i)}${len===1?'':'–'+num(i+len-1)}   /   ${f(avg)} mean   ·   ${sign(avg-low)} vs overall`;
    detail.textContent=`${K.title(P.pts[i])}${len>1?' → '+K.title(P.pts[i+len-1]):''}`;
  }
  const winner=()=>choose(best(clamp(Math.round(+length.value||1),1,n)));
  length.onchange=winner;start.oninput=()=>choose(+start.value-1);winner();
  const open=K.onPoint?action('Read first episode',()=>{const p=P.pts[start.value-1]; K.onPoint(p.k,p.i+1)}):null;
  return panel(row(report,h('span',{class:'rh-mono'},h('b',{class:'rh-cool'},'■ Lower'),'   ',h('b',{class:'rh-warm'},'■ Higher'))),
    svg,row(label('Run length',length),label('Start',start),action('Best run',winner)),row(detail,open),
    bins<n?h('small',{class:'muted'},'Map sampled to fit · controls use every episode'):null);
}

function stopping(K) {
  const {P,c}=K, n=P.n, a=points(K), {value}=windows(a);
  if(n<2)return panel(curve(K),h('span',{},'A second episode is needed to compare.'));
  const cut=slider('Last episode seen',n-1,Math.min(3,n-1)), report=output(), labelText=h('span',{class:'rh-mono'});
  const H=244, pl=K.plot({h:H,t:25,b:24,lo:0,hi:10.5}), svg=K.svg(H,{'aria-label':'Scores before and after a selected episode'});
  const bars=S('g'),guide=S('g',{'pointer-events':'none'});
  svg.append(K.axes(pl,{ticks:[0,5,10],continuous:true}),bars,guide,K.hits(pl));
  cuts(K,svg,i=>pl.l+i*pl.step,pl.t,pl.bottom);
  const nodes=P.pts.map((p,i)=>{
    const x=pl.l+i*pl.step, y=pl.y(p.s);
    const rect=S('rect',{x,y,width:Math.max(.4,pl.step-1),height:pl.bottom-y,opacity:.34});
    const cap=line(x,y,x+Math.max(.4,pl.step-1),y,c.text,2);
    bars.append(rect,cap);
    if(p.scene||p.nine)bars.append(K.dot(pl.x(i),y,p,3));
    return [rect,cap];
  });
  function update() {
    const j=+cut.value, left=value(0,j), right=value(j,n-j), x=pl.l+j*pl.step;
    nodes.forEach(([bar,cap],i)=>{
      const col=i<j?c.accent2:c.accent;
      bar.setAttribute('fill',col);cap.setAttribute('stroke',col);
    });
    clear(guide).append(line(pl.l,pl.y(left),x,pl.y(left),c.accent2,3),line(x,pl.y(right),pl.right,pl.y(right),c.accent,3),
      line(x,pl.t,x,pl.bottom,c.text,1.5),T(0,14,'Seen  '+f(left),{fill:c.accent2,'font-size':13}),
      T(K.w,14,'Missed  '+f(right),{fill:c.accent,'text-anchor':'end','font-size':13}));
    labelText.textContent=`${K.title(P.pts[j-1])}   /   ${n-j} left`;
    report.textContent=`${sign(right-left)} in the remaining episodes`;
  }
  cut.oninput=update;update();
  const pool=(K.opts.ref?.pool||[]).filter(v=>v.length>3);
  const improved=pool.filter(v=>{
    const stats=windows(v);
    return stats.value(3,v.length-3)>stats.value(0,3);
  }).length;
  const extra=pool.length? h('div',{class:'rh-mono'},`After E03 · ${improved} of ${pool.length} other ${K.opts.ref.unit} improved`):null;
  return panel(row(report,labelText),svg,row(label('Stop after',cut),n>3?action('E03',()=>{cut.value=3;update()}):null),extra);
}

function recovery(K) {
  const {P,c}=K, next=returns(points(K)), svg=K.svg(232,{'aria-label':'Arcs connect an episode to the next equal or higher score'});
  const x=i=>14+(K.w-28)*(i+.5)/P.n, arcs=S('g'), nodes=S('g'), report=output();
  const cursor=slider('Inspect episode',P.n,1);
  let longest=0;
  next.forEach((j,i)=>{
    if(j!=null && j-i>(next[longest]??longest)-longest)longest=i;
    if(j==null||j-i<2)return;
    const height=164*Math.sqrt((j-i)/P.n);
    arcs.append(S('path',{d:`M${x(i)},180 A${(x(j)-x(i))/2},${height} 0 0 1 ${x(j)},180`,
      stroke:c.accent2,'stroke-width':1.3,opacity:.48,fill:'none'}));
  });
  const chosen=S('g',{'pointer-events':'none'});
  svg.append(arcs,chosen,nodes);
  cuts(K,svg,i=>x(i-.5),25,210);
  function pick(i){
    cursor.value=i+1;
    const j=next[i];
    clear(chosen).append(line(x(i),169,x(i),209,c.accent,2));
    if(j!=null)chosen.append(S('path',{d:`M${x(i)},180 A${(x(j)-x(i))/2},${164*Math.sqrt((j-i)/P.n)} 0 0 1 ${x(j)},180`,
      stroke:c.accent,'stroke-width':2.5,fill:'none'}));
    report.textContent=`${ep(i)} · ${f(P.pts[i].s)}   /   `+(j==null?'No later match':`${ep(j)} · ${f(P.pts[j].s)}   (+${j-i} ep)`);
  }
  P.pts.forEach((p,i)=>{
    nodes.append(line(x(i),185,x(i),185+p.s*2,c.muted,Math.min(5,K.w/P.n*.6)));
    if(i%Math.max(1,Math.ceil(36*P.n/K.w))===0)nodes.append(T(x(i),224,num(i),{'text-anchor':'middle'}));
    const w=(K.w-28)/P.n;
    nodes.append(K.hover(S('rect',{x:x(i)-w/2,y:152,width:w,height:78,fill:'transparent'}),K.pointInfo(p),()=>pick(i)));
  });
  cursor.oninput=()=>pick(+cursor.value-1);pick(longest);
  return panel(report,svg,row(label('Episode',cursor),action('Longest wait',()=>pick(longest)),
    K.onPoint?action('Read episode',()=>{const p=P.pts[cursor.value-1];K.onPoint(p.k,p.i+1)}):null));
}

function archetype(K) {
  const a=points(K), data=K.opts.profile||classify(a,{...K.opts,scenes:K.P.pts.filter(p=>p.scene)});
  const trace=h('div',{}), proof=output(), tabs=h('div',{class:'rh-matches'});
  const options=[...(data.matches.length?data.matches.slice(0,3):[data]),...data.traits];
  function show(match) {
    proof.textContent=match.why;
    clear(trace).append(curve(K,match.indices));
    Array.from(tabs.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(options[i]===match)));
  }
  options.forEach((v,i)=>{
    const b=action(v.name,()=>show(v));
    b.title=v.why;
    if(data.traits.includes(v)) b.classList.add('trait');
    tabs.append(b);
  });
  show(options[0]);
  const rank=data.personal?`${data.ref.count} other ${data.ref.unit} · median step ${f(quant(data.ref.movement,.5))}`:'Reference defaults · 8 peers needed';
  const transitions=h('div',{class:'rh-momentum'});
  const bins=[[],[],[],[]];
  a.slice(1).forEach((v,i)=>bins[(a[i]>=data.mean?2:0)+(v>=data.mean?1:0)].push(i+1));
  ['Below → below','Recovery','Drop','Above → above'].forEach((s,i)=>{
    const b=action(s+'   '+bins[i].length,()=>show({why:`${s} · ${bins[i].length} transitions relative to ${f(data.mean)}`,indices:bins[i]}));
    b.disabled=!bins[i].length;transitions.append(b);
  });
  return panel(row(h('div',{class:'rh-title'},data.name),h('span',{class:'rh-mono'},'Mean step '+f(data.movement))),
    options.length>1?tabs:null,proof,trace,a.length>=6?h('details',{},h('summary',{},'Momentum · '+rank),transitions):null);
}

export const STUDIES=[
  ['stretch','Best stretch','One diamond per run. Longer runs sit higher. Select a diamond to inspect it.',stretch],
  ['stop','Three-episode rule','Move the cutoff to compare what you saw with what followed.',stopping],
  ['fingerprint','Fingerprint','A record sleeve engraved from the episode scores.',fingerprint],
  ['archetype','Show archetype','Select a match or trait to highlight the evidence.',archetype],
  ['return','Return arcs','Follow each score to the next episode that matches or beats it.',recovery],
].map(([id,name,blurb,make])=>({id,name,blurb,make,group:'niche',fluid:true,compactH:110}));
