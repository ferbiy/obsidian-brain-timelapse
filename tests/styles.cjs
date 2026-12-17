// Use the same offline fixture and the same page for every column and row.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const run=require('./browser.cjs');
const dir='docs/styles';
const styles=['classic','flat','constellation','ink','wow'];
const times=[8,30,60];
const title=s=>s[0].toUpperCase()+s.slice(1);
const name=(style,i)=>dir+'/'+style+'-'+(i+1)+'.png';

async function capture(page,seek){
  const original=await page.evaluate(()=>({reads:window.reads,style:plugin.settings.style}));
  assert.equal(original.style,'classic');
  const stamps=[];
  for(const style of styles){
    await page.mouse.move(1,1);
    await page.selectOption('.bt-style',style);
    await page.waitForFunction(style=>document.querySelector('.bt-view').dataset.style===style,style);
    const mode=await page.evaluate(()=>view.player.scene.mode);
    console.log(style,mode);
    assert.ok(['flat','ink'].includes(style)?mode==='Canvas 2D':mode.startsWith('WebGL2'));
    assert.equal(await page.evaluate(()=>plugin.saved.settings.style),style);
    assert.equal(await page.evaluate(()=>window.workerResponses),1);
    assert.equal(await page.evaluate(()=>window.reads),original.reads);
    assert.equal(await page.evaluate(()=>view.player.state().time),style==='classic'?60:30);
    for(const [i,t] of times.entries()){
      await seek(t);
      const stamp=await page.evaluate(()=>({
        month:document.querySelector('.bt-month').textContent,
        year:document.querySelector('.bt-year').textContent,
        counts:Array.from(document.querySelectorAll('.bt-stats strong'),e=>e.textContent)
      }));
      if(style==='classic')stamps.push(stamp);
      else assert.deepEqual(stamp,stamps[i]);
      await page.screenshot({path:name(style,i)});
    }
    const point=await page.evaluate(()=>view.player.scene.screenPoint(0));
    await page.mouse.move(point[0],point[1]);
    await page.waitForSelector('.bt-tooltip',{timeout:4000});
    const note=await page.locator('.bt-tooltip').textContent();
    await page.evaluate(()=>window.opened=null);
    await page.mouse.click(point[0],point[1]);
    assert.ok((await page.evaluate(()=>window.opened))?.endsWith(note+'.md'));
    await page.mouse.move(815,398);await page.mouse.down();await page.mouse.move(845,418);await page.mouse.up();
    await page.mouse.wheel(0,-95);
    await page.locator('.bt-camera').click();
    await page.locator('.bt-group').first().click();
    assert.equal(await page.locator('.bt-group').first().getAttribute('aria-pressed'),'true');
    await page.locator('.bt-group').first().click();
    await page.locator('.bt-play').click();
    await page.waitForFunction(()=>view.player.state().time>0 && view.player.state().time<60);
    await page.locator('.bt-play').click();
    if(style==='ink'||style==='flat'){
      const setTheme=async dark=>page.evaluate(async dark=>{
        const body=document.body;
        body.classList.toggle('theme-dark',dark);
        if(dark)body.style.cssText='--background-primary:#20222b;--text-normal:#f6f7fa;--graph-node:rgb(200, 220, 245);--graph-line:#788797;--text-muted:#c6c7ce;--background-modifier-border:#454654';
        else body.removeAttribute('style');
        await new Promise(resolve=>requestAnimationFrame(resolve));
        const c=document.querySelector('canvas').getContext('2d');
        return [...c.getImageData(1,1,1,1).data].slice(0,3);
      },dark);
      const dark=await setTheme(true);
      assert.ok(dark.every(v=>v<60));
      if(style==='flat'){
        assert.deepEqual(dark,[32,34,43]);
        assert.equal(await page.evaluate(()=>document.querySelector('.bt-dot').style.getPropertyValue('--bt-dot')),'#f88572');
      }
      await seek(60);
      await page.mouse.move(1,1);
      if(process.env.DARK_PREVIEWS)await page.screenshot({path:process.env.DARK_PREVIEWS+'/'+style+'-dark.png'});
      const light=await setTheme(false);
      assert.ok(light.every(v=>v>202));
    }
    await seek(30);
  }
  await page.locator('.bt-group').first().click();
  await page.locator('.bt-play').click();
  await page.selectOption('.bt-style','classic');
  const state=await page.evaluate(()=>view.player.state());
  assert.ok(state.playing && state.time>=30 && state.time<60);
  assert.equal(state.highlighted,'Atlas');
  assert.equal(await page.evaluate(()=>window.workerResponses),1);
  return stamps;
}

async function makeSheet(browser,stamps){
  const page=await browser.newPage({offline:true});
  const files=styles.flatMap(style=>times.map((_,i)=>'data:image/png;base64,'+fs.readFileSync(name(style,i)).toString('base64')));
  const jpg=await page.evaluate(async ({files,labels,stamps})=>{
    const canvas=document.createElement('canvas'),c=canvas.getContext('2d');
    const w=672,h=420,gap=16,left=196,top=146;
    canvas.width=left+3*(w+gap)+14;
    canvas.height=top+5*(h+gap)+14;
    c.fillStyle='#11151d';c.fillRect(0,0,canvas.width,canvas.height);
    function text(t,x,y,size,color='#eff3fa',weight=500){
      c.font=weight+' '+size+'px system-ui, sans-serif';c.fillStyle=color;c.fillText(t,x,y);
    }
    text('Brain timelapse',32,55,33,'#f1f5fb',600);
    text('Style comparison   /   Synthetic vault',350,53,21,'#a6b0c1');
    const moments=['Early','Mid-growth','Final'];
    for(let i=0;i<3;i++){
      const s=stamps[i],x=left+i*(w+gap);
      text(moments[i],x,119,23);
      text(s.month+' '+s.year+'    ·    '+s.counts[0]+' notes    ·    '+s.counts[1]+' links',x+163,119,18,'#acbbd0');
    }
    c.imageSmoothingQuality='high';
    for(let row=0;row<5;row++){
      const y=top+row*(h+gap);
      text(String.fromCharCode(65+row),30,y+39,19,'#83decd',650);
      text(labels[row],30,y+78,21,'#edf4ff',600);
      for(let col=0;col<3;col++){
        const img=new Image();
        img.src=files[row*3+col];await img.decode();
        c.drawImage(img,left+col*(w+gap),y,w,h);
      }
    }
    return canvas.toDataURL('image/jpeg',.94).split(',')[1];
  },{files,labels:styles.map(title),stamps});
  fs.writeFileSync(dir+'/sheet.jpg',Buffer.from(jpg,'base64'));
  await page.close();
}
(async()=>{
  fs.mkdirSync(dir,{recursive:true});
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    let stamps;
    await run(browser,'test-vault',1500,false,async(page,seek)=>{stamps=await capture(page,seek);});
    await makeSheet(browser,stamps);
    console.log('Style comparison passed',stamps);
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
