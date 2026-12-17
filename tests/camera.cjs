const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const run=require('./browser.cjs');

async function views(page){
  const cases=[
    ['far',0,0,3.35,-143,64],
    ['close',0,0,.28,-110,-140],
    ['top',0,400,2.95,-143,80],
    ['low',0,-200,1.65,-143,24],
    ['behind',Math.PI,0,1.85,-143,0]
  ];
  for(const [name,yaw,dy,zoom,px,py] of cases){
    const jpg=await page.evaluate(([name,yaw,dy,zoom,px,py])=>{
      const {scene}=view.player;
      scene.reset();scene.place(60);
      scene.orbit(yaw/.007,dy,Math.log(zoom)/.0016,...(name==='close'?[840,590]:[]));
      scene.orbit(px,py,0,undefined,undefined,true);
      scene.paint(60);
      return document.querySelector('.bt-scene').toDataURL('image/jpeg',.94);
    },[name,yaw,dy,zoom,px,py]);
    fs.writeFileSync('docs/screenshots/potential-'+name+'.jpg',Buffer.from(jpg.split(',')[1],'base64'));
  }
}

// Compare every sampled visible center with the file picked there. For
// frozen exports compare in height-relative units around the frame center.
function geometry(style){
  const {scene,graph}=view.player;
  const check=(ok,message)=>{if(!ok)throw Error(style+' '+message);};
  const points=()=>graph.nodes.map((_,i)=>scene.screenPoint(i));
  const inside=([x,y])=>x>0 && x<innerWidth && y>0 && y<innerHeight;
  const state=()=>JSON.stringify(scene.cameraState());
  const distance=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
  const home=()=>{scene.reset();scene.place(60);};
  const rotate=(yaw,dy=0)=>{scene.orbit(yaw/.007,dy);scene.place(60);};
  const zoom=(factor,anchor)=>{scene.orbit(0,0,Math.log(factor)/.0016,...(anchor||[]).slice(0,2));scene.place(60);};
  let hits=0;
  function verify(){
    const visible=[];
    for(const [i,p] of points().entries()){
      if(!p)continue;
      check(p.every(Number.isFinite),'invalid projection');
      if(!inside(p))continue;
      visible.push(i);
      if(visible.length%13===1){
        check(scene.pick(p[0],p[1])?.path===graph.nodes[i].path,'wrong pick '+i);
        hits++;
      }
    }
    check(visible.length,'nothing visible');
    return visible.length;
  }
  home();
  const original=points();
  rotate(Math.PI);verify();
  check(original.some((p,i)=>distance(p,scene.screenPoint(i))>100),'rear view');
  rotate(Math.PI);
  check(original.every((p,i)=>distance(p,scene.screenPoint(i))<.01),'full turn');
  home();zoom(100);
  check(scene.cameraState().zoom===6,'far stop');
  const far=verify();
  check(far===graph.nodes.length,'overview cut off '+far);
  for(const tilt of [-1000,1000]){
    rotate(1.3,tilt);
    verify();
    if(style==='potential'){
      const {elevation}=scene.cameraState().view;
      check(tilt<0?elevation<.1:elevation>1.55,'elevation range');
      check(points().every(([x,y])=>x>60 && x<innerWidth-60 && y>60 && y<innerHeight-60),'margin');
    }
  }
  home();
  const index=original.reduce((i,p,j)=>distance(p,[830,560])<distance(original[i],[830,560])?j:i,0);
  zoom(.001,original[index]);
  check(scene.cameraState().zoom===.065,'near stop');
  const close=verify();
  check(close<far/3,'zoom in');
  if(style==='potential')check(distance(scene.screenPoint(index),original[index])<.01,'anchor drift');
  home();rotate(1.17,35);zoom(.76);
  const p=scene.screenPoint(index);
  scene.orbit(55,-38,0,undefined,undefined,true);scene.place(60);
  check(distance([p[0]+55,p[1]-38],scene.screenPoint(index))<.02,'pan');
  verify();
  const locked=state();
  scene.place(8);scene.place(42);scene.setGraph(graph);scene.place(60);
  check(locked===state(),'manual camera changed');
  const live=points(),snapshot=scene.cameraState();
  const stage=document.createElement('div');
  stage.className='bt-view bt-offscreen';
  document.body.append(stage);
  const canvas=stage.appendChild(document.createElement('canvas'));
  canvas.className='bt-scene';
  const output=makeScene(canvas,graph,'high',style,true,{width:960,height:540,pad:0});
  output.freeze(snapshot,60);
  home();
  output.place(17);output.place(60);
  let error=0;
  for(let i=0;i<live.length;i++){
    const [x,y]=live[i],target=[(x-innerWidth/2)*1080/innerHeight+960,y*1080/innerHeight];
    error=Math.max(error,distance(target,output.screenPoint(i)));
  }
  output.dispose();stage.remove();
  check(error<.035,'export mismatch '+error);
  check(original.every((p,i)=>distance(p,scene.screenPoint(i))<.01),'reset');
  return {style,far,close,hits,error};
}

// With matching aspect ratio and resolution the actual export compositor
// should reproduce the preview canvas, including wells, grid and links.
async function frozenPixels(page){
  await page.setViewportSize({width:1280,height:720});
  const identical=await page.evaluate(()=>{
    const {scene,graph,style}=view.player;
    view.player.resize();
    scene.reset();scene.place(60);
    scene.orbit(345,71,-230);
    scene.orbit(-48,37,0,undefined,undefined,true);
    scene.paint(60);
    const reference=document.createElement('canvas');
    reference.width=1280;reference.height=720;
    reference.getContext('2d',{alpha:false}).drawImage(document.querySelector('.bt-scene'),0,0);
    const options={camera:'frozen',state:scene.cameraState(),time:60,
      date:true,legend:true,counts:true,axis:true,titles:true,names:true};
    const output=exportSurface(document,graph,style,720,options,plugin.tr);
    try{return output.seek(60).toDataURL()===reference.toDataURL();}
    finally{output.close();scene.reset();scene.paint(60);}
  });
  assert.ok(identical,'frozen Potential pixels differ from the live view');
  await page.setViewportSize({width:1440,height:900});
  await page.evaluate(()=>view.player.resize());
}

async function gestures(page){
  const canvas=page.locator('.bt-scene');
  const camera=()=>page.evaluate(()=>view.player.scene.cameraState());
  const mouse=page.mouse;
  const ready=zoom=>page.waitForFunction(z=>Math.abs(view.player.scene.cameraState().zoom-z)<1e-8,zoom);
  const initial=await camera();
  await mouse.move(840,550);
  await mouse.wheel(0,-100);
  await ready(Math.exp(-.16));
  for(const [deltaY,deltaMode,ctrlKey,expected] of [[-2,1,false,-.2176],[-4,0,true,-.2576],[.5,0,false,-.2568]]){
    const prevented=await canvas.evaluate((el,options)=>!el.dispatchEvent(new WheelEvent('wheel',{
      ...options,cancelable:true,clientX:840,clientY:550
    })),{deltaY,deltaMode,ctrlKey});
    assert.ok(prevented);
    await ready(Math.exp(expected));
  }
  for(const button of ['right','left']){
    const before=await camera();
    if(button==='left')await page.keyboard.down('Shift');
    await mouse.move(840,550);await mouse.down({button});
    await mouse.move(893,579);await mouse.up({button});
    if(button==='left')await page.keyboard.up('Shift');
    const after=await camera();
    assert.deepEqual(after.view,before.view);
    assert.ok(Math.abs(after.panX-before.panX-53*1.2)<.01 && Math.abs(after.panY-before.panY-29*1.2)<.01);
  }
  await mouse.move(850,500);await mouse.down();await mouse.move(948,540);await mouse.up();
  const locked=await camera();
  assert.ok(Math.abs(locked.view.yaw-initial.view.yaw-.686)<1e-6);
  assert.ok(!await page.evaluate(()=>window.opened));
  // Restart from the final frame, then refresh live data during playback.
  await page.click('.bt-play');
  await page.waitForFunction(()=>view.player.state().time>0 && view.player.state().time<60);
  await page.evaluate(()=>{
    const file=new api.TFile('Atlas/Extra.md','',{frontmatter:{date:'2025-11-30'}});
    plugin.app.vault.getMarkdownFiles().push(file);
    handlers.get('create')(file);
  });
  await page.waitForFunction(()=>view.player.graph.nodes.length===1501);
  await page.click('.bt-play');
  assert.deepEqual(await camera(),locked);
  await page.evaluate(()=>view.player.seek(60));
  await page.click('.bt-camera');
  assert.ok(!await page.locator('.bt-camera').evaluate(b=>b.classList.contains('bt-free')));
  assert.equal((await camera()).zoom,1);
  await mouse.move(800,450);await mouse.wheel(0,1600);await ready(6);
  const [x,y,path,title]=await page.evaluate(()=>{
    const {scene}=view.player;
    const [x,y]=scene.screenPoint(10).map(Math.round);
    const n=scene.pick(x,y);
    return [x,y,n.path,n.title];
  });
  await mouse.move(x,y);
  assert.equal(await page.textContent('.bt-tooltip'),title);
  await mouse.click(x,y);
  assert.equal(await page.evaluate(()=>window.opened),path);
}
async function check(page){
  if(process.argv.includes('--stills'))await views(page);
  for(const style of ['potential','modes','collapse','classic','constellation','wow']){
    await page.selectOption('.bt-style',style);
    await page.waitForFunction(s=>view.player.style===s,style);
    console.log(await page.evaluate(geometry,style));
  }
  await page.selectOption('.bt-style','potential');
  await page.waitForFunction(()=>view.player.style==='potential');
  await frozenPixels(page);
  await gestures(page);
  console.log('Wheel, pinch, right and Shift pan, playback, live edits, reset and click passed');
}
(async()=>{
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{await run(browser,'test-vault',1500,false,check);}
  finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
