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

async function run(browser,folder,count,fallback=false) {
  const page=await browser.newPage({viewport:{width:1440,height:900},offline:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',e=>{if(e.type()==='error'||e.text().includes('INVALID'))errors.push(e.text());});
  page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('Unexpected request');});
  await page.setContent('<!doctype html><html lang="en"><style>body{margin:0}main{width:100vw;height:100vh}</style><main></main></html>');
  await page.addStyleTag({path:'styles.css'});
  await page.addScriptTag({content:'const module={}; const api=('+mock.toString()+')(); const require=()=>api;\n'+fs.readFileSync('main.js','utf8')});
  await page.evaluate(async ({data,fallback})=>{
    if(fallback){
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args);};
    }
    const files=data.files.map(f=>new api.TFile(f.path,f.body,f.meta));
    const handlers=new Map();
    const on=(name,fn)=>{handlers.set(name,fn);return ()=>handlers.delete(name);};
    const app={
      vault:{on,getMarkdownFiles:()=>files,getAbstractFileByPath:p=>files.find(f=>f.path===p),cachedRead:async f=>f.body},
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
  assert.equal(await page.evaluate(()=>Object.keys(plugin.saved.positions).length),count);
  if(count){
    const mode=await page.evaluate(()=>view.player.scene.mode);
    console.log(folder||'Synthetic stress graph',mode,await page.locator('.bt-stats').innerText());
    assert.ok(fallback?mode==='Canvas 2D':mode.startsWith('WebGL2'),errors.join('\n'));
    const seek=async seconds=>page.evaluate(seconds=>{
      const s=document.querySelector('.bt-slider');s.value=seconds;s.dispatchEvent(new Event('input'));
    },seconds);
    if(count===1500){
      assert.equal(await page.locator('.bt-stats strong').last().textContent(),'3,069');
      assert.equal(await page.locator('.bt-group').count(),8);
      const capture=async name=>{await page.screenshot({path:'docs/screenshots/'+name+'.png'});};
      await capture('overview');
      await seek(14);
      await capture('growth');
      await seek(49);
      await page.locator('.bt-group').nth(5).click();
      await page.mouse.move(840,390);await page.mouse.down();await page.mouse.move(946,420);await page.mouse.up();
      await page.mouse.move(10,10);
      await capture('orbit');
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
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(()=>view.player.state().time),paused);
    await page.evaluate(()=>document.querySelector('main').style.display='');
    await page.waitForFunction(t=>view.player.state().time>t,paused);
    await page.locator('.bt-play').click();
    if(count===5){
      await page.evaluate(()=>plugin.configure('language','uk'));
      await wait(()=>document.querySelector('.bt-key')?.textContent.includes('приблизна'));
      await page.evaluate(()=>{
        const f=new api.TFile('New <b>note.md','',{frontmatter:{date:'2001-04-04'}});
        plugin.app.vault.getMarkdownFiles().push(f);
        handlers.get('create')(f);
      });
      await wait(()=>Object.keys(plugin.saved.positions).length===6);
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
        await page.evaluate(()=>document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
        await wait(()=>view.player.scene.mode==='Canvas 2D');
      }
    }
  }
  await page.evaluate(async()=>{await view.onClose();plugin.cleanups.reverse().forEach(fn=>fn());});
  assert.equal(await page.evaluate(()=>handlers.size),0);
  assert.deepEqual(errors,[]);
  await page.close();
}
(async()=>{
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
