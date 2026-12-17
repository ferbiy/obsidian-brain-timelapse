// Centred cubic Hermite interpolation with tangents adjusted for the two
// neighbouring time intervals. All random-access samples use the same path.
function motionTrack(graph,dim){
  const {frames,nodes}=graph;
  const ids=new Map(graph.groups.map((g,i)=>[g.name,i]));
  const group=nodes.map(n=>ids.get(n.group));
  const coords=new Float32Array(nodes.length*3);
  const keys=frames.map(({t,count,xyz})=>{
    const centres=new Float32Array(ids.size*3),sizes=new Uint32Array(ids.size);
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,zMax=0;
    for(let i=0;i<count;i++){
      const x=xyz[i*dim],y=xyz[i*dim+1],z=dim===3?xyz[i*dim+2]:0,j=group[i]*3;
      x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);zMax=Math.max(zMax,Math.abs(z));
      centres[j]+=x;centres[j+1]+=y;centres[j+2]+=z;sizes[group[i]]++;
    }
    for(let i=0;i<centres.length;i++)centres[i]/=sizes[Math.floor(i/3)]||1;
    return {t,count,xyz,centres,box:[x0-10,y0-10,x1+10,y1+10,zMax]};
  });
  // Look ahead through nearby bounds so arrivals at the edges do not snap the camera.
  for(const [i,key] of keys.entries()){
    key.fit=key.box.slice();
    for(let j=Math.max(0,i-3);j<=Math.min(keys.length-1,i+5);j++){
      const other=keys[j],w=Math.exp(-Math.abs(other.t-key.t)*.52);
      for(let d=0;d<5;d++){
        const change=(other.box[d]-key.box[d])*w;
        key.fit[d]=(d<2?Math.min:Math.max)(key.fit[d],key.box[d]+change);
      }
    }
  }
  function sample(t,count){
    let k=0;
    while(k+2<keys.length && keys[k+1].t<=t)k++;
    const a=keys[k],b=keys[k+1],prev=keys[Math.max(0,k-1)],after=keys[Math.min(keys.length-1,k+2)];
    const dt=b.t-a.t,u=clamp((t-a.t)/dt),s=u*u*(3-2*u);
    const m=u*(1-u)*(1-u)*dt/(b.t-prev.t),n=u*u*(u-1)*dt/(after.t-a.t);
    const cubic=(p,x,y,q)=>x+(y-x)*s+m*(y-p)+n*(q-x);
    const box=a.fit.map((x,j)=>cubic(prev.fit[j],x,b.fit[j],after.fit[j]));
    const pulse=1+.009*Math.sin(t*1.22);
    for(let i=0;i<count;i++){
      const node=nodes[i],age=t-node.t,source=nodes[node.source];
      const related=source && source.group===node.group && !node.ring;
      const f=clamp(age/(node.ring?.95:1.28)),fly=f*f*(3-2*f);
      for(let d=0;d<dim;d++){
        const j=i*dim+d,h=group[i]*3+d;
        const y=b.xyz[j],x=a.xyz[j]??y,p=prev.xyz[j]??x;
        let v=cubic(p,x,y,after.xyz[j])*pulse;
        if(fly<1){
          // A cross-cluster link starts at the new note's own group anchor.
          const center=cubic(prev.centres[h]||a.centres[h],a.centres[h]||b.centres[h],b.centres[h],after.centres[h]);
          const spawn=node.ring?v*.95:related?coords[node.source*3+d]:center*pulse;
          v=spawn+(v-spawn)*fly+Math.sin(i*17.53+d*2.08)*((1-fly)*5+fly*(1-fly)*29);
        }
        coords[i*3+d]=v;
      }
    }
    const width=Math.max(125,box[2]-box[0]),height=Math.max(95,box[3]-box[1]);
    return {coords,width,height,x:(box[0]+box[2])/2,y:(box[1]+box[3])/2,depth:box[4]};
  }
  return sample;
}

// Resolve interpolation crossings and perspective foreshortening in screen
// space, independent of the order of previous seeks. The final pass limits
// the two visible radii to their available separation, including at birth.
function screenSpacing(length){
  const next=new Int32Array(length),grid=new Map();
  const x=new Float32Array(length),y=new Float32Array(length),r=new Float32Array(length);
  const ax=new Float32Array(length),ay=new Float32Array(length);
  function separate(count){
    let width=1;
    for(let i=0;i<count;i++)width=Math.max(width,2.4*r[i]);
    const rounds=count>3500?1:3;
    for(let pass=0;pass<=rounds;pass++){
      grid.clear();
      ax.fill(0,0,count);ay.fill(0,0,count);
      for(let i=0;i<count;i++){
        const u=Math.floor(x[i]/width),v=Math.floor(y[i]/width);
        for(let a=u-1;a<=u+1;a++)for(let b=v-1;b<=v+1;b++){
          for(let j=grid.get(a*1048576+b)??-1;j>=0;j=next[j]){
            const dx=x[i]-x[j],dy=y[i]-y[j],d2=dx*dx+dy*dy;
            const gap=(r[i]+r[j])*(pass===rounds?1.01:1.17);
            if(d2>=gap*gap)continue;
            const d=Math.sqrt(d2);
            if(pass===rounds){
              const factor=d/gap;
              r[i]*=factor;r[j]*=factor;
            }else{
              const f=.46*(gap/(d||.001)-1);
              ax[i]+=dx*f;ay[i]+=dy*f;ax[j]-=dx*f;ay[j]-=dy*f;
            }
          }
        }
        const id=u*1048576+v;
        next[i]=grid.get(id)??-1;grid.set(id,i);
      }
      if(pass<rounds)for(let i=0;i<count;i++){
        x[i]+=ax[i];y[i]+=ay[i];
      }
    }
  }
  return {x,y,r,separate};
}
