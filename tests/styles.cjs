// Use the same offline fixture and the same page for every column and row.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const run=require('./browser.cjs');
const dir='docs/styles';
const media=!process.argv.includes('--no-media');
const flatOnly=process.argv.includes('--flat');
const styles=['classic','flat','constellation','ink','wow'];
const times=[8,30,60];
const title=s=>s[0].toUpperCase()+s.slice(1);
const name=(style,i)=>dir+'/'+(style==='flat'?'flat-v2':style)+'-'+(i+1)+'.png';

async function checkInteraction(page,checkFlat){
  await checkFlat(page);
  const first=()=>page.evaluate(()=>view.player.scene.screenPoint(0));
  const original=await first();
  // Compare just the canvas. A tooltip or the legend's CSS hover cannot
  // satisfy the assertion that the underlying graph itself changed.
  await page.evaluate(()=>window.resting=document.querySelector('canvas').toDataURL());
  const changed=()=>page.evaluate(()=>window.resting!==document.querySelector('canvas').toDataURL());
  await page.locator('.bt-group').first().hover();
  assert.ok(await changed());
  if(process.env.FLAT_PREVIEWS)await page.screenshot({path:process.env.FLAT_PREVIEWS+'/flat-group.png'});
  await page.mouse.move(1,1);
  assert.ok(!await changed());
  const hub=await page.evaluate(()=>{
    const graph=view.player.graph;
    return view.player.scene.screenPoint(graph.nodes.findIndex(n=>n.degree>=8));
  });
  await page.mouse.move(hub[0],hub[1]);
  assert.ok(await changed());
  if(process.env.FLAT_PREVIEWS)await page.screenshot({path:process.env.FLAT_PREVIEWS+'/flat-node.png'});
  await page.mouse.move(1,1);
  assert.ok(!await changed());
  await page.mouse.move(750,430);await page.mouse.down();await page.mouse.move(786,453);await page.mouse.up();
  const moved=await first();
  assert.ok(Math.abs(moved[0]-original[0]-36)<.01 && Math.abs(moved[1]-original[1]-23)<.01);
  await page.mouse.wheel(0,-200);
  await page.waitForFunction(r=>view.player.scene.screenPoint(0)[2]>r,original[2]);
  await page.locator('.bt-camera').click();
  assert.deepEqual(await first(),original);
  for(const [width,height] of [[860,600],[480,690],[1440,900]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await checkFlat(page);
  }
  assert.deepEqual(await first(),original);
}

async function capture(page,seek,checkFlat){
  const original=await page.evaluate(()=>({reads:window.reads,style:plugin.settings.style}));
  assert.equal(original.style,'potential');
  const stamps=[];
  for(const style of flatOnly?['flat']:styles){
    await page.mouse.move(1,1);
    await page.selectOption('.bt-style',style);
    await page.waitForFunction(style=>document.querySelector('.bt-view').dataset.style===style,style);
    const mode=await page.evaluate(()=>view.player.scene.mode);
    console.log(style,mode);
    assert.ok(['flat','ink'].includes(style)?mode==='Canvas 2D':mode.startsWith('WebGL2'));
    assert.equal(await page.evaluate(()=>plugin.saved.settings.style),style);
    assert.equal(await page.evaluate(()=>window.workerResponses),style==='classic'?1:2);
    assert.equal(await page.evaluate(()=>window.reads),original.reads);
    assert.equal(await page.evaluate(()=>view.player.state().time),style==='classic'||flatOnly?60:30);
    for(const [i,t] of times.entries()){
      await seek(t);
      const stamp=await page.evaluate(()=>({
        month:document.querySelector('.bt-month').textContent,
        year:document.querySelector('.bt-year').textContent,
        counts:Array.from(document.querySelectorAll('.bt-stats strong'),e=>e.textContent)
      }));
      if(style==='classic'||flatOnly)stamps.push(stamp);
      else assert.deepEqual(stamp,stamps[i]);
      if(media)await page.screenshot({path:name(style,i)});
    }
    if(style==='flat')await checkInteraction(page,checkFlat);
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
      if(media && style==='flat')await page.screenshot({path:dir+'/flat-v2-dark.png'});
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
  assert.equal(await page.evaluate(()=>window.workerResponses),2);
  return stamps;
}

async function makeSheet(browser,stamps,beforeAfter=false){
  const page=await browser.newPage({offline:true});
  const rows=beforeAfter?['old','flat']:styles;
  const files=rows.flatMap(style=>times.map((_,i)=>'data:image/png;base64,'+fs.readFileSync(style==='old'?dir+'/flat-'+(i+1)+'.png':name(style,i)).toString('base64')));
  const jpg=await page.evaluate(async ({files,labels,stamps,beforeAfter})=>{
    const canvas=document.createElement('canvas'),c=canvas.getContext('2d');
    const w=672,h=420,gap=16,left=196,top=146;
    canvas.width=left+3*(w+gap)+14;
    canvas.height=top+labels.length*(h+gap)+14;
    c.fillStyle='#11151d';c.fillRect(0,0,canvas.width,canvas.height);
    function text(t,x,y,size,color='#eff3fa',weight=500){
      c.font=weight+' '+size+'px system-ui, sans-serif';c.fillStyle=color;c.fillText(t,x,y);
    }
    text('Brain timelapse',32,55,33,'#f1f5fb',600);
    text((beforeAfter?'Flat layout':'Style comparison')+'   /   Synthetic vault',350,53,21,'#a6b0c1');
    const moments=['Early','Mid-growth','Final'];
    for(let i=0;i<3;i++){
      const s=stamps[i],x=left+i*(w+gap);
      text(moments[i],x,119,23);
      text(s.month+' '+s.year+'    ·    '+s.counts[0]+' notes    ·    '+s.counts[1]+' links',x+163,119,18,'#acbbd0');
    }
    c.imageSmoothingQuality='high';
    for(let row=0;row<labels.length;row++){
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
  },{files,labels:beforeAfter?['Before','After']:styles.map(title),stamps,beforeAfter});
  fs.writeFileSync(dir+(beforeAfter?'/flat-before-after.jpg':'/sheet.jpg'),Buffer.from(jpg,'base64'));
  await page.close();
}
(async()=>{
  fs.mkdirSync(dir,{recursive:true});
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    let stamps;
    await run(browser,'test-vault',1500,false,async(...args)=>{stamps=await capture(...args);});
    if(media && !flatOnly)await makeSheet(browser,stamps);
    if(media)await makeSheet(browser,stamps,true);
    console.log('Style comparison passed',stamps);
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
