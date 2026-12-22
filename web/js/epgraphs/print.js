import { h } from '../ui.js';
import { S, polar, r2, starPts, sector } from './kit.js';
import { classify } from './profile.js';

const tau=2*Math.PI, top=-Math.PI/2;
const hues=['#ef9572','#82bcb1','#eba961','#89b4e7','#d29fc7','#b0c58a'];
const xy=(r,t)=>polar(0,0,r,t).map(r2);
const ring=(r,stroke,w=.55,extra={})=>S('circle',{r,stroke,'stroke-width':w,fill:'none',...extra});
const tick=(a,b,t,stroke,w=.65)=>{
  const [x1,y1]=xy(a,t),[x2,y2]=xy(b,t);
  return S('line',{x1,y1,x2,y2,stroke,'stroke-width':w});
};
export function catalogue(name) {
  let code=0;
  for(const character of name) code=(code*31+character.codePointAt(0))>>>0;
  return 'RH–'+String(code%100000).padStart(5,'0');
}

// One radial revolution per selection. Score contours are sampled between
// episode centres, while the outer sectors keep the exact episode boundaries.
export function fingerprint(K) {
  const {P,compact}=K, a=P.pts.map(p=>p.s), n=a.length;
  const identity=K.opts.identity || a.join('|');
  const edition=catalogue(identity), id=Number(edition.slice(3));
  const profile=K.opts.profile || classify(a);
  const petals=4+Number(catalogue(profile.name).slice(3))%7;
  const palette=hues[id%hues.length], foil='#f6d997', ink='#131c23', paper='#fff2d5';
  const size=compact ? Math.min(K.w,K.h) : Math.min(K.w,410);
  const svg=S('svg',{viewBox:'-170 -170 340 340',width:size,height:size,role:'img',
    'aria-label':`${profile.name} · ${n} episodes · average ${P.mean.toFixed(2)}`,style:{margin:'auto'}});
  const at=i=>top+tau*i/n;
  svg.append(S('circle',{r:167,fill:ink}),ring(164,palette,1.2),ring(159,paper),ring(130,palette));
  for(let i=0;i<120;i++) svg.append(tick(i%10?154:151,158,top+tau*i/120,i%10?palette:foil,i%10?.55:1.6));
  const labels=P.items.filter(it=>it.scores.length);
  const grooves=compact?10:22, samples=Math.min(1100,Math.max(240,n*3));
  // Each engraved line interpolates from a smooth inner rosette to the score envelope.
  const contour=Array.from({length:samples},(_,j)=>{
    const t=j/samples, pos=t*n, i=Math.floor(pos), u=pos-i;
    const score=a[i]+(a[(i+1)%n]-a[i])*(1-Math.cos(u*Math.PI))/2;
    return {angle:top+t*tau,r:64+score*6.3};
  });
  for(let j=0;j<grooves;j++){
    const u=j/(grooves-1);
    const d=contour.map(({angle,r},i)=>{
      const wave=Math.sin(angle*petals+u*5.7)*Math.sin(Math.PI*u);
      const radius=46+u*(r-46)+wave*(7+Math.min(10,profile.movement*6));
      return (i?'L':'M')+xy(radius,angle+.07*Math.sin(tau*u)).join(',');
    }).join('')+'Z';
    svg.append(S('path',{d,fill:'none',stroke:j%5===0?foil:palette,'stroke-width':compact?2.1:j===grooves-1?1.9:.85,opacity:.7+u*.3}));
  }
  const step=Math.max(1,Math.ceil(n/(compact?100:840)));
  for(let i=0;i<n;i+=step){
    const last=Math.min(n,i+step), batch=P.pts.slice(i,last), p=batch[0], t=at(i);
    const perfect=batch.some(q=>q.s===10), scene=batch.some(q=>q.scene);
    svg.append(tick(132,134+1.45*p.s,t,perfect?foil:palette,Math.min(5,530*step/n)));
    if(scene)svg.append(S('polygon',{points:starPts(...xy(148,t),3.7),fill:paper}));
    if(perfect)svg.append(tick(151,162,t,foil,2.5));
    if(!compact && step===1) svg.append(K.bind(S('path',{d:sector(0,0,45,162,at(i-.5),at(i+.5)-(n===1?.0001:0)),fill:ink,'fill-opacity':0}),p));
  }
  labels.forEach((it,i)=>{
    svg.append(ring(31+12*i/labels.length,foil,Math.min(1.2,8/labels.length)));
  });
  P.offsets.forEach(o=>svg.append(tick(128,164,at(o-.5),paper,1.4)));
  svg.append(ring(27,palette),S('polygon',{points:Array.from({length:petals},(_,i)=>xy(23,top+tau*i/petals).join(',')).join(' '),fill:'none',stroke:foil}),
    S('circle',{r:14,fill:palette}),S('circle',{r:5,fill:ink}),ring(3,foil));
  if(compact) return svg;
  const current=h('output',{class:'rh-mono'}), index=h('input',{type:'range',min:1,max:n,value:1,'aria-label':'Inspect episode'});
  const open=h('button',{class:'small',onClick:()=>{const p=P.pts[index.value-1];K.onPoint?.(p.k,p.i+1);}},'Read episode');
  const pointer=S('g',{'pointer-events':'none'},tick(45,166,top,paper,1.1),S('circle',{cy:-163,r:3,fill:paper}));
  svg.append(pointer);
  function update(){
    const p=P.pts[index.value-1];
    current.textContent=`${K.title(p)}   /   ${p.s.toFixed(2)}${p.scene?'   ✦ '+(p.grade||''):''}`;
    pointer.setAttribute('transform',`rotate(${360*p.idx/n})`);
  }
  index.addEventListener('input',update); update();
  return h('div',{class:'rh-disc'},svg,h('div',{class:'rh-sleeve'},
    h('div',{class:'rh-kicker'},edition,'   /   ',n,' EP'),
    h('div',{class:'rh-title'},profile.name),
    h('div',{class:'rh-mono'},P.mean.toFixed(2),' mean   ·   ',labels.length,' rings'),
    h('p',{class:'small muted'},'Clockwise from the top. Gold notches mark tens. Stars mark saved scenes.'),
    current,index,K.onPoint?open:null));
}
