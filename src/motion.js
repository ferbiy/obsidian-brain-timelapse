// The solver and the renderer use the same units for positions and disc radii.
function flatRadius(n){
  return n.ring ? 2.45+.35*Math.sqrt(Math.min(8,n.degree)) : 3.05+.68*Math.sqrt(Math.min(18,n.degree));
}

// Keyframes are indexed by birth order. Calendar weights can change after an
// edit, so the clock is assigned separately from the reusable physics states.
function motionPlan(nodes,edges,flat){
  const n=nodes.length;
  const stride=n<=140?1:n<=280?2:n<=550?4:n<=1000?8:n<=1600?12:n<=2300?16:n<=3500?24:Math.ceil(n/48);
  const frames=[];
  let hash=2166136261,link=0;
  function add(x){hash=Math.imul(hash^x,16777619);}
  function string(s){add(s.length);for(let i=0;i<s.length;i++)add(s.charCodeAt(i));}
  function mark(count,tail=0,part=0){
    frames.push({count,part,links:link,key:[count,link,hash>>>0,tail,part].join('/')});
  }
  const subdivisions=Math.max(1,Math.floor(120/Math.max(1,n)));
  add(5);add(+flat);add(+(n>3500));
  for(const [i,p] of nodes.entries()){
    string(p.path);string(p.group);string(p.sub||'');string(p.date);add(+p.ring);
    while(link<edges.length && edges[link][1]===i)add(edges[link++][0]+1);
    add(-1);
    if(i===0 || (i+1)%stride===0 || i===n-1){
      for(let j=0;j<subdivisions;j++)mark(i+1,0,j/subdivisions);
    }
  }
  if(n)for(let k=1;k<=5;k++)mark(n,k);
  return frames;
}

function packFrame(array){
  let limit=1;
  for(const x of array)limit=Math.max(limit,Math.abs(x));
  const unit=limit/32760,data=new Int16Array(array.length);
  for(let i=0;i<array.length;i++)data[i]=Math.round(array[i]/unit);
  const bytes=new Uint8Array(data.buffer);
  let text='';
  for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return {unit,data:btoa(text)};
}
function unpackFrame(frame){
  const bytes=atob(frame.data),packed=new Int16Array(bytes.length/2);
  const out=new Float32Array(packed.length);
  const raw=new Uint8Array(packed.buffer);
  for(let k=0;k<bytes.length;k++)raw[k]=bytes.charCodeAt(k);
  for(let k=0;k<out.length;k++)out[k]=packed[k]*frame.unit;
  return out;
}

// Enumerate staggered rows from the centre outwards. Existing groups keep
// their slots as new groups appear, even if a later group is larger.
function motionSlots(total){
  const m=Math.ceil(Math.sqrt(total))+1,slots=[];
  for(let j=-m;j<=m;j++)for(let i=-m;i<=m;i++){
    const x=i+(j&1)*.5,y=j*.89;
    slots.push({x,y,score:x*x*.63+y*y});
  }
  return slots.sort((a,b)=>a.score-b.score);
}

function* motionSteps({nodes,edges,plan,flat,prefix},progress){
  const {sin,cos,sqrt,hypot,min,max,PI}=Math;
  const dim=flat?2:3,N=nodes.length,golden=PI*(3-sqrt(5));
  const frames=prefix.slice(),byName=new Map(),groups=[],points=[];
  const slots=motionSlots(new Set(nodes.map(n=>n.group)).size);
  let ringCount=0,link=0;
  const degree=new Uint32Array(N);
  const dx=new Float32Array(N),dy=new Float32Array(N),dz=new Float32Array(N);
  const cells=new Map(),next=new Int32Array(N);
  const id=(x,y)=>x*100000+y;
  function index(p){
    const key=id(Math.floor(p.x/19),Math.floor(p.y/19));
    next[p.i]=cells.get(key)??-1;
    cells.set(key,p.i);
  }
  function repel(p){
    const x=Math.floor(p.x/19),y=Math.floor(p.y/19);
    for(let u=x-1;u<=x+1;u++)for(let v=y-1;v<=y+1;v++){
      for(let j=cells.get(id(u,v))??-1;j>=0;j=next[j]){
        const q=points[j],a=p.x-q.x,b=p.y-q.y,d2=a*a+b*b;
        const gap=(p.r+q.r)*1.48;
        if(d2>=gap*gap)continue;
        const f=.44*(gap/sqrt(d2+.0001)-1);
        dx[p.i]+=a*f;dy[p.i]+=b*f;dx[j]-=a*f;dy[j]-=b*f;
      }
    }
    index(p);
  }
  function restore(frame){
    const previous=unpackFrame(frame);
    for(const p of points){
      p.x=previous[p.i*dim];p.y=previous[p.i*dim+1];p.z=flat?0:previous[p.i*dim+2];
    }
  }
  for(const [k,spec] of plan.entries()){
    const {count,links}=spec;
    const old=points.length;
    for(let i=old;i<count;i++){
      const n=nodes[i];
      let g=byName.get(n.group);
      if(!g){
        g={size:0,x:0,y:0,z:0};
        byName.set(n.group,g);
        if(!n.ring){g.slot=slots[groups.length];groups.push(g);}
      }
      const rank=n.ring?ringCount++:g.size;
      g.size++;
      const phase=rank*golden+Math.sin(i*42.71)*.4;
      let sub=0;
      for(const ch of n.sub||'')sub=Math.imul(sub^ch.charCodeAt(0),16777619);
      points.push({i,g,rank,phase,layer:sin(sub),born:k,ring:n.ring,x:0,y:0,z:0});
    }
    while(link<links){
      const [a,b]=edges[link++];
      degree[a]++;degree[b]++;
    }
    if(k<prefix.length-1)continue;
    // Size anchor spacing using only this prefix. A small orbital drift and
    // the changing centre of mass move entire neighbourhoods together.
    let radius=0,left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    for(const g of groups){
      g.r=9.35*sqrt(g.size)+9;
      radius=max(radius,g.r);
    }
    const turn=.24*sin(k*.046)+.07*sin(k*.093);
    for(const [j,g] of groups.entries()){
      g.ox=g.x;g.oy=g.y;g.oz=g.z;
      const a=k*.078+j*2.15;
      const u=g.slot.x*cos(turn)-g.slot.y*sin(turn);
      const v=g.slot.y*cos(turn)+g.slot.x*sin(turn);
      g.x=radius*(2.65*u+.175*sin(a));
      g.y=radius*(2.65*v+.175*cos(a*.91));
      g.z=flat?0:radius*.34*sin(a*.74);
      left=min(left,g.x-g.r);right=max(right,g.x+g.r);
      top=min(top,g.y-g.r);bottom=max(bottom,g.y+g.r);
    }
    const cx=groups.length?(left+right)*.5:0,cy=groups.length?(top+bottom)*.5:0;
    let outer=0;
    for(const g of groups){
      g.x-=cx;g.y-=cy;
      outer=max(outer,hypot(g.x/1.53,g.y)+g.r);
    }
    if(k===prefix.length-1){restore(prefix[k]);continue;}
    const band=max(15,outer*.12,sqrt(outer*outer+ringCount*18)-outer);
    for(const p of points){
      const {g,i,phase}=p;
      p.r=flatRadius({degree:degree[i],ring:p.ring});
      if(p.ring){
        const a=p.rank*golden+k*.004;
        const base=outer*1.065+15;
        const r=sqrt(base*base+(2*base+band)*band*((p.rank*.41421356+.31)%1));
        const weight=i>=old?1:.72;
        p.x+=(1.53*r*cos(a)-p.x)*weight;
        p.y+=(r*sin(a)-p.y)*weight;
        p.z=flat?0:sin(a*3+phase)*r*.07;
      }else if(i>=old){
        const neighbor=points[nodes[i].source];
        const from=neighbor && neighbor.g===g?neighbor:g;
        p.x=from.x+11*cos(phase);p.y=from.y+11*sin(phase);p.z=flat?0:from.z+8*sin(i);
      }else{
        p.x+=g.x-g.ox;p.y+=g.y-g.oy;p.z+=g.z-g.oz;
      }
    }
    const rounds=N>3500?4:6;
    for(let step=0;step<rounds;step++){
      dx.fill(0,0,count);dy.fill(0,0,count);dz.fill(0,0,count);
      cells.clear();
      for(const p of points){
        if(p.i%512===0)yield;
        const {i,g,phase}=p;
        if(!p.ring){
          const a=phase+.48*sin(k*.092+phase)+.024*k;
          const d=g.r*(.38+.59*((i*.75487766+.3)%1));
          dx[i]=(g.x+cos(a)*d-p.x)*.069;
          dy[i]=(g.y+sin(a)*d-p.y)*.069;
          if(!flat)dz[i]=(g.z+g.r*(.28*sin(phase+k*.04)+.19*p.layer)-p.z)*.074;
        }
        repel(p);
      }
      // A fresh spring initially exerts a stronger pull. The other springs
      // transmit that impulse to earlier neighbours in subsequent substeps.
      for(let e=0;e<links;e++){
        if(e%2048===0)yield;
        const [i,j]=edges[e],p=points[i],q=points[j];
        const x=q.x-p.x,y=q.y-p.y,z=q.z-p.z,d=hypot(x,y,z)||1;
        const age=k-q.born;
        const strength=(p.g===q.g?.019:.005)+.115*max(0,1-age/(N>3500?1.6:3.5));
        const f=min(45,d-16)*strength/(d*sqrt(max(1,degree[i],degree[j])*.42));
        const start=p.ring?f*.15:f,end=q.ring?f*.15:f;
        dx[i]+=x*start;dy[i]+=y*start;dz[i]+=z*start;
        dx[j]-=x*end;dy[j]-=y*end;dz[j]-=z*end;
      }
      for(const p of points){
        const {i,g}=p;
        const limit=min(1,(p.ring?1.1:5.8)/(hypot(dx[i],dy[i],dz[i])||1));
        p.x+=dx[i]*limit;p.y+=dy[i]*limit;p.z+=dz[i]*limit;
        if(!p.ring){
          const x=p.x-g.x,y=p.y-g.y,d=hypot(x,y);
          if(d>g.r-p.r){
            p.x=g.x+x*(g.r-p.r)/d;p.y=g.y+y*(g.r-p.r)/d;
          }
        }
      }
    }
    // Keep even recently linked sparse notes outside the evolving core.
    for(const p of points)if(p.ring){
      const d=hypot(p.x/1.53,p.y)||1;
      const scale=max(1,(outer*1.04+9)/d);
      p.x*=scale;p.y*=scale;
    }
    const out=new Float32Array(count*dim);
    for(const p of points){
      out[p.i*dim]=p.x;out[p.i*dim+1]=p.y;
      if(!flat)out[p.i*dim+2]=p.z;
    }
    const packed=packFrame(out);
    frames.push({...packed,key:spec.key});
    // Restart at exactly the same precision as an incremental cache resume.
    restore(packed);
    if(k%4===0 || k===plan.length-1)progress?.((k+1)/plan.length);
    yield;
  }
  return {hash:plan.at(-1)?.key,frames};
}

async function motionJob(graph,cache,signal,flat,progress){
  const {nodes,edges}=graph;
  const plan=motionPlan(nodes,edges,flat);
  const dim=flat?2:3;
  const prefix=[];
  for(const [k,s] of plan.entries()){
    const item=cache?.frames?.[k];
    if(item?.key!==s.key || !(item.unit>0 && Number.isFinite(item.unit)) ||
      typeof item.data!=='string' || item.data.length!==4*Math.ceil(s.count*dim*2/3) ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(item.data))break;
    prefix.push(item);
  }
  if(!plan.length)return {cache:null,plan,frames:[],reused:0};
  const hit=prefix.length===plan.length && cache.hash===plan.at(-1).key && cache.frames.length===plan.length;
  if(!hit)progress?.(prefix.length/plan.length);
  const next=hit?cache:await runWorker({plan,flat,prefix,edges,
    nodes:nodes.map(({source,group,sub,ring})=>({source,group,sub,ring}))},signal,progress);
  if(!next || signal.aborted)return null;
  const frames=next.frames.map((packed,k)=>{
    const {count,links,part}=plan[k];
    const tail=k-(plan.length-6);
    const birth=nodes[count-1].t;
    const t=tail>0?58+tail*.4:birth+part*((nodes[count]?.t??58)-birth);
    return {t,count,links,xyz:unpackFrame(packed)};
  });
  return {cache:next,plan,frames,reused:prefix.length};
}
