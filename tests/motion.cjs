const fs=require('node:fs');
const assert=require('node:assert/strict');
const api=require('./obsidian.cjs')();
const fixture=require('./fixtures.cjs')('test-vault');
const code=fs.readFileSync('main.js','utf8');
const lib=new Function('module','require',code+`
  return {DEFAULTS,readGraph,motionPlan,motionSteps,motionTrack,unpackFrame,timing,flatRadius};
`)({},()=>api);

function stress(size){
  const nodes=Array.from({length:size},(_,i)=>({path:i+'.md',group:String(i%8),date:'2020-01-01',source:-1,degree:4,ring:false}));
  const edges=nodes.flatMap((_,i)=>[8,29].map(d=>{
    const j=(i+d)%size;
    return [Math.min(i,j),Math.max(i,j)];
  })).sort(([i,a],[j,b])=>a-b||i-j);
  for(const [a,b] of edges)if(nodes[b].source<0)nodes[b].source=a;
  lib.timing(nodes,edges);
  return {nodes,edges};
}
function compute(graph,flat,prefix=[]){
  const plan=lib.motionPlan(graph.nodes,graph.edges,flat);
  const it=lib.motionSteps({...graph,flat,prefix,plan});
  let s;
  do{s=it.next();}while(!s.done);
  return {cache:s.value,plan};
}
(async()=>{
  const files=fixture.files.map(f=>new api.TFile(f.path,f.body,f.meta));
  const graph=await lib.readGraph({vault:{getMarkdownFiles:()=>files,cachedRead:async f=>f.body},
    metadataCache:{getFileCache:f=>f.meta,resolvedLinks:fixture.resolvedLinks}},lib.DEFAULTS);
  for(const data of [graph,stress(2000),stress(10000)]){
    for(const flat of [false,true]){
      const start=performance.now();
      const {cache,plan}=compute(data,flat);
      const ms=performance.now()-start;
      console.log(data.nodes.length,flat?'Flat':'3D',cache.frames.length,'frames',ms.toFixed(0),'ms',Buffer.byteLength(JSON.stringify(cache)),'bytes');
      for(const [i,frame] of cache.frames.entries()){
        const a=lib.unpackFrame(frame);
        assert.equal(a.length,plan[i].count*(flat?2:3));
        assert.ok(a.every(Number.isFinite));
        const f=plan[i];
        assert.ok(!f.links || data.edges[f.links-1][1]<f.count);
        assert.ok(!data.edges[f.links] || data.edges[f.links][1]>=f.count);
      }
      if(data===graph){
        const changed={...graph,edges:graph.edges.slice(0,-1)};
        const next=lib.motionPlan(graph.nodes,changed.edges,flat);
        const first=next.findIndex((f,i)=>f.key!==plan[i].key);
        assert.ok(first>plan.length*.8);
        const incremental=compute(changed,flat,cache.frames.slice(0,first));
        assert.deepEqual(incremental.cache,compute(changed,flat).cache);
        console.log('Late link edit reused',first,'of',plan.length);
        const frames=plan.map(({count},i)=>({count,xyz:lib.unpackFrame(cache.frames[i]),
          t:i>plan.length-6?58+.4*(i-(plan.length-6)):data.nodes[count-1].t}));
        const sample=lib.motionTrack({...graph,frames},flat?2:3);
        let max=0,when=0,afterIntro=0;
        const old=new Float32Array(data.nodes.length*3);
        let count=0;
        for(let i=0;i<=1800;i++){
          const t=i/30,prev=count;
          while(count<data.nodes.length && data.nodes[count].t<=t)count++;
          const {coords,width,height}=sample(t,count);
          assert.ok(Number.isFinite(width+height));
          for(let j=0;j<prev*3;j+=3){
            const d=Math.hypot(coords[j]-old[j],coords[j+1]-old[j+1],coords[j+2]-old[j+2])*Math.min(1100/width,660/height);
            if(d>max){max=d;when=t;}
            if(t>=2)afterIntro=Math.max(afterIntro,d);
          }
          old.set(coords);
        }
        console.log('max movement',max,when,afterIntro);
        assert.ok(max<20 && afterIntro<10);
      }
    }
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
