import { h, clear, fmt } from '../ui.js';
import { get } from '../api.js';
import { destroyCharts } from '../charts.js';
import { loading, spark } from './common.js';
import { selection } from '../epgraphs/selection.js';
import { catalogue } from '../epgraphs/print.js';
import { STYLES, SPARK_STYLES, episodeGraph, sparkGraph, getEpisodeStyle, setEpisodeStyle, getSparkStyle, setSparkStyle } from '../epgraphs/index.js';

const collections=[
  ['Studies',['stretch','stop','archetype','return','fingerprint']],
  ['Progression',['classic','running','story','ticker','balance']],
  ['Illustration',['garden','mountains','river','spiral','radial','dartboard','podium']],
];

export async function styles(root, params) {
  root.append(loading());
  const shows=await get('shows');
  clear(root);
  const pool=shows.filter(s=>s.installment_scores?.some(a=>a.length));
  if(!pool.length){
    root.append(h('div',{class:'empty'},'No episode scores yet. ',h('a',{href:'#/new'},'Start a review')));
    return;
  }
  const initial=pool.find(s=>s.name===params.get('show'))||pool.find(s=>s.episodes>=12)||pool[0];
  let detail, request=0, selected='stretch';
  const stage=h('div',{class:'rh-stage'}), menu=h('div',{class:'rh-list'});
  const reader=h('div',{class:'rh-reader','aria-live':'polite'});
  const mini=h('div',{class:'rh-minis'});
  const show=h('select',{onChange:load},pool.map(s=>h('option',{value:s.name,selected:s===initial},s.title)));
  const inst=h('select',{onChange:draw});
  const mode=h('select',{onChange:draw},h('option',{value:'episodes'},'Episodes'),h('option',{value:'arcs'},'Arcs'));
  const field=(text,el)=>h('label',{},h('span',{class:'rh-kicker'},text),el);
  const reset=h('button',{class:'small ghost',onClick:()=>{
    setEpisodeStyle('classic');setSparkStyle('classic');selected='classic';draw();thumbs();
  }},'Restore Classic');
  root.append(h('div',{class:'page rh-gallery'},
    h('div',{class:'row between'},h('h1',{},'Graph styles'),reset),
    h('div',{class:'rh-selectors'},field('Series',show),field('Installment',inst),field('View',mode)),
    h('div',{class:'rh-workbench'},menu,h('div',{class:'rh-main'},stage,reader)),
    h('details',{class:'rh-library'},h('summary',{},'Library thumbnails'),mini)));
  const entries=new Map();
  for(const [group,ids] of collections) {
    const block=h('div',{},h('div',{class:'rh-kicker'},group));
    ids.forEach(id=>{
      const st=STYLES.find(s=>s.id===id);
      if(!st)return;
      const b=h('button',{type:'button',onClick:()=>{selected=id;draw()}},st.name);
      entries.set(id,b);block.append(b);
    });
    menu.append(block);
  }
  const mobile=h('select',{'aria-label':'Preview style',class:'rh-menu-mobile',onChange:e=>{selected=e.target.value;draw()}},
    [...entries].map(([id,b])=>h('option',{value:id},b.textContent)));
  menu.prepend(mobile);
  async function load(){
    const version=++request;
    detail=null;destroyCharts();clear(stage).append(loading());clear(reader);clear(mini);
    try{
      const result=await get('show',{name:show.value});
      if(version!==request||!root.isConnected)return;
      detail=result;
      clear(inst).append(h('option',{value:'all'},'All installments'),
        ...detail.installments.map((it,k)=>h('option',{value:k},it.installment)));
      draw();thumbs();
    }catch(e){if(version===request)clear(stage).append(h('div',{class:'alert err'},e.message))}
  }
  function stamp(){
    entries.forEach((b,id)=>{
      b.setAttribute('aria-pressed',String(selected===id));
      b.classList.toggle('saved',id===getEpisodeStyle());
    });
    root.querySelectorAll('[data-location]').forEach(b=>{
      const big=b.dataset.location==='show', saved=big?getEpisodeStyle():getSparkStyle();
      const active=saved===b.dataset.id;
      b.classList.toggle('primary',!active);
      b.textContent=(active?'In use · ':'Use on ')+(big?'Show & Arcs':'Library');
      b.disabled=active;
    });
  }
  function use(id,where){
    return h('button',{class:'small','data-id':id,'data-location':where,onClick:()=>{
      if(where==='show')setEpisodeStyle(id);else setSparkStyle(id);
      stamp();
    }});
  }
  function draw(){
    if(!detail)return;
    destroyCharts();clear(reader);clear(stage);mobile.value=selected;
    const current=selection(detail,shows,inst.value==='all'?'all':+inst.value);
    function read(k,ep){
      const it=current.cur[k];
      clear(reader).append(h('div',{class:'rh-mono'},it.installment,'   /   E',ep,'   /   ',fmt(it.scores[ep-1])),
        h('div',{class:'ep-text'},it.review_episodes[ep]||'No review recorded.'));
    }
    const data=mode.value==='arcs'?current.byArc(read):current;
    const st=STYLES.find(s=>s.id===selected);
    stage.append(h('div',{class:'row between'},h('a',{class:'rh-kicker',href:'#/show/'+encodeURIComponent(detail.name)},catalogue(detail.name)+'   /   Open series ↗'),use(st.id,'show')),
      h('h2',{},st.name),h('p',{class:'small muted'},st.blurb),
      episodeGraph(st.id,data.items,{...data.opts,onPoint:read}));
    stamp();
  }
  function thumbs(){
    const rated=pool.filter(s=>s.rating!=null&&s.episodes>=10).sort((a,b)=>b.rating-a.rating);
    const longest=pool.reduce((x,y)=>y.episodes>x.episodes?y:x);
    const samples=[...new Set([pool.find(s=>s.name===show.value),longest,rated[0],rated.at(-1)].filter(Boolean))];
    clear(mini);
    SPARK_STYLES.forEach(st=>{
      mini.append(h('div',{class:'rh-mini-row'},h('div',{class:'col'},h('b',{},st.name),use(st.id,'spark')),
        samples.map(s=>h('div',{},h('div',{class:'small muted'},s.title),st.classic?spark(s.installment_scores):
          sparkGraph(st.id,s.installment_scores,{identity:s.name,height:st.compactH||40})))));
    });
    stamp();
  }
  await load();
}
