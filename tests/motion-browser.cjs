const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const run=require('./browser.cjs');
const crypto=require('node:crypto');
const levels=process.env.SPACING?[Number(process.env.SPACING)]:[.5,1,2];
async function spacing(page,value){
  await page.evaluate(v=>plugin.configure('groupSpacing',v),value);
  await page.waitForFunction(v=>view.player.graph.groupSpacing===v && !plugin.job && !plugin.timer,value);
  console.log('Group spacing',value);
}

async function measure(page,seek){
  assert.ok(await page.evaluate(()=>window.progressEvents>0));
  const results=[];
  for(const style of ['classic','flat','constellation','ink','wow']){
    await page.selectOption('.bt-style',style);
    await page.waitForFunction(s=>document.querySelector('.bt-view').dataset.style===s,style);
    await page.mouse.move(1,1);
    const pixels=async(direct=false)=>{
      if(direct)await page.evaluate(()=>view.player.seek(27.875));
      else await seek(27.875);
      const shot=await page.screenshot();
      return crypto.createHash('sha256').update(shot).digest('hex');
    };
    await seek(3);await seek(55);
    const first=await pixels();
    await seek(60);await seek(.2);await seek(18);
    assert.equal(await pixels(true),first,'Seek pixels '+style);
    const stats=await page.evaluate(()=>{
      const {scene,graph}=view.player;
      const stats={maxStep:0,time:0,overlaps:[],fill:[],drift:0};
      const last=new Float64Array(graph.nodes.length*2);
      const pulls=[],starts=new Float64Array(graph.edges.length);
      const counts=[];
      let prev=0,seen=0,finished=0;
      for(let f=0;f<=1800;f++){
        const t=f/30,{count,links}=scene.place(t);
        const check=[8,18,30,45,60].includes(t);
        const points=[];
        for(let i=0;i<count;i++){
          const [x,y,r]=scene.screenPoint(i)||[];
          if(!(Number.isFinite(x+y+r)&&r>0))throw Error('Invalid projection at '+t+' for '+i);
          if(i<prev){
            const d=Math.hypot(x-last[i*2],y-last[i*2+1]);
            if(d>stats.maxStep){stats.maxStep=d;stats.time=t;stats.node=i;}
            if(graph.nodes[i].t<t-3 && t>8)stats.drift+=d;
          }
          last[i*2]=x;last[i*2+1]=y;
          if(check)points.push([x,y,r]);
        }
        const distance=([i,j])=>Math.hypot(last[2*i]-last[2*j],last[2*i+1]-last[2*j+1]);
        counts.push(links);
        while(seen<links){starts[seen]=distance(graph.edges[seen]);seen++;}
        while(f>=60 && finished<counts[f-60]){
          pulls.push(1-distance(graph.edges[finished])/starts[finished]);finished++;
        }
        prev=count;
        if(!check)continue;
        let collisions=0;
        for(let i=0;i<count;i++){
          const [x,y,r]=points[i];
          for(let j=0;j<i;j++){
            const [u,v,s]=points[j];
            if((x-u)**2+(y-v)**2<(r+s)**2)collisions++;
          }
        }
        stats.overlaps.push(collisions*2/count/(count-1));
        const ys=points.map(p=>p[1]);
        stats.fill.push(+((Math.max(...ys)-Math.min(...ys))/innerHeight).toFixed(3));
      }
      if(pulls.length!==graph.edges.length)throw Error('Missed link births');
      stats.contraction=pulls.sort((a,b)=>a-b)[pulls.length>>1];
      return stats;
    });
    Object.assign(stats,await page.evaluate(density));
    console.log(style,stats);
    results.push(stats);
  }
  for(const stats of results){
    assert.ok(stats.overlaps.every(x=>x<=.01));
    assert.ok(stats.contraction>=.30);
    assert.ok(stats.fill.every(x=>x>.60 && x<.90));
    assert.ok(stats.ratio<=3 && stats.coverage>.10);
    assert.ok(stats.maxStep<24,'Maximum motion at 30 fps');
    assert.ok(stats.drift>10000,'Established notes should move');
  }
}
// The final coverage counts discs without their halos. Use true nearest
// neighbours, with no density assumptions or limited search radius.
function density(){
  const {scene,graph}=view.player;
  const {count}=scene.place(60),nearest=new Float64Array(count).fill(Infinity);
  const pts=graph.nodes.map((_,i)=>scene.screenPoint(i));
  let area=0,overlap=0;
  for(let i=0;i<count;i++){
    const [x,y,r]=pts[i];
    if(!Number.isFinite(x+y+r) || r<=0)throw Error('Invalid final projection');
    area+=Math.PI*r*r;
    for(let j=0;j<i;j++){
      const p=pts[j],d=(x-p[0])**2+(y-p[1])**2;
      if(d<(r+p[2])**2)overlap++;
      if(d<nearest[i])nearest[i]=d;
      if(d<nearest[j])nearest[j]=d;
    }
  }
  const median=a=>a.sort((a,b)=>a-b)[count>>1];
  const distance=median(Array.from(nearest,Math.sqrt)),radius=median(pts.map(p=>p[2]));
  return {coverage:area/(innerWidth*innerHeight),distance,radius,ratio:distance/radius,overlap:overlap*2/count/(count-1)};
}
async function large(page){
  for(const style of ['classic','flat','constellation','ink','wow']){
    await page.selectOption('.bt-style',style);
    await page.waitForFunction(s=>view.player.style===s,style);
    const stats=await page.evaluate(density);
    console.log(10000,style,stats);
    assert.ok(stats.overlap<=.01 && stats.ratio<=3 && stats.coverage>.05);
  }
}
(async()=>{
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    if(!process.argv.includes('--large'))await run(browser,'test-vault',1500,false,async(page,seek)=>{
      for(const value of levels){await spacing(page,value);await measure(page,seek);}
    });
    if(!process.argv.includes('--small'))await run(browser,null,10000,false,async page=>{
      for(const value of levels){await spacing(page,value);await large(page);}
    });
  }
  finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
