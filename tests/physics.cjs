// Offline integration and throughput test. Read back a pixel after every
// frame so the benchmark includes completion on SwiftShader.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict');
const run=require('./browser.cjs');
const styles=['modes','potential'];
async function check(page,seek){
  for(const style of styles){
    await page.selectOption('.bt-style',style);
    await page.waitForFunction(s=>view.player.style===s,style);
    assert.equal(await page.evaluate(()=>plugin.saved.settings.style),style);
    await seek(30);
    const result=await page.evaluate(style=>{
      const {scene,graph}=view.player;
      const canvas=document.querySelector('.bt-scene');
      const image=t=>{scene.paint(t);return canvas.toDataURL('image/jpeg',.91);};
      const first=image(30),other=image(31),again=image(30);
      const frame=scene.place(30),n=frame.count;
      let hits=0,inside=0;
      for(let i=0;i<n;i++){
        const [x,y,r]=scene.screenPoint(i);
        if(![x,y,r].every(Number.isFinite))throw Error('Nonfinite coordinate');
        if(x>0 && x<canvas.clientWidth && y>0 && y<canvas.clientHeight)inside++;
        if(i%20===0 && scene.pick(x,y)?.path===graph.nodes[i].path)hits++;
      }
      scene.select(0);
      const selected=image(30);
      scene.select(-1);
      scene.orbit(35,21,-40);
      const moved=image(30);
      scene.reset();
      scene.setGraph(graph);
      const refreshed=image(30);
      const hidden={date:true,legend:true,counts:true,axis:true,titles:true,names:true};
      const surface=exportSurface(document,graph,style,540,hidden,plugin.tr);
      const output=surface.seek(30).toDataURL('image/jpeg',.9);
      surface.seek(12);
      const repeat=surface.seek(30).toDataURL('image/jpeg',.9);
      surface.close();
      return {style,mode:scene.mode,n,inside,hits,replay:first===again,animated:first!==other,
        select:first!==selected,orbit:first!==moved,refresh:first===refreshed,
        export:output.length>7500 && output===repeat};
    },style);
    console.log(result);
    assert.equal(result.mode,'WebGL2 '+style);
    for(const k of ['replay','animated','select','orbit','refresh','export'])assert.ok(result[k],style+' '+k);
    assert.ok(result.hits>result.n/25 && result.inside>result.n*.83);
    assert.equal(await page.evaluate(()=>window.workerResponses),1);
  }
}
async function bench(page){
  for(const style of styles){
    await page.selectOption('.bt-style',style);
    await page.waitForFunction(s=>view.player.style===s,style);
    const value=await page.evaluate(()=>{
      const {graph,scene,style}=view.player;
      const canvas=document.querySelector('.bt-scene'),gl=canvas.getContext('webgl2');
      const notes=graph.nodes.length,quality=notes>3500?'low':'high';
      scene.resize(quality);
      const pixel=new Uint8Array(4);
      function draw(t){
        scene.paint(t);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      }
      draw(60);draw(59);
      const start=performance.now();
      for(let i=0;i<12;i++)draw(58+i/10);
      const finished=performance.now();
      for(let i=0;i<80;i++)scene.place(58+i/60);
      const placed=performance.now();
      return {style,notes,links:graph.edges.length,quality,width:canvas.width,height:canvas.height,
        fps:+(12000/(finished-start)).toFixed(2),placeMs:+((placed-finished)/80).toFixed(2),error:gl.getError()};
    });
    console.log(JSON.stringify(value));assert.equal(value.error,0);
  }
}
async function fallback(page,seek){
  for(const style of styles){
    await page.selectOption('.bt-style',style);
    await page.waitForFunction(s=>view.player.style===s,style);
    await seek(40);
    assert.equal(await page.evaluate(()=>view.player.scene.mode),'Canvas 2D');
    assert.ok(await page.evaluate(()=>view.player.scene.screenPoint(0).every(Number.isFinite)));
  }
}
(async()=>{
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    if(!process.argv.includes('--bench')){
      await run(browser,'test-vault',1500,false,check);
      await run(browser,'test-vault-tiny',5,true,fallback);
    }
    if(!process.argv.includes('--check'))for(const n of [2000,10000])await run(browser,null,n,false,bench);
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
