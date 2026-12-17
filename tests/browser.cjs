const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const mock=require('./obsidian.cjs');
const fixtures=require('./fixtures.cjs');

function stress(count) {
  const resolvedLinks={};
  const path=i=>'Group '+(i%8)+'/Study '+i+'.md';
  const files=Array.from({length:count},(_,i)=>{
    resolvedLinks[path(i)]={[path((i+8)%count)]:1,[path((i+29)%count)]:1};
    return {path:path(i),meta:{frontmatter:{date:'2020-01-01'}}};
  });
  return {files,resolvedLinks};
}

// Check the actual projected circles, including control margins and all
// close pairs. A spatial hash keeps this inexpensive at 10,000 notes.
async function checkFlat(page){
  const result=await page.evaluate(()=>{
    const box=cls=>document.querySelector('.bt-'+cls).getBoundingClientRect();
    const avoid=['legend','info','controls','corner'].map(box);
    const cells=new Map(),canvas=box('scene');
    let overlaps=0,clipped=0,smallest=Infinity;
    for(let i=0;i<view.player.graph.nodes.length;i++){
      const [x,y,r]=view.player.scene.screenPoint(i);
      if(!(r>0 && x-r>0 && x+r<canvas.width && y-r>0 && y+r<canvas.height) ||
        avoid.some(b=>x+r>b.left && x-r<b.right && y+r>b.top && y-r<b.bottom))clipped++;
      smallest=Math.min(smallest,r);
      const a=Math.floor(x/32),b=Math.floor(y/32);
      for(let j=a-1;j<=a+1;j++)for(let k=b-1;k<=b+1;k++){
        for(const [u,v,s] of cells.get(j*10000+k)||[])if(Math.hypot(u-x,v-y)<r+s)overlaps++;
      }
      const id=a*10000+b;
      if(!cells.has(id))cells.set(id,[]);
      cells.get(id).push([x,y,r]);
    }
    return {overlaps,clipped,smallest};
  });
  console.log('Flat fit',result);
  assert.equal(result.overlaps,0);
  assert.equal(result.clipped,0);
}

async function run(browser,folder,count,fallback=false,compare=null) {
  const page=await browser.newPage({viewport:{width:1440,height:900},offline:true});
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(e.message);});
  page.on('console',e=>{if(e.type()==='error'||e.text().includes('INVALID'))errors.push(e.text());});
  page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('Unexpected request');});
  // A local file gives WebCodecs a secure context without any server.
  if(compare?.needsCodecs)await page.goto(require('node:url').pathToFileURL('manifest.json').href);
  await page.setContent('<!doctype html><html lang="en"><style>body{margin:0}main{width:100vw;height:100vh}</style><main></main></html>');
  await page.addStyleTag({path:'styles.css'});
  await page.addScriptTag({content:'const module={}; const api=('+mock.toString()+')(); const require=()=>api;\n'+fs.readFileSync('main.js','utf8')});
  await page.evaluate(async ({data,fallback})=>{
    // Exercise the host DOM helpers as well as native DOM fallbacks.
    if(!fallback){
      HTMLElement.prototype.empty=function(){this.replaceChildren();};
      HTMLElement.prototype.createEl=function(tag,options={}){
        const el=this.ownerDocument.createElement(tag);
        if(options.cls)el.classList.add(options.cls);
        this.append(el);
        return el;
      };
      HTMLElement.prototype.createDiv=function(opts){return this.createEl('div',opts);};
    }
    window.workerResponses=0;
    const NativeWorker=window.Worker;
    window.Worker=class extends NativeWorker {
      constructor(...args){
        super(...args);
        this.addEventListener('message',e=>{if(typeof e.data.progress==='number')window.progressEvents=(window.progressEvents||0)+1;else window.workerResponses++;});
      }
    };
    if(fallback){
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args);};
    }
    const files=data.files.map(f=>new api.TFile(f.path,f.body,f.meta));
    const handlers=new Map();
    const on=(name,fn)=>{handlers.set(name,fn);return ()=>handlers.delete(name);};
    window.reads=0;
    const app={
      vault:{on,getMarkdownFiles:()=>{window.reads++;return files;},getAbstractFileByPath:p=>files.find(f=>f.path===p),cachedRead:async f=>f.body},
      metadataCache:{on,getFileCache:f=>f.meta,resolvedLinks:data.resolvedLinks},
      workspace:{onLayoutReady:f=>f(),getLeavesOfType:()=>window.view?[leaf]:[],getLeaf:()=>leaf,revealLeaf:async()=>{}}
    };
    const leaf={app,openFile:async f=>{window.opened=f.path;},async setViewState(){
      this.view=window.view=plugin.make(this);
      await view.onOpen();
    }};
    window.handlers=handlers;
    window.plugin=new module.exports(app);
    await plugin.onload();
    await plugin.commands['open-graph-timelapse'].callback();
  },{data:folder?fixtures(folder):stress(count),fallback});
  const wait=async fn=>{try{await page.waitForFunction(fn,null,{timeout:30000});}catch(e){throw Error(errors.join('\n')+'\n'+await page.locator('main').innerText()+' '+e.message);}};
  await wait(()=>window.view.player || document.querySelector('.bt-message')?.textContent.startsWith('No Markdown'));
  assert.equal(await page.evaluate(()=>Object.keys(plugin.saved?.positions||{}).length),count);
  if(count){
    assert.equal(await page.evaluate(()=>window.workerResponses),1);
    const mode=await page.evaluate(()=>view.player.scene.mode);
    console.log(folder||'Synthetic stress graph',mode,await page.locator('.bt-stats').innerText());
    assert.ok(fallback?mode==='Canvas 2D':mode.startsWith('WebGL2'),errors.join('\n'));
    const seek=async seconds=>page.evaluate(seconds=>{
      const s=document.querySelector('.bt-slider');s.value=seconds;s.dispatchEvent(new Event('input'));
    },seconds);
    if(compare){
      await compare(page,seek,checkFlat);
      await page.evaluate(async()=>{await view.onClose();plugin.cleanups.reverse().forEach(fn=>fn());});
      assert.deepEqual(errors,[]);
      await page.close();
      return;
    }
    if(count===1500){
      assert.equal(await page.locator('.bt-stats strong').last().textContent(),'3,069');
      assert.equal(await page.locator('.bt-group').count(),8);
      assert.equal(await page.inputValue('.bt-style'),'potential');
      if(!process.argv.includes('--no-media'))await page.screenshot({path:'docs/screenshots/potential.png'});
      await seek(14);
      await seek(49);
      await page.locator('.bt-group').nth(5).click();
      await page.mouse.move(840,390);await page.mouse.down();await page.mouse.move(946,420);await page.mouse.up();
      await page.mouse.move(10,10);
      await page.locator('.bt-group').nth(5).click();
      await page.locator('.bt-camera').click();
      await page.selectOption('.bt-quality','low');
      await seek(60);
    }
    if(!folder){
      assert.equal(await page.locator('.bt-stats strong').last().textContent(),(count*2).toLocaleString('en'));
      await page.selectOption('.bt-quality','low');
      await seek(30);
      await seek(59);
      await page.evaluate(()=>document.querySelector('canvas').getContext('webgl2').finish());
      await page.selectOption('.bt-style','flat');
      await wait(()=>document.querySelector('.bt-view').dataset.style==='flat');
      await seek(60);
      await checkFlat(page);
      assert.equal(await page.evaluate(()=>Object.keys(plugin.saved.flatPositions).length),count);
      if(process.env.FLAT_PREVIEWS)await page.screenshot({path:process.env.FLAT_PREVIEWS+'/flat-'+count+'.png'});
      await page.selectOption('.bt-style','classic');
      await wait(()=>document.querySelector('.bt-view').dataset.style==='classic');
      assert.equal(await page.evaluate(()=>window.workerResponses),2);
    }
    const [x,y]=await page.evaluate(()=>view.player.scene.screenPoint(0));
    await page.mouse.move(x,y);
    await wait(()=>!document.querySelector('.bt-tooltip').hidden);
    const title=await page.locator('.bt-tooltip').textContent();
    await page.mouse.click(x,y);
    assert.ok((await page.evaluate(()=>window.opened)).endsWith(title+'.md'));
    await seek(1);
    await page.locator('.bt-play').click();
    await wait(()=>view.player.state().time>1.05);
    await page.evaluate(()=>document.querySelector('main').style.display='none');
    await wait(()=>!view.player.state().visible);
    const paused=await page.evaluate(()=>view.player.state().time);
    const before=await page.evaluate(()=>{
      handlers.get('changed')();
      return window.reads;
    });
    await page.waitForTimeout(420);
    assert.equal(await page.evaluate(()=>window.reads),before);
    assert.equal(await page.evaluate(()=>view.player.state().time),paused);
    await page.evaluate(()=>document.querySelector('main').style.display='');
    await page.waitForFunction(t=>view.player.state().time>t,paused);
    await page.waitForFunction(n=>window.reads>n,before);
    await page.locator('.bt-play').click();
    if(count===5){
      // Exercise the transparent sky legend and restore this saved style on reload.
      await page.selectOption('.bt-style','classic');
      await wait(()=>view.player.style==='classic');
      await page.evaluate(()=>{
        window.firstCanvas=document.querySelector('canvas');
        window.firstScene=view.player.scene;
        window.savedReads=window.reads;
        window.savedWrites=plugin.writes;
        for(const color of ['#ffcc11','#111111','#ffaa11'])plugin.configure('colors',{Atlas:color});
      });
      await wait(()=>document.querySelector('.bt-dot').style.getPropertyValue('--bt-dot')==='#ffaa11');
      assert.ok(await page.evaluate(()=>window.firstScene===view.player.scene && document.querySelector('canvas')===window.firstCanvas &&
        window.reads===window.savedReads && plugin.writes===window.savedWrites+1));
      const themed=await page.evaluate(()=>{
        const css=document.body.style;
        css.setProperty('--background-primary','#ffffff');
        css.setProperty('--background-secondary','#f0f0f0');
        css.setProperty('--text-normal','#102030');
        css.setProperty('--interactive-accent','#306090');
        const style=s=>getComputedStyle(document.querySelector(s));
        return [style('.bt-quality').color,style('.bt-play').backgroundColor,style('.bt-tooltip').backgroundColor,
          style('.bt-legend').backgroundColor];
      });
      assert.deepEqual(themed.slice(0,3),['rgb(16, 32, 48)','rgb(48, 96, 144)','rgb(240, 240, 240)']);
      assert.equal(themed[3],'rgba(0, 0, 0, 0)'); // The sky legend has no panel.
      await page.evaluate(()=>plugin.configure('language','uk'));
      await wait(()=>document.querySelector('.bt-key')?.textContent.includes('приблизна'));
      await page.evaluate(()=>{
        window.firstCanvas=document.querySelector('canvas');
        window.firstScene=view.player.scene;
        window.startTime=view.player.state().time;
        document.querySelector('.bt-play').click();
        const f=new api.TFile('New <b>note.md','',{frontmatter:{date:'2001-04-04'}});
        plugin.app.vault.getMarkdownFiles().push(f);
        handlers.get('create')(f);
      });
      await wait(()=>Object.keys(plugin.saved.positions).length===6);
      assert.ok(await page.evaluate(()=>window.firstScene===view.player.scene && document.querySelector('canvas')===window.firstCanvas &&
        view.player.state().time>=window.startTime && view.player.state().playing));
      await seek(60);
      const point=await page.evaluate(()=>view.player.scene.screenPoint(0));
      await page.mouse.move(point[0],point[1]);
      await wait(()=>document.querySelector('.bt-tooltip').textContent==='New <b>note');
      assert.equal(await page.locator('.bt-tooltip b').count(),0);
      await page.evaluate(()=>{
        const file=plugin.app.vault.getMarkdownFiles().at(-1),old=file.path;
        file.path='Moved.md';handlers.get('rename')(file,old);
      });
      await wait(()=>!!plugin.saved.positions['Moved.md']);
      await page.evaluate(()=>handlers.get('delete')(plugin.app.vault.getMarkdownFiles().pop()));
      await wait(()=>Object.keys(plugin.saved.positions).length===5);
      await page.evaluate(()=>plugin.commands['recompute-layout'].callback());
      await wait(()=>!plugin.full);
      if(!fallback){
        await page.evaluate(()=>{
          window.loss=document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
          window.lossTime=view.player.state().time;
          loss.loseContext();
        });
        await wait(()=>view.player.scene.mode==='Canvas 2D');
        await page.evaluate(()=>loss.restoreContext());
        await wait(()=>view.player.scene.mode.startsWith('WebGL2'));
        assert.ok(await page.evaluate(()=>document.querySelector('canvas')===window.firstCanvas &&
          !document.querySelector('.bt-backup') && view.player.state().time===window.lossTime));
      }
      if(!fallback)assert.equal(await page.evaluate(()=>document.querySelector('canvas').getContext('webgl2').getError()),0);
      if(fallback){
        for(const style of ['constellation','wow','flat','ink']){
          await page.selectOption('.bt-style',style);
          await page.waitForFunction(style=>document.querySelector('.bt-view').dataset.style===style,style);
          await seek(60);
          assert.equal(await page.evaluate(()=>view.player.scene.mode),'Canvas 2D');
          assert.equal(await page.locator('.bt-quality').isDisabled(),['constellation','wow'].includes(style));
          assert.equal(await page.evaluate(()=>document.querySelector('.bt-dot').style.getPropertyValue('--bt-dot')),'#ffaa11');
        }
      }
      await page.evaluate(async()=>{
        const {app,saved}=plugin;
        plugin.cleanups.reverse().forEach(fn=>fn());
        window.plugin=new module.exports(app);
        plugin.saved=saved;
        await plugin.onload();
      });
      await wait(()=>view.player && view.player.state().visible);
      assert.equal(await page.locator('.bt-style').inputValue(),fallback?'ink':'classic');
      assert.equal(await page.locator('.bt-scene').count(),1);
      assert.equal(await page.locator('.bt-view').count(),1);
    }
  }
  await page.evaluate(async()=>{await view.onClose();plugin.cleanups.reverse().forEach(fn=>fn());});
  assert.equal(await page.evaluate(()=>handlers.size),0);
  assert.deepEqual(errors,[]);
  await page.close();
}
module.exports=run;
if(require.main===module)(async()=>{
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    await run(browser,'test-vault',1500);
    await run(browser,'test-vault-tiny',5);
    await run(browser,'test-vault-tiny',5,true);
    await run(browser,'test-vault-empty',0);
    await run(browser,null,2000);
    await run(browser,null,10000);
    console.log('Offline browser checks passed');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
