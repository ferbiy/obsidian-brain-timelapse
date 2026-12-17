const fs=require('node:fs');
const assert=require('node:assert/strict');
const api=require('./obsidian.cjs')();
const fixtures=require('./fixtures.cjs');
const source=fs.readFileSync('main.js','utf8');
const {DEFAULTS,findDate,readGraph,motionPlan,motionSteps,changePaths,palette,motionJob,BrainTimelapse,appLanguage,motionTrack}=new Function('module','require',
  source+'\nreturn {DEFAULTS,findDate,readGraph,motionPlan,motionSteps,changePaths,palette,motionJob,BrainTimelapse,appLanguage,motionTrack};')({},id=>{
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
  const files=Array.from({length:10},(_,i)=>file((i<5?'A/':'B/')+i+'.md','',{date:'2020-01-01'},[i<5?'#A':'#B']));
  const app=host(files);
  for(const [i,f] of files.entries())app.metadataCache.resolvedLinks[f.path]={[files[(i+1)%10].path]:1};
  const signal=new AbortController().signal;
  for(const flat of [false,true]){
    const graph=await readGraph(app,DEFAULTS);
    const cold=await motionJob(graph,null,signal,flat);
    const warm=await motionJob(graph,cold.cache,signal,flat);
    assert.equal(warm.reused,cold.frames.length);
    assert.equal(warm.cache,cold.cache);
    assert.deepEqual(warm.frames,cold.frames);
    graph.nodes[7].path='A/7.md';graph.nodes[7].group='A';
    const moved=await motionJob(graph,cold.cache,signal,flat);
    assert.ok(moved.reused>0 && moved.reused<cold.frames.length);
    assert.deepEqual(moved.frames,(await motionJob(graph,null,signal,flat)).frames);
    // A linked neighbour in another folder can now be closer than an
    // unrelated note in the same folder. Check the actual cache transition.
    const last=moved.frames.at(-1).xyz;
    assert.notDeepEqual(last,cold.frames.at(-1).xyz);
    assert.ok(last.every(Number.isFinite));
    const tagged=()=>readGraph(app,{...DEFAULTS,groupBy:'tag'});
    const tags=await motionJob(await tagged(),null,signal,flat);
    files[8].meta.tags=['#A'];
    const retagged=await motionJob(await tagged(),tags.cache,signal,flat);
    assert.ok(retagged.reused>0 && retagged.reused<tags.frames.length);
    assert.notDeepEqual(retagged.frames.at(-1).xyz,tags.frames.at(-1).xyz);
    files[8].meta.tags=['#B'];
  }
}

async function workerTests(){
  const original=global.Worker;
  const nodes=Array.from({length:420},(_,i)=>({path:i+'.md',group:'A',date:'2020-01-01',t:i/8,degree:0,source:-1,ring:false}));
  const input={nodes,edges:[]};
  function solve(flat){
    const steps=motionSteps({...input,flat,prefix:[],plan:motionPlan(nodes,[],flat)});
    let s;
    do{s=steps.next();}while(!s.done);
    return s.value;
  }
  let terminated=0;
  try {
    global.Worker=class {constructor(){throw Error('Blocked Blob worker');}};
    const controller=new AbortController(),progress=[];
    const pending=motionJob(input,null,controller.signal,false,n=>progress.push(n));
    let responsive=false;
    setTimeout(()=>{responsive=true;},0);
    const result=await pending;
    assert.ok(responsive,'The main thread must yield during layout');
    assert.equal(progress[0],0);assert.equal(progress.at(-1),1);
    assert.deepEqual(result.cache,solve(false));
    assert.deepEqual((await motionJob(input,null,controller.signal,true)).cache,solve(true));
    const interrupted=motionJob(input,null,controller.signal,false);
    setTimeout(()=>controller.abort(),0);
    assert.equal(await interrupted,null);
    global.Worker=class {
      postMessage(){setTimeout(()=>this.onerror({message:'Execution failed'}),0);}
      terminate(){terminated++;}
    };
    assert.deepEqual((await motionJob(input,null,new AbortController().signal,false)).cache,result.cache);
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
  plugin.flatPositions=structuredClone(plugin.positions);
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
  const next=Object.fromEntries(g.nodes.map(n=>[n.path,[1,2,3,+n.ring,n.group]]));
  changePaths(next,'A','D');
  assert.ok(next['D/a/2018_01_01.md']);assert.ok(!next['A/a/2018_01_01.md']);
  changePaths(next,'D',null);assert.ok(!next['D/a/2018_01_01.md']);
  for(const [name,count,links] of [['test-vault-empty',0,0],['test-vault-tiny',5,4],['test-vault',1500,3069]]){
    const fixture=fixtures(name);
    const graph=await readGraph(host(fixture.files.map(f=>new api.TFile(f.path,f.body,f.meta)),fixture.resolvedLinks),DEFAULTS);
    assert.equal(graph.nodes.length,count);assert.equal(graph.edges.length,links);
    if(count===1500){

      assert.equal(graph.nodes.filter(n=>n.ring).length,360);
      assert.ok(graph.nodes.filter(n=>n.approx).length>100);
      assert.ok(graph.edges.filter(([,b])=>graph.nodes[b].date>='2025').length>2000);
    }
    for(const flat of [false,true]){
      const signal=new AbortController().signal;
      const result=await motionJob(graph,null,signal,flat);
      assert.equal(result.frames.at(-1)?.count||0,count);
      if(!count)continue;
      const sample=motionTrack({...graph,frames:result.frames},flat?2:3);
      assert.ok(sample(60,count).coords.every(Number.isFinite));
      assert.ok(result.frames.every((f,i)=>!i || f.t>result.frames[i-1].t));
      if(count===1500){
        const nodes=[...graph.nodes,{...graph.nodes.at(-1),path:'added.md',t:57.999,linkT:59.249,source:1}];
        const edges=[...graph.edges,[1,count]];
        const added=await motionJob({nodes,edges},result.cache,signal,flat);
        assert.ok(added.reused>=result.frames.length*.90 && added.reused<result.frames.length);
        assert.deepEqual(added.frames.slice(0,added.reused),result.frames.slice(0,added.reused));
      }
    }
  }
  console.log('Smoke checks passed');
}
smoke().catch(e=>{console.error(e);process.exitCode=1;});
