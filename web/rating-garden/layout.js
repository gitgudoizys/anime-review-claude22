import { gradeRank, tagToInstallment } from '../js/grades.js';

// A perfect bloom is reserved for a perfect score.
export const flowerTier = score => score === 10 ? 10 : Math.max(1, Math.min(9, Math.ceil(score)));

export function gardenGroups(shows) {
  const groups = [];
  let index = 0, bed = 0;
  for (const show of shows) {
    const rated = show.installments.filter(row =>
      Number.isFinite(row.official) && row.official >= 0 && row.official <= 10);
    if (!rated.length) continue;

    // The wizard stores graded scenes in Average and ungraded ones in each installment.
    // Also handle graded scenes written directly into an installment in older tables.
    const starred = new Set();
    function collect(scenes, fallback) {
      for (const { tag, grade } of scenes) {
        if (gradeRank(grade) >= gradeRank('S-')) {
          starred.add(tag ? tagToInstallment(tag) : fallback);
        }
      }
    }
    collect(show.scenes, show.installments.length === 1 ? rated[0].installment : null);
    for (const row of show.installments) collect(row.scenes, row.installment);
    const id = rated.length > 1 ? ++bed : 0;
    groups.push(rated.map(({ installment, official }) => ({
      index: index++, show: show.name, installment, official, tier: flowerTier(official),
      bee: starred.has(installment), bed: id
    })));
  }
  return groups;
}

const {sin, round, abs, min} = Math, TAU = 2*Math.PI;
export function mulberry32(a) {
  return function() {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pathX(y){
  const t=(y-112)/248;
  return 423-259*t+23*sin(t*TAU)
}
export function pathW(y){return 39+(y-112)*.16}

// Generate one pool of spots. Adding a new flower never shuffles existing ones.
const perPlot=140;
function validSpot(x,y){
  if(x<34||x>606||y<128||y>315)return false;
  if(x<116&&y<193||x<69&&y<222||x<235&&y<150||x>525&&y<152)return false;
  if(x<59&&y>260)return false;
  for(const u of [y-6,y+8,y+22])if(abs(x-pathX(u))<pathW(u)+12)return false;
  return true
}
function positions(seed){
  const r=mulberry32(4003+seed*101),spots=[];
  for(let i=0;i<perPlot;i++){
    let best=null,score=-1;
    // Best-candidate sampling spreads the flowers without visible rows.
    for(let n=0;n<230;n++){
      let x=round(34+r()*572),y=round(128+r()*187);
      if(!validSpot(x,y))continue;
      let d=2600;
      for(let a of spots){
        d=min(d,(x-a.x)**2+1.14*(y-a.y)**2);
        if(d<=score)break
      }
      d*=.94+r()*.06;
      if(d>score){best={x,y};score=d}
    }
    if(!best)throw Error('The garden has no free flower positions');
    spots.push({...best,phase:r()*TAU,mirror:r()<.5?1:-1})
  }
  // Relax the few tight pairs so even a bed of large flowers has room.
  // Do this once, before any data arrives, to keep the layout stable.
  for(let pass=0;pass<20;pass++){
    let changed=false;
    for(let i=spots.length-1;i>=0;i--){
      const a=spots[i];
      for(let j=0;j<i;j++){
        const b=spots[j],dx=a.x-b.x,dy=a.y-b.y;
        if(abs(dx)>=23||abs(dy)>=23)continue;
        const d=Math.hypot(dx,dy);
        if(d>=22.5)continue;
        const step=(23-d)*.6/d;
        for(let [point,sign] of [[a,1],[b,-1]]){
          let x=round(point.x+sign*dx*step),y=round(point.y+sign*dy*step);
          if(validSpot(x,y)){point.x=x;point.y=y;changed=true}
        }
      }
    }
    if(!changed)break;
  }
  return spots
}

const pool = positions(0);
const pitch = 26, gap = 32;
const distance = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

// The basket extends half a flower spacing past each end. Leave open grass
// between basket edges, independently of the spacing of individual flowers.
function fitsBed(row, others) {
  return others.every(b => Math.abs(b.y - row.y) >= 58 ||
    Math.max(b.left - row.right, row.left - b.right) >= pitch + gap);
}

function clearOfBeds(p, beds) {
  return beds.every(b => p.x < b.left - 26 || p.x > b.right + 26 ||
    p.y < b.y - 34 || p.y > b.y + 44);
}

const siteCache = new Map();
function bedSites(count) {
  if (siteCache.has(count)) return siteCache.get(count);
  const sites = [];
  for (let y = 133; y <= 315; y += 60) {
    for (let left = 34; left <= 606; left += 4) {
      const right = left + (count - 1) * pitch;
      if (right > 606) break;
      let x = left;
      while (x <= right && validSpot(x, y)) x += pitch;
      if (x > right) sites.push({ left, right, x: (left + right) / 2, y, dx: pitch });
    }
  }
  siteCache.set(count, sites);
  return sites;
}

export function planGarden(groups, species) {
  function fit(batches) {
    const beds = [], loose = [], flowers = [];
    for (const batch of batches) {
      if (!batch[0].bed) { loose.push(batch[0]); continue; }
      const anchor = pool[batch[0].index % pool.length];
      let best;
      for (const site of bedSites(batch.length)) {
        if (!fitsBed(site, beds)) continue;
        if (!best || distance(site, anchor) < distance(best, anchor)) best = site;
      }
      if (!best) return null;
      const row = { ...best, id: batch[0].bed, items: batch };
      beds.push(row);
      batch.forEach((item, i) => flowers.push({
        ...pool[item.index % pool.length], ...item, x: row.left + i * pitch,
        y: row.y + Math.round((22 - species[item.tier - 1].height) * .65)
      }));
    }
    const free = pool.filter(p => clearOfBeds(p, beds));
    if (free.length < loose.length) return null;
    loose.forEach((item, i) => flowers.push({ ...free[i], ...item }));
    return { beds, flowers };
  }

  // Start another plot before crowding two shows together. Split only shows
  // too long for a single row, retaining their bed number and matching bow.
  const plots = [];
  let current = [], layout;
  for (const group of groups) {
    let offset = 0;
    while (offset < group.length) {
      const left = group.length - offset;
      let n = Math.min(left, 10);
      while (n > 1 && (left - n === 1 || !bedSites(n).length)) n--;
      const batch = group.slice(offset, offset + n);
      let next = fit([...current, batch]);
      if (!next && layout) {
        plots.push(layout);
        current = [];
        next = fit([batch]);
      }
      if (!next) throw Error("Could not find space for a flower bed.");
      current.push(batch);
      layout = next;
      offset += n;
    }
  }
  if (layout) plots.push(layout);
  return plots;
}

// Dragging must respect the same clearances as automatic placement.
export function moveTarget(plot, flower, x, y) {
  const other = plot.flowers.filter(f => !f.bed && f !== flower);
  const row = plot.beds.find(b => b.items.some(item => item.index === flower.index));
  const beds = plot.beds.filter(b => b !== row);
  const candidates = row ? bedSites(row.items.length) : pool;
  let best, limit = 32 ** 2;
  for (const site of candidates) {
    const dx = row ? site.left - row.left : site.x - flower.x;
    const dy = row ? site.y - row.y : site.y - flower.y;
    const dest = { x: flower.x + dx, y: flower.y + dy };
    const d = distance(dest, { x, y });
    if (d >= limit) continue;
    if (row) {
      if (!fitsBed(site, beds) || other.some(f => !clearOfBeds(f, [site]))) continue;
    } else if (!clearOfBeds(site, beds) || other.some(f => distance(f, site) < 22 ** 2)) continue;
    best = { ...dest, row, dx, dy, indices: row ? row.items.map(p => p.index) : [flower.index] };
    limit = d;
  }
  return best;
}
