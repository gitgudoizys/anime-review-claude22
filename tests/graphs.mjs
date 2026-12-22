// Run with Node 22+ using node --test tests/graphs.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, reference, returns, windows } from '../web/js/epgraphs/profile.js';
import { selection } from '../web/js/epgraphs/selection.js';
import { STYLES, SPARK_STYLES } from '../web/js/epgraphs/index.js';
import { prep } from '../web/js/epgraphs/kit.js';

const scores=s=>Array.from(s,Number);
const arcs=[0,4,8].map(start=>({start,length:4}));
const examples=[
  ['Slow Burn',[5,5.5,6,6.5,7,7.5,8,8.5,9]],
  ['Long Goodbye',[9,8.5,8,7.5,7,6.5,6,5.5,5]],
  ['Second Wind',scores('666888888888')],
  ['Late Bloomer',scores('666666666888')],
  ['False Dawn',scores('999777777777')],
  ['Midseason Abyss',scores('888666666888')],
  ['Shooting Star',scores('777777999777')],
  ['Staircase',scores('666777888')],
  ['Sawtooth',scores('678678678')],
  ['Fortress',scores('99999999')],
  ['Flatline',scores('66666666')],
  ['Final Boss',scores('777777777779')],
  ['The Collapse',scores('999999777777')],
  ['Anthology',scores('777799996666'),{arcs}],
  ['Twin Peaks',[6,6,10,10,10,10,6,6,6,6,10,10]],
  ['Heart Monitor',[6,10,6,10,6,10,6,10,6,10,6,10]],
];
for(const [name,v,opt] of examples)test(name,()=>assert.equal(classify(v,opt).name,name));
test('Movement depends on episode order even for identical act means and spread',()=>{
  const [a,b]=examples.slice(-2).map(([,v])=>classify(v));
  assert.equal(a.mean,b.mean);assert.equal(a.spread,b.spread);
  assert.equal(a.movement,12/11);assert.equal(b.movement,4);
});
test('Short and unfinished shows have no invented endings',()=>{
  for(let n=0;n<6;n++)assert.equal(classify(Array(n).fill(8)).name,'Too early to call');
  assert(!classify(scores('7777777779'),{unfinished:true}).matches.some(x=>x.name==='Final Boss'));
});
test('Contextual traits require real metadata',()=>{
  const a=scores('666966696669');
  const traits=opts=>classify(a,opts).traits.map(v=>v.name);
  const withData=traits({arcs,scenes:[{idx:0,s:6,grade:'S+'}],official:9,groups:[[9],[8],[7]]});
  for(const t of ['Scene merchant','Clutch finisher','Stronger together','Sequel syndrome']){
    assert(!traits({}).includes(t));assert(withData.includes(t));
  }
});
test('References exclude this title, dropped entries and short samples',()=>{
  const record={name:'peer',installment_scores:[scores('777777'),scores('888888')]};
  const lib=[{...record,name:'self'},{...record,dropped:true},...Array(8).fill(record)];
  assert.equal(reference(lib,'self',true).count,16);
  const ref=reference(lib,'self',false);
  assert.equal(ref.count,8);
  assert.equal(classify(scores('777777'),{ref}).personal,true);
});
test('Window means and nearest returns agree with brute force, including ties',()=>{
  for(let n=1;n<=48;n++){
    const v=Array.from({length:n},(_,i)=>((i*i+13*i+n)%41)/4);
    const {value,best}=windows(v);
    for(let k=1;k<=n;k++){
      const averages=v.slice(k-1).map((_,i)=>v.slice(i,i+k).reduce((x,y)=>x+y,0)/k);
      const j=averages.indexOf(Math.max(...averages));
      assert.equal(best(k),j);assert.equal(value(j,k),averages[j]);
    }
    assert.deepEqual(returns(v),v.map((s,i)=>{const j=v.findIndex((t,k)=>k>i&&t>=s);return j<0?null:j}));
  }
});
test('Arc points retain original installment, grade, timestamp and review',()=>{
  const show={name:'test',average:{scenes:[{tag:'s2',ep:4,time:'12:34',grade:'S++'}]},
    installments:[1,2].map(n=>({installment:'Season '+n,scores:scores('567891'),episodes:6,
      arcs:{arcs:[{start:1,end:3},{start:4,end:6}]},nine_plus:[5],scenes:[],review_episodes:{4:'Note'}}))};
  const s=selection(show,[]), hits=[];
  const {items,opts}=s.byArc((k,e)=>hits.push([k,e]));
  const pt=prep(items,opts).pts[9];
  assert.equal(pt.grade,'S++');assert.equal(pt.review,'Note');assert.equal(pt.ep,10);
  assert.equal(s.items[1].stamps[4][0],'12:34');opts.onPoint(pt.k,pt.i+1);
  assert.deepEqual(hits,[[1,4]]);
  assert.deepEqual(selection(show,[],1,true).items[0].scenes,[]);
});
test('New styles preserve unique ids and thumbnail selection',()=>{
  const ids=STYLES.map(s=>s.id);
  assert.equal(ids.length,new Set(ids).size);
  assert(SPARK_STYLES.some(s=>s.id==='fingerprint'));
  assert(ids.includes('classic')&&ids.includes('archetype'));
});
