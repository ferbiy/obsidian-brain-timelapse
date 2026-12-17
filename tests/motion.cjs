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
  const plan=lib.motionPlan(graph.nodes,graph.edges,flat,graph);
  const it=lib.motionSteps({...graph,flat,prefix,plan});
  let s;
  do{s=it.next();}while(!s.done);
  return {cache:s.value,plan};
}
(async()=>{
  const files=fixture.files.map(f=>new api.TFile(f.path,f.body,f.meta));
  const graph=await lib.readGraph({vault:{getMarkdownFiles:()=>files,cachedRead:async f=>f.body},
    metadataCache:{getFileCache:f=>f.meta,resolvedLinks:fixture.resolvedLinks}},lib.DEFAULTS);
  const levels=[.5,1,2];
  const gaps=[[],[]];
  for(const data of [...levels.map(groupSpacing=>({...graph,groupSpacing})),stress(2000),stress(10000)]){
    if(data.groupSpacing)console.log('Group spacing',data.groupSpacing);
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
        if(f.links)assert.ok(data.nodes[data.edges[f.links-1][1]].linkT<=f.t);
        if(data.edges[f.links])assert.ok(data.nodes[data.edges[f.links][1]].linkT>f.t);
      }
      if(data.groupSpacing){
        const graph=data;
        const changed={...graph,edges:graph.edges.slice(0,-1)};
        const next=lib.motionPlan(graph.nodes,changed.edges,flat,changed);
        const first=next.findIndex((f,i)=>f.key!==plan[i].key);
        assert.ok(first>plan.length*.8);
        const incremental=compute(changed,flat,cache.frames.slice(0,first));
        assert.deepEqual(incremental.cache,compute(changed,flat).cache);
        console.log('Late link edit reused',first,'of',plan.length);
        const frames=plan.map((key,i)=>({...key,xyz:lib.unpackFrame(cache.frames[i])}));
        const sample=lib.motionTrack({...graph,frames},flat?2:3);
        gaps[+flat].push(measure({...graph,frames},sample));
        compareSprings(graph,flat,plan,frames,cache);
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
        assert.ok(max<20 && afterIntro<20);
      }
    }
  }
  for(const [i,[low,mid,high]] of gaps.entries()){
    // Same core-gap metric on the 0.4.0 layout before the spacing adjustment.
    const previous=[28.8213,36.3634][i];
    assert.ok(mid/previous>1.3 && mid/previous<1.4);
    console.log('Median group gaps',low,mid,high);
    assert.ok(low<mid && mid<high);
  }
})().catch(err=>{console.error(err);process.exitCode=1;});

function median(list){
  list.sort((a,b)=>a-b);
  return (list[list.length>>1]+list[(list.length-1)>>1])/2;
}
function measure({nodes,edges,groups},sample){
  const at=t=>sample(t,nodes.filter(n=>n.t<=t).length).coords.slice();
  const dist=(a,i,b,j)=>Math.hypot(a[3*i]-b[3*j],a[3*i+1]-b[3*j+1],a[3*i+2]-b[3*j+2]);
  const final=at(60);
  let diameter=0;
  for(let i=0;i<nodes.length;i++)for(let j=0;j<i;j++)diameter=Math.max(diameter,dist(final,i,final,j));
  const contraction=[],cross=[],travel=[];
  let e=0;
  for(const [i,n] of nodes.entries()){
    travel.push(dist(at(n.t),i,final,i)/diameter);
    if(edges[e]?.[1]!==i)continue;
    assert.ok(n.linkT>n.t && n.linkT<=58);
    const start=at(n.linkT),end=at(n.linkT+2);
    while(edges[e]?.[1]===i){
      const [j]=edges[e++];
      const fraction=1-dist(end,i,end,j)/dist(start,i,start,j);
      assert.ok(Number.isFinite(fraction));
      contraction.push(fraction);
      if(nodes[j].group!==n.group)cross.push(fraction);
    }
  }
  assert.equal(contraction.length,edges.length);
  const clouds=groups.map(g=>nodes.flatMap((n,i)=>n.group===g.name && !n.ring?[i]:[])).filter(ix=>ix.length);
  function centre(indices,xyz){
    return [0,1,2].map(d=>indices.reduce((v,i)=>v+xyz[i*3+d],0)/indices.length);
  }
  const centroids=clouds.map(ix=>centre(ix,final));
  const early=at(5);
  const drift=clouds.map((ix,k)=>dist(centre(ix.filter(i=>nodes[i].t<=5),early),0,centroids[k],0)/diameter);
  const shape=organic(centroids);
  const stats={links:e,contraction:median(contraction),cross:median(cross),travel:median(travel),drift:median(drift),...shape};
  console.log(stats);
  assert.ok(stats.contraction>=.30 && stats.travel>=.15 && stats.drift>=.10);
  assert.ok(stats.aspect>1.1 && stats.aspect<2.8 && stats.fill<.90 && stats.fill>.40);
  assert.ok(stats.alignment<.65 && stats.axes<.4);
  // Typical core boundary is the median planar radius, excluding the ring.
  const radius=clouds.map((ix,k)=>median(ix.map(i=>Math.hypot(
    final[3*i]-centroids[k][0],final[3*i+1]-centroids[k][1]))));
  return median(centroids.map(([x,y],i)=>Math.min(...centroids.map(([a,b],j)=>
    i===j?Infinity:Math.hypot(x-a,y-b)-radius[i]-radius[j]))));
}

// Measure the convex hull of group centres without the enclosing sparse
// annulus. Fourfold/sixfold/eightfold angle concentration detects rotated
// square, triangular and diagonal arrangements as well as axis alignment.
function organic(points){
  const p=points.slice().sort((a,b)=>a[0]-b[0]);
  const range=i=>Math.max(...p.map(v=>v[i]))-Math.min(...p.map(v=>v[i]));
  const turn=([a,b],[x,y],[u,v])=>(x-a)*(v-b)-(u-a)*(y-b);
  function chain(list){
    const stack=[];
    for(const v of list){
      while(stack.length>=2 && turn(stack.at(-2),stack.at(-1),v)<=0)stack.pop();
      stack.push(v);
    }
    stack.pop();
    return stack;
  }
  const hull=[...chain(p),...chain(p.slice().reverse())];
  const area=hull.reduce((sum,v,i)=>sum+turn([0,0],v,hull[(i+1)%hull.length]),0)/2;
  const angles=p.flatMap(([x,y],i)=>p.slice(i+1).map(([a,b])=>Math.atan2(y-b,x-a)));
  const alignment=Math.max(...[4,6,8].map(n=>Math.hypot(...[Math.cos,Math.sin].map(fn=>
    angles.reduce((sum,a)=>sum+fn(n*a),0)/angles.length))));
  return {aspect:range(0)/range(1),fill:area/(range(0)*range(1)),alignment,
    axes:angles.filter(a=>Math.abs(Math.sin(2*a))<Math.sin(Math.PI/18)).length/angles.length};
}

// Replay the same particle states with new springs held back. This isolates
// the link force from changes due to initial momentum, gravity or camera fit.
function compareSprings(graph,flat,plan,frames,cache){
  const dim=flat?2:3;
  const normal=[],held=[];
  for(const time of [12,22,32,42,52]){
    const a=plan.findIndex(key=>key.t>=time);
    const b=plan.findIndex(key=>key.t>=plan[a].t+2);
    const prefix=cache.frames.slice(0,a+1);
    const control=plan.slice(0,b+1).map((key,i)=>i<=a?key:{...key,links:plan[a].links});
    const it=lib.motionSteps({...graph,flat,plan:control,prefix});
    let step;
    do{step=it.next();}while(!step.done);
    const baseline=lib.unpackFrame(step.value.frames[b]);
    for(let i=plan[a].links;i<plan[a+1].links;i++){
      const [u,v]=graph.edges[i];
      if(v>=plan[a].count)continue;
      const distance=p=>Math.hypot(...Array.from({length:dim},(_,k)=>p[u*dim+k]-p[v*dim+k]));
      const initial=distance(frames[a].xyz);
      normal.push(1-distance(frames[b].xyz)/initial);
      held.push(1-distance(baseline)/initial);
    }
  }
  console.log('Spring comparison',normal.length,median(normal),median(held));
  assert.ok(normal.length>30 && median(normal)>median(held)+.15);
}
