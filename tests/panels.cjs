const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const run=require('./browser.cjs');

const sizes=[[1440,900],[1000,600],[700,450],[420,700],[900,700],[680,600],[640,340]];
const ready=page=>page.waitForFunction(()=>view.player && view.seen===plugin.revision && !plugin.job && !plugin.timer);

async function panelControls(page,seek){
  await seek(30);
  assert.equal(await page.inputValue('.bt-style'),'potential');
  const menu=page.locator('.bt-panels');
  const shown=async(toolbar,year)=>{
    assert.equal(await page.locator('.bt-tools').isVisible(),toolbar);
    assert.equal(await page.locator('.bt-info').isVisible(),year);
    assert.ok(await menu.isVisible());
    assert.deepEqual(await page.evaluate(()=>[plugin.saved.settings.showToolbar,plugin.saved.settings.showYear]),[toolbar,year]);
  };
  await page.evaluate(()=>window.beforePanels={reads,workerResponses,scene:view.player.scene});
  await menu.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await shown(false,true);
  assert.equal(await page.locator('.bt-corner button:visible').count(),1);
  assert.ok(await menu.evaluate(b=>b===document.activeElement));
  await menu.press('Space');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await shown(false,false);
  assert.ok(await page.evaluate(()=>beforePanels.scene===view.player.scene && reads===beforePanels.reads &&
    workerResponses===beforePanels.workerResponses && view.player.state().time===30));
  await page.evaluate(()=>plugin.commands['export-timelapse-as-video'].callback());
  assert.equal(await page.locator('.bt-out-date').isChecked(),false);
  assert.equal(await page.locator('.bt-out-counts').isChecked(),false);
  await page.evaluate(()=>view.exportDialog.close());
  await page.evaluate(async()=>{
    const {app,saved}=plugin;
    plugin.cleanups.reverse().forEach(fn=>fn());
    window.plugin=new module.exports(app);
    plugin.saved=saved;
    await plugin.onload();
  });
  await ready(page);
  await shown(false,false);
  await menu.press('Enter');
  await page.keyboard.press('Escape');
  assert.equal(await menu.getAttribute('aria-expanded'),'false');
  await menu.click();
  await page.click('.bt-showToolbar');
  await shown(true,false);
  await page.evaluate(()=>{
    plugin.tab.containerEl=document.body.appendChild(document.createElement('section'));
    plugin.tab.display();
    document.querySelector('section [data-name="Show year and counts"] input').click();
    document.querySelector('section [data-name="Show toolbar"] input').click();
    plugin.tab.containerEl.remove();
  });
  await shown(false,true);
  await page.evaluate(()=>plugin.commands['toggle-toolbar'].callback());
  await shown(true,true);
}

// Measure the real plugin DOM in split panes, including the scrollable last row.
function measure({sizes,count,language,style}){
  const main=document.querySelector('main');
  const get=cls=>main.querySelector('.bt-'+cls);
  const box=cls=>get(cls).getBoundingClientRect();
  const entries=get('entries'),last=entries.lastElementChild;
  const results=[];
  if(get('heading').getAttribute('aria-expanded')==='false')get('heading').click();
  for(const [w,h] of sizes){
    main.style.width=w+'px';main.style.height=h+'px';
    const check=(ok,message)=>{
      if(!ok)throw Error([style,language,count,w,h,message].join(' '));
    };
    const info=box('info'),legend=box('legend'),controls=box('controls');
    const list=box('entries'),corner=box('corner');
    check(info.height>0 && info.top>=0 && info.bottom<legend.top,'year/legend collision');
    check(legend.bottom<controls.top && controls.bottom<=h,'legend/controls collision');
    check(Math.max(info.right,legend.right)<corner.left && corner.bottom<controls.top,'toolbar collision');
    check(list.height>=last.offsetHeight && list.top>=legend.top && list.bottom<=legend.bottom,'clipped list');
    check(entries.children.length===count && entries.scrollWidth<=entries.clientWidth,'horizontal overflow');
    check(parseFloat(getComputedStyle(last).fontSize)<14,'folder font size');
    check(last.querySelector('span').scrollWidth>last.querySelector('span').clientWidth,'expected ellipsis');
    entries.scrollTop=entries.scrollHeight;
    check(last.getBoundingClientRect().bottom<=list.bottom+1,'unreachable last row');
    entries.scrollTop=0;
    results.push([legend.top-info.bottom,controls.top-legend.bottom,list.height]);
  }
  view.player.showPanels({...plugin.settings,showYear:false});
  for(const [i,[w,h]] of sizes.entries()){
    main.style.width=w+'px';main.style.height=h+'px';
    if(box('info').height || box('legend').bottom>=box('controls').top ||
      (count===30 && box('entries').height<=results[i][2]))throw Error('Year space not reclaimed '+[style,language,w,h]);
  }
  main.removeAttribute('style');
  view.player.showPanels(plugin.settings);
  return results;
}

async function matrix(page,seek){
  await panelControls(page,seek);
  const styles=await page.locator('.bt-style option').evaluateAll(options=>options.map(o=>o.value));
  assert.equal(styles.length,8);
  const gaps=[];
  for(const count of [5,8,30]){
    await page.evaluate(count=>{
      const files=plugin.app.vault.getMarkdownFiles();
      files.length=0;
      for(let i=0;i<count;i++){
        const folder='Study '+i+' — Нескінченно довга назва папки з матеріалами';
        files.push(new api.TFile(folder+'/Note.md','',{frontmatter:{date:'2025-09-10'}}));
      }
      plugin.app.metadataCache.resolvedLinks=Object.fromEntries(files.map((f,i)=>[f.path,{[files[(i+1)%count].path]:1}]));
      plugin.refresh();
    },count);
    await ready(page);
    for(const language of ['en','uk']){
      await page.evaluate(lang=>plugin.configure('language',lang),language);
      await ready(page);
      assert.equal(await page.locator('.bt-panels').getAttribute('aria-label'),language==='en'?'View panels':'Панелі перегляду');
      for(const style of styles){
        await page.selectOption('.bt-style',style);
        await ready(page);
        assert.equal(await page.evaluate(()=>view.player.style),style);
        gaps.push(...await page.evaluate(measure,{sizes,count,language,style}));
      }
    }
    console.log(count,'folders passed in both languages');
  }
  assert.equal(gaps.length,8*2*3*sizes.length);
  console.log('Minimum gaps above and below legend',...[0,1].map(i=>Math.min(...gaps.map(g=>g[i]))));
  if(process.env.PANEL_PREVIEWS){
    await page.selectOption('.bt-style','potential');
    await ready(page);
    for(const [width,height] of sizes.slice(1,4)){
      await page.setViewportSize({width,height});
      await page.evaluate(()=>view.player.resize());
      await page.screenshot({path:process.env.PANEL_PREVIEWS+'/panels-'+width+'.png'});
    }
    await page.click('.bt-panels');
    await page.screenshot({path:process.env.PANEL_PREVIEWS+'/panels-menu.png'});
  }
  await page.evaluate(()=>plugin.commands['toggle-year'].callback());
  assert.ok(await page.locator('.bt-info').isHidden());
}
(async()=>{
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{await run(browser,'test-vault-tiny',5,false,matrix);}
  finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
