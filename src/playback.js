const linkWidth=(value=1)=>1.7*value;

// Wider group pressure also enlarges the camera bounds. Compensate for
// that zoom so the spacing control does not double as a size control.
function markerScale(graph){
  const offset=(graph.groupSpacing??1)-1;
  // At five figures the typical dot is already near a pixel in radius.
  const dense=clamp((graph.nodes.length-2500)/7500);
  const zoom=1+.19*offset+.085*offset*offset+.11*Math.max(0,offset)**2;
  return (graph.nodeSize??1)*zoom*(1+.26*dense);
}

// Keep hubs easy to find among the smaller markers.
function markerRadius(n,scale){
  return flatRadius(n,scale)*(1+.08*clamp(n.degree-5,0,6));
}

// Centred cubic Hermite interpolation with tangents adjusted for the two
// neighbouring time intervals. All random-access samples use the same path.
function motionTrack(graph,dim,style=dim===2?'flat':'classic'){
  const spring=style==='flat',stars=style==='constellation',ink=style==='ink',wow=style==='wow';
  const {frames,nodes}=graph;
  const ids=new Map(graph.groups.map((g,i)=>[g.name,i]));
  const group=nodes.map(n=>ids.get(n.group));
  const coords=new Float32Array(nodes.length*3);
  const keys=frames.map(({t,count,xyz})=>{
    const centres=new Float32Array(ids.size*3),sizes=new Uint32Array(ids.size);
    const xs=[],ys=[];
    let zMax=0;
    for(let i=0;i<count;i++){
      const x=xyz[i*dim],y=xyz[i*dim+1],z=dim===3?xyz[i*dim+2]:0,j=group[i]*3;
      if(!nodes[i].ring){xs.push(x);ys.push(y);}
      zMax=Math.max(zMax,Math.abs(z));
      centres[j]+=x;centres[j+1]+=y;centres[j+2]+=z;sizes[group[i]]++;
    }
    for(let i=0;i<centres.length;i++)centres[i]/=sizes[Math.floor(i/3)]||1;
    // A few travelling notes or a sparse ring must not zoom out the core.
    if(xs.length<4)for(let i=0;i<count;i++){xs.push(xyz[i*dim]);ys.push(xyz[i*dim+1]);}
    xs.sort((a,b)=>a-b);ys.sort((a,b)=>a-b);
    const lo=Math.floor(xs.length*.025),hi=xs.length-lo-1;
    return {t,count,xyz,centres,box:[xs[lo]-10,ys[lo]-10,xs[hi]+10,ys[hi]+10,zMax]};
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
    const pulse=1+(wow?.018:ink?.002:.008)*Math.sin(t*(wow?2.45:stars?.49:1.22));
    for(let i=0;i<count;i++){
      const node=nodes[i],age=t-node.t,source=nodes[node.source];
      const related=source && !node.ring;
      const f=clamp(age/(wow?.95:1.22)),fly=f*f*(3-2*f);
      const phase=i*4.391;
      const wobble=stars?3.5*Math.sin(.53*t+phase):ink?0:wow?2*Math.sin(2.4*t+phase):spring?0:1.6*Math.sin(.91*t+phase);
      for(let d=0;d<dim;d++){
        const j=i*dim+d,h=group[i]*3+d;
        const y=b.xyz[j],x=a.xyz[j]??y,p=prev.xyz[j]??x;
        let v=cubic(p,x,y,after.xyz[j])*pulse;
        v+=wobble*Math.cos(phase+2.1*d);
        // Flat follows the spring closely. Wow adds a
        // shorter rebound, while the stars ease through the same turn.
        const q=after.xyz[j];
        const curvature=(p-2*x+y)*(1-s)+(x-2*y+q)*s;
        v+=curvature*(spring?.045:stars?.20:wow?.015:ink?.055:.09);
        if(wow)v+=.32*s*(1-s)*(y-x);
        if(fly<1){
          const center=cubic(prev.centres[h]||a.centres[h],a.centres[h]||b.centres[h],b.centres[h],after.centres[h]);
          const spawn=node.ring?v*.95:related?coords[node.source*3+d]:center*pulse;
          v=spawn+(v-spawn)*fly+Math.sin(i*17.53+d*2.08)*((1-fly)*5+fly*(1-fly)*29);
        }
        coords[i*3+d]=v;
      }
    }
    const width=Math.max(138,box[2]-box[0]),height=Math.max(113,box[3]-box[1]);
    return {coords,width,height,x:(box[0]+box[2])/2,y:(box[1]+box[3])/2,depth:box[4]};
  }
  return sample;
}

// A soft lens folds only the outskirts back inside the safe area. The
// central projection stays linear and outliers cannot change magnification.
function rimScale(x,y,w,h){
  const u=x/w,v=y/h;
  const r=Math.sqrt(u*u+v*v);
  return r<.80?1:(.80+.20*Math.tanh((r-.80)/.20))/r;
}

// Resolve interpolation crossings and perspective foreshortening in screen
// space, independent of the order of previous seeks. The final pass limits
// the two visible radii to their available separation, including at birth.
function screenSpacing(length,groupSpacing=1){
  const next=new Int32Array(length),grid=new Map();
  const x=new Float32Array(length),y=new Float32Array(length),r=new Float32Array(length);
  const ax=new Float32Array(length),ay=new Float32Array(length);
  function separate(count){
    let width=1;
    for(let i=0;i<count;i++)width=Math.max(width,2.4*r[i]);
    // With wide gaps, dense clouds occupy less of the screen. Resolve more
    // crossings before shrinking their discs in the final safety pass.
    const wide=groupSpacing>1;
    const rounds=count>3500 && !wide?1:3;
    const stiffness=.31+.16*Math.max(0,groupSpacing-1),softness=.12-.07*Math.max(0,groupSpacing-1);
    for(let pass=0;pass<=rounds;pass++){
      grid.clear();
      ax.fill(0,0,count);ay.fill(0,0,count);
      for(let i=0;i<count;i++){
        const u=Math.floor(x[i]/width),v=Math.floor(y[i]/width);
        for(let a=u-1;a<=u+1;a++)for(let b=v-1;b<=v+1;b++){
          for(let j=grid.get(a*1048576+b)??-1;j>=0;j=next[j]){
            const dx=x[i]-x[j],dy=y[i]-y[j],d2=dx*dx+dy*dy;
            const gap=(r[i]+r[j])*(pass===rounds?1.01:1.09);
            if(d2>=gap*gap)continue;
            const d=Math.sqrt(d2);
            if(pass===rounds){
              const factor=d/gap;
              r[i]*=factor;r[j]*=factor;
            }else{
              const f=stiffness*(gap-d)/Math.sqrt(d2+softness*gap*gap);
              ax[i]+=dx*f;ay[i]+=dy*f;ax[j]-=dx*f;ay[j]-=dy*f;
            }
          }
        }
        const id=u*1048576+v;
        next[i]=grid.get(id)??-1;grid.set(id,i);
      }
      if(pass<rounds)for(let i=0;i<count;i++){
        const k=1/Math.sqrt(1+(ax[i]**2+ay[i]**2)/2.25);
        x[i]+=k*ax[i];y[i]+=k*ay[i];
      }
    }
  }
  return {x,y,r,separate};
}
