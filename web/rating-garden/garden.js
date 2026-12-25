import { get } from '../js/api.js';
import { h } from '../js/ui.js';
import { gardenGroups, planGarden, moveTarget, mulberry32, pathX, pathW } from './layout.js';

// All art lives on the same integer grid. Only the moving layer is redrawn.
const W=640,H=360, $=id=>document.getElementById(id);
const canvas=$('garden'),ctx=canvas.getContext('2d');
function surface(w=W,h=H){
  const c=document.createElement('canvas');c.width=w;c.height=h;return c
}
const {sin,cos,PI,round,floor,abs,min,max}=Math, TAU=2*PI;
let g,rand;
function ri(n){return floor(rand()*n)}
function pick(a){return a[ri(a.length)]}
function rect(x,y,w,h,color){
  g.fillStyle=color;g.fillRect(round(x),round(y),round(w),round(h))
}
function pt(x,y,color){rect(x,y,1,1,color)}
function line(x,y,u,v,color,t=1){
  const n=max(1,Math.ceil(max(abs(u-x),abs(v-y))));
  for(let i=0;i<=n;i++)rect(x+(u-x)*i/n,y+(v-y)*i/n,t,t,color)
}
function oval(x,y,rx,ry,c){
  for(let i=-ry;i<=ry;i++){
    const w=round(rx*Math.sqrt(1-(i/ry)**2));
    rect(x-w,y+i,2*w+1,1,c)
  }
}
function block(x,y,w,h,c){
  rect(x+1,y,w-2,h,c);rect(x,y+1,w,h-2,c)
}
function halo(x,y,r,c,a){
  const grad=g.createRadialGradient(x,y,0,x,y,r);grad.addColorStop(0,c);grad.addColorStop(1,c+'00');
  g.save();g.globalAlpha*=a;rect(x-r,y-r,2*r,2*r,grad);g.restore()
}
const grass=['#172f27','#203c2d','#2c4c32','#3b6038','#4c7538','#658d40','#81a345','#a2b654','#bed16d','#dce48b'];
const leaf=['#102d29','#183e31','#245337','#38663a','#507b3a','#70963d','#97af49','#b4c858','#d5d976'];
const wood=['#352929','#48332b','#614330','#7c5132','#985e33','#a97742','#c48e50','#e6b367','#ffda88'];
const stone=['#343f35','#495447','#636b56','#818469','#97977c','#b8b494','#cec69e','#e1d8af','#f6efc5'];
function cluster(x,y,r,tone,pal=leaf){
  const color=i=>pal[max(0,min(pal.length-1,tone+i))];
  for(let i=0;i<23;i++){
    const a=rand()*TAU,d=Math.sqrt(rand())*r,dx=d*cos(a),dy=d*sin(a)*.72;
    const w=round(r*(.17+rand()*.25)),k=round((dx*.5-dy*1.8)/r);
    oval(x+dx,y+dy,w,max(1,round(w*.8)),color(k));
    for(let j=0;j<12;j++){
      const u=dx+(rand()-.5)*w*2,v=dy+(rand()-.5)*w*2;
      rect(x+u,y+v,1+ri(4),1+ri(3),color(k+(v<dy?1:0)-ri(2)))
    }
  }
}
function distant(){
  const sky=g.createLinearGradient(0,0,0,77);
  sky.addColorStop(0,'#99c9d0');sky.addColorStop(.58,'#e5e8c5');sky.addColorStop(1,'#fff4c9');
  rect(0,0,W,114,sky);
  for(let [x,y] of [[305,22],[542,18],[219,38],[463,33]]){
    for(let i=0;i<18;i++){
      oval(x+ri(94)-47,y-ri(6),7+ri(16),2+ri(7),'#fff9dd');
      rect(x-53+ri(77),y+ri(4),18+ri(25),1,'#fff8da')
    }
  }
  for(let j=0;j<4;j++)for(let x=0;x<W;x++){
    let y=round(45+10*j+7*sin(x*.027+j*2)+3*cos(x*.058+j*.2)+sin(x*.17)+rand()*1.5);
    rect(x,y,1,117-y,['#a6bdb1','#8fab90','#afbe73','#899f5b'][j])
  }
  for(let x=0;x<W;x+=7+ri(9)){
    const h=ri(19)+8,y=68+round(6*sin(x*.059));
    if((x>359&&x<488)||rand()<.29)continue;
    oval(x,y,4+ri(4),h,'#708d6a');oval(x+2,y-4,3,h-5,'#86a070')
  }
  for(let x=0;x<W;x+=8)if(x<367||x>482)cluster(x,70+ri(12),9+ri(10),2+ri(3));
  for(let i=0;i<550;i++)rect(354+ri(144),70+ri(40),1+ri(3),1,pick(['#fdf8b0','#e1d580','#93ac55','#becf73']));
  halo(437,26,100,'#fff9be',.52)
}
function wall(x0,x1){
  rect(x0,73,x1-x0,39,stone[1]);
  for(let row=0;row<5;row++){
    let y=76+row*7;
    for(let x=x0;x<x1;){
      let w=min(x1-x,12+ri(12)),i=pick([2,3,3,4,4,5]);
      block(x,y,w-1,6,stone[i]);rect(x+1,y,w-3,1,stone[i+1]);
      for(let j=0;j<4;j++)rect(x+1+ri(w-2),y+ri(5),1+ri(3),1,stone[i+ri(3)-1]);x+=w
    }
  }
  for(let x=x0;x<x1;x+=22){
    rect(x,68,21,6,stone[4]);rect(x,68,21,2,stone[7]);rect(x,71,21,2,stone[5]);rect(x,74,22,3,'#283a2f85')
  }
  for(let x=x0;x<x1;x+=22+ri(42)){
    for(let j=0;j<5;j++){
      let u=x+ri(18);
      for(let i=0;i<4+ri(6);i++){
        u+=ri(5)-2;rect(u,68+i*3,4,4,leaf[2]);rect(u+1,68+i*3,2,2,leaf[3+ri(3)])
      }
    }
  }
  for(let x=x0;x<x1;x+=6+ri(14))cluster(x,107,6+ri(7),2+ri(2))
}
function post(x){
  rect(x-7,37,15,78,wood[0]);rect(x-6,37,13,77,wood[3]);rect(x+2,37,4,76,wood[5]);
  for(let i=0;i<11;i++)line(x-5+ri(10),48+ri(31),x-5+ri(10),80+ri(22),wood[2+ri(3)]);
  rect(x+5,38,1,73,wood[7]);
  for(let i=0;i<3;i++){
    let y=98+i*6;rect(x-9,y,19,6,stone[2]);rect(x-8,y,16,5,stone[4]);rect(x-9,y,19,1,stone[6])
  }
  for(let y of [39,44,96]){rect(x-10,y,21,4,wood[1]);rect(x-9,y,19,2,wood[6]);rect(x-9,y,19,1,wood[7])}
}
function gate(){
  // View through the slats, and the curved oak lintel with trailing wisteria.
  for(let d=-42;d<=42;d+=8){
    const x=424+d,y=round(64+10*cos(d*.06));
    rect(x,y,6,109-y,wood[1]);rect(x+1,y-1,4,109-y,wood[4]);rect(x+4,y,1,107-y,wood[7]);
    rect(x+2,y-3,2,2,wood[7]);rect(x+1,y-1,4,1,wood[8]);
    rect(x+1,y+6,1,4+ri(9),wood[3])
  }
  for(let y of [78,99]){
    rect(380,y,88,5,wood[1]);rect(380,y,88,3,wood[5]);rect(380,y,88,1,wood[7])
  }
  for(const s of [-1,1]){
    line(422,79,422+s*39,99,wood[1],4);line(422,79,422+s*39,99,wood[5],2);
    line(422,79,422+s*39,99,wood[7],1);
    for(let y of [79,99]){
      rect(416+(s===1?38:-35),y,12,3,'#39352b');
      pt(423+s*37,y+1,'#b9ac75')
    }
  }
  rect(421,74,2,35,wood[1]);rect(417,78,12,4,'#423629');rect(419,79,8,1,'#cf9e4d');
  post(375);post(470);
  for(let x=-56;x<=56;x++){
    let y=round(15+x*x*.011);
    rect(423+x,y,1,9,wood[1]);rect(423+x,y,1,5,wood[5]);rect(423+x,y,1,1,wood[7]);
    if(x%11===0)rect(422+x,y-4,4,6,wood[4])
  }
  for(let s of [-1,1])for(let i=0;i<42;i++){
    let x=423+s*(47+sin(i*.35)*7),y=32+i*1.7;
    rect(x,y,3,3,leaf[1]);rect(x+ri(6)-3,y,3,2,leaf[4+ri(3)])
  }
  for(let i=-57;i<58;i+=5)cluster(423+i,14+i*i*.012,6+ri(8),3+ri(3));
  for(let j=0;j<39;j++){
    let x=363+ri(122),y=16+round((x-423)**2*.012)+ri(6),n=3+ri(6);
    for(let i=0;i<n;i++){
      let u=x+ri(3)-1;rect(u-1,y+i*2,i<n-2?4:2,3,'#554877');rect(u,y+i*2,2,2,pick(['#9880bc','#c6a8d7','#8973b0','#c6b7e8']))
    }
  }
}
function meadow(){
  // Layered sweeps of shade and sun are kept quiet behind the rated blooms.
  rect(0,111,W,H,grass[4]);
  for(let y=111;y<H;y++){
    for(let x=0;x<W;){
      const a=sin(x*.04+y*.057)+sin(x*.017-y*.026)+cos(x*.058+y*.014);
      const shade=(x<115?1:0)+(x>566?1:0)+(y<135?1:0)+(y>323?1:0);
      const k=max(2,min(7,round(5.6+a*.55-shade+rand()*.65)));
      const w=2+ri(10);
      rect(x,y,w,1,grass[k]);x+=w
    }
  }
  for(let i=0;i<10800;i++){
    const x=ri(W),y=112+ri(248);
    const shade=x<104||x>570||y<142||y>328;
    const t=ri(4)+(shade?2:4);
    rect(x,y,1+ri(3),1,grass[t]);
    if(ri(4)===0)line(x,y,x+ri(4)-1,y-1-ri(3),grass[t+1])
  }
  for(let y=111;y<H;y++){
    const w=pathW(y)+ri(6),x=pathX(y);
    rect(x-w,y,w*2,1,pick(['#8a8454','#898456','#969460']))
  }
  for(let y=111;y<H+10;){
    const h=6+floor((y-110)/51);
    const a=pathX(y+h*.5),r=pathW(y);
    for(let x=round(a-r-ri(7));x<a+r-3;){
      const w=9+ri(12)+floor(h*.5),t=pick([3,4,4,5,5,5,6]),v=y+ri(2);
      block(x,v+1,w-1,h,stone[2]);block(x,v,w-1,h-1,stone[t]);
      rect(x+2,v,w-5,1,stone[t+1]);rect(x+2,v+h-2,w-5,1,stone[t-1]);
      for(let k=0;k<4;k++)rect(x+ri(w-3),v+1+ri(h-3),1+ri(3),1,stone[t+ri(3)-1]);
      x+=w
    }
    y+=h
  }
  for(let i=0;i<1600;i++){
    const y=114+ri(250),s=pick([-1,1]),x=pathX(y)+(pathW(y)+ri(16)-6)*s;
    rect(x,y,1+ri(4),1+ri(3),grass[3+ri(5)]);
    if(ri(4)===0)line(x,y,x+ri(5)-2,y-ri(6),grass[3+ri(4)])
  }
  for(let i=0;i<290;i++){
    const y=119+ri(242),x=pathX(y)+pick([-1,1])*(pathW(y)-ri(14));
    rect(x,y,1+ri(4),1,ri(3)?'#81874d':'#d8c88b')
  }
}
function oak(){
  const bark=['#221f21','#312723','#453027','#573f2e','#6a4e35','#80613a','#99794f'];
  function branch(x,y,u,v,r,q){
    const n=round(Math.hypot(u-x,v-y)),a=(y-v)/n,b=(u-x)/n;
    for(let j=0;j<n;j++){
      let f=j/n,w=r+(q-r)*f;
      for(let k=-round(w);k<=w;k++){
        let i=round(2.5+1.7*k/w+.66*sin(k*1.3+sin(j*.13))+.5*cos(k*.5+j*.08));
        rect(x+(u-x)*f+k*a,y+(v-y)*f+k*b,2,2,bark[max(0,min(6,i))])
      }
    }
  }
  oval(30,164,75,17,'#233c29');branch(20,169,40,74,25,18);branch(40,77,23,-6,18,13);
  branch(33,93,91,55,12,6);branch(91,55,172,34,6,2);branch(79,60,112,12,8,3);
  branch(26,110,-16,43,10,4);branch(28,144,76,167,13,4);branch(72,166,110,170,5,1);
  branch(20,142,46,192,14,2);branch(24,151,-15,193,15,3);
  for(let i=0;i<75;i++){
    const x=31+ri(20),y=82+ri(57);
    line(x,y,x-1,y+ri(16),pick(bark.slice(1,5)))
  }
  for(let i=0;i<40;i++)rect(46+5*sin(i*.35)+ri(5),96+i*1.4,3,4,leaf[1+ri(4)]);
  for(let i=0;i<56;i++){
    const x=ri(236)-22,y=ri(72)-20-x*.065;
    cluster(x,y,15+ri(23),1+ri(4))
  }
  for(let j=0;j<20;j++)cluster(609+ri(75),ri(105)-15,12+ri(18),1+ri(4))
}
function bench(){
  oval(152,139,54,6,'#354d30');
  for(let x of [116,183]){
    rect(x,99,7,42,wood[0]);rect(x+2,98,4,40,wood[4]);rect(x+4,101,2,20,wood[6])
  }
  for(let y of [103,112,123,128]){
    const w=y>120?92:86,x=153-w/2;
    rect(x,y,w,7,wood[1]);rect(x+1,y,w-2,5,wood[y>120?5:4]);rect(x,y,w,1,wood[7]);
    for(let j=0;j<8;j++)rect(x+ri(78),y+1+ri(4),2+ri(7),1,pick([wood[3],wood[5]]));
    pt(119,y+3,wood[0]);pt(186,y+3,wood[0])
  }
  for(let s of [111,192]){
    rect(s,118,4,13,wood[2]);rect(s-2,117,9,3,wood[5]);rect(s-2,117,9,1,wood[7])
  }
}
function pot(x,y){
  oval(x,y,16,3,grass[2]);
  for(let j=0;j<16;j++){
    let w=8+floor(j*.26);
    rect(x-w,y-j,w*2,1,'#844729');rect(x-w+4,y-j,w*2-5,1,'#bd6b40');rect(x+w-5,y-j,3,1,'#df935e')
  }
  rect(x-14,y-18,28,5,'#8a4b34');rect(x-13,y-18,26,3,'#db8c55');rect(x-14,y-18,28,1,'#f2b679');
  cluster(x,y-26,14,3);
  for(let i=0;i<12;i++){
    const u=x+ri(29)-14,v=y-23+ri(15);
    line(u,y-25,u+2,v,leaf[1],2);rect(u+1,v,3,3,leaf[4+ri(3)])
  }
}
function fern(x,y,h){
  for(let s of [-1,1])for(let i=0;i<4;i++){
    let n=round(h*(.65+rand()*.35));
    for(let j=0;j<n;j++){
      let v=j/n,u=x+s*j*(i*.28+.14),b=y-j*(1.6-i*.17)+.7*v*j;
      rect(u,b,2,2,leaf[3+i%2]);
      if(j%3===0){
        let w=round(4*sin(v*PI));
        line(u,b,u+w,b-2,leaf[4+ri(2)]);line(u,b,u-w,b-2,leaf[2+ri(2)])
      }
    }
  }
}
function foreground(){
  for(let x=0;x<W;x+=9){
    let h=round(6+14*(abs(x-320)/320)**2);
    if(x<pathX(H)-pathW(H)||x>pathX(H)+pathW(H))cluster(x,H+3,h,1+ri(3))
  }
  for(let s of [0,640])for(let i=0;i<20;i++)cluster(s,108+ri(280),8+ri(14),1+ri(3));
  for(let [x,y,h] of [[28,225,20],[584,361,26],[625,249,18],[46,363,28],[621,187,22],[362,365,14],[301,364,12],[95,131,16],[520,123,14]])fern(x,y,h);
  for(let [x,y,r] of [[100,176,5],[92,179,3],[594,336,6],[604,339,4],[584,342,3],[36,287,4],[45,291,3]]){
    rect(x-1,y-r,3,r+1,'#edd4a2');oval(x,y-r,r,r-1,'#843e25');
    oval(x,y-r-1,r-1,r-2,'#c86536');rect(x-2,y-r-2,2,2,'#fee4ae');pt(x+1,y-r-1,'#fee4ae')
  }
}
const back=surface(),frame=surface(),rays=surface();
function landscape(){
  rand=mulberry32(9123);g=back.getContext('2d');
  distant();meadow();wall(0,372);wall(475,W);gate();
  for(let i=0;i<92;i++){
    const x=ri(W),y=112+ri(230);
    if(x>220&&x<465)continue;
    oval(x,y,7+ri(33),2+ri(6),'#1338271c')
  }
  oak();bench();pot(215,131);pot(555,136);pot(583,127);
  g=frame.getContext('2d');foreground();
  g=rays.getContext('2d');
  for(let [x,w,a] of [[401,10,.12],[422,31,.12],[453,16,.1],[478,16,.065],[574,13,.07],[592,28,.052],[360,33,.04]]){
    for(let y=0;y<H;y++){
      g.globalAlpha=a*(1-y/H)*1.4;
      rect(x-y*.89,y,w+y*.13,1,'#ffeb9b')
    }
  }
  g.globalAlpha=1;halo(430,65,125,'#ffe699',.21);
}

// Each digit is an index into this flower’s palette. Dots leave transparent pixels.
// The dahlias share a silhouette. Each palette runs from deepest
// shadow to the lit edge of the petal, with the base colour in slot 5.
const dahliaPetals=[
 '.......6.65.5........',
 '.....557456654.5.....',
 '...5.46754655465.4...',
 '...764575465355464...',
 '.5.57645745546546..5.',
 '.7654663555345465465.',
 '..576455345345565463.',
 '56.45764534356645557.',
 '.6754466432354466754.',
 '..4576653dodo35665443',
 '456555432oddd24556765',
 '345567653ddo32554453.',
 '.3344356542356755764.',
 '.45556576454557653443',
 '.3456675457546576543.',
 '...4534545755454753..',
 '..34345535665343544..',
 '....35444555345343...',
 '....33.435553.43.....',
 '.......3.454..3......',
 '..........3..........'
];
function dahlia(short,colors){
  return {form:'dahlia',name:short+' dahlia',short,note:'Layers of pointed petals around a dark, pollen-dusted center',
    height:22,colors,rows:dahliaPetals,extras:{d:'#30212f',o:'#966138'}}
}
// The position in this list determines the rating. The form controls the sprite and stem.
const species=[
 {form:'wilted',name:'Wilted red',short:'Wilted',note:'Bent stem and fallen petals',height:12,colors:['#45182a','#761d2a','#a5232a','#c73630','#ef5b47','#ff9581'],rows:[
 '....11111....','...1323221...','..134433321..','.1323532221..','.14234323121.','131233223121.','1213321221.21','1.122.12.1..1','..12..1......','...1.........']},
 {form:'poppy',name:'Weary poppy',short:'Poppy',note:'A fading red bloom',height:16,colors:['#561e26','#932a30','#cc3532','#ec523d','#ff8160','#ffaf79'],rows:[
 '.....111..11...','...1134411341..','..135444443321.','.1354333444321.','135431222344321','144312112234321','133213323312321','.1213454532121.','..113343321.1..','....123321.....','.....1111......']},
 {form:'amaryllis',name:'Ash-red amaryllis',short:'Ember',note:'Crimson petals with smoky grey streaks and pale stamens',height:23,extras:{y:'#fff3aa',p:'#ebb6a5'},
  colors:['#400f22','#76152a','#a01a32','#cb233c','#ed4352','#ff8880','#765a67','#a498a1','#dac6cb'],rows:[
 '.........55..........',
 '........56454........',
 '......55438544.......',
 '......543784534......',
 '.....5437887334.4455.',
 '...45543787333455664.',
 '55655432773334558854.',
 '.48885327223458887554',
 '..478885213587773344.',
 '..34777811273223443..',
 '...443211123333443...',
 '...33222111277733....',
 '..43277821123888734..',
 '.4377884244p3578854..',
 '.4788543554pypy7734..',
 '45885433554pyp44334..',
 '.454334345445233443..',
 '.43322334785434333...',
 '......34578443.......',
 '........4354.........',
 '.........33..........']},
 dahlia('Mauve',['#3e2236','#532d43','#693c52','#83526a','#976878','#b98394','#d9a2ac','#f1cbd2']),
 {form:'rose',name:'Parchment rose',short:'Ivory',note:'Soft ivory petals on a strong green stem',height:22,
  colors:['#6a5b41','#90774e','#aa9469','#beae85','#d1c398','#dfd5ae','#ebe4c6'],rows:[
 '........56.5.......',
 '.....566677655.....',
 '....67554445665....',
 '...6754566654575...',
 '...65456333454574..',
 '.4575453433545564..',
 '56645345355346564..',
 '475453454443655565.',
 '4665433455564456574',
 '.455566666534566653',
 '..3455444334556543.',
 '..563333344565432..',
 '.45667666654344563.',
 '..345554434555654..',
 '...3454334455443...',
 '.....3333444334....',
 '......22....22.....']},
 dahlia('Lavender',['#242344','#383766','#515180','#7274a8','#9298c6','#b0b5e1','#c3ccf2','#e0e3ff','#ffdf8d']),
 {form:'iris',name:'Sky blue iris',short:'Iris',note:'Sky blue petals, a golden throat and three drooping falls',height:25,
  colors:['#183960','#24508a','#4775ae','#6497cf','#82b6e8','#a5d4f7','#c8ecff','#f4ffff','#ffdf8d'],rows:[
 '.......7..6..6.......',
 '.......7656656.......',
 '......576566655......',
 '.....67776865544.....',
 '....6776676455544....',
 '....7766743345554....',
 '....6675432234553....',
 '.....67432532454.....',
 '.....45325154243.....',
 '....6785431235675....',
 '...655448999743345...',
 '..65432.679654.2345..',
 '.65443.7766554.23446.',
 '75543..76655443..3455',
 '6543...66554443...345',
 '.43....65543443....3.',
 '.......5543344.......',
 '........543344.......',
 '.........4334........']},
 {form:'lupine',name:'Royal blue lupine',short:'Lupine',note:'A tall spire of royal blue florets',height:24,colors:['#162552','#203b86','#2e50aa','#3860c7','#7297f5','#badbff'],rows:[
 '......5......','.....565.....','.....343.....','....3542.....','....24354....','...545235....','...342343....','..36312553...','..45423443...','..23242122...','.3542356412..','.4431234332..','..21342122...','.4653245412..','15443254432..','12321123421..','..12432112...','.3642125532..','144321344321.','13221123321..','.11..2111....']},
 {form:'hydrangea',name:'Orchid hydrangea',short:'Orchid',note:'A rounded cluster of purple florets above broad green leaves',height:21,
  colors:['#361c4a','#48245f','#5e327b','#763e96','#8c50af','#a469c7','#c38be0','#e2b9f6'],
  rows:hydrangeaRows()},
 {form:'picotee',name:'Picotee lisianthus',short:'Picotee',note:'Ruffled white petals dipped in purple around a golden heart',height:23,
  colors:['#411955','#652286','#8835b2','#ab6dc5','#d5c7de','#f3ecf2','#fffdf7','#fada44','#9b681d'],
  extras:{d:'#392035'},rows:[
 '..........3223.......',
 '.....3..335643223....',
 '...233566752335632...',
 '..35637322337534732..',
 '..36367477347773563..',
 '.3643377776777733732.',
 '.3357377765777753352.',
 '236735566647776475432',
 '367736665426443677252',
 '27653665d112357775352',
 '.2366365d988236642552',
 '.3365266dd8d366632651',
 '.2766367655567743552.',
 '.3365567775275422652.',
 '..24553776536732531..',
 '...2665367776321252..',
 '....235543643215651..',
 '.....1223222212561...',
 '.........111..121....']},
 {form:'daisy',name:'Meadow daisy',short:'Daisy',note:'Cream petals with a rosy blush',height:17,colors:['#734747','#b58380','#e5b8ad','#f6d7c7','#fff1dc','#fffbeb'],rows:[
 '.....22.22.....','....2652552....','..22255255222..','.2555454545652.','.2455444445542.','..2344ooo4432..','22445oyyyo54422','26554oyyyo45562','23444ooooo44432','..2344ooo4432..','.2455444445542.','.2444545454442.','..22245254222..','....2332332....','.....22.22.....']},
];
// Overlapping four-petalled florets, lighter on the sunlit side of the head.
function hydrangeaRows(){
  const grid=Array.from({length:17},()=>Array(21).fill('.'));
  // A deep purple base fills the narrow spaces between florets.
  for(let y=1;y<16;y++)for(let x=1;x<20;x++){
    if(((x-10)/10)**2+((y-8)/7.6)**2<1)grid[y][x]='2'
  }
  const shapes=[
    ['.65.54','676654','.5324.','.4355.','564564','33.43.'],
    ['..66..','.5754.','653254','553244','.4565.','..434.'],
    ['.64.5.','575664','45334.','.42555','.54463','.43.3.']
  ];
  const florets=[
    [7,0,1,1],[12,1,2,0],[3,1,0,1],[0,5,2,0],[15,5,1,-1],
    [3,10,1,-1],[8,11,0,-1],[13,10,2,-1],[11,6,0,0],
    [2,7,0,1],[7,9,1,0],[12,3,1,0],[5,2,1,1],[9,1,0,0],[5,5,2,1],[11,7,0,0]
  ];
  for(const [x,y,shape,shade] of florets){
    shapes[shape].forEach((row,j)=>[...row].forEach((ch,i)=>{
      if(ch!=='.')grid[y+j][x+i]=String(+ch+shade)
    }))
  }
  return grid.map(row=>row.join(''))
}
function stamp(rows,colors,extras={}){
  const c=surface(max(...rows.map(s=>s.length)),rows.length),p=c.getContext('2d');
  rows.forEach((s,y)=>[...s].forEach((a,x)=>{
    if(a==='.')return;
    p.fillStyle=extras[a]||colors[Number(a)-1];p.fillRect(x,y,1,1)
  }));
  return c
}
species.forEach(s=>s.image=stamp(s.rows,s.colors,{o:'#bd6415',y:'#ffcf31',...s.extras}));
const seat={x:152,y:121};
const tabby=stamp([
'....1.........1..............',
'...131.......131.............',
'...1421111112431.............',
'...1433444343431.............',
'..134343434344321............',
'..144444344444341.......111..',
'..14444444444444111111114321.',
'..14411445441144343243444331.',
'..14555521555544243243444321.',
'..1255555555554334423444321..',
'...125556655542344443344321..',
'....1225555522244444444321...',
'...1555211215552233333321....',
'...11111..11111111111111.....'
],['#482a21','#97502c','#ca7037','#e89547','#ffe3ae','#fff4d7']);
const heart=stamp(['.11..11.','12311231','12322221','12222221','.122221.','..1221..','...11...'],['#70293a','#f2767c','#ffd6bf']);
let lastPet=-10,petStart=-10,petUntil=0,petClock=0;
function petCat(){
  // Repeated strokes prolong the reaction without spawning an animation loop.
  clearTimeout(petCat.timer);
  if(petClock>=petUntil)petStart=petClock;
  if(petClock-lastPet>.93)lastPet=petClock;
  petUntil=petClock+1.7;
  if(!playing){
    render();
    petCat.timer=setTimeout(()=>{petUntil=0;render()},1300)
  }
}
function tailPoint(i,t,joy,bob){
  const u=i/22;
  return [round(9+9*sin(u*1.95)+u*u*5*((1-joy)*sin(t*1.65+u*1.2)+joy*sin(t*5+u*1.2))),
          round(1+bob+19*u-(2+6*joy)*u*u+u*1.5*cos(t*2.1+u))]
}
function cat(t){
  const happy=petClock<petUntil,age=petClock-lastPet;
  const joy=playing?max(0,min(1,(petClock-petStart)*5,(petUntil-petClock)*4)):Number(happy);
  const bob=round(sin(t*2)*.55)-(happy?1:0);
  g.save();g.translate(seat.x,seat.y);
  oval(0,7,19,3,'#362519ae');
  // A single connected curve starts INSIDE the rump. Both layers follow
  // the same curve, with a common origin for the tail and breathing sprite.
  for(let pass=0;pass<2;pass++){
    let [x,y]=tailPoint(0,t,joy,bob);
    for(let i=1;i<=22;i++){
      let [u,v]=tailPoint(i,t,joy,bob);
      const d=pass===0?2:1;
      const color=pass===0?'#482a21':i>18?'#ffe3ae':i%6<2?'#944225':'#e59855';
      line(x-d,y-d,u-d,v-d,color,d*2+1);x=u;y=v
    }
  }
  g.drawImage(tabby,-15,-8+bob);
  if(happy){
    for(let x of [-10,-3]){
      rect(x,-1+bob,3,1,'#482a21');pt(x+1,-2+bob,'#482a21');rect(x,1+bob,2,1,'#f49677')
    }
    for(let i=0;i<3;i++){
      const f=playing?(age-i*.23)/1.22:i===0?.56:-1;
      if(f<0||f>1)continue;
      g.globalAlpha=min(1,(1-f)*3);
      g.drawImage(heart,round(-11+sin(i*4+f*3)*7),round(-15-f*21))
    }
  }else if(t%11>9){
    for(let x of [-10,-3]){rect(x,-2+bob,2,2,'#38241c');pt(x,-2+bob,'#ffcf74')}
  }
  g.restore()
}
function leafBlade(x,y,side,w,u){
  for(let i=0;i<w;i++){
    const dx=x+i*side,z=y-round(i*u)-round(1.6*sin(i/w*PI)),b=round(2*sin(PI*i/w));
    rect(dx,z,1,b+2,'#20452b');rect(dx,z,1,b,'#67a348');
    if(i<w*.65)pt(dx,z,'#93be59')
  }
}
function stem(f,t){
  const {x,y,tier,phase,mirror}=f;
  const s=species[tier-1],form=s.form,base=y+s.height;
  let head=x+round((sin(t*1.7+phase)*.75+sin(t*1.25+x*.023)*.72)*(form==='wilted'?.55:1));
  let foot=x+(form==='wilted'?7:form==='poppy'?3:0)*mirror;
  oval(foot-3,base,8,2,'#1e352a6e');oval(foot,base,4,1,'#1b382be0');
  if(form==='wilted'){
    line(foot,base,foot,y-3,'#48392a',2);line(foot,y-3,head,y-7,'#442e23',2);
    line(foot,y-4,head,y-8,'#979044');line(head,y-7,head,y-2,'#413527',2);
    line(foot,base-5,foot+4*mirror,base-7,'#58532d',2);line(foot+4*mirror,base-7,foot+6*mirror,base-3,'#777034',2);
    for(let i=0;i<3;i++)rect(foot+i*4-7,base-(i%2)*2,3,1,s.colors[2])
  }else if(form==='rose'){
    const tones=['#1a492f','#316634','#5a983c','#a6cc54'];
    line(foot,base,head,y,tones[0],2);line(foot+1,base-1,head+1,y,tones[2]);
    for(let i=0;i<3;i++){
      const dir=i===1?-mirror:mirror;
      const v=base-2-4*i;
      const size=i===2?5:7;
      for(let j=0;j<=size;j++){
        const k=round(2.1*sin(PI*j/size));
        const x=foot+dir*j,z=v-round(j*.7);
        rect(x,z-k,1,2*k+2,tones[0]);rect(x,z-k,1,2*k+1,tones[1]);
        rect(x,z-k,1,k+1,tones[2]);pt(x,z-k,tones[3])
      }
    }
  }else if(form==='hydrangea'){
    line(foot-1,base,head-1,y,'#36512a',3);
    line(foot,base,head,y,'#9db544');
    for(const d of [-1,1])leafBlade(foot,base-8,d,8,.47);
    // Broad, toothed leaves with a bright central vein.
    for(const dir of [-1,1]){
      for(let i=0;i<=10;i++){
        const a=foot+dir*i,b=base-(dir===mirror?3:1)-round(i*.58);
        const depth=round(3.3*sin(PI*i/10));
        rect(a,b-depth,1,depth*2+1,'#21492a');
        rect(a,b-depth,1,depth+1,'#59992f');
        if(depth>1)rect(a,b+1,1,depth-1,'#3d7325');
        if(i%2&&depth>0)pt(a,b-depth-1,'#84b744');
        pt(a,b,'#a4c550')
      }
    }
  }else if(form==='iris'){
    line(foot,base,head,y,'#234c40',2);line(foot+1,base-1,head+1,y,'#97b671');
    for(const dir of [-1,1]){
      const tall=dir===mirror,h=tall?14:11;
      for(let i=0;i<h;i++){
        const a=foot+dir*round(i*.54),b=base-i;
        const w=i>h-3?1:i<4?2:3;
        rect(a-1,b,w,1,'#205147');
        if(w>1)pt(a,b,'#468573');
        pt(a-1,b,'#77aa86')
      }
      const bx=foot+dir*4,by=base-(tall?13:10);
      line(foot,by+5,bx,by,'#476052',2);
      line(foot,by+4,bx,by,'#afba80');
      rect(bx-1,by-2,3,3,s.colors[1]);rect(bx,by-3,1,3,s.colors[4]);
      pt(bx-1,by-1,s.colors[6]);pt(bx,by,'#92a46f')
    }
  }else if(form==='dahlia'){
    line(foot,base,head,y,'#26452e',2);line(foot+1,base-1,head+1,y,'#719d45');
    for(const d of [-1,1]){
      const start=base-(d===mirror?1:5);
      for(let j=0;j<=8;j++){
        const a=foot+d*j,b=start-round(j*.7);
        const w=round(sin(PI*j/8)*2)+(j===3||j===6?1:0);
        rect(a,b-w,1,2*w+1,'#204832');
        rect(a,b-w,1,w+1,'#42813e');
        pt(a,b,'#8fbb53')
      }
    }
  }else if(form==='amaryllis'){
    line(foot-1,base,head-1,y,'#263e31',3);line(foot,base,head,y,'#8da074');
    for(const d of [-1,1]){
      for(let j=0;j<13;j++){
        const x=foot+d*round(j*j/20),v=base-j+(d===1?1:0);
        rect(x-1,v,3,1,'#294c3e');rect(x,v,2,1,'#537557');pt(x+d,v,'#8ea583')
      }
    }
  }else{
    line(foot,base,head,y,'#24502c',2);line(foot+1,base-1,head+1,y,'#89b854');
    leafBlade(foot,base-4,mirror,7,.5);leafBlade(foot,base-2,-mirror,8,.47);
    if(form==='lupine'||form==='picotee'){
      leafBlade(foot,base-5,-mirror,5,1.25);leafBlade(foot,base-8,mirror,5,1.4)
    }
  }
  return {x:head,y}
}
function star(x,y,r,col){
  rect(x-r,y,2*r+1,1,col);rect(x,y-r,1,2*r+1,col)
}
function radiance(f,t){
  const {tier,phase}=f,{x,y}=f.head;
  const form=species[tier-1].form;
  if(form==='hydrangea'){
    // Four tiny glints follow the bloom. Only the five pixels of each sparkle light up.
    g.save();
    for(let i=0;i<4;i++){
      const side=i%2?-1:1;
      const u=(t*(i%2?.40:.48)+phase/TAU+.34+(i%2)*.24+floor(i/2)*.5)%1;
      const pulse=sin(PI*u)**2;
      const sx=x+side*round(12.4-2*u+sin(phase+i*3+u*TAU));
      const sy=y+5-round(16*u)+(i%2);
      g.globalAlpha=.54*pulse*pulse;
      rect(sx-1,sy,3,1,'#ffbd33');
      rect(sx,sy-1,1,3,'#ffbd33');
      g.globalAlpha=.84*pulse;
      pt(sx,sy,'#ffe583')
    }
    g.restore()
  }
  if(form==='picotee'){
    g.save();
    halo(x,y,22,'#af70ff',.87+sin(t*2+phase)*.11);
    g.globalCompositeOperation='screen';
    halo(x,y,20,'#cb9dff',.64+sin(t*2+phase)*.12);
    halo(x,y,16,'#fdf5ff',.85);
    for(let i=0;i<4;i++){
      let a=i*1.63+phase,frac=(t*.47+i*.26+phase)%1;
      g.globalAlpha=sin(frac*PI)**2;
      star(x+cos(a)*14,y+sin(a)*12-5*frac,frac>.25&&frac<.75?2:1,i%2?'#ffffff':'#f3dfff')
    }
    g.restore()
  }
 }
function bloom(f,t,selected=false){
  const {x,y}=f.head,s=species[f.tier-1];
  g.save();g.translate(x,y);g.scale(f.mirror,1);
  g.drawImage(s.image,-floor(s.image.width/2),-floor(s.image.height/2));g.restore();
  if(selected){
    for(let u of [-1,1])for(let v of [-1,1]){
      line(x+u*12,y+v*12,x+u*7,y+v*12,'#fff6bb');
      line(x+u*12,y+v*12,x+u*12,y+v*7,'#fff6bb')
    }
  }
}
// Every bee is a local animation in its own blossom's reference frame.
// It never has a global target or searches for another flower.
function beePose(f,t){
  const a=f.phase*2+t*(.91+.06*(f.index%6));
  const cycle=(t/(5+f.index%4*.53)+f.phase/TAU)%1;
  const lift=min(1,max(0,min(cycle-.24,1-cycle)*5));
  const k=lift*lift*(3-2*lift);
  return {x:f.head.x+round(6.4*k*cos(a*1.9)),
          y:f.head.y-round(1+k*(4.2+2.8*sin(a*2.2))),
          landed:k===0,dir:sin(a*1.9)>0?-1:1}
}
function bee(f,t){
  if(!f.bee)return;
  const {x,y,landed,dir}=beePose(f,t);
  g.save();g.translate(x,y);g.scale(dir,1);
  oval(0,landed?2:5,3,1,'#30211864');
  rect(-3,-1,7,3,'#291e1b');rect(-2,-2,4,5,'#35291b');
  rect(-2,-1,1,3,'#efa524');rect(0,-1,2,3,'#f9be1f');pt(0,-1,'#fff2a1');
  pt(3,-1,'#f3de9f');
  if(landed){rect(-3,-2,4,1,'#bbd3cb');pt(-2,-3,'#fffde3')}
  else{
    const flap=sin(t*38+f.phase)>0?3:1;
    rect(-3,-flap-1,3,flap,'#e0f3e8');rect(1,-flap-1,2,flap,'#fffce7')
  }
  g.restore()
}
const butterflies=[
  {phase:.3,speed:1,offset:6.3,hues:['#182f40','#286398','#4ebcdf','#c5fcff']},
  {phase:4.4,speed:.82,offset:4.55,hues:['#39212b','#a44324','#f88639','#fff0bc']}
];
function flight(b,t){
  const u=(t+b.offset)*b.speed+b.phase*18;
  return {x:320+260*sin(u*.22)+29*sin(u*.97)+9*sin(u*2.18),
    y:180+125*cos(u*.38+b.phase)+22*sin(u*1.22)+6*sin(u*3.5)}
}
function butterfly(b,t){
  const {x,y}=flight(b,t),[ink,edge,color,cream]=b.hues;
  const spread=.27+.73*(.5+.5*sin(t*15.4+b.phase*6));
  oval(x-4,y+15,4,1,'#15241854');
  g.save();g.translate(round(x),round(y));
  g.rotate(round((.52*cos(t*1.28+b.phase)+.16*sin(t*3))*7)/7);
  for(let sign of [-1,1]){
    const dx=i=>sign*round(spread*i);
    for(let j=0;j<10;j++){
      const w=[6,8,8,7,6,5,4,5,5,3][j];
      line(dx(j<4?4-j:1),j-6,dx(w),j-6,ink);
      if(j!==0&&j!==9&&j!==6)line(dx(max(1,5-j)),j-6,dx(w-1),j-6,edge);
      if(j===2||j===3||j===4||j===7)line(dx(j<4?3:1),j-6,dx(w-2),j-6,color)
    }
    pt(dx(6),-5,cream);pt(dx(5),-3,cream);pt(dx(3),1,cream);
    line(0,-2,sign*2,-5,ink)
  }
  rect(0,-3,1,7,ink);rect(-1,-2,2,3,ink);
  g.restore()
}
const pollen=(()=>{const r=mulberry32(1352);return Array.from({length:58},()=>[r(),r(),r()])})();
function air(t,flowers,sun){
  g.save();g.globalAlpha=sun;g.globalCompositeOperation='screen';g.drawImage(rays,0,0);
  for(let [a,b,c] of pollen){
    const x=(a*W+sin(t*.6+b*12)*8+t*4)%W,y=H-((b*H+t*(3+c*4))%H);
    const z=.5+.5*sin(t*1.6+c*141);
    g.globalAlpha=sun*z;halo(x,y,4,'#ffe995',.32);rect(x,y,c>.8?2:1,1,'#fff1a9')
  }
  g.restore();
  for(let f of flowers)bee(f,t);
}
let playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
let time=0,previousFrame=0,loop=0,sun=.78,hover=-1,drag=null;
function render(t=time,clean=false){
  g=ctx;ctx.imageSmoothingEnabled=false;
  ctx.drawImage(back,0,0);
  cat(t);
  if(beds.length)ctx.drawImage(willow,0,0);
  const hovered=plants[hover]?.bed;
  for(const f of flowers)f.head=stem(f,t);
  for(const f of flowers)radiance(f,t);
  for(const f of flowers)bloom(f,t,!clean&&(f.index===hover||(hovered&&hovered===f.bed)));
  air(t,flowers,sun);
  ctx.drawImage(frame,0,0);
  for(let b of butterflies)butterfly(b,t);
  if(!clean&&drag?.target){
    const {x,y}=drag.target;
    g.globalAlpha=.65;oval(x,y,10,5,'#fff5c7');g.globalAlpha=1
  }
}
function tick(ms){
  if(!playing)return;
  if(!previousFrame)previousFrame=ms;
  if(ms-previousFrame>=33){
    time+=min(.1,(ms-previousFrame)*.001);petClock=time;previousFrame=ms;render()
  }
  loop=requestAnimationFrame(tick)
}
function nearest(x,y,spots,limit){
  let found=-1;
  for(const f of spots){
    const pos=f.head||f;
    const d=Math.hypot(x-pos.x,y-pos.y);
    if(d<limit){limit=d;found=f.index}
  }
  return found
}

const willow=surface(),willowCtx=willow.getContext('2d');
const ribbons=[
 ['#7f3032','#d95f50','#ffae79'],['#2a5366','#509ab1','#b4e4e2'],
 ['#674183','#a677c4','#e3bdff'],['#855021','#dda632','#fff396'],
 ['#873b5c','#da80a0','#ffc5c9'],['#246354','#51a984','#c6f8a1']
];
function bow(x,y,id){
  const [shade,mid,light]=ribbons[(id-1)%ribbons.length];
  for(const d of [-1,1]){
    line(x,y,x+3*d,y+4,shade,2);line(x,y,x+3*d,y+3,mid);
    block(x+(d<0?-5:1),y-3,5,5,shade);
    rect(x+3*d-1,y-2,3,3,mid);rect(x+3*d-1,y-2,2,1,light);
    pt(x+3*d,y,shade)
  }
  block(x-1,y-1,3,3,shade);rect(x-1,y-1,2,2,light);pt(x,y,mid)
}
function drawBed(b){
  const l=b.left-floor(b.dx/2)+1,r=b.right+floor(b.dx/2)-1;
  const base=b.y+21,ht=5;
  const shift=x=>round(3*(abs((2*x-l-r)/(r-l))**4));
  const reed=['#4b3023','#825030','#ae713a','#d19551','#efbd70'];
  const seed=mulberry32(b.id*583+base+l);
  for(let x=l;x<=r;x++){
    const edge=shift(x),back=base-ht+edge,front=base+ht-edge;
    rect(x-2,back+4,1,front-back+5,'#15261665');
    rect(x,back-3,1,front-back+9,reed[0]);
    rect(x,back-2,1,2,reed[2]);pt(x,back-2,reed[4]);
    rect(x,back,1,front-back,'#4c3526');
    for(let y=back+2;y<front;y++)pt(x,y,['#493227','#664732','#73543a','#5f402d','#865937'][floor(seed()*5)]);
    if(x-l<2||r-x<2)rect(x,back-2,1,front-back+5,reed[x===r||x===l?1:3]);
    const u=x-l,step=floor(u/5)%2;
    for(let j=0;j<2;j++){
      const y=front+j*2;
      pt(x,y,reed[step===j?4:2]);pt(x,y+1,reed[step===j?2:1])
    }
    pt(x,front+4,reed[1]);
    if(u%5===0)pt(x,front+step*2,reed[0])
  }
  for(let x=l+2;x<=r-2;x+=10){
    const y=base+ht-shift(x);
    rect(x-1,y-2,3,8,reed[0]);rect(x,y-1,2,6,reed[2]);rect(x-1,y-2,3,1,reed[4]);pt(x,y+2,reed[3])
  }
  bow(round((l+r)/2),base+ht+1,b.id)
}
function drawIcon(c,tier){
  const last=g;g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);
  const f={tier,x:16,y:34-species[tier-1].height,phase:0,mirror:1};
  f.head=stem(f,0);radiance(f,0);bloom(f,0);g=last
}
$('sun').oninput=()=>{sun=Number($('sun').value)/100;$('sunVal').textContent=$('sun').value+'%';render()};
$('pet').onclick=petCat;
$('pet').onpointerdown=e=>{if(e.button===0)petCat()};
$('pet').onpointermove=e=>{if(e.buttons&1)petCat()};
function playback(){
  const label=playing?'Pause animation':'Play animation';
  $('animate').title=label;$('animate').setAttribute('aria-label',label);
  $('animate').firstChild.innerHTML=playing?'<path stroke-width="3.5" d="M8 5v14m8-14v14"/>':'<path d="M6 4v16l14-8z" fill="currentColor"/>';
  cancelAnimationFrame(loop);previousFrame=0;
  if(playing)loop=requestAnimationFrame(tick)
}
$('animate').onclick=()=>{playing=!playing;playback()};
function expand(on){
  document.body.classList.toggle('immersive',on);$('leave').hidden=!on;
  if(on)canvas.focus();else $('expand').focus()
}
$('expand').onclick=()=>expand(true);$('leave').onclick=()=>expand(false);
$('export').onclick=()=>{
  render(time,true);
  const c=surface(W*3,H*3),p=c.getContext('2d');p.imageSmoothingEnabled=false;p.drawImage(canvas,0,0,c.width,c.height);
  render();
  c.toBlob(blob=>{
    if(!blob)return;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='Rating-Garden-Beds-'+(page+1)+'.png';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  })
};

const tip = $('tooltip'), dialog = $('picker');
let plants = [], plots = [], beds = [], flowers = [], page = 0, inspected = 0;
const past = [], future = [];
const scoreText = p => (Number.isInteger(p.official) ? p.official.toFixed(1) : String(p.official)) + (p.bee ? '*' : '');
const flowerName = p => p.tier + ' · ' + species[p.tier - 1].name;

function stats(groups) {
  const total = plants.length, counts = Array(10).fill(0);
  let sum = 0;
  for (const p of plants) { counts[p.tier - 1]++; sum += p.official; }
  $('showCount').textContent = groups.length + (groups.length === 1 ? ' show' : ' shows');
  $('beeVal').textContent = plants.filter(p => p.bee).length;
  $('total').textContent = total + (total === 1 ? ' flower' : ' flowers');
  $('average').textContent = 'Average ' + (total ? (sum / total).toFixed(2) : '—') + ' / 10';
  const n = groups.filter(group => group.length > 1).length;
  $('bedCount').textContent = '· ' + n + (n === 1 ? ' bed' : ' beds');
  $('legend').replaceChildren(...counts.map((count, i) => {
    const s = species[i], percent = total ? count * 100 / total : 0;
    const icon = h('canvas', { width: 32, height: 40 });
    drawIcon(icon, i + 1);
    const card = h('div', { class: 'card', title: s.name },
      h('div', { class: 'tag' }, h('b', {}, i + 1), s.short),
      h('div', { class: 'data' }, icon, h('div', { class: 'percent' }, h('strong', {}, count), round(percent) + '%')),
      h('div', { class: 'track' }, h('div', { class: 'bar', style: { width: percent + '%' } })));
    card.style.setProperty('--flower', s.colors[s.form === 'lupine' ? 3 : 4]);
    return card;
  }));
}

function showRatings(groups) {
  $('ratings').replaceChildren(...groups.map(group => h('section', {},
    h('h3', {}, group[0].show),
    group.map(p => h('button', {
      id: 'rating-' + p.index, title: flowerName(p),
      'aria-label': [p.show, p.installment, scoreText(p), p.bee ? 'Bee' : ''].join(' '),
      onClick: () => inspect(p.index),
      onPointerenter: () => highlight(p.index), onPointerleave: () => highlight(-1),
      onFocus: () => highlight(p.index), onBlur: () => highlight(-1)
    }, p.installment, h('strong', { class: p.bee ? 'starred' : '' }, scoreText(p))))
  )));
  $('search').value = '';
  $('noResults').hidden = true;
}
$('search').oninput = () => {
  const query = $('search').value.trim().toLowerCase();
  for (const section of $('ratings').children) {
    const show = section.firstChild.textContent;
    for (const b of section.querySelectorAll('button')) {
      b.hidden = !(show + ' ' + b.textContent).toLowerCase().includes(query);
    }
    section.hidden = !section.querySelector('button:not([hidden])');
  }
  $('noResults').hidden = !!$('ratings').querySelector('section:not([hidden])');
};

function highlight(index) {
  $('rating-' + hover)?.classList.remove('active');
  hover = index;
  $('rating-' + hover)?.classList.add('active');
  if (!playing) render();
}
function hideTip() {
  tip.hidden = true;
  canvas.style.cursor = 'default';
  highlight(-1);
}
function showPlot(n) {
  page = plots.length ? (n + plots.length) % plots.length : 0;
  drag = null;
  flowers = plots[page]?.flowers || [];
  beds = plots[page]?.beds || [];
  $('navigation').hidden = plots.length < 2;
  $('plot').textContent = 'Plot ' + (page + 1) + ' of ' + plots.length;
  flowers.sort((a, b) => a.y - b.y);
  const previous = g;
  g = willowCtx;
  g.clearRect(0, 0, W, H);
  for (const bed of beds) drawBed(bed);
  g = previous;
  $('undo').disabled = !past.length;
  $('redo').disabled = !future.length;
  hideTip();
  if (playing) render();
}
$('back').onclick = () => showPlot(page - 1);
$('forward').onclick = () => showPlot(page + 1);

function inspect(index) {
  if (!plants.length) return;
  inspected = (index + plants.length) % plants.length;
  const p = plants[inspected];
  if (p.page !== page) showPlot(p.page);
  hideTip();
  $('index').value = inspected + 1;
  $('index').max = plants.length;
  $('of').textContent = 'of ' + plants.length;
  $('show').textContent = p.show;
  $('installment').textContent = p.installment + ' · ' + scoreText(p) + ' / 10';
  $('kind').textContent = flowerName(p);
  $('description').textContent = species[p.tier - 1].note;
  $('details').textContent = [p.bed ? 'Bed ' + p.bed : 'Single flower', p.bee ? 'Bee from an S-grade favourite scene' : ''].filter(Boolean).join(' · ');
  drawIcon($('portrait'), p.tier);
  if (!dialog.open) dialog.showModal();
  highlight(inspected);
}
$('index').onchange = () => inspect(min(plants.length, max(1, round(Number($('index').value)))) - 1);
$('nextFlower').onclick = () => inspect(inspected + 1);
$('prevFlower').onclick = () => inspect(inspected - 1);
$('close').onclick = () => dialog.close();
dialog.onclose = hideTip;

function translate(move, direction) {
  const { row, dx, dy, indices, plot } = move;
  if (row) {
    row.x += dx * direction;
    row.left += dx * direction;
    row.right += dx * direction;
    row.y += dy * direction;
  }
  for (const f of plots[plot].flowers) {
    if (indices.includes(f.index)) { f.x += dx * direction; f.y += dy * direction; }
  }
  showPlot(plot);
}
$('undo').onclick = () => {
  const move = past.pop();
  future.push(move);
  translate(move, -1);
};
$('redo').onclick = () => {
  const move = future.pop();
  past.push(move);
  translate(move, 1);
};

function coords(e) {
  const b = canvas.getBoundingClientRect();
  return [(e.clientX - b.left) / b.width * W, (e.clientY - b.top) / b.height * H];
}
canvas.onpointermove = e => {
  const [x, y] = coords(e);
  if (drag) {
    if (Math.hypot(x - drag.x, y - drag.y) > 5) drag.moved = true;
    if (drag.moved) {
      drag.target = moveTarget(plots[page], drag.flower, x, y);
      canvas.style.cursor = drag.target ? 'grabbing' : 'not-allowed';
      if (!playing) render();
    }
    return;
  }
  if (e.pointerType === 'touch') return;
  const found = nearest(x, y, flowers, 12);
  if (found < 0) { if (hover !== -1) hideTip(); return; }
  if (hover !== found) highlight(found);
  canvas.style.cursor = 'pointer';
  const p = plants[found];
  $('tipTitle').textContent = p.show + ' · ' + p.installment;
  $('tipText').textContent = scoreText(p) + ' / 10 · ' + flowerName(p) + (p.bee ? ' · Bee' : '');
  tip.hidden = false;
  tip.style.left = max(5, min(e.clientX + 15, innerWidth - tip.offsetWidth - 8)) + 'px';
  tip.style.top = max(5, e.clientY - tip.offsetHeight - 10) + 'px';
};
canvas.onpointerdown = e => {
  if (!e.isPrimary || e.button !== 0) return;
  const [x, y] = coords(e);
  const index = nearest(x, y, flowers, e.pointerType === 'touch' ? 16 : 12);
  if (index < 0) return;
  canvas.setPointerCapture(e.pointerId);
  tip.hidden = true;
  highlight(index);
  drag = { flower: flowers.find(f => f.index === index), x, y };
};
canvas.onpointerup = e => {
  if (!drag || !e.isPrimary) return;
  const { moved, target, flower } = drag;
  drag = null;
  hideTip();
  if (!moved) { inspect(flower.index); return; }
  if (!target || (!target.dx && !target.dy)) return;
  const move = { ...target, plot: page };
  past.push(move);
  if (past.length > 50) past.shift();
  future.length = 0;
  translate(move, 1);
};
canvas.onpointercancel = () => { drag = null; hideTip(); };
canvas.onpointerleave = () => { if (!drag) hideTip(); };
window.addEventListener('scroll', hideTip, { passive: true });
canvas.onkeydown = e => {
  if (e.key === 'Enter' && flowers.length) inspect(hover >= 0 ? hover : flowers[0].index);
  if (e.key === 'ArrowRight') showPlot(page + 1);
  if (e.key === 'ArrowLeft') showPlot(page - 1);
};
document.addEventListener('keydown', e => {
  if (!dialog.open && e.key === 'Escape' && document.body.classList.contains('immersive')) expand(false);
});

async function refresh() {
  $('refresh').disabled = true;
  $('message').classList.remove('error');
  $('refresh').setAttribute('aria-busy', 'true');
  try {
    const groups = gardenGroups(await get('rating-garden'));
    if (!groups.length) throw Error('No official installment ratings found. Check the database in Settings.');
    const next = planGarden(groups, species);
    plants = groups.flat();
    plots = next;
    plots.forEach((plot, i) => plot.flowers.forEach(f => { plants[f.index].page = i; }));
    past.length = future.length = 0;
    showRatings(groups);
    stats(groups);
    showPlot(0);
    $('message').textContent = '';
  } catch (error) {
    $('message').classList.add('error');
    $('message').textContent = error.message;
  } finally {
    $('refresh').disabled = false;
    $('refresh').removeAttribute('aria-busy');
  }
}
if (window.frameElement) {
  $('refresh').onclick = refresh;
  landscape();
  drawIcon($('logo'), 11);
  showPlot(0);
  playback();
  refresh();
} else {
  location.replace('/');
}
