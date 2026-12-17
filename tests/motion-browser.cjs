const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const run=require('./browser.cjs');
const crypto=require('node:crypto');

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
      const stats={maxStep:0,time:0,overlaps:[],clusters:[],drift:0};
      const last=new Float64Array(graph.nodes.length*2);
      let prev=0;
      for(let f=0;f<=1800;f++){
        const t=f/30,{count}=scene.place(t);
        const check=[8,18,30,45,60].includes(t);
        const points=[],groups=new Map();
        for(let i=0;i<count;i++){
          const [x,y,r]=scene.screenPoint(i)||[];
          if(!(Number.isFinite(x+y+r)&&r>0))throw Error('Invalid projection at '+t+' for '+i);
          if(i<prev){
            const d=Math.hypot(x-last[i*2],y-last[i*2+1]);
            if(d>stats.maxStep){stats.maxStep=d;stats.time=t;}
            if(graph.nodes[i].t<t-3 && t>8)stats.drift+=d;
          }
          last[i*2]=x;last[i*2+1]=y;
          if(!check)continue;
          points.push([x,y,r]);
          const n=graph.nodes[i];
          if(n.ring)continue; // An enclosing annulus is not a filled cluster.
          if(!groups.has(n.group))groups.set(n.group,[]);
          groups.get(n.group).push([x,y,r]);
        }
        prev=count;
        if(!check)continue;
        let collisions=0,penetration=0;
        for(let i=0;i<count;i++){
          const [x,y,r]=points[i];
          for(let j=0;j<i;j++){
            const [u,v,s]=points[j];
            if((x-u)**2+(y-v)**2<(r+s)**2)collisions++;
          }
        }
        const circles=[];
        for(const group of groups.values()){
          const x=group.reduce((sum,p)=>sum+p[0],0)/group.length;
          const y=group.reduce((sum,p)=>sum+p[1],0)/group.length;
          const r=Math.max(...group.map(([u,v,s])=>Math.hypot(x-u,y-v)+s));
          for(const [u,v,s] of circles)penetration=Math.max(penetration,1-Math.hypot(x-u,y-v)/(r+s));
          circles.push([x,y,r]);
        }
        stats.overlaps.push(collisions*2/count/(count-1));
        stats.clusters.push(penetration);
      }
      return stats;
    });
    console.log(style,stats);
    results.push(stats);
  }
  for(const stats of results){
    assert.ok(stats.overlaps.every(x=>x<=.01));
    assert.ok(stats.clusters.every(x=>x<=.08));
    assert.ok(stats.maxStep<24,'Maximum motion at 30 fps');
    assert.ok(stats.drift>10000,'Established notes should move');
  }
}
(async()=>{
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {await run(browser,'test-vault',1500,false,measure);}
  finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
