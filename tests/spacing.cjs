const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const run=require('./browser.cjs');

async function controls(page,seek){
  await seek(29);
  await page.evaluate(()=>{
    plugin.tab.containerEl=document.body.appendChild(document.createElement('section'));
    plugin.tab.display();
    window.initial={scene:view.player.scene,graph:view.player.graph,reads,workerResponses,
      progress:progressEvents,memo:plugin.memo};
    window.change=(selector,value)=>{
      const input=document.querySelector(selector);
      input.value=value;
      input.dispatchEvent(new Event('input',{bubbles:true}));
    };
  });
  const ready=()=>page.waitForFunction(()=>!plugin.timer && !plugin.job && view.seen===plugin.revision);
  await page.click('.bt-tune');
  for(const [key,name] of [['groupSpacing','Group spacing'],['nodeSize','Node size'],['linkThickness','Link thickness']]){
    for(const selector of ['.bt-'+key,'section [data-name="'+name+'"] input']){
      const attrs=await page.locator(selector).evaluate(el=>[+el.min,+el.max,+el.step,+el.value,el.getAttribute('aria-valuetext')]);
      assert.deepEqual(attrs,[.5,2,.1,1,'1.0×']);
    }
  }
  await page.evaluate(()=>{
    for(const v of [.5,.8,1.3,1.8])change('.bt-groupSpacing',v);
    change('section [data-name="Node size"] input',.8);
    change('.bt-linkThickness',1.4);
  });
  await ready();
  const after=await page.evaluate(()=>({
    values:graphScales(view.player.graph),saved:graphScales(plugin.saved.settings),
    current:view.player.state().time,paused:!view.player.state().playing,
    workerRuns:workerResponses-initial.workerResponses,progress:progressEvents>initial.progress,
    retained:reads===initial.reads && plugin.memo===initial.memo && view.player.scene===initial.scene,
    moved:initial.graph.frames.at(-1).xyz[0]!==view.player.graph.frames.at(-1).xyz[0]
  }));
  assert.deepEqual(after.values,{groupSpacing:1.8,nodeSize:.8,linkThickness:1.4});
  assert.deepEqual(after.saved,after.values);
  assert.ok(after.retained && after.progress && after.moved && after.paused);
  assert.equal(after.workerRuns,1);
  assert.equal(after.current,29);
  await page.locator('.bt-nodeSize').press('Escape');
  assert.ok(await page.locator('.bt-adjustments').isHidden());
  // Size alone must invalidate the previous layout, even during playback.
  await page.click('.bt-play');
  await page.evaluate(()=>change('.bt-nodeSize',1.2));
  await ready();
  const running=await page.evaluate(()=>view.player.state());
  assert.ok(running.playing && running.time>=29 && running.time<60);
  assert.equal(await page.evaluate(()=>workerResponses-initial.workerResponses),2);
  await seek(31);
  await page.selectOption('.bt-style','flat');
  await page.waitForFunction(()=>view.player.style==='flat');
  await ready();
  assert.ok(await page.evaluate(()=>plugin.motion.plane && !!plugin.motion.space));
  await page.evaluate(()=>change('.bt-groupSpacing',.5));
  await ready();
  assert.ok(await page.evaluate(()=>plugin.motion.plane && !plugin.motion.space && reads===initial.reads));
  assert.ok(Math.abs(await page.evaluate(()=>view.player.state().time)-31)<1e-9);
  await page.click('.bt-tune');
  await page.click('.bt-reset-scales');
  await ready();
  assert.deepEqual(await page.evaluate(()=>graphScales(plugin.saved.settings)),{groupSpacing:1,nodeSize:1,linkThickness:1});
  await page.click('.bt-tune');
  for(const style of ['flat','classic','ink','constellation','wow','modes','potential','collapse']){
    await page.selectOption('.bt-style',style);
    await page.waitForFunction(s=>view.player.style===s,style);
    await ready();
    const result=await page.evaluate(()=>{
      const {scene,graph}=view.player;
      const cache=plugin.motion,rev=plugin.revision,at=scene.screenPoint(10);
      const canvas=document.querySelector('.bt-scene');
      change('.bt-linkThickness',.5);
      const thin=canvas.toDataURL('image/jpeg',.92);
      change('.bt-linkThickness',2);
      const thick=canvas.toDataURL('image/jpeg',.92);
      const stable=plugin.motion===cache && rev===plugin.revision && !plugin.job && !plugin.timer &&
        view.player.graph.frames===graph.frames && view.player.graph.linkThickness===2;
      return {mode:scene.mode,stable,samePoint:at.every((n,i)=>n===scene.screenPoint(10)[i]),changed:thin!==thick};
    });
    console.log(style,result);
    assert.ok(result.stable && result.samePoint && result.changed);
    assert.ok(['flat','ink'].includes(style) || result.mode.startsWith('WebGL2'));
  }
  for(const [width,height] of [[860,600],[480,690],[330,580]]){
    await page.setViewportSize({width,height});
    await page.click('.bt-tune');
    assert.ok(await page.locator('.bt-adjustments').evaluate(el=>{
      const r=el.getBoundingClientRect();
      return r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight;
    }));
    await page.locator('.bt-nodeSize').press('Escape');
  }
  // An immediate export must capture the new layout after the debounce.
  await page.evaluate(()=>{
    change('.bt-nodeSize',.7);
    view.openExport();
  });
  await page.waitForFunction(()=>view.exportDialog?.plan);
  assert.deepEqual(await page.evaluate(()=>graphScales(view.exportDialog.plan.graph)),
    {groupSpacing:1,nodeSize:.7,linkThickness:2});
  await page.evaluate(()=>view.exportDialog.close());
  console.log('Settings, debounce, cache, playback, live thickness and export passed');
}
controls.needsCodecs=true;
(async()=>{
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{await run(browser,'test-vault',1500,false,controls);}
  finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
