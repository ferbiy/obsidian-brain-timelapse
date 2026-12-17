const fs=require('node:fs');
const assert=require('node:assert/strict');
const api=require('./obsidian.cjs')();
const fixtures=require('./fixtures.cjs');
const source=fs.readFileSync('main.js','utf8');
const {DEFAULTS,findDate,readGraph,solveLayout,changePaths,palette,layoutJob,BrainTimelapse,appLanguage,flatRadius}=new Function('module','require',
  source+'\nreturn {DEFAULTS,findDate,readGraph,solveLayout,changePaths,palette,layoutJob,BrainTimelapse,appLanguage,flatRadius};')({},id=>{
    assert.equal(id,'obsidian');return api;
  });
const today='2026-03-02';
assert.equal(findDate('1999-12-12 2026-03-03 2025-02-29 2000_02_29',today),'2000-02-29');
assert.equal(findDate('20240000/20230230 20230132 2024-01_01 1202002020',today),null);
assert.equal(findDate(20260302,today),today);
assert.equal(findDate(['bad','2019-03-05T05:10Z'],today),'2019-03-05');
assert.equal(findDate('2001-02-01 2000-01-01',today,true),'2000-01-01');
assert.equal(findDate('2017_12_24/20150304.md',today),'2017-12-24');
assert.equal(new Set(Array.from({length:40},(_,i)=>palette(i))).size,40);

const file=(path,body='',frontmatter={},tags=[])=>new api.TFile(path,body,{frontmatter,tags},new Date(2012,5,4).getTime());
function host(files,resolvedLinks={}) {
  return {vault:{getMarkdownFiles:()=>files,cachedRead:async f=>f.body},metadataCache:{resolvedLinks,getFileCache:f=>f.meta}};
}
async function cacheTests(){
  const nodes=Array.from({length:10},(_,i)=>({
    path:(i<5?'A/':'B/')+i+'.md',group:i<5?'A':'B',sub:'',degree:1,ring:false
  }));
  const edges=[[0,1],[2,3],[4,5],[6,7],[8,9]];
  const saved=solveLayout({nodes,edges,positions:{}});
  const run=(nodes,positions)=>layoutJob({nodes,edges},positions,new AbortController().signal);
  assert.equal(await run(nodes,saved),saved);
  const old=nodes[0].path;
  nodes[0].path='B/0.md';
  nodes[0].group='B';
  assert.equal(changePaths(saved,old,nodes[0].path),true);
  const afterMove=await run(nodes,saved);
  const position=afterMove['B/0.md'];
  assert.equal(position[4],'B');
  const distance=(a,b)=>Math.hypot(...a.slice(0,3).map((v,i)=>v-b[i]));
  assert.ok(distance(position,saved['B/6.md'])<distance(position,saved['A/1.md']));
  assert.deepEqual(afterMove['A/1.md'],saved['A/1.md']);
  assert.deepEqual(afterMove['B/6.md'],saved['B/6.md']);
  const files=nodes.map(n=>file(n.path,'',{date:'2020-01-01'},['#'+n.group]));
  const links=Object.fromEntries(edges.map(([a,b])=>[files[a].path,{[files[b].path]:1}]));
  const app=host(files,links);
  const graph=()=>readGraph(app,{...DEFAULTS,groupBy:'tag'});
  const tagged=await layoutJob(await graph(),{},new AbortController().signal);
  files[0].meta.tags=['#A'];
  const retagged=await layoutJob(await graph(),tagged,new AbortController().signal);
  assert.equal(retagged['B/0.md'][4],'#A');
  assert.notDeepEqual(retagged['B/0.md'].slice(0,3),tagged['B/0.md'].slice(0,3));
  assert.deepEqual(retagged['B/6.md'],tagged['B/6.md']);
  const legacy=Object.fromEntries(Object.entries(afterMove).map(([k,p])=>[k,p.slice(0,4)]));
  assert.equal((await run(nodes,legacy))['A/1.md'][4],'A');
}

function checkDiscs(nodes,positions){
  const cells=new Map();
  for(const n of nodes){
    const [x,y,,ring,group]=positions[n.path],r=flatRadius(n);
    assert.ok(Number.isFinite(x) && Number.isFinite(y));
    assert.equal(ring,+n.ring);
    assert.equal(group,n.group);
    const a=Math.floor(x/16),b=Math.floor(y/16);
    for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
      for(const [u,v,s] of cells.get(i*100000+j)||[])assert.ok(Math.hypot(u-x,v-y)>=r+s);
    }
    const id=a*100000+b;
    if(!cells.has(id))cells.set(id,[]);
    cells.get(id).push([x,y,r]);
  }
}

async function flatTests(graph){
  const input={...graph,flat:true,positions:{}};
  const positions=solveLayout(input);
  checkDiscs(graph.nodes,positions);
  assert.deepEqual(solveLayout(input),positions);
  const signal=new AbortController().signal;
  assert.equal(await layoutJob(graph,positions,signal,true),positions);
  // The sparse band must lie entirely outside the core and its group discs.
  const core=graph.nodes.filter(n=>!n.ring).map(n=>positions[n.path]);
  const mid=i=>(Math.min(...core.map(p=>p[i]))+Math.max(...core.map(p=>p[i])))/2;
  const x=mid(0),y=mid(1),d=p=>Math.hypot((p[0]-x)/1.58,p[1]-y);
  const edge=Math.max(...core.map(p=>d(p)+p[2]));
  for(const n of graph.nodes)if(n.ring)assert.ok(d(positions[n.path])-flatRadius(n)>edge);
  const anchors=new Map();
  for(const [u,v,r,,name,cx,cy] of core){
    anchors.set(name,[cx,cy,Math.max(anchors.get(name)?.[2]||0,Math.hypot(u-cx,v-cy)+r)]);
  }
  for(const a of anchors.values())for(const b of anchors.values()){
    if(a!==b)assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])>a[2]+b[2]);
  }
  const j=graph.nodes.findIndex(n=>!n.ring);
  const parent=graph.nodes[j];
  const next={...parent,path:parent.group+'/new.md',degree:1};
  const nodes=[...graph.nodes,next];
  nodes[j]={...parent,degree:parent.degree+1};
  const edges=[...graph.edges,[j,nodes.length-1]];
  const added=await layoutJob({nodes,edges},positions,signal,true);
  checkDiscs(nodes,added);
  for(const n of graph.nodes)assert.deepEqual(added[n.path],positions[n.path]);
  const newGroup=graph.nodes.find(n=>n.group!==parent.group && !n.ring).group;
  next.group=newGroup;
  const moved=await layoutJob({nodes,edges},added,signal,true);
  checkDiscs(nodes,moved);
  assert.notDeepEqual(added[next.path].slice(0,2),moved[next.path].slice(0,2));
}

async function workerTests(){
  const original=global.Worker;
  const nodes=Array.from({length:420},(_,i)=>({path:i+'.md',group:'A',degree:0,ring:false}));
  const input={nodes,edges:[],positions:{}};
  const expected=solveLayout(input);
  let terminated=0;
  try {
    global.Worker=class {constructor(){throw Error('Blocked Blob worker');}};
    const controller=new AbortController();
    const pending=layoutJob(input,{},controller.signal);
    let responsive=false;
    setTimeout(()=>{responsive=true;},0);
    assert.deepEqual(await pending,expected);
    assert.ok(responsive,'The main thread must yield during layout');
    assert.deepEqual(await layoutJob(input,{},controller.signal,true),solveLayout({...input,flat:true}));
    const interrupted=layoutJob(input,{},controller.signal);
    setTimeout(()=>controller.abort(),0);
    assert.equal(await interrupted,null);
    global.Worker=class {
      postMessage(){setTimeout(()=>this.onerror({message:'Execution failed'}),0);}
      terminate(){terminated++;}
    };
    assert.deepEqual(await layoutJob(input,{},new AbortController().signal),expected);
    assert.equal(terminated,1);
  } finally {
    if(original===undefined)delete global.Worker;
    else global.Worker=original;
  }
}

async function lifecycleTests(){
  const files=[file('One.md'),file('Two.md')];
  const app=host(files);
  const handlers=new Map();
  app.vault.on=app.metadataCache.on=(type,fn)=>{handlers.set(type,fn);return ()=>handlers.delete(type);};
  app.workspace={getLeavesOfType:()=>[],onLayoutReady:fn=>fn()};
  const plugin=new BrainTimelapse(app);
  plugin.addRibbonIcon=()=>({});
  await plugin.onload();
  assert.ok(!handlers.has('modify'));
  const view={visible:true,show(g){this.graph=g;}};
  plugin.views=()=>[view];
  const rebuild=async()=>{plugin.stopWork();await plugin.rebuild();};
  files[0].meta=null;
  await rebuild();
  assert.equal(view.graph,undefined);
  assert.equal(plugin.writes,0);
  files[0].meta={links:[{link:'Two'}]};
  await rebuild();
  assert.equal(view.graph,undefined,'Wait for resolution even after file caches arrive');
  assert.equal(plugin.writes,0);
  app.metadataCache.resolvedLinks={'One.md':{'Two.md':1},'Two.md':{}};
  const warm=new BrainTimelapse(app);
  assert.ok(warm.metadataReady(),'A warm start should detect completed resolution');
  assert.equal(plugin.resolved,false);
  handlers.get('resolved')();
  assert.equal(plugin.resolved,true);
  await rebuild();
  assert.deepEqual(view.graph.edges,[[0,1]]);
  assert.equal(plugin.writes,1);
  assert.equal(plugin.saved.positions['One.md'][4],'(root)');
  plugin.flatPositions=solveLayout({...view.graph,positions:{},flat:true});
  handlers.get('rename')({path:'image.png'},'old.png');
  handlers.get('delete')({path:'unused'});
  await rebuild();
  assert.equal(plugin.writes,1,'Unrelated rename/delete must not save data');
  view.visible=false;
  files[0].path='Renamed.md';
  handlers.get('rename')(files[0],'One.md');
  await Promise.resolve();
  assert.equal(plugin.writes,2);
  assert.ok(plugin.saved.positions['Renamed.md']);
  assert.ok(plugin.saved.flatPositions['Renamed.md']);
  assert.ok(!plugin.saved.flatPositions['One.md']);
  assert.ok(!plugin.saved.positions['One.md']);
  handlers.get('delete')(files[1]);
  await Promise.resolve();
  assert.equal(plugin.writes,3);
  assert.ok(!plugin.saved.positions['Two.md']);
  assert.ok(!plugin.saved.flatPositions['Two.md']);
  assert.equal(plugin.timer,null);
  plugin.views=()=>[];
  plugin.cleanups.reverse().forEach(fn=>fn());
  assert.equal(handlers.size,0);
}

function languageTests(){
  const storage=global.localStorage;
  try {
    global.localStorage={getItem:key=>key==='language'?'uk':null};
    api.getLanguage=()=>'en';api.moment={locale:()=>'uk'};
    assert.equal(appLanguage(),'en');
    delete api.getLanguage;
    assert.equal(appLanguage(),'uk');
    api.moment.locale=()=>'en';
    assert.equal(appLanguage(),'en');
    delete api.moment;
    assert.equal(appLanguage(),'uk');
    delete global.localStorage;
    assert.equal(appLanguage(),'en');
  } finally {
    if(storage!==undefined)global.localStorage=storage;
  }
}

async function smoke(){
  languageTests();
  await workerTests();
  await cacheTests();
  await lifecycleTests();
  const files=[
    file('20160101.md','',{date:'2100-02-12',created:'2001-02-03',dates:['2010-03-03']},['#one','#two']),
    file('A/a/2018_01_01.md','2005-01-01'),
    file('B/b.md','---\nupdated: 2000-03-01\n---\n2023-02-03 and 2004-01-01'),
    file('C.md'),file('nested/TEMPLATES/no.md'),file('_templates/no.md'),file('2020-05-01.md')
  ];
  const app=host(files,{
    'C.md':{'C.md':1,'B/b.md':8,'_templates/no.md':1,'image.png':1},
    'B/b.md':{'C.md':1,'20160101.md':2},
    '20160101.md':{'C.md':4}
  });
  const g=await readGraph(app,DEFAULTS);
  assert.deepEqual(g.nodes.map(n=>[n.date,n.approx]),[
    ['2001-02-03',false],['2004-01-01',true],['2012-06-04',true],['2018-01-01',false],['2020-05-01',false]
  ]);
  assert.equal(g.nodes[0].group,'(root)');
  assert.equal(g.nodes[3].sub,'a');
  assert.equal(g.nodes[3].ring,true);
  assert.deepEqual(g.edges,[[0,1],[0,2],[1,2]]);
  assert.ok(g.nodes.every((n,i)=>n.t<58 && (!i || n.t>g.nodes[i-1].t)));
  assert.ok(g.months[1].t>g.months[2].t-g.months[1].t);
  const tags=await readGraph(app,{...DEFAULTS,keys:'dates,created',groupBy:'tag',colors:{'#one':'#ddeeff'}});
  const tagged=tags.nodes.find(n=>n.group==='#one');
  assert.equal(tagged.date,'2010-03-03');assert.equal(tagged.hex,'#ddeeff');
  assert.ok(tags.nodes.some(n=>n.group==='(untagged)'));
  const cached=solveLayout({...g,positions:{}});
  assert.deepEqual(cached,solveLayout({...g,positions:{}}));
  const next=solveLayout({...g,nodes:[...g.nodes,{path:'new.md',group:'(root)',degree:1,ring:false}],edges:[...g.edges,[0,5]],positions:cached});
  for(const key in cached)assert.deepEqual(next[key],cached[key]);
  assert.ok(Math.hypot(...next['new.md'].slice(0,3).map((v,i)=>v-cached['20160101.md'][i]))<.35);
  changePaths(next,'A','D');
  assert.ok(next['D/a/2018_01_01.md']);assert.ok(!next['A/a/2018_01_01.md']);
  changePaths(next,'D',null);assert.ok(!next['D/a/2018_01_01.md']);
  for(const [name,count,links] of [['test-vault-empty',0,0],['test-vault-tiny',5,4],['test-vault',1500,3069]]){
    const fixture=fixtures(name);
    const graph=await readGraph(host(fixture.files.map(f=>new api.TFile(f.path,f.body,f.meta)),fixture.resolvedLinks),DEFAULTS);
    assert.equal(graph.nodes.length,count);assert.equal(graph.edges.length,links);
    if(count===1500){
      await flatTests(graph);
      assert.equal(graph.nodes.filter(n=>n.ring).length,360);
      assert.ok(graph.nodes.filter(n=>n.approx).length>100);
      assert.ok(graph.edges.filter(([,b])=>graph.nodes[b].date>='2025').length>2000);
    }
    const positions=solveLayout({...graph,positions:{}});
    assert.equal(Object.keys(positions).length,count);
    assert.ok(Object.values(positions).every(p=>p.slice(0,3).every(Number.isFinite) && typeof p[4]==='string'));
    assert.deepEqual(solveLayout({...graph,positions}),positions);
  }
  for(const size of [2000,10000]){
    const nodes=Array.from({length:size},(_,i)=>({path:i+'.md',group:String(i%8),sub:String(i%17),degree:4,ring:false}));
    const edges=nodes.flatMap((_,i)=>[[i,(i+8)%size],[i,(i+29)%size]]);
    const start=performance.now();
    const positions=solveLayout({nodes,edges,positions:{}});
    const full=performance.now();
    assert.ok(Object.values(positions).every(p=>p.slice(0,3).every(Number.isFinite) && typeof p[4]==='string'));
    assert.deepEqual(solveLayout({nodes,edges,positions}),positions);
    console.log(size,'notes',edges.length,'edges, full',Math.round(full-start),'ms, cached with assertion',Math.round(performance.now()-full),'ms');
    const begin=performance.now();
    const flat=solveLayout({flat:true,nodes,edges,positions:{}});
    console.log(size,'Flat layout',Math.round(performance.now()-begin),'ms');
    checkDiscs(nodes,flat);
  }
  console.log('Smoke checks passed');
}
smoke().catch(e=>{console.error(e);process.exitCode=1;});
