const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const run=require('./browser.cjs');
const media=!process.argv.includes('--no-media');

function verify(file,height,seconds,fps,ext){
  const info=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json',file]));
  assert.equal(info.streams.length,1);
  const [s]=info.streams;
  assert.equal(s.width,height*16/9);assert.equal(s.height,height);
  assert.equal(+s.nb_read_frames,seconds*fps);
  assert.equal(s.codec_name,ext==='mp4'?'h264':'vp9');
  assert.ok(Math.abs(+info.format.duration-seconds)<.001);
  console.log(file,s.codec_name,s.nb_read_frames,'frames',info.format.duration,'seconds',info.format.size,'bytes');
}
async function checkExport(page,seek){
  page.setDefaultTimeout(120000);
  await page.addStyleTag({content:'.modal {border:0; border-radius:16px; padding:26px 30px; box-shadow:0 24px 80px #04081755} .modal::backdrop {background:#080e228a}'});
  await seek(34);
  await page.evaluate(()=>{
    const vault=plugin.app.vault;
    window.saved=[];
    vault.getAllLoadedFiles=()=>[{path:'Movies',children:[]}];
    vault.createBinary=async(path,data)=>{saved.push({path,bytes:data.byteLength});};
    window.drawn=[];
    const fill=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,...args){
      drawn.push(String(text));
      return fill.call(this,text,...args);
    };
  });
  const click=cls=>page.locator('.bt-'+cls).click();
  const select=(key,value)=>page.selectOption('.bt-out-'+key,value);
  const ready=async()=>{
    await page.waitForFunction(()=>document.querySelector('.bt-start')?.disabled===false);
  };
  const labels=()=>page.evaluate(()=>drawn.splice(0));
  const names=await page.evaluate(()=>view.player.graph.groups.map(g=>g.name));
  const checkHidden=text=>{
    for(const name of names)assert.ok(!text.some(t=>t.includes(name)),name);
    assert.ok(text.includes('Group 1'));
  };
  await click('export');
  await ready();
  checkHidden(await labels());
  assert.equal(await page.inputValue('.bt-out-style'),'potential');
  assert.deepEqual(await page.evaluate(()=>view.exportDialog.options().range),[0,60]);
  await page.fill('.bt-out-seconds','3');
  await select('height','720');
  await ready();
  await page.mouse.move(1,1);
  await page.evaluate(()=>document.activeElement.blur());
  if(media)await page.screenshot({path:'docs/media/export.png'});
  if(media)await page.locator('.bt-preview').screenshot({path:'docs/media/export-preview.png'});
  checkHidden(await labels());
  await click('out-names');
  await click('out-titles');
  await ready();
  const visible=await labels();
  assert.ok(names.every(n=>visible.includes(n)));
  assert.ok(await page.evaluate(text=>view.player.graph.nodes.some(n=>text.includes(n.title)),visible));
  await click('safe');await ready();
  checkHidden(await labels());
  for(const key of ['legend','date','counts','axis'])await click('out-'+key);
  await ready();await labels();
  await click('safe');await ready();
  assert.deepEqual(await labels(),[]);
  for(const key of ['legend','date','counts','axis'])await click('out-'+key);
  await ready();
  await page.fill('.bt-out-from','2025-02-01');
  await page.fill('.bt-out-to','2024-12-01');
  assert.equal(await page.locator('.bt-start').isDisabled(),true);
  await page.fill('.bt-out-to','2025-11-30');
  await select('camera','frozen');await select('fps','60');
  for(const style of ['flat','ink','wow','constellation','modes','potential','collapse','classic']){
    await select('style',style);await ready();
    assert.ok(await page.evaluate(()=>view.exportDialog.plan.options.range[0]>0 && view.exportDialog.plan.options.range[1]<60));
    assert.equal(await page.inputValue('.bt-style'),'potential');
  }
  await click('start');
  await page.waitForFunction(()=>document.querySelector('.bt-encoding').value>0);
  await click('cancel');
  await page.waitForFunction(()=>document.querySelector('.bt-export-status').textContent.includes('canceled'));
  assert.equal(await page.locator('.bt-offscreen').count(),0);
  await click('cancel');
  await page.evaluate(()=>plugin.commands['export-timelapse-as-video'].callback());
  await ready();
  await page.fill('.bt-out-seconds','3');await select('height','720');
  await ready();await labels();
  async function download(height,seconds,sample=false){
    const waiting=page.waitForEvent('download');
    const start=performance.now();
    await click('start');
    const item=await waiting;
    const time=(performance.now()-start)/1000;
    const ext=item.suggestedFilename().split('.').pop();
    const file=sample?'docs/export/sample.'+ext:await item.path();
    if(sample)await item.saveAs(file);
    console.log(height,(30*seconds/time).toFixed(2),'frames/s');
    verify(file,height,seconds,30,ext);
    await ready();
  }
  await download(720,3,media);
  const movieText=await labels();
  checkHidden(movieText);
  assert.equal(movieText.filter(t=>t==='Group 1').length,90);
  assert.ok(await page.evaluate(text=>view.player.graph.nodes.every(n=>!text.includes(n.title)),movieText));
  await page.fill('.bt-out-seconds','1');
  for(const style of ['modes','potential','collapse']){
    await select('style',style);await ready();await labels();
    await download(720,1);
    const text=await labels();
    checkHidden(text);
    assert.equal(text.filter(t=>t==='Group 1').length,30);
    assert.ok(await page.evaluate(text=>view.player.graph.nodes.every(n=>!text.includes(n.title)),text));
  }
  await select('style','classic');await select('height','1080');await ready();
  await download(1080,1);
  if(process.env.TEST_4K && await page.locator('.bt-out-height option[value="2160"]').count()){
    await select('height','2160');await ready();await download(2160,1);
  }
  assert.deepEqual(await page.evaluate(()=>saved),[]);
  await select('height','720');await select('fps','60');await select('style','flat');
  await click('out-vault');
  assert.ok(await page.locator('.bt-start').isDisabled());
  await select('folder','Movies');await ready();await click('start');
  await page.waitForFunction(()=>saved.length===1);
  const [file]=await page.evaluate(()=>saved);
  assert.match(file.path,/^Movies\/timelapse-.*\.(webm|mp4)$/);assert.ok(file.bytes>100);
  await click('cancel');
  assert.equal(await page.locator('.bt-offscreen').count(),0);
  assert.equal(await page.evaluate(()=>view.player.state().time),34);
  console.log('Offline video export passed');
}
checkExport.needsCodecs=true;
(async()=>{
  fs.mkdirSync('docs/export',{recursive:true});
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-accelerated-video-encode']});
  try{await run(browser,'test-vault',1500,false,checkExport);}
  finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
