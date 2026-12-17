// Capture exact timeline samples in the offline host. FFmpeg is only used
// here, for the documentation, not by the plugin's WebCodecs export.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {spawn,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs');
const run=require('./browser.cjs');
const fps=24,seconds=8;
const physics=['modes','potential','collapse'];

async function film(name,draw){
  const ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-c:v','mjpeg',
    '-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-threads','3','-preset','medium',
    '-crf','21','-pix_fmt','yuv420p','-movflags','+faststart','docs/motion/'+name+'.mp4'],
    {stdio:['pipe','ignore','inherit']});
  const done=once(ff,'close');
  try{
    for(let i=0;i<seconds*fps;i++){
      const data=await draw(i/fps);
      if(!ff.stdin.write(Buffer.from(data.split(',')[1],'base64')))await once(ff.stdin,'drain');
    }
  }finally{ff.stdin.end();}
  if((await done)[0])throw Error('ffmpeg failed');
  console.log('Rendered',name);
}

// Both panels come from the same Flat canvas. The crop and scale remain
// fixed throughout the shot. Outlines identify the actual two endpoints.
function detail(){
  const {scene,graph}=view.player;
  const canvas=document.querySelector('.bt-scene');
  const video=document.createElement('canvas');
  video.width=1440;video.height=760;
  const c=video.getContext('2d');
  const dist=([x,y],[a,b])=>Math.hypot(x-a,y-b);
  let best;
  for(const [a,b] of graph.edges){
    const t=graph.nodes[b].linkT;
    if(t<26 || t>30 || graph.nodes[a].ring || graph.nodes[b].ring)continue;
    scene.place(t);
    const p=scene.screenPoint(a),q=scene.screenPoint(b),before=dist(p,q);
    if(before<155 || before>295)continue;
    scene.place(t+2);
    const u=scene.screenPoint(a),v=scene.screenPoint(b),after=dist(u,v);
    if(after<25 || after>before*.45)continue;
    const score=Math.min(dist(p,u),dist(q,v))-.4*after;
    if(!best || score>best.score)best={score,a,b,t,before,after,x:(p[0]+q[0])/2,y:(p[1]+q[1])/2};
  }
  if(!best)throw Error('No link in view');
  const {a,b,t,x,y,before,after}=best;
  const side=Math.max(360,before*1.65);
  const title=(s,x,y,size,color='#212539')=>{
    c.fillStyle=color;c.font='550 '+size+'px system-ui';c.fillText(s,x,y);
  };
  window.detailFrame=elapsed=>{
    const time=t-2+elapsed;
    const {count}=scene.paint(time);
    const points=[a,b].map(i=>i<count?scene.screenPoint(i):null);
    c.fillStyle='#f9f9fb';c.fillRect(0,0,1440,760);
    const line=(x1,y1,x2,y2,w,color)=>{
      c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();
    };
    line(720,37,720,724,1,'#d7d9e3');
    title('Flat',38,55,26);
    title('Link detail',758,55,26);
    title('Full graph',38,90,18,'#686d85');
    title(time<t?'Before the link':time<t+2?'Spring active':'After the pull',758,90,18,'#686d85');
    function panel(left,top,w,h,cx,cy,scale,overview){
      c.save();c.beginPath();c.rect(left,top,w,h);c.clip();
      c.translate(left+w/2,top+h/2);c.scale(scale,scale);c.translate(-cx,-cy);
      c.drawImage(canvas,0,0,canvas.clientWidth,canvas.clientHeight);
      if(overview){
        c.strokeStyle='#4b4c6e';c.lineWidth=1.6/scale;c.setLineDash([6/scale,5/scale]);
        c.strokeRect(x-side/2,y-side/2,side,side);c.setLineDash([]);
      }
      if(time>=t)line(...points[0].slice(0,2),...points[1].slice(0,2),3/scale,'#2b245b');
      for(const point of points)if(point){
        const [u,v,r]=point;
        for(const [width,color] of [[6,'white'],[2.8,'#2b245b']]){
          c.lineWidth=width/scale;c.strokeStyle=color;c.beginPath();
          c.arc(u,v,r+4/scale,0,Math.PI*2);c.stroke();
        }
      }
      c.restore();
    }
    panel(20,103,680,550,850,434,.57,true);
    panel(804,103,550,550,x,y,550/side,false);
    const delta=time-t;
    title((delta>=0?'+':'−')+Math.abs(delta).toFixed(2)+' s from link formation',38,711,20);
    const d=points.every(Boolean)?dist(...points):0;
    title(d?'Separation   '+Math.round(d)+' px':'Waiting for the second note',758,711,20);
    if(delta>=2)title('−'+Math.round(100*(1-after/before))+'% in 2 s',1218,711,20,'#44605b');
    return video.toDataURL('image/jpeg',.97);
  };
  return best;
}
async function record(page,seek){
  for(const style of ['classic','flat','constellation','ink','wow',...physics]){
    if(process.env.ONLY_STYLE && ![style,style==='flat'?'detail':''].includes(process.env.ONLY_STYLE))continue;
    await page.selectOption('.bt-style',style);
    await page.waitForFunction(s=>view.player.style===s,style);
    await page.mouse.move(1,1);
    await seek(26);
    if(style==='flat'){
      console.log('Link in focus',await page.evaluate(detail));
      await film('link-pull',t=>page.evaluate(t=>detailFrame(t),t));
      execFileSync('ffmpeg',['-loglevel','error','-y','-ss','2.45','-i','docs/motion/link-pull.mp4',
        '-frames:v','1','-q:v','2','docs/media/link-pull.jpg']);
      if(process.env.ONLY_STYLE==='detail')continue;
      await seek(26);
    }
    if(['classic','flat'].includes(style))await page.screenshot({path:'docs/media/'+style+'.png'});
    await page.evaluate(style=>{
      window.surface=exportSurface(document,view.player.graph,style,720,physicsStyles[style]?{titles:true,names:true,date:true,counts:true,legend:true,axis:true}:{titles:true},plugin.tr);
    },style);
    try{
      if(physics.includes(style)){
        for(const [label,t] of [['mid',29],['final',60]]){
          const jpg=await page.evaluate(t=>surface.seek(t).toDataURL('image/jpeg',.97),t);
          fs.writeFileSync('docs/styles/'+style+'-'+label+'.jpg',Buffer.from(jpg.split(',')[1],'base64'));
        }
      }
      const start=physics.includes(style)?34:24;
      await film(style,t=>page.evaluate(t=>surface.seek(t).toDataURL('image/jpeg',.97),start+t));
    }finally{await page.evaluate(()=>surface.close());}
  }
}
async function comparison(browser){
  const files=physics.flatMap(s=>['mid','final'].map(k=>
    'data:image/jpeg;base64,'+fs.readFileSync('docs/styles/'+s+'-'+k+'.jpg','base64')));
  const page=await browser.newPage({offline:true});
  const jpg=await page.evaluate(async files=>{
    const canvas=document.createElement('canvas'),c=canvas.getContext('2d');
    canvas.width=1696;canvas.height=1664;
    c.fillStyle='#080b12';c.fillRect(0,0,canvas.width,canvas.height);
    function label(name,x,y,font,color){
      c.font=font+'px system-ui, sans-serif';c.fillStyle=color;c.fillText(name,x,y);
    }
    label('Brain timelapse',36,55,'600 32','#eef5fa');
    label('Synthetic vault   /   1,500 notes',340,54,'400 21','#93a4b9');
    for(let i=0;i<2;i++)label(i?'Final    /    60 s':'Mid-growth    /    29 s',36+i*824,106,'500 21','#a4b5c9');
    c.imageSmoothingQuality='high';
    for(const [row,name] of ['Normal Modes','Potential','Collapse'].entries()){
      const y=156+row*510;
      label('0'+(row+1),36,y,'600 21','#75daca');
      label(name,84,y,'600 26','#f0f4fc');
      for(let j=0;j<2;j++){
        const img=new Image();img.src=files[2*row+j];await img.decode();
        c.drawImage(img,36+j*824,y+16,800,450);
      }
    }
    return canvas.toDataURL('image/jpeg',.96);
  },files);
  fs.writeFileSync('docs/styles/physics.jpg',Buffer.from(jpg.split(',')[1],'base64'));
  await page.close();
}

(async()=>{
  for(const dir of ['docs/media','docs/motion'])fs.mkdirSync(dir,{recursive:true});
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    if(!['hero','sheet'].includes(process.env.ONLY_STYLE))await run(browser,'test-vault',1500,false,record);
    if(!process.env.ONLY_STYLE || process.env.ONLY_STYLE==='sheet')await comparison(browser);
  }
  finally {await browser.close();}
  if(process.env.ONLY_STYLE && !['classic','hero'].includes(process.env.ONLY_STYLE))return;
  for(const rate of [10,9,8]){
    execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-t','5','-i','docs/motion/classic.mp4',
      '-filter_complex','fps='+rate+',scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=80:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
      '-loop','0','docs/media/hero.gif']);
    const size=fs.statSync('docs/media/hero.gif').size;
    console.log('Hero GIF',rate,'fps',size,'bytes');
    if(size<6000000)return;
  }
  throw Error('Hero too large');
})().catch(err=>{console.error(err);process.exitCode=1;});
