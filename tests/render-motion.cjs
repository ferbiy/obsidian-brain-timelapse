// Offline frame capture. No screen recording or wall-clock playback.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {spawn,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs');
const run=require('./browser.cjs');
const fps=24,seconds=6;
async function record(page,seek){
  for(const style of ['classic','flat']){
    await page.selectOption('.bt-style',style);
    await page.waitForFunction(s=>document.querySelector('.bt-view').dataset.style===s,style);
    await page.mouse.move(1,1);
    await seek(26);
    await page.screenshot({path:'docs/media/'+style+'.png'});
    await page.setViewportSize({width:960,height:600});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-c:v','png',
      '-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-threads','3','-preset','fast',
      '-crf','15','-pix_fmt','yuv420p','-movflags','+faststart','docs/motion/'+style+'.mp4'],
      {stdio:['pipe','ignore','inherit']});
    const done=once(ff,'close');
    try{
      for(let f=0;f<seconds*fps;f++){
        await seek(24+f/fps);
        if(!ff.stdin.write(await page.screenshot()))await once(ff.stdin,'drain');
        if(f%fps===0)console.log(style,f/fps);
      }
    }finally{ff.stdin.end();}
    if((await done)[0])throw Error('ffmpeg failed');
    await page.setViewportSize({width:1440,height:900});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  }
}
(async()=>{
  for(const dir of ['docs/media','docs/motion'])fs.mkdirSync(dir,{recursive:true});
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {await run(browser,'test-vault',1500,false,record);}
  finally {await browser.close();}
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i','docs/motion/classic.mp4',
    '-filter_complex','fps=16,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
    '-loop','0','docs/media/hero.gif']);
  const size=fs.statSync('docs/media/hero.gif').size;
  if(size>6000000)throw Error('GIF too large: '+size);
  console.log('Hero GIF',size,'bytes');
})().catch(err=>{console.error(err);process.exitCode=1;});
