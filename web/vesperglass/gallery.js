import { get } from '../js/api.js';
import { sealPaths } from './seals.js';

// Each glass has its own shadow, base, body, facet, rim and glint.
// The number after the name is the petal or ray count, zero for freeform designs.
const glass = [
  ['Crimson',0,'#29061a','#57091e','#930c25','#b81432','#e83749','#ff6972'],
  ['Ember',4,'#581320','#932513','#cf3814','#e75016','#ff7828','#ffae4b'],
  ['Mist',8,'#1c304b','#385675','#557fa3','#739cbf','#9fc6e2','#bee2f6'],
  ['Violet',0,'#281046','#491087','#7722c5','#a046df','#c681fc','#e5b5ff'],
  ['Gold',10,'#793010','#bb6006','#ed9a03','#ffbe0a','#ffdc3c','#ffed84'],
  ['Pearl',4,'#645982','#9b92b7','#c0bddb','#deddf1','#f3f3ff','#fffef6'],
  ['Arrow',0,'#49111f','#982020','#d53326','#eb503c','#ff8661','#ffceb0'],
  ['Copper',0,'#391a1b','#743321','#a85b39','#c47548','#e59d66','#ffc28d'],
  ['Ash',8,'#252525','#454545','#686868','#808080','#a3a3a3','#bebebe'],
  ['Birch',0,'#173317','#385e1d','#5fa427','#89ca37','#badf54','#ebf9ac']
];
// Pane ratings select glass styles independently of the overall glow.
const paneCodes=[1,2,3,4,5,6,7,8,9,10];
const styles={1:1,2:7,3:2,4:8,5:9,6:3,7:10,8:4,9:5,10:6};
const TAU=Math.PI*2, {sin,cos,PI}=Math;
function rng(seed) {
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}
function surface(w,h=w){
  let c=document.createElement('canvas'); c.width=w;c.height=h;return c;
}
function glow(g,x,y,r,color,alpha=1) {
  const grad=g.createRadialGradient(x,y,0,x,y,r);
  grad.addColorStop(0,color);grad.addColorStop(1,color+'00');
  g.save();g.globalAlpha*=alpha;g.fillStyle=grad;g.fillRect(x-r,y-r,r*2,r*2);g.restore();
}
// Main only colors the crown. The separate overall rating lights the frame.
const crownColors=[null,'#0b0913','#ff402a',null,null,'#ffce39','#ffffed',
  '#d53326','#a85b39',null,'#5fa427'];
const glowColors={1:'#000000',2:'#ff402a',8:'#ffce39',9:'#ffce39',10:'#ffffff'};
const glowNames={1:'Black',2:'Red',8:'Gold',9:'Gold',10:'White'};
function overallLabel(score){
  return score+'/10 · '+(glowNames[score]?glowNames[score]+' glow':'No glow')
}
const blank=()=>[...Array(11).fill(6),3];
// Each pair occupies one row, starting on the left. Main is the crown.
const sealOrder = [
  'storyplot', 'nonplot', 'dialogue', 'worldbuilding', 'characters', 'humor',
  'fanservice', 'visuals', 'music', 'enjoyment', 'main'
];
const paneNames = [
  'Story / Plot', 'Non-plot', 'Dialogue', 'World-building', 'Characters', 'Humor',
  'Fan-service Toleration', 'Visuals', 'Sound', 'Enjoyment', 'Main'
];
const paneName = i => paneNames[i];
const impressions = new Map(), outlines = new Map();
// Original SVG tone bands become a relief in the color of the surrounding glass.
const relief = [
  ['#190516','#48061b','#770b20','#a50c25','#eb3541','#ff5a5d','#ff7d79','#ff9c94','#ffc1ae'],
  ['#260c17','#641620','#8b210e','#ba3314','#ef6416','#ff8f2d','#ff9e3b','#ffbf70','#ffe69d'],
  ['#101b35','#203957','#355377','#527698','#7fa6c9','#a5cee9','#c3e2f5','#daf1fd','#ebfbff'],
  ['#1b0935','#38105e','#571792','#7324b9','#a149e9','#bf77ff','#da9eff','#eccaff','#fae6ff'],
  ['#301620','#693214','#985013','#bd7610','#da9422','#ffc343','#ffe277','#fff0a4','#fffad0'],
  ['#292540','#4b4266','#76678c','#9286ae','#aba3cb','#ceccec','#e4e5ff','#f2f7ff','#ffffff'],
  ['#310f13','#66151a','#8a1b1d','#b3281d','#ed4b2b','#f77b51','#ffa579','#ffc39e','#ffe0be'],
  ['#2d1211','#492114','#6b291b','#8a432a','#be6942','#dc9366','#efa87c','#ffcb94','#ffe2bf'],
  ['#161616','#303030','#494949','#606060','#858585','#9e9e9e','#bdbdbd','#cfcfcf','#dedede'],
  ['#102411','#253f18','#416c25','#568426','#85bd34','#a8dc4c','#c6ec6b','#e1f998','#f2ffd5']
];
function impression(name,type){
  const key=name+type;
  if(impressions.has(key))return impressions.get(key);
  const [vw,vh,layers]=sealPaths[name],tones=relief[type-1];
  if(!outlines.has(name)){
    outlines.set(name,layers.map(([t,d])=>[
      t<39?0:t<74?1:t<102?2:t<130?3:t<162?4:t<188?5:t<212?6:t<235?7:8,
      new Path2D(d)
    ]))
  }
  const c=surface(256),ctx=c.getContext('2d'),shapes=outlines.get(name);
  const ratio=248/Math.max(vw,vh);
  ctx.translate((256-vw*ratio)/2,(256-vh*ratio)/2);
  ctx.scale(ratio,ratio);
  ctx.save();ctx.translate(0,4/ratio);ctx.lineJoin='round';
  ctx.lineWidth=6/ratio;ctx.strokeStyle=ctx.fillStyle=tones[0];
  for(const [,path] of shapes){ctx.fill(path);ctx.stroke(path)}
  ctx.restore();
  for(const [band,path] of shapes){ctx.fillStyle=tones[band];ctx.fill(path)}
  impressions.set(key,c);return c
}

const artwork=new Map();
function artFor(ratings,res=1){
  const key=res+'-'+ratings.slice(0,11).join(',');
  if(artwork.has(key))return artwork.get(key);
  const c=surface(200*res,520*res),p=c.getContext('2d');
  p.scale(res,res);
  const lead='#201c2b';
  function path(coords,fill,stroke=lead,w=3){
    p.beginPath();p.moveTo(coords[0],coords[1]);
    for(let i=2;i<coords.length;i+=2)p.lineTo(coords[i],coords[i+1]);
    p.closePath();paint(fill,stroke,w)
  }
  function paint(fill,stroke,w){
    if(fill){p.fillStyle=fill;p.fill()}
    if(stroke){p.strokeStyle=stroke;p.lineWidth=w;p.stroke()}
  }
  function circ(x,y,r,fill,stroke=lead,w=3){
    p.beginPath();p.arc(x,y,r,0,TAU);paint(fill,stroke,w)
  }
  function rays(n,fn){
    p.save();for(let i=0;i<n;i++){fn(i);p.rotate(TAU/n)}p.restore()
  }
  const ink=type=>type>=7?['#410f17','#321914','#1c1c1c','#163219'][type-7]:type===6?'#514560':type===1?'#260916':lead;
  p.lineJoin='round';p.lineCap='round';
  function linework(coords,color,width){
    p.beginPath();p.moveTo(coords[0],coords[1]);
    for(let i=2;i<coords.length;i+=2)p.lineTo(coords[i],coords[i+1]);
    paint(null,color,width)
  }
  function glint(x,y,r,col){
    p.save();p.translate(x,y);
    path([0,-r,r*.2,-r*.2,r*.78,0,r*.2,r*.2,0,r,-r*.2,r*.2,-r*.78,0,-r*.2,-r*.2],col,null);
    p.restore()
  }
  // The petals are wider than the seal so that the flower still reads behind it.
  function flower(type,rx,ry,small=false){
    const b=glass[type-1].slice(2),n=glass[type-1][1],e=ink(type);
    p.save();p.scale(rx/40,ry/40);
    rays(n,i=>{
      if(n===4){
        path([0,-40,15,-25,0,-3,-15,-25],b[4],e,small?4:2.6);
        path([0,-37,0,-9,-11,-25],b[5],null);
        path([0,-34,6,-25,0,-16],b[2],null)
      }else{
        p.beginPath();p.moveTo(0,-7);
        p.bezierCurveTo(-14,-20,-14,-36,0,-40);
        p.bezierCurveTo(14,-36,14,-20,0,-7);
        paint(b[i%2?3:4],e,small?3.6:2.5);
        path([0,-36,-5,-28,0,-15,5,-28],b[i%2?5:2],null)
      }
    });
    if(small)circ(0,0,9,b[5],e,3);
    p.restore()
  }
  function fracture(points,w=2){
    p.save();p.translate(.7,1);linework(points,'#f14c53',w+.55);p.restore();
    linework(points,'#230518',w)
  }
  // Curved, unequal arcs give the crescent a slender tilted pair of horns.
  function moon(x,y,rx,ry,angle,type){
    const b=glass[type-1].slice(2);
    p.save();p.translate(x,y);p.rotate(angle);
    p.beginPath();p.moveTo(-rx,0);
    p.bezierCurveTo(-rx*.55,-ry*1.32,rx*.55,-ry*1.32,rx,0);
    p.bezierCurveTo(rx*.41,-ry*.84,-rx*.41,-ry*.84,-rx,0);
    paint(b[5],ink(type),type===6?1.65:1.9);
    p.beginPath();p.moveTo(-rx*.69,-ry*.56);
    p.quadraticCurveTo(-rx*.1,-ry*1.2,rx*.52,-ry*.76);
    paint(null,type===6?'#ffffff':'#f5d2ff',1.5);p.restore()
  }
  function socket(i,type){
    const crown=i===10,b=glass[type-1].slice(2),e=ink(type);
    const tight=type===2||type===3||type>=7;
    const inset=type===9||type===10;
    const rx=inset?(crown?26:21):crown?31:(tight?25:28);
    const ry=inset?rx:crown?31:(tight?25:29);
    if(crown&&type===9)p.translate(0,-4);
    const enamel=p.createRadialGradient(-3,-4,1,0,0,ry+1);
    enamel.addColorStop(0,b[type===6?5:type===4?4:2]);
    enamel.addColorStop(.66,b[type===6?4:type===4?3:1]);
    enamel.addColorStop(1,b[type===6?2:0]);
    p.beginPath();p.ellipse(0,0,rx,ry,0,0,TAU);paint(enamel,e,3);
    p.beginPath();p.ellipse(0,0,rx-1.8,ry-1.8,0,0,TAU);paint(null,b[4],1.35);
    if(type===4)moon(crown?1:-1,1,crown?44:38,crown?35:30,-1.02,type);
    if(type===6){
      if(crown){
        for(const s of [-1,1]){
          path([s*29,-7,s*43,0,s*29,7],b[5],e,1.9);
          moon(0,s*3,35,34,s<0?-.36:PI-.36,6)
        }
      }else{
        moon(0,-5,37,28,0,6);moon(0,5,37,28,PI,6)
      }
      glow(p,0,0,ry+4,'#fffffe',.52);
      for(const s of [-1,1]){
        const x=s*(crown?22:25),y=s*(crown?-27:22);
        glow(p,x,y,8,'#ffffff',.9);glint(x,y,4.6,'#ffffff')
      }
    }
    if(type===1){
      fracture([-34,-22,-23,-16,-25,-10,-14,-6,-16,-1],1.7);
      fracture([-23,-16,-18,-21,-11,-21],1);
      fracture([34,17,22,13,20,7,12,10,8,6],1.8);
      fracture([22,13,19,20,14,22],1);
      if(crown)fracture([-33,0,-16,7,-5,-2,11,2,28,-11,35,-9],2.1)
    }
    const size=inset?(crown?50:40):crown?58:(tight?48:53);
    p.imageSmoothingEnabled=true;p.imageSmoothingQuality='high';
    p.drawImage(impression(sealOrder[i],type),-size/2,-size/2,size,size)
  }
  function shards(b){
    const pieces=[
      [-46,-37,-18,-37,-23,-16,-46,-9],[-17,-37,9,-37,-3,-4,-23,-16],
      [10,-37,46,-37,23,-10,1,-8],[46,-37,46,3,23,-10],[46,3,46,37,22,13,23,-10],
      [45,37,11,37,22,13],[11,37,-21,37,-7,9,22,13],
      [-21,37,-46,37,-31,9,-7,9],[-46,37,-46,-9,-31,9],[-46,-9,-23,-16,-7,9,-31,9]
    ];
    pieces.forEach((points,j)=>path(points,b[[2,3,1,3,2,3,1,2,3,1][j]],ink(1),2.5));
    fracture([-46,19,-38,8,-40,3,-28,-1],1.5);
    fracture([18,-7,32,-13,31,-20,43,-21],1.6);
    fracture([19,23,35,25,39,35],1.1)
  }
  // A shared drawing for the rectangular panes and the wider crown.
  // The seal is painted last, over the shaft, branches, and glass ribs.
  function ornament(t,crown){
    const b=glass[t-1].slice(2),e=ink(t),w=crown?100:46,h=crown?43:37;
    function both(draw){
      for(const s of [-1,1]){p.save();p.scale(s,1);draw();p.restore()}
    }
    function bloom(x,y,r,theta){
      p.save();p.translate(x,y);p.rotate(theta);
      rays(4,()=>{
        p.beginPath();p.moveTo(0,0);
        p.bezierCurveTo(-r*.92,-r*.68,-r*.19,-r*1.18,0,-r*.94);
        p.bezierCurveTo(r*.19,-r*1.18,r*.92,-r*.68,0,0);
        paint(b[4],e,Math.max(1,r*.16));
        linework([0,-r*.36,0,-r*.72],b[5],r*.16)
      });
      circ(0,0,r*.25,b[5],e,Math.max(1,r*.14));p.restore()
    }
    function birch(){
      // Coordinates are relative to the seal. Its center is drawn last.
      const g=p, main=crown, TAU=2*Math.PI;
      const w=main?100:46, floorY=main?37:34;
      const bark='#fffde6', ink='#192e20', silver='#c5d9b7';
      let seed=main?9183:241;
      function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
      function stroke(points,color,width){
        g.beginPath();g.moveTo(points[0],points[1]);
        for(let j=2;j<points.length;j+=2)g.lineTo(points[j],points[j+1]);
        g.strokeStyle=color;g.lineWidth=width;g.stroke()
      }
      function finish(fill,outline,width){
        g.closePath();g.fillStyle=fill;g.fill();
        if(outline){g.strokeStyle=outline;g.lineWidth=width;g.stroke()}
      }
      function polygon(points,fill,edge,width){
        g.beginPath();g.moveTo(points[0],points[1]);
        for(let j=2;j<points.length;j+=2)g.lineTo(points[j],points[j+1]);
        finish(fill,edge,width)
      }
      function oval(x,y,rx,ry,fill,edge,width){
        g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);finish(fill,edge,width)
      }
      function leaf(x,y,angle,len,color,edge){
        g.save();g.translate(x,y);g.rotate(angle);
        g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(len*.3,-len*.5,len,0);
        g.quadraticCurveTo(len*.4,len*.46,0,0);finish(color,edge,.5);
        g.restore()
      }
      g.save();g.lineCap='round';g.lineJoin='round';
      const sky=g.createLinearGradient(0,main?-70:-37,0,floorY);
      sky.addColorStop(0,'#284f21');sky.addColorStop(.42,'#5fa427');
      sky.addColorStop(.83,'#86b943');sky.addColorStop(1,'#538831');
      g.fillStyle=sky;g.fillRect(-w,-77,w*2,122);
      if(main){
        // A low-contrast green sun in the left opening.
        g.save();g.translate(-58,0);
        const haze=g.createRadialGradient(0,0,3,0,0,20);
        haze.addColorStop(0,'#c6ee786f');haze.addColorStop(1,'#b5dc5e00');
        g.fillStyle=haze;g.fillRect(-20,-20,40,40);
        for(let n=0;n<12;n++){
          stroke([9,0,n%2?11:12.5,0],'#b2d765',1.1);g.rotate(TAU/12)
        }
        oval(0,0,6.7,6.7,'#a9d356','#87b644',1);g.restore();
        // The moon and sun share a horizon and a muted green palette.
        g.save();g.translate(58,0);
        const gleam=g.createRadialGradient(0,0,1,0,0,18);
        gleam.addColorStop(0,'#c6ee784d');gleam.addColorStop(1,'#b5dc5e00');
        g.fillStyle=gleam;g.fillRect(-18,-18,36,36);
        g.beginPath();g.moveTo(2.8,-8);
        g.bezierCurveTo(-10.1,-6.9,-9.5,9.8,3.8,7.6);
        g.bezierCurveTo(-3.4,5.4,-3.8,-4.3,2.8,-8);
        finish('#b3da69','#84b344',.82);g.restore()
      }
      // Low turf and dark foot of the trunk.
      oval(0,floorY+3,w+1,6,'#375e22');
      oval(0,floorY,w*.9,2.8,'#94bd43');
      {
        const canopySeed=seed;
        const span=main?88:44;
        for(let x=-span;x<=span;x+=2.3+rand()*1.2){
          const y=floorY-1+rand()*1.4,ht=2.2+rand()*4;
          polygon([x-1.6,y,x-3,y-ht*.7,x-.6,y-1.9,x+.3,y-ht,x+1,y-1.8,x+3.5,y-ht*.77,x+1.6,y],
            ['#305922','#477825','#649831'][Math.floor(rand()*3)])
        }
        if(!main)seed=canopySeed
      }
      // A triangular spray of light leaves, with lower limbs that arch down.
      const sx=main?1.14:1,sy=main?1.72:1;
      const at=(x,y)=>[x*sx,y*sy];
      const shades=['#214f25','#347325','#4c8c22','#69a52a','#8cc22e','#b0d440','#cee663'];
      const zones=[[0,-28,9,6],[-9,-23,9,8],[10,-23,9,7],[-17,-17,10,8],[17,-17,9,9],[-24,-10,10,8],[24,-10,11,8],[-29,-2,9,8],[29,-2,9,8],[-25,4,7,5],[24,4,7,5],[0,-12,20,14]];
      for(const [x,y,rx,ry] of zones){
        const coords=[];
        for(let j=0;j<14;j++){
          const a=TAU*j/14,r=.84+.22*rand();
          coords.push(...at(x+Math.cos(a)*rx*r,y+Math.sin(a)*ry*r))
        }
        polygon(coords,shades[y<-20?3:1]);
      }
      for(const [x,y,rx,ry] of zones){
        for(let n=0;n<25;n++){
          const a=TAU*rand(),r=Math.sqrt(rand()),xx=x+Math.cos(a)*rx*r,yy=y+Math.sin(a)*ry*r;
          const shade=Math.min(6,Math.floor(1+rand()*3+(yy<y?1:0)+(yy<-22?1:0)));
          leaf(...at(xx,yy),-1.57+(xx>0?1:-1)*rand()*1.6,(3.2+rand()*4.3)*sx,shades[shade])
        }
      }
      // Fine black twigs and paired pointed leaves.
      function sprig(ax,ay,bx,by,light){
        const [x,y]=at(ax,ay),[X,Y]=at(bx,by),a=Math.atan2(Y-y,X-x);
        stroke([x,y,X,Y],'#254525',.62);
        for(let i=0;i<5;i++){
          const u=.13+.17*i;
          leaf(x+(X-x)*u,y+(Y-y)*u,a+(i%2?-.85:.85),sx*(3.7+rand()*1.6),
            shades[(light?3:1)+Math.floor(rand()*3)],'#355c25')
        }
        leaf(X,Y,a,sx*3.7,shades[light?5:3],'#375b26')
      }
      function limb(coords,width){
        const xy=[];for(let i=0;i<coords.length;i+=2)xy.push(...at(coords[i],coords[i+1]));
        stroke(xy,ink,width+.8);stroke(xy,bark,width)
      }
      // The bark continues behind the unmodified seal.
      const base=floorY-1,top=main?-50:-29;
      polygon([-6.2,base,-4.6,base-6,-3.2,-1,-1.4,top,1,top,2.5,-12,3.7,13,4.2,base-5,6,base],
        bark,ink,1.1);
      polygon([1,top,2.5,-12,3.7,13,4.2,base-5,5.4,base,2,base],silver);
      for(const s of [-1,1]){
        g.save();g.scale(s,1);
        limb([0,-8,8,-15,15,-23,17,-26],1.35);
        limb([1,-3,11,-10,23,-13,31,-11],1.7);
        limb([9,-10,18,-17,27,-19],.94);
        limb([1,5,12,-3,23,-5,31,0],1.9);
        limb([18,-5,26,-2,29,5],1);
        limb([0,-16,5,-22,7,-29],.95);
        for(const [x,y] of [[7,-14],[11,-9],[18,-12],[22,-5],[28,-12],[16,-4],[3,-20]]){
          stroke([...at(x,y),...at(x+1,y+1.2)],ink,1.28)
        }
        sprig(7,-24,10,-30,true);
        sprig(16,-19,21,-24,true);
        sprig(12,-20,15,-26,true);
        sprig(24,-12,32,-19,true);
        sprig(29,-9,38,-12,true);
        sprig(30,-4,39,-2,false);
        sprig(29,-2,33,7,false);
        sprig(25,1,26,8,false);
        g.restore()
      }
      sprig(0,-26,.8,-33,true);
      for(const [x,y,d] of [[-3,1,3.4],[3,6,-2.7],[-3,13,2.1],[3,18,-3.5],[-4,base-8,3.6],[4,base-11,-3],[-3.7,base-14,2],[3,base-17,-3.4],[-2,-24,1.9],[2,-29,-2]]){
        polygon([x,y,x+d,y-.45,x+d*.6,y+1.4,x,y+1.7],ink)
      }
      polygon([-6,base,-4.5,base-4,-2.8,base-5,-1.3,base-2,.7,base-3,2.7,base-1.7,4.6,base-5,6,base],ink);
      g.restore()
    }
    function rib(vertices,width){
      linework(vertices,e,width+3.2);
      linework(vertices,b[3],width);
      p.save();p.translate(-1,-1.2);
      linework(vertices,b[4],1.1);p.restore()
    }
    if(!crown){p.beginPath();p.rect(-w,-h,w*2,2*h);p.clip()}
    const baseShade=p.createLinearGradient(0,crown?-68:-h,0,h);
    baseShade.addColorStop(0,b[1]);baseShade.addColorStop(.64,b[2]);
    baseShade.addColorStop(1,b[1]);p.fillStyle=baseShade;p.fillRect(-w,-77,w*2,122);
    if(t===3){
      // Mirror only the flower stems. The wind crosses the arch from the left.
      both(()=>{
        const branch=crown?[21,39,48,25,67,7,46,-10]:[14,37,30,19,35,0,30,-19];
        linework(branch,e,crown?2.8:4);linework(branch,b[4],crown?1.1:1.5);
        path(crown?[0,-65,20,-32,0,0]:[0,-36,16,-25,0,0],b[3],e,1.6);
        if(!crown)path([44,-36,18,-36,45,-9],b[3],e,1.8)
      });
      if(crown){
        // Offset streamlines with long trailing ends and a curl downwind.
        function gust(d,weight,alpha){
          const curve=new Path2D(d);
          p.save();p.globalAlpha=alpha;
          p.strokeStyle=b[0];p.lineWidth=weight+1.35;p.stroke(curve);
          p.strokeStyle=b[5];p.lineWidth=weight;p.stroke(curve);p.restore()
        }
        gust('M-78 9 C-59 11 -51 -1 -28 1 S12 14 36 8 C44 6 57 2 55 -6 C54 -12 47 -10 49 -6',1.7,.94);
        gust('M-65 -1 C-47 -11 -23 -3 -5 -2 S23 2 36 -5',1.05,.79);
        gust('M-89 25 C-70 25 -68 11 -44 13 S1 25 34 17 C49 13 57 14 67 18 S84 21 85 16 Q86 11 81 12',1.6,.93);
        gust('M-40 18 C-10 27 13 27 38 21',1,.68);
        gust('M56 21 C70 22 72 30 87 27',1.08,.8)
      }
      both(()=>{
        const blossoms=crown?[[44,-14,8],[67,6,8.8],[46,26,8.4]]:
          [[30,-19,10],[35,0,10],[30,19,10]];
        blossoms.forEach(([x,y,r],k)=>bloom(x,y,r,k%2?.14:.62))
      })
    }else if(t===7){
      // Fine fractures in the red glass. Their narrow lit edge follows each break.
      function hairline(points,width=1.15){
        p.save();p.translate(.65,.6);linework(points,'#fa7860',width+.18);
        p.restore();linework(points,'#641720',width)
      }
      if(crown){
        hairline([-98,33,-80,20,-72,23,-61,11,-48,13,-39,8,-26,12],1.5);
        hairline([-80,20,-81,14,-72,7],.84);
        hairline([-61,11,-64,5,-56,-6],.9);
        hairline([10,-61,5,-53,13,-44,8,-40,13,-29],1.18);
        hairline([13,-44,22,-42,24,-36],.8);
        hairline([74,1,65,8,70,14,60,23,63,31,54,44],1.38);
        hairline([70,14,79,18,82,25],.9);
        hairline([-35,43,-38,34,-31,29,-35,22,-25,18],1.05);
        // Miniature fletched arrows in mirrored, unevenly spaced groups.
        function dart(x,y,len,tilt){
          p.save();p.translate(x,y);p.rotate(tilt);p.scale(len/20,len/20);
          p.globalAlpha=.82;
          linework([-9,0,7,0],b[0],2.65);linework([-9,0,6,0],b[4],1.1);
          path([10,0,4,-3.6,5.2,0,4,3.6],b[4],b[0],1.1);
          path([-10,-3,-6,-3,-3,0,-6,3,-10,3,-7.7,0],b[4],b[0],1.1);
          p.restore()
        }
        both(()=>{
          dart(31,-27,13,.64);dart(47,-12,18,-.23);
          dart(38,17,12,.7);dart(73,31,17,-.56)
        })
      }else{
        hairline([-46,-10,-38,-13,-30,-9,-29,-14,-21,-13,-17,-18],1.25);
        hairline([-30,-9,-26,-4,-19,-5],.7);
        hairline([18,-37,13,-31,17,-26,10,-22],1);
        hairline([46,12,38,9,31,15,27,12,19,17],1.1);
        hairline([31,15,31,20,25,24],.76);
        hairline([-18,37,-14,31,-18,27,-12,20],1.15)
      }
      // Horizontal flight line and recessed arrowhead-shaped notches.
      both(()=>{
        if(crown){
          p.save();p.translate(52,23);
          path([-6,-5,5,0,-6,6,-4,0],b[0],e,1.4);
          linework([-6,7,6,1],b[4],1.1);p.restore()
        }else{
          // Each point lies on a ray from the center through its corner notch.
          for(const dy of [-21,21]){
            p.save();p.translate(35,dy);p.rotate(Math.atan2(dy,35));
            path([-5.5,-5.5,6,0,-5.5,5.5,-3.2,0],b[0],e,1.35);
            linework([-5.5,6.2,6,.8],b[4],1.05);p.restore()
          }
        }
      });
      if(crown){
        path([0,-58,-9,-41,0,-45,9,-41],b[0],e,2);
      }
      const L=crown?66:44,head=crown?15:11,tail=-L+1;
      linework([tail,0,L-3,0],e,4.6);linework([tail,0,L-3,0],b[5],1.9);
      for(const s of [-1,1]){
        p.save();p.scale(1,s);
        path([tail,6,tail+8,6,tail+12,0,tail+4,0],b[5],e,1.5);
        linework([tail+4,6,tail+8,0],b[1],1.1);p.restore()
      }
      path([L,0,L-head,-head*.55,L-head*.8,0,L-head,head*.55],b[5],e,1.75)
    }else if(t===8){
      const x=crown?64:38,y=crown?32:30;
      both(()=>{
        for(const dir of [-1,1]){
          p.save();p.scale(1,dir);
          rib([0,0,x*.66,0,x*.75,y*.22,x,y],5);
          rib([x-6,y,x+5,y],3.4);p.restore()
        }
      });
      const top=crown?-52:-y;
      rib([0,top,0,y],6);rib([-10,top,10,top],3.3);rib([-10,y,10,y],3.3)
    }else if(t===9){
      // Rotate a single curved petal eight times about the medallion.
      // A lighter fold and a central vein follow each lobe.
      p.save();
      if(crown){
        both(()=>{
          p.beginPath();p.moveTo(27,41);
          p.bezierCurveTo(60,28,46,4,66,6);
          p.bezierCurveTo(86,9,82,33,53,31);
          p.quadraticCurveTo(48,32,40,41);
          paint(b[2],e,1.9);
          p.beginPath();p.moveTo(44,33);p.quadraticCurveTo(56,14,71,15);
          paint(null,b[4],1.8)
        });
        p.translate(0,-4);p.scale(1.24,1.24)
      }
      rays(8,()=>{
        p.beginPath();p.moveTo(0,-9);
        p.bezierCurveTo(-6,-15,-12,-25,-6.8,-31);
        p.quadraticCurveTo(-4,-33.3,0,-36);
        p.quadraticCurveTo(4,-33.3,6.8,-31);
        p.bezierCurveTo(12,-25,6,-15,0,-9);
        paint(b[3],e,2.1);
        p.beginPath();p.moveTo(-5.8,-30.2);
        p.lineTo(0,-34);p.lineTo(5.8,-30.2);
        p.quadraticCurveTo(3,-32,0,-27);
        p.quadraticCurveTo(-3,-32,-5.8,-31);paint(b[5],null);
        p.beginPath();p.moveTo(0,-14);
        p.quadraticCurveTo(-6,-23,0,-30);
        p.quadraticCurveTo(6,-23,0,-14);paint(b[2],null);
        linework([0,-20,0,-27],b[1],1.2)
      });
      p.restore()
    }else if(t===10)birch()
  }

  function star(type,r){
    const b=glass[type-1].slice(2);
    rays(glass[type-1][1],j=>{
      const reach=r*(type===5&&j%2?.87:1);
      path([0,-reach,-9,-19,0,0,9,-19],b[4],ink(type),2);
      path([0,-reach+3,-6,-19,0,-7],b[5],null)
    })
  }
  for(let i=0;i<10;i++){
    p.save();p.translate(i%2?150:50,160+80*floor(i/2));
    if(ratings[i]===null){
      p.fillStyle=lead;p.fillRect(-50,-40,100,80);
      p.fillStyle='#27333a';p.fillRect(-46,-37,92,74);
      p.restore();continue
    }
    const type=styles[ratings[i]],b=glass[type-1].slice(2),e=ink(type);
    p.beginPath();p.rect(-50,-40,100,80);p.clip();
    p.fillStyle=e;p.fillRect(-50,-40,100,80);
    p.fillStyle=b[1];p.fillRect(-46,-37,92,74);
    if(type===3||type>=7)ornament(type,false);
    else if(type===1)shards(b);
    else{
      for(let s of [-1,1])for(let t of [-1,1]){
        p.save();p.scale(s,t);
        path([45,1,45,37,1,37],b[2],e,2.5);
        path([43,34,43,13,21,34],b[3],e,1.8);
        path([39,30,41,22,32,30],b[4],null);
        p.restore()
      }
      if(type===2)flower(type,45,36);
      if(type===4){
        for(const s of [-1,1]){
          glint(35*s,10*s,6,b[5]);glint(40*s,2*s,2.6,b[4])
        }
      }
      if(type===5||type===6){
        p.save();p.scale(1.24,1);circ(0,0,33,b[2],e,2.4);star(type,36);p.restore()
      }
    }
    socket(i,type);
    p.restore()
  }
  // Keep crown highlights inside the glass, so Main cannot add a second halo.
  const type=styles[ratings[10]];
  p.save();p.beginPath();p.rect(0,0,200,120);p.clip();
  p.translate(100,77);
  p.beginPath();p.moveTo(-100,43);p.bezierCurveTo(-97,-34,-24,-21,0,-77);
  p.bezierCurveTo(24,-21,97,-34,100,43);p.closePath();
  if(ratings[10]===null){
    paint('#27333a',lead,7);p.restore();return c
  }
  const b=glass[type-1].slice(2),edge=ink(type);
  paint(b[1],edge,7);p.clip();
  const field=p.createLinearGradient(0,-66,0,42);
  field.addColorStop(0,b[4]);field.addColorStop(.47,b[2]);field.addColorStop(1,b[1]);
  p.fillStyle=field;p.fillRect(-100,-77,200,120);
  function mirror(draw){
    for(const s of [-1,1]){p.save();p.scale(s,1);draw();p.restore()}
  }
  function sphere(x,y,r){
    const tint=p.createRadialGradient(x-r*.3,y-r*.45,1,x,y,r);
    tint.addColorStop(0,b[5]);tint.addColorStop(.36,b[3]);tint.addColorStop(.85,b[1]);tint.addColorStop(1,b[0]);
    circ(x,y,r,tint,edge,2);
    p.beginPath();p.arc(x,y,r*.82,.18,2);paint(null,b[4],1.3);
    circ(x-r*.33,y-r*.41,r*.16,b[5],null)
  }
  function vine(){
    const stem=new Path2D('M29 35 C48 31 42 4 63 2 C87 1 88 29 72 30 C57 31 56 13 67 13 Q74 12 72 20 M53 5 Q48 -2 51 -10 M43 23 Q50 32 60 35');
    for(const [width,col] of [[6,edge],[3.4,b[4]],[1.6,b[5]]]){
      p.lineWidth=width;p.strokeStyle=col;p.stroke(stem)
    }
    for(const [x,y,a] of [[47,14,-.64],[53,6,1],[81,23,.8],[58,35,1.8],[43,26,-1.65]]){
      p.save();p.translate(x,y);p.rotate(a);
      p.beginPath();p.moveTo(0,0);p.quadraticCurveTo(-8,-7,0,-14);
      p.quadraticCurveTo(7,-6,0,0);paint(b[4],edge,1.55);
      linework([0,-2,0,-10],b[5],1);p.restore()
    }
    for(const [x,y] of [[72,19],[53,4],[85,32]]){
      glow(p,x,y,11,b[5],.92);glint(x,y,4.7,b[5])
    }
  }
  if(type===3||type>=7)ornament(type,true);
  else if(type===1){
    mirror(()=>{
      path([0,43,91,43,81,-4,49,-40],b[1],edge,5);
      path([47,35,65,-10,79,34],b[3],edge,3);
      path([0,-69,27,-28,0,0],b[3],edge,4)
    });
    circ(0,0,41,b[2],edge,4);
    p.save();p.beginPath();p.arc(0,0,40,0,TAU);p.clip();shards(b);p.restore();
    fracture([-100,28,-86,21,-79,25,-61,12,-65,4,-46,10,-34,0,-16,7,-5,-2,11,2,28,-11,35,-9,52,-13,48,0,64,2,73,13,81,9,99,24],3);
    fracture([0,-74,-5,-57,5,-52,-5,-37,2,-31,-5,-15],2.1);
    fracture([-86,21,-87,10,-77,-3,-78,-8],1.55);
    fracture([64,2,57,14,63,18,52,34,55,44],1.85);
    fracture([-61,12,-54,22,-59,29,-42,42],1.4)
  }else if(type===5){
    // Long alternating sunbeams follow the sides of the arch.
    mirror(()=>{
      const tips=[[0,-86],[18,-56],[42,-41],[67,-29],[85,-11],[104,6],[110,25],[106,46],[69,49],[39,51],[15,54]];
      for(let k=0;k<tips.length-1;k++){
        const [x,y]=tips[k],[X,Y]=tips[k+1];
        path([0,0,x,y,X,Y],b[k%2?2:4],b[0],1.5);
        path([18,0,x,y,(x+X)/2,(y+Y)/2],b[k%2?3:5],null)
      }
    });
    glow(p,0,0,73,'#fff025',.78);
    rays(22,k=>{
      const tip=k%2?43:53;
      path([-6,-30,0,-tip,6,-30],b[5],b[0],1.8);
      path([0,-tip+4,0,-30,4,-30],b[3],null)
    })
  }else{
    mirror(()=>{
      if(type===2)path([0,-70,21,-36,0,-15],b[1],edge,2.7);
      else path([0,-70,29,-31,0,-12],b[3],edge,3);
      path([36,-29,93,28,94,42,29,42],b[1],edge,2);
      if(type===2){
        p.save();p.translate(63,15);
        circ(0,0,22,b[2],edge,2.7);
        flower(type,19.5,19.5,true);p.restore();
        glint(87,32,4,b[5])
      }else if(type===4){
        sphere(62,14,16);sphere(47,-6,6);sphere(82,30,6);sphere(47,32,4);
        glint(57,8,5,b[5]);
        // The same four-point stars as the lower panes, between the spheres.
        glint(39,12,5.7,b[5]);glint(36,3,2.6,b[4]);
        glint(59,34,3.6,b[5]);glint(69,31,2,b[4])
      }else vine()
    });
    if(type===2)flower(type,46,40);
    else if(type===4){
      glow(p,0,0,44,b[4],.62);
      glint(0,-48,8,b[5]);glint(10,-39,3,b[4])
    }else{
      glint(0,-49,10,b[5]);glow(p,0,-48,13,b[5],.9)
    }
  }
  if(crownColors[type]){
    p.save();p.scale(1.5,1);
    glow(p,0,-8,58,crownColors[type],type===1?.55:.32);
    p.restore()
  }
  socket(10,type);
  p.restore();
  if(res===1){
    if(artwork.size>96)artwork.delete(artwork.keys().next().value);
    artwork.set(key,c)
  }
  return c
}
function halo(ctx,x,y,w,h,overall){
  if(!glowColors[overall])return;
  ctx.save();ctx.translate(x,y);ctx.scale(w,h);
  ctx.globalCompositeOperation=overall===1?'source-over':'screen';
  glow(ctx,0,.08,.88,glowColors[overall],overall===1?.94:.64);
  ctx.restore()
}

// Three stacked galleries. Architectural pixels and the glass have separate
// rendering scales. The viewBox of every window stays at 200 by 520.
const pageSize=28, level=160, H=3*level, glassW=51, glassH=glassW*520/200;
const $=id=>document.getElementById(id);
const stage=$('stage'),scene=$('scene'),view=$('view');
const wall=surface(1),base=surface(1),fx=surface(1);
let W=820, scale=1, slots=[], lamps=[], stairs=84, bay=72, post=14, margin=0, pierGap=8;
let clock=0, request, lastTime=0, zoomed=false;
let paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
function namedRows(data){
  return data.map((ratings,i)=>({name:'Window '+(i+1),worker:'Worker '+(i+1),ratings:ratings.slice()}))
}
function ranked(rows){
  // Retain an installment suffix even when the plate has to truncate the show title.
  const counts=new Map();
  for(const {name} of rows)counts.set(name,(counts.get(name)||0)+1);
  const list=rows.map((row,id)=>{
    const match=/^(Season|Movie|OVA) (\d+)$/.exec(row.worker);
    const suffix=counts.get(row.name)>1&&match?' '+match[1][0]+match[2]:'';
    return {...row,id,suffix}
  });
  if($('order').value==='glow')list.sort((a,b)=>b.ratings[11]-a.ratings[11]||a.id-b.id);
  return list
}
let records=[],values=[],page=0;
const round=Math.round, abs=Math.abs, floor=Math.floor;
let g,random;
function randomInt(n){return floor(random()*n)}
function choice(a){return a[randomInt(a.length)]}
function box(x,y,w,h,c){
  if(w<=0||h<=0)return;
  g.fillStyle=c;g.fillRect(round(x),round(y),round(w),round(h))
}
function dot(x,y,c){box(x,y,1,1,c)}
function line(x,y,X,Y,c,w=1){
  let n=Math.max(1,Math.ceil(Math.max(abs(X-x),abs(Y-y))));
  for(let i=0;i<=n;i++)box(x+(X-x)*i/n,y+(Y-y)*i/n,w,w,c)
}
const green=['#1e342c','#263e30','#354f34','#476238','#5b753e','#758b47','#98a957','#b7be6a'];
const stone=['#514e42','#686351','#827b65','#9c957b','#b1a888','#c4b996','#d6cba9','#ede4c5','#f6edcf'];
function arch(x,top,bottom,r,rise,c){
  let k=rise<=r?0:(rise*rise-r*r)/(2*r);
  for(let i=0;i<rise;i++){
    let a=round(Math.sqrt((k+r)**2-(rise-i)**2)-k)||0;
    box(x-a,top+i,a*2+1,1,c)
  }
  box(x-r,top+rise,r*2+1,bottom-top-rise+1,c)
}
const shade=['#171f25','#212d31','#303c3f','#445153','#596464','#69726c','#91917a','#bbb392'];
const trim=['#201f1d','#453728','#715538','#a48352','#debb77','#f9d693'];
function diamond(x,y,r,c){
  for(let j=-r;j<=r;j++)box(x-r+abs(j),y+j,2*(r-abs(j))+1,1,c)
}
function masonry(x,y,w,h,depth=0){
  box(x,y,w,h,shade[depth+1]);
  for(let v=y;v<y+h;v+=7){
    let u=x;
    while(u<x+w){
      const n=Math.min(x+w-u,10+randomInt(14)),k=depth+choice([2,2,2,3]);
      box(u,v,n-1,6,shade[k]);
      box(u,v,n-1,1,'#efead610');box(u,v,1,6,'#fffbd709');
      box(u+1,v+5,n-2,1,'#08172222');
      if(n>6)box(u+2+randomInt(n-5),v+1+randomInt(4),2,1,choice(['#17212635','#fff6c712']));
      u+=n
    }
  }
}
function ivy(x,y,n,side=1){
  let a=x;
  for(let k=0;k<n;k++){
    const d=choice([-1,0,1,1])*side;
    line(a,y,a+d,y+3,green[1]);a+=d;y+=2;
    const s=(k%2?1:-1),b=a+s*2,t=choice([2,3,3,4]);
    box(b-1,y-1,3,3,green[t-1]);box(b-1,y-1,3,2,green[t]);
    dot(b+s,y+2,green[t-1]);box(b-1,y-1,2,1,green[t+2]);
    if(random()<.36)dot(b+s,y,green[t+1])
  }
}
// Pavers recede toward the sills. A carved fascia and projecting corbels
// separate each walking surface from the arches beneath it.
const decks=[
  ['#241c1d','#442d26','#694330','#926342','#bc8751','#daaa6f','#f2d398'],
  ['#171e26','#283139','#45494c','#706a5e','#9c9075','#c0b193','#e4d3a7'],
  ['#101c1b','#213332','#334945','#566660','#78867b','#a4ad96','#cdd0ae']
];
function deck(x,y,w,k,landing=false){
  const p=decks[k],end=x+w;
  g.save();g.beginPath();g.rect(x,y,w,33);g.clip();
  box(x,y,w,15,p[0]);
  // Two courses, each with seams in perspective.
  for(let row=0;row<2;row++){
    const v=y+row*3;
    for(let u=x-(row?9:0);u<end;){
      const len=16+randomInt(16),light=choice([3,4,4,5]);
      box(u,v,len,3,p[light]);box(u+1,v+2,len-1,1,p[Math.min(6,light+1)]);
      line(u,v,u+2,v+2,p[1]);box(u+6,v+1,randomInt(6),1,'#f6eac631');u+=len
    }
  }
  box(x,y,w,1,'#190e1766');
  if(!landing){
    for(let j=0;j<10;j++){
      if(inBalcony(k,j))continue;
      const u=round(windowX(j,k));
      box(u-26,y,53,1,'#131525a8');box(u-25,y+1,50,1,'#21162764');
      box(u-22,y+2,47,1,'#24162836')
    }
  }
  box(x,y+6,w,1,p[2]);box(x,y+7,w,1,p[5]);box(x,y+8,w,1,p[3]);
  for(let u=x;u<end;u+=13){
    box(u,y+9,12,4,p[1]);
    if(!k){
      for(let i=0;i<3;i++)box(u+2+i,y+11-i,8-2*i,1,p[3]);
      box(u+3,y+11,6,2,p[1]);dot(u+6,y+11,p[5])
    }else if(k===1){
      box(u+1,y+9,9,3,p[2]);box(u+1,y+9,9,1,p[3]);box(u+2,y+10,7,1,p[1])
    }else box(u+1,y+9,11,3,p[2])
  }
  box(x,y+13,w,1,p[3]);box(x,y+14,w,1,p[0]);
  if(!landing){
    // Recess the platform face so the inscriptions sit below the sill and above the next crown.
    box(x,y+8,w,14,p[0]);
    box(x,y+9,w,11,p[1]);
    for(let u=x;u<end;u+=14){
      box(u,y+9,13,10,p[2]);
      box(u+1,y+10,11,8,p[1]);
      box(u+2,y+11,9,6,p[0]);
      box(u+3,y+12,7,4,p[1])
    }
    box(x,y+19,w,1,p[3]);box(x,y+20,w,1,p[4]);
    if(k!==2){
      for(let i=0;i<10;i++){
        if(inBalcony(k+1,i))continue;
        const u=round(windowX(i,k+1));
        for(let j=0;j<9;j++){
          const size=round(bay/2),start=4+round(j*1.7);
          box(u-size,y+22+j,size-start,1,'#11141e77');
          box(u+start,y+22+j,size-start,1,'#11141e77')
        }
      }
    }
    for(let u of [windowX(0)-bay/2,...Array.from({length:9},(_,i)=>gapX(i,k)),windowX(9)+bay/2]){
      const thick=abs(u-gapX(4))<1;
      u=round(u);
      const a=thick?7:4;
      if(k!==2)for(let i=0;i<5;i++)box(u-a+i,y+22+i,2*(a-i)+1,1,p[i<3?2:1]);
      box(u-a,y+6,2*a+1,15,p[0]);box(u-a+1,y+6,2*a-1,14,p[4]);
      box(u-a+2,y+8,2*a-3,11,p[1]);diamond(u,y+13,2,p[5]);dot(u,y+13,p[2])
    }
  }
  g.restore()
}
function flight(y,k){
  const steps=level/10,n=round(stairs*.3),run=(stairs-n-3)/steps;
  for(let s of [1,-1]){
    for(let i=0;i<steps;i++){
      const a=round(s>0?stairs-n-i*run:3+i*run);
      const v=y+(s>0?i:i+steps)*5;
      box(a-1,v,n+2,20,shade[0]);box(a,v,n,16,shade[2]);box(a,v,n,8,stone[1]);
      box(a+1,v,n-2,3,stone[4]);box(a,v+2,n,1,stone[6]);
      box(a+randomInt(n-4),v+1,4,1,stone[5]);
      const b=s>0?a:a+n-5;
      box(b,v,5,12,shade[3]);box(b,v,5,7,stone[2]);box(b,v,5,3,stone[5]);box(b,v+2,5,1,stone[7]);
      box(b,v+4,4,1,stone[1])
    }
  }
  deck(0,y+level/2,n+6,1,true);
  ivy(1,y+level/2+12,10);ivy(stairs-5,y+13,8,-1)
}
function lantern(x,y){
  lamps.push([x,y]);
  box(x-2,y-4,5,17,shade[0]);diamond(x,y+10,3,trim[1]);
  box(x-1,y+4,3,9,trim[2]);box(x,y+5,1,6,trim[4]);
  diamond(x,y-5,4,trim[1]);diamond(x,y-5,3,trim[3]);
  box(x-4,y-5,9,10,trim[0]);box(x-3,y-4,7,8,'#cd6d2d');
  box(x-2,y-4,5,7,'#ffa645');box(x-1,y-3,3,6,'#fff5b2');
  for(let k of [-2,2])box(x+k,y-4,1,8,'#97602f');
  for(let k of [-5,4]){
    box(x-5,y+k,11,2,trim[1]);box(x-4,y+k,9,1,trim[4])
  }
  diamond(x,y-9,1,trim[4]);glow(g,x,y,25,'#ffae42',.4)
}
function pillar(x,y){
  const r=floor((post-3)/2);
  box(x-r-2,y,2*r+5,142,shade[0]);
  for(let j=-r;j<=r;j++){
    const f=(j+r)/(2*r),k=f<.08?1:f<.23?3:f<.36?5:f<.55?4:f<.77?3:f<.92?2:1;
    box(x+j,y,1,142,stone[k])
  }
  for(let k=18;k<132;k+=19){
    box(x-r,y+k,r*2+1,1,'#272b2f85');
    box(x-r+2,y+k+1,r,1,'#efe1aa45')
  }
  for(let s of [1,-1]){
    const v=y+(s>0?0:141);
    [1,5,4,2,1,4,3,3,2,5,3,1].forEach((k,j)=>{
      const a=r+[4,4,4,3,3,2,2,1,1,2,2,1][j];
      box(x-a,v+s*j,2*a+1,1,stone[k]);box(x-a+1,v+s*j,a-1,1,stone[k+1]);
      box(x+a-1,v+s*j,2,1,stone[k-1])
    })
  }
  lantern(x,y+72)
}
// One continuous landscape. All three openings crop the same coordinate system.
let panorama;
function landscape(){
  const outside=surface(W,H),old=g;
  g=outside.getContext('2d');
  const w=stairs,c=round(w/2);
  const sky=g.createLinearGradient(0,0,0,230);
  [[0,'#3c6688'],[.4,'#8dbac7'],[.7,'#ffe4ae'],[1,'#f0b977']].forEach(([k,v])=>sky.addColorStop(k,v));
  g.fillStyle=sky;g.fillRect(0,0,w,H);
  const sx=round(.63*w),sunR=Math.min(13,round(w*.14));
  glow(g,sx,92,58,'#ffe2a2',.85);
  for(let j=-sunR;j<=sunR;j++){
    const r=round(Math.sqrt(sunR*sunR-j*j));
    box(sx-r,92+j,r*2+1,1,'#fff6c9')
  }
  for(const [k,v,r] of [[.15,43,23],[.92,65,13],[.16,102,18],[.83,121,21],[.44,139,15]]){
    const x=round(k*w);
    for(let i=0;i<22;i++){
      const dx=randomInt(r*2)-r,dy=round((1-Math.abs(dx)/r)*(3+random()*6));
      const wide=2+randomInt(7);
      box(x+dx,v-dy,wide,dy,choice(['#e7e8d6','#fdf2d3','#f9ebcd']));
      box(x+dx+1,v-dy-1,wide-2,2,'#fff2d9')
    }
    box(x-r-3,v,r*2+15,1,'#fff4d5');box(x-r+3,v+3,r,1,'#ffecc6')
  }
  for(const [x,y] of [[.32,68],[.42,61],[.74,32],[.7,37]]){
    line(x*w-3,y,x*w,y+2,'#3e5568');line(x*w,y+2,x*w+3,y,'#3e5568')
  }
  for(let k=0;k<4;k++){
    const palette=[['#a7b6af','#d5d1bc'],['#778e95','#9faea3'],['#526f76','#758c80'],['#46665a','#6d865d']][k];
    for(let x=0;x<w;x++){
      const px=x/w;
      const y=round(130+39*k+14*sin(5*px+k*4)+8*sin(10*px+1.5*k)+randomInt(4));
      box(x,y,1,280-y,palette[0]);box(x,y,1,randomInt(12)+6,palette[1]);
      if(k===0&&y<135)box(x,y,1,randomInt(8)+2,'#f1e6cb');
      if(k>=2&&random()<.48){
        const ht=3+randomInt(14);
        for(let j=0;j<ht;j++)box(x-floor(j/5),y-ht+j,1+2*floor(j/5),1,palette[0])
      }
    }
  }
  box(0,272,w,178,'#567443');
  box(0,264,w,17,'#89a9a0');
  for(let j=0;j<35;j++)box(randomInt(w),265+randomInt(14),2+randomInt(13),1,'#e7d8a578');
  // Hillside rooftops and the chapel tower.
  function house(x,y,r,h,spire=false){
    box(x-r,y,2*r,h,'#e6c693');box(x+1,y,r,h,'#aa8664');
    for(let j=0;j<h-3;j+=7)box(x-r+1,y+2+j,2,4,'#334953');
    const n=spire?35:r+2;
    for(let j=0;j<n;j++){
      const t=round((r+2)*j/n);
      box(x-t,y-n+j,2*t+1,1,spire?'#344756':'#934837');
      box(x-t,y-n+j,t+1,1,spire?'#53646c':'#cb7549')
    }
    if(spire){box(x,y-n-6,1,8,'#554635');box(x-2,y-n-4,5,1,'#554635')}
  }
  house(round(w*.6),231,Math.min(6,round(w*.08)),30,true);
  for(let i=0;i<10;i++)house(round(w*.27+random()*w*.58),250+randomInt(9),3+randomInt(3),8);
  for(let y=280;y<H;y++){
    const t=(y-280)/170;
    const x=c+round(sin(5*t+1.3)*w*.25),a=round(1+18*t);
    box(x-a,y,2*a,1,choice(['#cda574','#dfc69a','#d6b78c']));
    for(let i=0;i<8;i++){
      const u=randomInt(w);if(abs(u-x)>a)box(u,y,1+randomInt(5),1,green[2+randomInt(5)])
    }
  }
  for(const s of [1,-1]){
    const u=round(w*(s===1?.82:.14)),v=s===1?323:354;
    line(u,v,u+4*s,v+80,'#372f27',5);line(u,v,u+4*s,v+80,'#755538',2);
    for(let i=0;i<230;i++){
      const t=random()*TAU,d=random(),x=u+w*.32*d*cos(t),y=v+49*d*sin(t);
      const k=Math.max(1,Math.min(6,round(3.3+(v-y)/28+random()*2)));
      box(x,y,3+randomInt(6),2+randomInt(4),green[k-1]);box(x,y,3+randomInt(3),2,green[k])
    }
  }
  const saved=random;
  random=rng(198);
  valley();
  random=saved;
  g=old;return outside
}
function stairwell(){
  masonry(0,0,stairs,H);
  const outside=panorama=landscape(),m=round(stairs*.5),r=Math.max(10,round(stairs*.4));
  for(let k=0;k<3;k++){
    const y=k*level,top=y+(k?1:4),rise=k?14:Math.min(40,r+6);
    for(let j=5;j>=0;j--)arch(m,top+4-j,y+134+j,r+j,rise+j,shade[[0,1,4,3,2,4][j]]);
    g.save();
    g.beginPath();g.moveTo(m,top+5);
    g.quadraticCurveTo(m-r,top+rise*.33,m-r,top+rise+5);
    g.lineTo(m-r,y+134);g.lineTo(m+r,y+134);g.lineTo(m+r,top+rise+5);
    g.quadraticCurveTo(m+r,top+rise*.33,m,top+5);g.clip();
    g.drawImage(outside,0,k*(level-150));
    for(const s of [-1,1]){
      box(m+s*r*.72,y,2,135,'#273b40');box(m+s*r*.72,y,1,135,'#506063');
      box(m+s*r*.72-1,y+128,4,6,shade[2])
    }
    g.restore();
    box(m-r-3,y+134,2*r+7,2,stone[4]);box(m-r-4,y+136,2*r+9,2,stone[1]);
    ivy(m-r-3,y+3,11);ivy(m+r+2,y+2,6,-1)
  }
}
function frame(x,y,entry){
  const half=floor(bay/2);
  if(half>=27){
    for(let j=0;j<4;j++)
      arch(x,y+j+1,y+139,half-j,31,shade[[1,4,3,1][j]]);
  }
  const top=y+6,foot=top+glassH;
  if(entry)halo(g,x,y+80,glassW*1.36,glassH,entry.ratings[11]);
  // Match the two original cubic curves at the crown, down to the spring line.
  function rim(d,c){
    const r=glassW/2+d,t=top-d;
    g.beginPath();g.moveTo(x-r,foot+1);g.lineTo(x-r,top+31);
    g.bezierCurveTo(x-r+1,t+12,x-6,t+14,x,t);
    g.bezierCurveTo(x+6,t+14,x+r-1,t+12,x+r,top+31);g.lineTo(x+r,foot+1);
    g.closePath();g.fillStyle=c;g.fill()
  }
  const light=entry&&glowColors[entry.ratings[11]];
  if(light){
    g.save();
    g.shadowColor=light;g.shadowBlur=7;
    rim(2.5,light);
    g.restore()
  }
  const edge=Math.max(1.3,Math.min(5,(bay-glassW)*.26));
  [shade[0],stone[2],stone[5],stone[3],trim[1],trim[4],trim[1],shade[0]].forEach((c,i)=>rim(edge*(1-i/7)+.18,c));
  if(light){
    g.save();g.strokeStyle=light;g.lineWidth=1.5;g.stroke();g.restore()
  }
  for(const s of [-1,1]){
    const a=round(x+s*(glassW/2+edge/2));
    box(a,y+37,1,99,'#fae6a774');
    for(const v of [34,135]){
      box(a-2,y+v,5,3,trim[1]);box(a-2,y+v,5,1,stone[6]);box(a-2,y+v+1,5,1,stone[4])
    }
  }
  const len=Math.min(bay-1,62);
  [stone[6],stone[2]].forEach((c,i)=>box(x-len/2,y+138+i,len,1,c));
  diamond(x,y+4,3,trim[1]);diamond(x,y+4,2,trim[4]);dot(x,y+4,trim[2]);
  if(!entry){
    box(x,y+40,1,97,shade[2]);
    for(let i=0;i<5;i++)box(x-24,y+37+i*20.4,49,1,shade[2])
  }
}
function inBalcony(row,i){return row===1&&(i===4||i===5)}
function windowX(i,row=0){
  return stairs+margin+glassW/2+i*bay+(i>=5?pierGap:0)
}
function gapX(i,row=0){return (windowX(i,row)+windowX(i+1,row))/2}
function arrowSlit(x,y,row){
  // The opening is a narrow vertical slit at the back of a splayed stone recess.
  const free=bay-glassW, r=Math.max(1,Math.min(11,Math.max(3,floor((free-2)*.34))));
  const v=y+53,h=47;
  x=round(x);
  g.save();g.beginPath();g.rect(x-r,v-8,2*r+1,h+20);g.clip();
  const sky=['#d8f5ff','#ffe7b0','#bed69d'][row];
  box(x-r,v,2*r+1,h,shade[0]);
  if(r>=3){
    for(let j=0;j<4;j++){
      const d=round(j*(r-1)/4);
      box(x-r+d,v-1-j,2*(r-d)+1,1,shade[1+j])
    }
    for(let j=-r;j<=r;j++){
      const a=round(3*(1-j*j/(r*r)));
      box(x+j,v-a-2,1,3,shade[4]);box(x+j,v-a,1,a+3,shade[0])
    }
    box(x-r,v-1,2*r+1,1,shade[0]);
    for(let k=0;k<r;k++){
      const inset=round(k/r*6);
      box(x-r+k,v+inset,1,h-2*inset,shade[k<r*.55?4:3]);
      box(x+r-k,v+inset,1,h-2*inset,shade[k<r*.55?2:1]);
      box(x-r+k,v+h-inset,2*(r-k)+1,1,stone[k<r*.25?5:3])
    }
    for(let j=1;j<4;j++){
      box(x-r,v+j*12,Math.max(1,r-2),1,'#17232799');
      box(x+2,v+j*12,r-1,1,'#101921aa')
    }
    box(x-r,v+h+1,2*r+1,2,shade[1]);
    box(x-r,v+h+1,2*r+1,1,stone[4]);
  }
  const a=Math.max(1,floor(r*.46));
  box(x-a-1,v+3,2*a+3,h-6,'#121e21');
  g.drawImage(panorama,x-a,v+5-row*(level-150),2*a+1,h-10,x-a,v+5,2*a+1,h-10);
  box(x-a,v+5,2*a+1,h-10,'#11233118');
  box(x-a,v+5,2*a+1,3,'#13233326');
  box(x-a,v+5,1,h-10,'#fffbd95e');
  box(x+a,v+5,1,h-10,'#101d2f66');
  box(x-a,v+h-5,2*a+1,1,stone[6]);
  if(r>=4){
    for(const s of [-1,1]){
      box(x+s*r,v,1,h,stone[s===1?2:4]);
      for(let j=0;j<4;j++){
        const t=v+j*12;
        box(x+s*r,t,1,1,shade[0]);
        line(x+s*r,t,x+s*(a+2),t+round((1.5-j)*3),s===1?'#1d2324':'#343937')
      }
    }
    for(let j=-r;j<=r;j++){
      const t=round(3*(1-j*j/(r*r)));
      box(x+j,v-t-4,1,4,stone[abs(j)<2?4:3]);
      dot(x+j,v-t-4,stone[5]);
      box(x+j,v-t,1,t+1,shade[1])
    }
    box(x-r,v+h+2,2*r+1,1,shade[0])
  }
  glow(g,x,v+11,9,sky,.12);
  g.restore()
}
function stack(x,y){
  for(let i=0;i<3;i++){
    const w=choice([9,11,12]),a=x-floor(w/2)+randomInt(3)-1,v=y-3-i*3;
    box(a-1,v,w+2,4,shade[0]);box(a,v,w,3,['#964939','#38635b','#885136'][i]);
    box(a+2,v+1,w-3,1,stone[6]);dot(a+1,v+1,trim[3])
  }
}
function plant(x,y){
  box(x-4,y-7,9,7,trim[1]);box(x-3,y-6,6,5,'#975333');box(x-2,y-6,2,5,'#cd8051');
  box(x-5,y-8,11,2,'#b77446');box(x-5,y-8,11,1,trim[4]);
  for(let j=0;j<15;j++){
    const u=x+randomInt(11)-5,v=y-10-randomInt(9);
    line(x,y-8,u,v,green[3]);box(u-1,v,3,2,green[choice([4,5,6])]);
    if(j%4===0)box(u,v-1,2,2,choice(['#eeb86f','#ebddd0']))
  }
}
function candles(x,y){
  for(const [dx,h] of [[-4,6],[0,11],[4,4]]){
    const u=x+dx;
    box(u-1,y-h,3,h,'#b39367');box(u-1,y-h,2,h,stone[7]);box(u,y-h-2,1,2,trim[0]);
    glow(g,u,y-h-3,12,'#ff9624',.67);box(u-1,y-h-4,3,3,'#ffb436');box(u,y-h-5,1,4,'#fff8b2')
  }
}
function flank(x,y,w,k,right){
  if(w<9)return;
  const u=round(x+w/2),r=Math.min(16,floor(w/2)-1);
  box(u-r,y+2,2*r+1,134,shade[1]);
  for(const s of [-1,1])box(u+s*r,y+5,1,130,shade[4]);
  if(r>=7){
    const d=r-3,col=['#703b32','#28524d','#414466'][k];
    box(u-d-2,y+14,2*d+5,2,trim[3]);
    box(u-d,y+16,2*d+1,54,col);
    for(let j=0;j<d;j++)box(u-d+j,y+70+j,2*(d-j)+1,1,col);
    for(const s of [-1,1]){
      box(u+s*(d-1),y+16,1,53,trim[3]);
      line(u+s*(d-1),y+69,u,y+68+d,trim[3]);
      box(u+s*(d-3),y+17,2,52,'#070f1a36');
      box(u+s*(d-5),y+17,1,52,'#fff0ad16');
      diamond(u+s*(d+2),y+14,2,trim[4])
    }
    diamond(u,y+43,d-2,trim[4]);diamond(u,y+43,Math.max(1,d-3),col);
    box(u,y+32,1,23,trim[4]);box(u-2,y+43,5,1,trim[4]);
    if(right)lantern(u,y+100);
    if(d>7){
      const shapes=[[-6,0,-3,0,0,5,3,0,6,0],[-5,3,0,-4,5,3],[-5,-3,0,4,5,-3]][k];
      for(let i=2;i<shapes.length;i+=2)line(u+shapes[i-2],y+43+shapes[i-1],u+shapes[i],y+43+shapes[i+1],trim[4]);
      diamond(u,y+25,2,trim[4]);diamond(u,y+61,2,trim[4])
    }
  }
  if(k!==2||right)[stack,plant,candles][k](right?Math.min(W-8,Math.max(u,W-margin+24)):u,y+140)
}
function rail(a,b,y,k){
  if(b-a<18)return;
  const p=decks[k],r=k===0?15:12;
  for(let u=a+5;u<b-3;u+=6){
    box(u-1,y-r,3,r,p[0]);box(u,y-r,1,r,p[4]);
    for(let v of [y-r+3,y-4]){box(u-1,v,3,2,p[2]);box(u-1,v,2,1,p[5])}
  }
  for(let v of [y-r,y-2]){
    box(a-2,v,b-a+5,4,p[0]);box(a-2,v,b-a+5,1,p[5]);box(a-2,v+1,b-a+5,1,p[3])
  }
  for(let u of [a,b]){
    box(u-3,y-r-3,7,r+5,p[1]);box(u-2,y-r-3,4,r+5,p[3]);box(u-1,y-r-3,1,r+4,p[5]);
    for(let v of [y-r-3,y-1]){
      box(u-4,v,9,3,p[1]);box(u-4,v,9,1,p[5]);box(u-3,v+1,7,1,p[3])
    }
    diamond(u,y-r-6,3,p[1]);diamond(u,y-r-6,2,p[4]);dot(u-1,y-r-7,p[6])
  }
}
function accents(row,y){
  const first=windowX(0)-glassW/2,last=windowX(9)+glassW/2;
  const inner=margin<32?round(gapX(8,row)):round(last+9);
  if(row===0){
    rail(stairs+1,round(first)-10,y+5,0);
    stack(inner,y+4);stack(inner+1,y-4)
  }else{
    rail(2,round(stairs*.31),y-level/2+3,1);
    if(row===1){
      plant(inner,y+3);
      ivy(round(first-13),y+4,9,-1);
      ivy(round(last+14),y+4,12,1);
      ivy(round(last+11),y+6,6,-1)
    }else{
      candles(round(first-11),y+4);candles(inner,y+4)
    }
  }
  // Only the objects retained from the marked-up gallery.
  const groups=[[1,3,4,7],[0,3,6],[2,5]][row];
  for(const i of groups){
    const u=round(gapX(i,row));
    box(u-7,y+1,15,2,'#19171a66');
    [stack,plant,candles][row](u,y+3)
  }
}
function compose(){
  const batch=values.slice(page*pageSize,(page+1)*pageSize);
  wall.width=W;wall.height=H;
  g=wall.getContext('2d');random=rng(526);
  lamps=[];slots=[];
  stairwell();
  let next=0;
  for(let row=0;row<3;row++){
    const y=row*level;
    g.save();g.beginPath();g.rect(stairs,y,W-stairs,level);g.clip();
    masonry(stairs,y,W-stairs,level);
    box(stairs,y,W-stairs,level,['#7e552422','#203f4b38','#0f231f55'][row]);
    for(let i=0;i<10;i++){
      if(inBalcony(row,i))continue;
      const x=windowX(i,row),item=batch[next++];
      frame(x,y-2,item);
      if(item)slots.push({...item,x,y:y+4+glassH/2,w:glassW,h:glassH,signY:y+145})
    }
    if(row===1){g.save();g.translate(0,level-150);balcony();g.restore()}
    for(let i=0;i<9;i++){
      const u=round(gapX(i,row));
      if(row===1&&i>=3&&i<=5)continue; // The central opening spans two bays.
      if(i===4)pillar(u,y);
      else{
        arrowSlit(u,y,row);
        if(row===1||((i+row)%3===0)){
          ivy(u,y+4,row===1?13:7,-1);
          if(row===1)ivy(u+2,y+2,9,1)
        }
      }
    }
    flank(stairs,y,margin-6,row,false);
    flank(W-margin+6,y,margin-6,row,true);
    g.restore()
  }
  for(let i=0;i<2;i++)flight(138+level*i,i);
  for(let row=0;row<3;row++){
    const y=row*level+138,left=row===2?0:stairs-round(stairs*.3)-4;
    deck(left,y,W-left,row);accents(row,y);
    if(row===1)monument(round(gapX(4,1)),y)
  }
}
// Extend the stairwell to the east. All windows onto the valley use world coordinates.
function valley(){
  const cx=round(gapX(4,1)),r=round(bay+4),start=stairs;
  g.save();g.beginPath();g.rect(start,0,W-start,H);g.clip();
  const sky=g.createLinearGradient(0,0,0,238);
  for(const [t,col] of [[0,'#3c6688'],[.35,'#85bace'],[.63,'#cee1d6'],[.85,'#ffe4ae'],[1,'#efb477']])sky.addColorStop(t,col);
  g.fillStyle=sky;g.fillRect(start,0,W-start,H);
  glow(g,cx-26,186,80,'#fff2c5',.83);
  function cloud(x,y,size){
    for(let j=0;j<2;j++){
      for(let i=0;i<size;i++){
        let u=randomInt(2*size)-size;
        const h=round((1-abs(u)/size)*(4+random()*9))+1;
        box(x+u,y-h-j*2,3+randomInt(9),h+1,j?'#fff4d9':'#e4e6d5')
      }
      box(x-size-6,y-j,2*size+17,1,'#fff5e0')
    }
  }
  for(let x=stairs+8;x<W;x+=37+randomInt(42)){
    cloud(x,32+randomInt(26),13+randomInt(23));
    cloud(x+18,124+randomInt(58),14+randomInt(23))
  }
  for(let i=0;i<9;i++){
    const x=round(gapX(i)),y=[59,87,70,84,79,63,86,75,74][i];
    cloud(x+6,y+8,12+randomInt(9));
    if(i===0||i===5||i===2)cloud(x-10,94,14);
    if(i!==2&&i!==6&&i!==8)continue;
    line(x-3,y-6,x,y-4,'#395769');line(x,y-4,x+3,y-6,'#395769')
  }
  // A high line of distant, snow-tipped peaks in the western sky.
  for(let x=start;x<W;x++){
    const crest=round(104+Math.max(0,1.65-abs((x-cx)/r))*68+18*sin(x*.032)+6*sin(x*.083)+sin(x*.25)*3+random()*2);
    box(x,crest,1,213-crest,'#7596a2');
    box(x,crest,1,3+randomInt(6),'#adc6c6');
    if(crest<96)box(x,crest,1,1+randomInt(4),'#f6f0d8')
  }
  function pine(x,y,h,dark,lit){
    for(let k=0;k<h;k++){
      const w=floor((k+2)*(.12+random()*.13));
      box(x-w,y-h+k,w*2+1,1,dark);box(x-w,y-h+k,Math.max(1,w),1,lit)
    }
  }
  // Layered ridgelines drop down behind the loggia.
  for(let i=0;i<4;i++){
    const [a,b,c]=[['#819fa8','#aebfc0','#f9e9cf'],['#638593','#8caaac','#c1ccc2'],['#496d78','#6a9189','#94ab8c'],['#365965','#518073','#90a671']][i];
    for(let x=start;x<W;x++){
      const u=(x-cx)/r,p=Math.min(1,abs(u)*.88);
      const ridge=sin(.066*x+i)+.5*sin(x*.144+i*3)+.2*sin(x*.31+2);
      const y=round(202+i*14-(42-6*i)*p+ridge*(4+5*p)+random()*2);
      box(x,y,1,272-y,a);
      box(x,y,1,round(6+5*sin(x*.12+i)+random()*3),b);
      if(i===0)box(x,y,1,round(2+random()*4+Math.max(0,187-y)*.24),c);
      else if(i>=2&&random()<.55)pine(x,y+3,4+randomInt(8),a,b)
    }
  }
  for(let [x,y] of [[cx-32,184],[cx-27,188],[cx+23,179],[cx+31,175]]){
    line(x-2,y,x,y+1,'#6a7570');line(x,y+1,x+2,y,'#6a7570')
  }
  const water=g.createLinearGradient(0,239,0,294);
  water.addColorStop(0,'#ffdf9a');water.addColorStop(.12,'#a5c9bc');water.addColorStop(.68,'#6198a1');water.addColorStop(1,'#345a6d');
  g.fillStyle=water;g.fillRect(start,239,W-start,56);
  for(let i=0;i<W;i++)box(start+randomInt(W-start),240+randomInt(54),1+randomInt(10),1,choice(['#ffeeaf99','#cce1cd77','#4b80886b']));
  function villa(x,y,r,h,tower=false){
    box(x-r,y-h,r*2,h,'#dea970');box(x-r+1,y-h+1,r,h-1,'#ffe2a8');
    box(x+1,y-h,r,h,'#966b55');
    for(let i=3;i<h;i+=5){
      box(x-r+2,y-h+i,1,2,'#314653');box(x+2,y-h+i,1,2,'#513e39')
    }
    const n=tower?3*r:r+2;
    for(let j=0;j<n;j++){
      const a=round((r+1)*j/(n-1));
      box(x-a,y-h-n+j,2*a+1,1,tower?'#38475a':'#954332');
      box(x-a,y-h-n+j,a+1,1,tower?'#60727a':'#da7644')
    }
    box(x-r-1,y-h,r*2+3,1,'#603e36');
    if(tower){
      box(x,y-h-n-4,1,5,'#69583b');dot(x,y-h-n-5,'#fbe2a2');
      box(x-r+1,y-h+1,2*r-1,1,'#ffe1a1');
      box(x-2,y-h+3,3,4,'#3a4750');dot(x-1,y-h+4,'#ffdb86')
    }
  }
  for(let x=start+3;x<W;x+=7+randomInt(6)){
    if(abs(x-cx)<r)continue;
    const y=231+randomInt(11);
    if(random()<.37)pine(x,y,16+randomInt(21),'#264f52','#407260');
    else villa(x,y,3+randomInt(3),7+randomInt(13),random()<.17)
  }
  // A little hill town on the far headland and a bridge across the inlet.
  for(let s of [-1,1]){
    const length=round(r*(s<0?.71:.67));
    for(let j=0;j<length;j++){
      const x=cx+s*(r-j),y=round(229+j*.36+sin(j*.2)*2+random()*3);
      box(x,y,1,254-y,'#334e4b');box(x,y,1,4,'#729161');
      if(j%4===0&&j<length*.7)pine(x,y+4,7+randomInt(21),'#315960','#55816b')
    }
    for(let j=0;j<5;j++){
      const x=cx+s*round(r*(.85-j*.09));
      villa(x,234+j*3,4,8+randomInt(5))
    }
  }
  const tx=cx+round(.62*r);
  villa(tx+6,235,6,24);villa(tx-3,235,5,33,true);villa(tx-9,235,3,17,true);
  for(let i=0;i<4;i++)villa(cx-round(.8*r)+i*6,238+i*2,4,6+randomInt(6));
  const x0=cx-round(.69*r);
  for(let j=0;j<6;j++){
    const x=x0+j*10;
    for(let i=0;i<10;i++){
      const h=round(10-Math.sqrt(Math.max(0,16-(i-5)**2))*1.8);
      box(x+i,244,1,h,'#745849');box(x+i,244,1,h-1,'#d0a574')
    }
    box(x,244,10,1,'#ffe1a0');box(x,254,2,3,'#7a796166')
  }
  for(let x=start;x<W;x++){
    const y=round(278+10*sin(.031*x)+4*sin(x*.073)+random()*4);
    box(x,y,1,H-y,'#557242');
    if(random()<.27)pine(x,y+7,12+randomInt(30),'#274c44','#446545')
  }
  // Foreground orchard, winding stream and banks. The low slits look under the canopy.
  for(let x=start;x<W;x++){
    const y=round(369+sin(x*.024)*18+sin(.06*x)*4);
    box(x,y,1,24,'#699e9a');box(x,y,1,3,'#b5b77d');
    for(let i=0;i<6;i++)box(x,y+3+randomInt(20),randomInt(7),1,choice(['#dce4b4','#a2c590','#5f8983']));
    for(let i=0;i<18;i++){
      const v=308+randomInt(130);
      if(v<y||v>y+22)box(x,v,randomInt(5),1,green[3+randomInt(4)])
    }
  }
  for(let x=start+6;x<W;x+=34+randomInt(46)){
    const y=311+randomInt(41),f=1+randomInt(9);
    line(x,y,x-f,y+62,'#433d31',6);line(x,y,x-f,y+62,'#99754a',2);
    line(x-3,y+28,x-15,y+4,'#5d5031',3);line(x-3,y+39,x+17,y+10,'#453e2c',3);
    for(let i=0;i<260;i++){
      const a=random()*TAU,d=random(),u=x+d*cos(a)*32,v=y+32*d*sin(a);
      const k=Math.min(6,Math.max(1,round(3.4+(y-v)/16+random())));
      box(u,v,6,4,green[k-1]);box(u,v,4,2,green[k])
    }
  }
  g.restore()
}
// Wide stone arch with voussoirs, a sunlit inner lip and a pierced balustrade.
function balcony(){
  const x=round(gapX(4,1)),r=round(bay+pierGap/2)-10, spring=207, rise=44;
  function arc(d){
    const p=new Path2D();
    p.moveTo(x-r-d,288);p.lineTo(x-r-d,spring);
    p.ellipse(x,spring,r+d,rise+d,0,PI,TAU);
    p.lineTo(x+r+d,288);p.closePath();return p
  }
  for(const [j,color] of [[14,shade[0]],[12,stone[1]],[11,stone[4]],[10,stone[2]],[9,shade[0]],[8,stone[3]],[3,stone[5]],[2,trim[1]],[1,trim[4]],[0,shade[0]]]){
    g.fillStyle=color;g.fill(arc(j))
  }
  for(let i=0;i<=19;i++){
    const a=PI+i*PI/19;
    line(x+(r+4)*cos(a),spring+(rise+4)*sin(a),x+(r+9)*cos(a),spring+(rise+9)*sin(a),shade[1]);
    line(x+(r+4)*cos(a)+1,spring+(rise+4)*sin(a),x+(r+8)*cos(a)+1,spring+(rise+8)*sin(a),stone[5])
  }
  g.save();g.clip(arc(-2));g.drawImage(panorama,0,0);
  const grad=g.createLinearGradient(x-r,0,x+r,0);
  for(const [t,col] of [[0,'#081723a1'],[.16,'#15262600'],[.85,'#15262600'],[1,'#09102490']])grad.addColorStop(t,col);
  g.fillStyle=grad;g.fillRect(x-r,150,2*r,138);
  for(let s of [-1,1]){
    const u=x+s*(r-8);
    for(let j=0;j<4;j++)pineSpray(u-s*j*4,287,23+randomInt(17))
  }
  function pineSpray(u,v,h){
    for(let j=0;j<h;j++){
      const a=round(3.5*sin(PI*j/h)+random());
      box(u-a,v-h+j,2*a,1,'#183836');box(u-a,v-h+j,a,1,choice(['#375941','#557448','#67834d']))
    }
  }
  for(let i=-r;i<r;i+=9){
    const u=x+i;
    for(let j=0;j<19;j++){
      const a=[3,3,2,2,1,1,1,1,2,2,3,3,3,2,1,2,2,3,3][j];
      box(u-a,263+j,a*2+1,1,shade[1]);box(u-a,263+j,a*2-1,1,stone[3]);box(u-a,263+j,1,1,stone[7])
    }
  }
  for(const y of [260,281]){
    [6,4,2,1,0,1].forEach((k,j)=>box(x-r,y+j,2*r,1,stone[k]))
  }
  box(x-r,286,2*r,2,shade[0]);g.restore();
  for(let s of [-1,1]){
    const u=x+s*(r+6);
    for(const v of [205,279]){
      [1,5,3,1,4,2,1].forEach((k,i)=>box(u-7,v+i,15,1,stone[k]))
    }
    for(let i=0;i<4;i++)box(u-2,220+i*16,6,1,stone[1]);
    ivy(u-s*6,165,20,-s);ivy(u-s*12,166,11,-s);
    ivy(u-s*3,173,16,-s);
    const end=x+s*(r-10);
    box(end-4,257,9,28,shade[1]);box(end-3,257,6,27,stone[3]);box(end-2,257,2,27,stone[5]);
    for(const v of [256,281]){
      box(end-5,v,11,4,stone[1]);box(end-5,v,11,1,stone[6]);box(end-4,v+1,9,1,stone[4])
    }
    diamond(end,253,4,trim[1]);diamond(end,252,3,trim[4]);dot(end-1,251,trim[5])
  }
  diamond(x,160,8,trim[1]);diamond(x,160,6,trim[3]);diamond(x,160,4,trim[1]);diamond(x,160,2,trim[5])
}
function monument(x,y){
  box(x-41,y+2,83,3,'#0d141c66');
  const steps=[[37,0],[36,4],[34,2],[33,6],[31,2],[30,1],[30,2],[30,2],[30,2],[30,2],[30,1],[32,5],[33,2],[33,6],[34,1]];
  steps.forEach(([r,k],i)=>{
    box(x-r,y+4-i,r*2+1,1,shade[0]);box(x-r+1,y+4-i,r*2-2,1,stone[k]);box(x+r-7,y+4-i,6,1,stone[Math.max(0,k-2)])
  });
  box(x-15,y-6,31,7,trim[1]);box(x-14,y-5,29,5,trim[3]);box(x-13,y-4,27,3,trim[1]);
  diamond(x,y-3,2,trim[4]);for(const d of [-1,1]){box(x+d*7-3,y-3,7,1,trim[3]);dot(x+12*d,y-3,trim[5])}
  thinker(x,y-10);
}
// The Thinker. Facets of warm light and green patina on a dark bronze casting.
// The same transform applies to the figure, rock and both feet.
function thinker(x,ground){
  g.save();g.translate(x-39,ground-105);
  const p=['#11181c','#1b2526','#2b3734','#44534a','#66725b','#95926a','#ceb477','#ffe2a1','#694b30','#977043','#d79655','#406060','#709180'];
  function f(i,d,stroke=false){
    const a=new Path2D(d);
    if(stroke){g.strokeStyle=p[0];g.lineJoin='round';g.lineWidth=1.5;g.stroke(a)}
    g.fillStyle=p[i];g.fill(a)
  }
  function l(i,d,w=1){
    g.strokeStyle=p[i];g.lineWidth=w;g.lineJoin=g.lineCap='round';g.stroke(new Path2D(d))
  }
  // Rough foundry base and crag.
  f(1,'M9 104L10 100 24 97 29 88 32 70 41 56 65 55 70 62 69 72 72 81 69 89 73 100 70 104Z',true);
  f(2,'M45 76L53 67 67 65 64 71 69 80 62 84 58 94 53 97 54 82Z');
  f(3,'M60 70L67 66 65 72 68 80 64 81 63 88 61 90 59 82 62 78ZM48 82L54 77 51 89 54 92 47 101 43 99Z');
  f(11,'M69 89L67 97 60 100 64 90 65 86 67 82ZM51 88L55 82 55 87Z');
  l(5,'M69 70L68 65 65 66M71 81L68 73M71 98L69 90M49 97L55 92');
  f(0,'M10 102L21 99 36 100 52 99 60 101 69 99 72 102 70 105 8 105Z');
  l(3,'M11 103L29 103 37 102 43 103 66 102');
  // Far leg, the heel raised slightly off the rock.
  f(1,'M49 51L26 47Q16 46 14 53L16 61 17 68Q17 77 24 89L23 93 15 96 13 100 31 99Q35 99 32 91L29 83 30 76 28 65 45 63Z',true);
  f(3,'M17 59Q23 57 23 64L24 72 28 83 27 91 22 83 18 69Z');
  l(6,'M16 61L18 69 20 78 24 88M15 97L22 95 24 92');
  f(8,'M18 97L25 92 29 95 25 97Z');
  // The curved back, neck, rib cage and waist.
  f(2,'M24 11L32 9 Q37 6 42 8L49 9 Q56 10 61 18 Q66 23 66 32 L68 43 Q73 51 68 58L61 63 49 56 42 52 35 40 25 34 22 24Z',true);
  f(4,'M29 15Q39 4 50 11L57 15 48 15 42 19 36 18 31 22Z');
  f(5,'M32 12L39 8 49 10 53 13 45 12 40 11 34 15Z');
  l(7,'M32 11L39 8 49 10 55 13 60 18');
  f(11,'M49 14Q64 15 64 31L61 29 59 23 57 25 56 33 51 39 49 36 52 28 48 20Z');
  f(12,'M53 15L58 17 63 25 58 21 56 26Z');
  f(3,'M65 30L66 40 69 48 63 46 58 49 54 45 62 43 57 41 61 39 63 35Z');
  l(5,'M63 22L65 29 65 34M67 41L69 47');
  f(0,'M54 25Q54 33 44 40L43 44 50 40 46 46 58 44 53 50 39 53 31 41 33 35Z');
  f(8,'M45 38L51 34 47 40 42 43ZM46 47L56 43 52 47Z');
  // Near thigh, knee and shin.
  f(2,'M65 47Q74 52 67 62 Q63 69 51 67L36 64 35 69Q42 80 38 90L39 96Q40 101 36 101L21 102Q15 100 20 97L27 94 31 90 27 80 24 69 20 60Q17 52 25 50L37 48 50 51Z',true);
  f(3,'M23 53Q28 48 39 51L52 54 58 52 64 48 68 51Q66 58 56 59 L48 58 31 55 27 61 23 60Z');
  f(4,'M28 52Q38 49 50 54L44 55 35 53 30 55Z');
  l(6,'M28 52Q37 49 46 53M21 56L23 53 25 53');
  f(11,'M66 50L69 53 67 59 61 63 55 64 60 59 65 56Z');
  f(0,'M30 57Q37 61 53 60L60 58 54 65 44 64 34 62 31 67 27 63Z');
  f(8,'M34 57L41 56 51 60 38 59Z');
  f(4,'M21 55L27 54 29 58 26 62 23 61Z');
  f(5,'M21 56L23 54 27 55 25 57 23 58Z');
  f(3,'M25 63L31 64 35 72Q39 76 36 84L34 86 31 76 29 75Z');
  f(11,'M35 70Q40 76 37 86L36 81 33 77Z');
  f(8,'M24 62L26 63 30 78 33 90 30 94 31 89Z');
  l(6,'M23 62L26 69 29 80M30 83L32 90 29 94');
  f(3,'M21 98L27 96 33 90 36 93 34 96 37 99 30 98 26 100 20 100Z');
  l(5,'M20 98L27 96 31 93M33 95L35 94M22 99L21 100M24 99L23 100M26 99L25 100');
  // Relaxed arm and fingers over the other knee.
  f(2,'M31 25Q34 32 29 39L23 46 14 52 14 59 12 63Q9 64 8 60L8 55 6 58 5 55 7 49 11 46 17 39 23 31Z',true);
  f(4,'M27 30L22 40 14 49 11 50 8 54 7 52 10 47 14 46 19 38Z');
  l(6,'M17 40L11 47 8 48 6 53M8 55L9 60M11 56L11 61');
  l(0,'M10 54L10 60M12 54L13 59');
  // Shoulder and weight-bearing upper arm.
  f(2,'M31 23Q36 15 43 16Q53 16 52 26Q51 31 44 35L38 43 26 51Q21 55 18 50L19 44 27 35Z',true);
  f(3,'M35 21Q42 14 49 21Q53 26 46 31L39 31 35 37 30 43 23 48 25 41 31 33Z');
  f(4,'M34 23Q39 16 46 19L49 22 42 21 38 25 37 30 32 35 30 34Z');
  f(5,'M34 23L38 19 44 18 47 20 41 20 37 24 34 27Z');
  f(11,'M49 22Q54 29 42 32L38 37 36 36 41 29 46 28Z');
  f(8,'M24 43L31 33 35 30 32 37Z');
  l(6,'M30 34L34 26M35 22L39 19 43 18');
  l(0,'M43 32Q38 31 35 36M45 34L38 38 35 43');
  l(4,'M28 46L35 40 38 36');
  // Bowed head. The brow, nose and lower lip form the left silhouette.
  f(2,'M11 9Q15 0 24 2Q33 3 33 12L31 16 26 18 23 23 19 25 15 23 14 20 12 20 12 17 9 16 11 12Z',true);
  f(8,'M11 10L20 9 22 14 18 20 21 22 16 23 15 19 12 19 13 16 10 16 12 13Z');
  f(5,'M12 9L17 10 14 12 11 12ZM12 14L14 15 13 17 10 16ZM16 14L20 13 18 17 15 17Z');
  l(7,'M12 9L11 12M12 14L10 16 12 16M13 18L15 18M16 21L17 22');
  f(0,'M12 12L18 11 16 14 13 14ZM14 19L18 18 16 20Z');
  f(3,'M21 11L27 10 25 15 23 15 21 20 19 20Z');
  l(5,'M22 13Q24 9 25 13L23 15');
  f(1,'M10 9L10 6 13 5 14 3 17 3 18 1 25 1 30 4 33 8 32 13 29 16 26 15 25 11 20 13 18 9 14 10Z');
  f(3,'M11 8L14 4 18 4 20 2 25 3 29 5 26 7 22 5 19 8 15 7 13 9Z');
  l(6,'M11 7L14 4 17 4 19 2 24 2M15 7L17 6M20 5L22 4M26 3L29 5');
  l(11,'M28 7L31 9 30 13M24 8L22 9');
  // Forearm rises from the knee to the knuckles under the chin.
  f(2,'M18 50Q15 45 15 39L14 31 11 27 11 24 14 21 19 23 23 23 24 25 20 28 20 31Q27 40 25 46L24 50 21 52Z',true);
  f(4,'M12 25L14 23 19 24 21 25 16 27 17 31 22 39 21 46 18 45 16 38 15 30Z');
  f(5,'M16 31L19 35 20 40 18 42 16 38Z');
  f(11,'M20 32L24 38 25 45 22 49 22 42Z');
  l(7,'M12 26L12 24 14 22 16 23M14 29L16 36M17 41L18 46 20 49');
  l(0,'M14 24L15 26M16 24L17 26M18 24L19 25');
  l(6,'M13 27L15 29M18 24L21 24');
  g.restore()
}
// Downsample in one pass per axis, with a small negative lobe to keep
// the lead lines and the tiny light/dark features of the seals distinct.
// Use one scale for both axes and keep the fractional bottom edge on the sill.
const reductions=new Map(),kernels=new Map();
function taps(src,dst,factor){
  const id=[src,dst,factor].join(':');
  if(kernels.has(id))return kernels.get(id);
  const sinc=t=>t===0?1:sin(Math.PI*t)/(Math.PI*t);
  const rows=[];
  for(let i=0;i<dst;i++){
    const x=(i+.5)/factor-.5,rad=2/factor;
    const weights=[],first=Math.max(0,Math.ceil(x-rad));
    let sum=0;
    for(let j=first;j<=Math.min(src-1,floor(x+rad));j++){
      const t=(j-x)*factor,w=sinc(t)*sinc(t/2);
      weights.push(w);sum+=w
    }
    rows.push({first,weights:weights.map(w=>w/sum)})
  }
  if(kernels.size>=8)kernels.clear();
  kernels.set(id,rows);return rows
}
function miniature(ratings,w){
  const key=w+'-'+ratings.slice(0,11).join(',');
  if(reductions.has(key))return reductions.get(key);
  const art=artFor(ratings),sw=art.width,sh=art.height,f=w/sw,h=round(sh*f);
  const src=art.getContext('2d').getImageData(0,0,sw,sh).data;
  const mid=new Float32Array(w*sh*4);
  const out=surface(w,h),ctx=out.getContext('2d'),img=ctx.createImageData(w,h);
  const cols=taps(sw,w,f),rows=taps(sh,h,f);
  for(let x=0;x<w;x++){
    const {first,weights}=cols[x];
    for(let y=0;y<sh;y++){
      let r=0,g=0,b=0,a=0,j=(sw*y+first)*4;
      for(let k=0;k<weights.length;k++,j+=4){
        const t=weights[k]*src[j+3];
        r+=src[j]*t;g+=src[j+1]*t;b+=src[j+2]*t;a+=t
      }
      const i=(y*w+x)*4;
      mid[i]=r;mid[i+1]=g;mid[i+2]=b;mid[i+3]=a
    }
  }
  for(let y=0;y<h;y++){
    const {first,weights}=rows[y];
    for(let x=0;x<w;x++){
      let r=0,g=0,b=0,a=0,j=(first*w+x)*4;
      for(let k=0;k<weights.length;k++,j+=4*w){
        const t=weights[k];
        r+=mid[j]*t;g+=mid[j+1]*t;b+=mid[j+2]*t;a+=mid[j+3]*t
      }
      const i=(y*w+x)*4;
      if(a>0){img.data[i]=r/a;img.data[i+1]=g/a;img.data[i+2]=b/a;img.data[i+3]=a}
    }
  }
  ctx.putImageData(img,0,0);
  if(reductions.size>=48)reductions.delete(reductions.keys().next().value);
  reductions.set(key,out);return out
}
// Use a single high-quality reduction from the original pane artwork.
// Never rasterize the glass into the coarser background grid.
// Paint text at the same resolution as the panes, including exported images.
function plateWidth(){return Math.min(104,bay-10)}
function drawName(ctx,{name,suffix,x,signY},d){
  const cx=Math.round(x*d),top=Math.round(signY*d),w=Math.round(plateWidth()*d),h=Math.round(14*d);
  const left=Math.round(cx-w/2),cy=top+h/2;
  ctx.save();ctx.translate(left,top);
  ctx.fillStyle='#151713';ctx.fillRect(0,0,w,h);
  const rim=ctx.createLinearGradient(0,0,0,h);
  rim.addColorStop(0,'#f2d699');rim.addColorStop(.35,'#997041');rim.addColorStop(1,'#b7965f');
  const edge=Math.max(1,round(d*.65));
  ctx.fillStyle=rim;ctx.fillRect(edge,0,w-2*edge,h-edge);
  ctx.fillStyle='#221e18';ctx.fillRect(2*edge,edge,w-4*edge,h-3*edge);
  ctx.fillStyle='#d5af69';
  for(const xx of [3.6*d,w-3.6*d]){
    ctx.beginPath();ctx.arc(xx,h/2,Math.max(.6,.78*d),0,TAU);ctx.fill()
  }
  const width=w-11*d;
  let size=d*10.6;
  function setFont(){ctx.font='bold '+size+'px Georgia, "Liberation Serif", serif'}
  setFont();
  let label=name+suffix;
  if(ctx.measureText(label).width>width){
    size=Math.max(d*7.7,.97*size*width/ctx.measureText(label).width);
    setFont();
    if(ctx.measureText(label).width>width*1.04){
      const chars=Array.from(name);
      let lo=0,hi=Math.min(64,chars.length);
      while(lo<hi){
        const mid=Math.ceil((lo+hi)/2);
        if(ctx.measureText(chars.slice(0,mid).join('')+'…'+suffix).width<=width)lo=mid;
        else hi=mid-1
      }
      label=chars.slice(0,lo).join('')+'…'+suffix
    }
  }
  ctx.beginPath();ctx.rect(4*d,0,w-8*d,h);ctx.clip();
  ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillStyle='#fff0c5';
  const metrics=ctx.measureText(label);
  const offset=(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2;
  ctx.fillText(label,w/2,Math.round(cy-top+offset),width);ctx.restore()
}
function paintScene(canvas,density){
  canvas.width=round(W*density);canvas.height=round(H*density);
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(wall,0,0,canvas.width,canvas.height);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  for(const slot of slots){
    const {x,y,w,h,ratings}=slot;
    drawName(ctx,slot,density);
    const size=Math.max(1,round(w*density));
    const u=round(x*density-size/2),v=round((y-h/2)*density);
    if(size<190)ctx.drawImage(miniature(ratings,size),u,v);
    else ctx.drawImage(artFor(ratings,size>200?2:1),u,v,size,size*520/200)
  }
}
function animateScene(ctx,density,t){
  ctx.save();ctx.setTransform(density,0,0,density,0,0);
  ctx.clearRect(0,0,W+1,H+1);
  for(const [x,y] of lamps){
    const a=.29+.06*sin(t*7+x)+.04*sin(t*13+y);
    glow(ctx,x,y,19,'#ffb444',a);
    glow(ctx,x,y,6,'#fff2a0',a+.15)
  }
  for(const {x,y,w,h,ratings,id} of slots){
    const color=glowColors[ratings[11]],phase=t+id*1.37;
    if(!color||ratings[11]===1)continue;
    for(let j=0;j<6;j++){
      const f=(phase*.125+j*.317)%1;
      const px=x+(j%2?1:-1)*(w*.5+2+.9*sin(phase+j));
      const py=y+h*(.47-f*.72);
      ctx.globalAlpha=sin(PI*f)**2*.92;
      glow(ctx,px,py,4.5,color,.88);
      ctx.fillStyle='#fff5c7';ctx.fillRect(round(px),round(py),1,1);
      if(j===2&&ratings[11]>=5){
        ctx.fillRect(round(px)-1,round(py),3,1);ctx.fillRect(round(px),round(py)-1,1,3)
      }
    }
  }
  ctx.restore()
}
function tick(now){
  if(paused)return;
  if(now-lastTime>40){
    if(lastTime)clock+=Math.min((now-lastTime)*.001,.1);
    lastTime=now;animateScene(fx.getContext('2d'),fx.width/W,clock)
  }
  request=requestAnimationFrame(tick)
}
function drawStill(){
  compose();
  paintScene(base,Math.min(6,scale*(window.devicePixelRatio||1)));
  const d=Math.min(2,scale);
  fx.width=round(W*d);fx.height=round(H*d);
  animateScene(fx.getContext('2d'),d,clock);
  hitAreas()
}
let lastLayout='';
function resize(){
  hideTip();
  const w=stage.clientWidth,h=stage.clientHeight;
  if(!w||!h)return;
  const layout=[w,h,zoomed,window.devicePixelRatio].join('/');
  if(layout===lastLayout)return;
  lastLayout=layout;

  // Preserve the glass scale until the two borders, stairs and nine gaps reach their minimum.
  const minWidth=730;
  scale=zoomed?Math.max(w/minWidth,h/H,2.45):Math.min(h/H,w/minWidth);
  W=Math.max(minWidth,floor(w/scale));
  const oldStair=Math.max(48,Math.min(115,round(W*.099)));
  const oldPost=W>625?16:12;
  const oldPitch=2*floor((W-oldStair-2*oldPost-3)/16);
  const oldMargin=(W-4*(oldPitch+glassW)-glassW-oldPost-oldStair-4)/2;
  margin=Math.max(24,oldMargin/2);
  pierGap=oldPost/2;
  stairs=Math.min(oldStair+4,floor(W-2*margin-10*glassW-pierGap-9*11));
  bay=(W-stairs-2*margin-glassW-pierGap)/9;
  post=Math.min(17,round(bay-glassW+pierGap)-3);
  const css='width:'+W*scale+'px;height:'+H*scale+'px;';
  scene.style.cssText=css;view.style.cssText=css;
  $('pan').style.cssText='width:'+Math.max(w,W*scale)+'px;height:'+Math.max(h,H*scale)+'px;';
  drawStill()
}
function goToWindow(){
  const b=view.querySelector('[data-record="'+chosen+'"]');
  if(b)b.scrollIntoView({block:'nearest',inline:'nearest'})
}
$('magnify').onclick=()=>{
  zoomed=!zoomed;
  $('studio').classList.toggle('enlarged',zoomed);
  $('magnify').setAttribute('aria-pressed',String(zoomed));
  $('magnify').setAttribute('aria-label',zoomed?'Fit all floors':'Enlarge windows');
  resize();
  if(zoomed)goToWindow()
};
const tip=$('tip');
let loupeDelay;
function hideTip(){clearTimeout(loupeDelay);tip.hidden=true}
function showTip(el,text){
  const id=el.dataset.record;
  const row=records[id]?.ratings;
  tip.classList.toggle('loupe',!!row);
  if(row){
    const heading=document.createElement('strong'),caption=document.createElement('small');
    heading.textContent=records[id].name;
    const subtitle=document.createElement('span');
    subtitle.className='installment';
    subtitle.textContent=[records[id].worker,overallLabel(row[11])].filter(Boolean).join(' · ');
    caption.textContent='Select a pane to edit';
    tip.style.setProperty('--glint',glowColors[row[11]]||'transparent');
    tip.replaceChildren(heading,subtitle,artFor(row,2),caption);
  }else tip.textContent=text;
  tip.hidden=false;
  const b=el.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
  if(row){
    const x=b.right+14+w<innerWidth-6?b.right+14:b.left-w-14;
    tip.style.left=Math.max(6,Math.min(innerWidth-w-6,x))+'px';
    tip.style.top=Math.max(6,Math.min(innerHeight-h-6,b.top+(b.height-h)/2))+'px';
    return
  }
  tip.style.left=Math.max(6,Math.min(innerWidth-w-6,b.x+b.width/2-w/2))+'px';
  tip.style.top=(b.y>h+16?b.top-h-9:b.bottom+9)+'px'
}
function paneAt(el,e){
  const rect=el.getBoundingClientRect();
  const y=(e.clientY-rect.top)*520/rect.height;
  if(y<120)return 10;
  return 2*Math.min(4,floor((y-120)/80))+(e.clientX<rect.left+rect.width/2?0:1)
}
function describePane(el,e){
  const row=records[el.dataset.record]?.ratings,caption=tip.querySelector('small');
  if(!row||!caption)return;
  const i=paneAt(el,e);
  if(caption.dataset.pane===String(i))return;
  caption.dataset.pane=String(i);
  caption.textContent=(i+1)+' · '+paneName(i)+' · '+
    (row[i]===null?'Unrated':row[i]+' '+glass[styles[row[i]]-1][0])
}
view.addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse'&&!tip.hidden&&e.target.matches('.pane'))describePane(e.target,e)
});
document.addEventListener('pointerover',e=>{
  const button=e.target.closest('button');
  if(e.pointerType!=='mouse'||!button?.getAttribute('aria-label')||button.closest('dialog'))return;
  if(!button.matches('.pane')){showTip(button,button.getAttribute('aria-label'));return}
  // Wait briefly so crossing a row doesn't cover the other windows.
  clearTimeout(loupeDelay);
  loupeDelay=setTimeout(()=>{
    if(button.isConnected&&button.matches(':hover')&&!ed.open&&!bulk.open){
      showTip(button);describePane(button,e)
    }
  },175)
});
document.addEventListener('pointerout',hideTip);
document.addEventListener('pointerdown',hideTip);
document.addEventListener('focusin',e=>{
  const b=e.target;
  if(b.matches('button:focus-visible')&&b.getAttribute('aria-label')&&!b.closest('dialog'))showTip(b,b.getAttribute('aria-label'))
});
document.addEventListener('focusout',hideTip);
document.addEventListener('scroll',hideTip,true);
const ed=$('windowEditor'),bulk=$('allEditor');
let chosen=values[0]?.id??-1,editing=-1,draft=blank(),part=0;
const totalSides=()=>Math.max(1,Math.ceil(records.length/pageSize));
function hitAreas(){

  view.replaceChildren();
  slots.forEach(({id,x,y,w,h,ratings,signY,name})=>{
    const b=document.createElement('button');b.className='pane';
    b.dataset.record=String(id);
    b.setAttribute('aria-label',[name,records[id].worker,overallLabel(ratings[11]),'Edit'].filter(Boolean).join(' · '));
    b.style.cssText='width:'+w*scale+'px;height:'+h*scale+'px;left:'+((x-w/2)*scale)+'px;top:'+((y-h/2)*scale)+'px';
    b.onclick=e=>openWindow(id,e.detail?paneAt(b,e):0);
    const label=document.createElement('span');
    label.className='nameTarget';
    label.style.cssText='width:'+plateWidth()*scale+'px;height:'+14*scale+'px;top:'+((signY-y+h/2)*scale)+'px';
    label.onclick=e=>{e.stopPropagation();openWindow(id,10)};
    b.append(label);view.append(b)
  })
}
// Keep the last gallery independent of later changes to the review database.
const storageKey='review-helper.vesperglass.v1';
let skipped=0;
function remember(){
  try{
    localStorage.setItem(storageKey,JSON.stringify({rows:serialize(records),order:$('order').value,page,skipped}))
  }catch{
    $('error').textContent='Could not save this gallery in your browser. Download the list to keep it.'
  }
}
function restore(){
  try{
    const saved=JSON.parse(localStorage.getItem(storageKey));
    if(!saved)return;
    records=saved.rows?parseAll(saved.rows):[];
    $('order').value=saved.order==='glow'?'glow':'input';
    values=ranked(records);
    skipped=Number.isInteger(saved.skipped)?saved.skipped:0;
    page=Number.isInteger(saved.page)&&saved.page>=0&&saved.page<totalSides()?saved.page:0;
    chosen=values[page*pageSize]?.id??-1
  }catch{
    $('error').textContent='Could not restore the saved gallery. Refresh windows to rebuild it.'
  }
}
$('refresh').onclick=async()=>{
  const button=$('refresh');
  view.inert=true;$('batch').disabled=true;
  button.disabled=true;button.textContent='Refreshing…';
  $('error').textContent='';
  try{
    const data=await get('vesperglass');
    if(!data.windows?.length)throw Error('No rated installments found. Check the database in Settings.');
    // Use the same bulk reader for database rows, saved galleries and manual edits.
    const rows=parseAll(JSON.stringify(data.windows));
    skipped=data.skipped;
    commit(rows)
  }catch(e){
    $('error').textContent=e.message+' Gallery unchanged.'
  }finally{
    view.inert=false;$('batch').disabled=false;
    button.disabled=false;button.textContent='Refresh windows'
  }
};
function updateCount(){
  const partial=records.filter(r=>r.ratings.includes(null)).length;
  $('summary').textContent=!records.length?'Choose Refresh windows to load your reviews.':
    [partial?partial+' with blank panes':'',skipped?skipped+' skipped on refresh':''].filter(Boolean).join(' · ')||
    'Refresh to load the latest ratings.';

  $('count').textContent=records.length+' '+(records.length===1?'window':'windows')+
    (totalSides()>1?' · '+totalSides()+' pages':'')
}
function showSide(p,keep=false){
  hideTip();
  page=(p+totalSides())%totalSides();
  if(!keep)chosen=values[page*pageSize]?.id??-1;
  $('pager').hidden=totalSides()===1;
  $('range').textContent=(page+1)+' / '+totalSides();
  remember();drawStill();
  if(zoomed)goToWindow()
}
function commit(rows,id=-1){
  records=rows;values=ranked(rows);
  chosen=records[id]?id:values[0]?.id??-1;
  const rank=values.findIndex(a=>a.id===chosen);
  updateCount();showSide(Math.max(0,floor(rank/pageSize)),true)
}
$('order').onchange=()=>commit(records);
$('previous').onclick=()=>showSide(page-1);
$('next').onclick=()=>showSide(page+1);
const rowHelp='Use 11 pane ratings and one overall rating from 1 to 10. A dash leaves a pane blank.';
const ratingText=ratings=>ratings.map(n=>n??'-').join(', ');
function ratingsFrom(s){
  const fields=s.split(',').map(x=>x.trim());
  if(fields.length!==12)throw Error('Expected 12 ratings, received '+fields.length+'.');
  return fields.map((text,i)=>{
    if(i<11&&text==='-')return null;
    const n=Number(text);
    if(!/^\d+(?:\.\d+)?$/.test(text)||n<1||n>10)
      throw Error((i===11?'Overall rating':'Pane '+(i+1))+' must be from 1 to 10.');
    return Math.ceil(n)
  })
}
function parseRow(s){try{return ratingsFrom(s)}catch{return null}}
// A small, non-evaluating reader for [name, worker, "r1, …, r12"].
// Quoted fields use JSON string escapes. The surrounding list brackets are optional.
function parseAll(raw){
  const s=raw.trim(),out=[];
  if(!s)throw Error('Enter at least one window.');
  if(!s.startsWith('[')){
    if(!/^[\s\d,;.-]+$/.test(s))throw Error('Start each entry with [ and include the show, installment and 12 ratings.');
    // Also accept plain numeric rows from older Vesperglass galleries.
    for(const line of s.split(/[;\n]/)){
      if(!line.trim())continue;
      const a=line.split(',');
      for(let j=0;j<a.length;j+=12){
        try{out.push(ratingsFrom(a.slice(j,j+12).join(',')))}
        catch(e){throw Error('Window '+(out.length+1)+'. '+e.message)}
      }
    }
    if(!out.length)throw Error('No windows found.');
    return namedRows(out)
  }
  let i=0;
  const skip=()=>{while(i<s.length&&/\s/.test(s[i]))i++};
  function fail(msg){throw Error('Window '+(out.length+1)+'. '+msg)}
  function take(c){skip();if(s[i]!==c)fail('Expected “'+c+'” at character '+(i+1)+'.');i++}
  function quoted(){
    const start=i++;
    while(i<s.length){
      const ch=s[i++];
      if(ch==='\\'){i++;continue}
      if(ch==='"'){
        try{return JSON.parse(s.slice(start,i)).trim()}
        catch{fail('Check the quotation marks and escapes.')}
      }
    }
    fail('Missing closing quotation mark.')
  }
  function field(){
    skip();
    if(s[i]==='"')return quoted();
    const start=i;
    while(i<s.length&&!/[,\[\]"\n\r]/.test(s[i]))i++;
    return s.slice(start,i).trim()
  }
  const wrapped=/^\[\s*\[/.test(s);
  if(wrapped)take('[');
  while(i<s.length){
    skip();
    if(wrapped&&s[i]===']')break;
    take('[');
    const name=field();
    if(!name)fail('A show name is required.');
    take(',');
    const worker=field();
    if(/[\r\n]/.test(name+worker))fail('Keep names on one line.');
    take(',');skip();
    let cells;
    if(s[i]==='"')cells=quoted();
    else{
      const nested=s[i]==='[';
      if(nested)i++;
      const start=i;
      while(i<s.length&&s[i]!==']')i++;
      cells=s.slice(start,i);
      if(nested)take(']')
    }
    take(']');
    let ratings;
    try{ratings=ratingsFrom(cells)}catch(e){fail(e.message)}
    out.push({name,worker,ratings});
    skip();
    if(s[i]===','||s[i]===';'){i++;skip()}
    else if(i<s.length&&s[i]!=='['&&!(wrapped&&s[i]===']'))fail('Expected a comma or a new window.')
  }
  if(wrapped)take(']');
  skip();if(i!==s.length)fail('Unexpected text after the list.');
  if(!out.length)fail('No windows found.');
  return out
}
function serialize(rows){
  const field=v=>/[,\[\]"\\;\r\n]/.test(v)||v===''?JSON.stringify(v):v;
  return rows.map(({name,worker,ratings})=>
    '['+field(name)+', '+field(worker)+', "'+ratingText(ratings)+'"]').join(',\n')
}
function paintDraft(typing=false){
  const ctx=$('preview').getContext('2d');
  const art=artFor(draft,2);
  ctx.clearRect(0,0,400,1040);ctx.drawImage(art,0,0);
  const detail=$('sealDetail').getContext('2d');
  detail.clearRect(0,0,256,256);
  detail.drawImage(impression(sealOrder[part],styles[draft[part]]??9),0,0);
  $('cast').style.setProperty('--light',glowColors[draft[11]]||'transparent');
  $('overall').textContent=overallLabel(draft[11]);
  $('position').textContent='Pane '+(part+1)+' · '+(part===10?'Crown':part%2?'Right':'Left');
  $('partName').textContent=paneName(part);
  $('ratingLabel').textContent=draft[part]===null?'Glass rating · Unrated':'Glass rating';
  for(const [field,index] of [['parts',part],['colors',draft[part]],['auras',draft[11]]]){
    [...$(field).children].forEach(b=>b.setAttribute('aria-pressed',String(b.value===String(index))))
  }
  if(!typing)$('draft').value=ratingText(draft);
  $('draftError').textContent='';$('save').disabled=false
}
function makePicker(){
  for(let i of [10,0,1,2,3,4,5,6,7,8,9]){
    const b=document.createElement('button');
    b.value=String(i);b.innerHTML='<span>'+(i+1)+'</span>';
    if(i%2)b.className='right';
    const label='Pane '+(i+1)+' · '+paneName(i);
    b.setAttribute('aria-label',label+(i===10?' · Crown':''));
    b.style.cssText=i===10?'inset:0 0 auto;width:100%;height:23.077%':'left:'+(i%2?50:0)+'%;top:'+((120+80*floor(i/2))/5.2)+'%;width:50%;height:15.385%';
    b.onclick=()=>{part=i;paintDraft()};
    $('parts').append(b)
  }
  for(const tag of ['colors','auras']){
    const overall=tag==='auras';
    for(const code of paneCodes){
      const b=document.createElement('button'),style=styles[code];
      b.value=String(code);
      const color=overall?glowColors[code]:glass[style-1][4];
      b.style.setProperty('--swatch',color||'transparent');
      const name=overall?overallLabel(code):glass[style-1][0];
      b.innerHTML='<b>'+code+'</b>'+(overall?'':name);
      if(overall)b.title=name;
      b.setAttribute('aria-label',overall?name:code+' · '+name);
      if(overall?code>=8:[9,10].includes(code))
        b.firstChild.style.cssText='color:#221e28;text-shadow:none';
      b.onclick=()=>{draft[overall?11:part]=code;paintDraft()};
      $(tag).append(b)
    }
  }
}
function openWindow(id,pane=0){
  const item=records[id];if(!item)return;
  hideTip();editing=id;part=pane;
  draft=item.ratings.slice();
  $('windowName').value=item.name;
  $('worker').value=item.worker;
  $('windowTitle').textContent='Edit window';
  paintDraft();ed.showModal();ed.scrollTop=0
}
$('draft').oninput=()=>{
  const row=parseRow($('draft').value);
  if(row){draft=row;paintDraft(true)}
  else{$('save').disabled=true;$('draftError').textContent=rowHelp}
};
$('cancel').onclick=()=>ed.close();
$('save').onclick=()=>{
  const name=$('windowName').value.trim(),worker=$('worker').value.trim();
  if(!name){$('draftError').textContent='Enter a show name.';$('windowName').focus();return}
  const next=records.slice();
  next[editing]={name,worker,ratings:draft.slice()};
  ed.close();commit(next,editing)
};
$('shuffle').onclick=()=>{
  for(let i=0;i<11;i++)draft[i]=paneCodes[floor(Math.random()*paneCodes.length)];
  paintDraft()
};
$('remove').onclick=()=>{
  const next=records.slice();next.splice(editing,1);
  ed.close();commit(next,Math.min(editing,next.length-1))
};
function inspectBatch(){
  try{
    const result=parseAll($('rows').value);
    $('batchError').textContent='';$('applyAll').disabled=false;
    $('helper').textContent=result.length+(result.length===1?' window':' windows')+' · '+pageSize+' per gallery';
    return result
  }catch(e){
    $('helper').textContent='';$('batchError').textContent=e.message;$('applyAll').disabled=true
  }
}
function openBatch(text){
  hideTip();$('rows').value=text;inspectBatch();bulk.showModal();
  $('rows').focus();$('rows').scrollTop=0
}
$('batch').onclick=()=>openBatch(serialize(records));
$('rows').oninput=inspectBatch;
$('cancelAll').onclick=()=>bulk.close();
$('applyAll').onclick=()=>{
  const rows=inspectBatch();if(!rows)return;
  skipped=0;bulk.close();commit(rows)
};
$('saveList').onclick=()=>{
  const rows=inspectBatch();if(!rows)return;
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([serialize(rows)],{type:'text/plain;charset=utf-8'}));
  a.download='Vesperglass-windows.txt';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
};
function motionButton(){
  $('motion').setAttribute('aria-label',paused?'Play animation':'Pause animation');
  $('motion').firstChild.innerHTML=paused?'<path d="M7 4v16l13-8Z" fill="currentColor"/>':'<path d="M8 5v14m8-14v14" stroke-width="3.4"/>'
}
$('motion').onclick=()=>{
  paused=!paused;motionButton();cancelAnimationFrame(request);lastTime=0;

  if(!paused)request=requestAnimationFrame(tick)
};
function focusMode(on){
  $('studio').classList.toggle('focus',on);placeTools();
  $('focus').setAttribute('aria-label',on?'Show editor':'Hide editor');
  $('focus').firstChild.innerHTML=on?'<path d="M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3"/>':'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>';
  hideTip()
}
$('focus').onclick=()=>focusMode(!$('studio').classList.contains('focus'));
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!ed.open&&!bulk.open){hideTip();focusMode(false)}
});
$('capture').onclick=()=>{
  const d=Math.min(5,Math.max(1,Math.floor(8000/W)));
  const c=surface(1),sparks=surface(W*d,H*d);
  paintScene(c,d);
  animateScene(sparks.getContext('2d'),d,clock);
  c.getContext('2d').drawImage(sparks,0,0);
  c.toBlob(blob=>{
    if(!blob)return;
    const a=document.createElement('a');
    a.download='Vesperglass-Register-'+(page+1)+'.png';
    a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  });
};
function placeTools(){
  const phone=matchMedia('(max-width:590px)').matches;
  const brand=document.querySelector('.brand'),tools=document.querySelector('.tools');
  const container=phone?$('mobileHead'):document.querySelector('.inner');
  container.prepend(brand);
  ($('studio').classList.contains('focus')?$('studio'):container).append(tools)
}
function start(){
  document.querySelector('.tools').prepend($('pager'));
  matchMedia('(max-width:590px)').addEventListener('change',placeTools);
  scene.append(base,fx);
  restore();makePicker();motionButton();focusMode(false);
  updateCount();$('pager').hidden=totalSides()===1;
  $('range').textContent=(page+1)+' / '+totalSides();
  resize();
  new ResizeObserver(resize).observe(stage);
  window.addEventListener('resize',()=>{if(!stage.clientWidth)return;resize()});
  if(!paused)request=requestAnimationFrame(tick)
}

start();
