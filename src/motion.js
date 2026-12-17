// The solver and the renderer use the same units for positions and disc radii.
function flatRadius(n,nodeSize=1){
  return .79*nodeSize*(n.ring ? 2.45+.35*Math.sqrt(Math.min(8,n.degree)) : 3.05+.68*Math.sqrt(Math.min(18,n.degree)));
}

// Keyframes follow birth order. The prefix hash includes the activation
// schedule because a changed clock may move a spring to another step.
function motionPlan(nodes,edges,flat,{groupSpacing=1,nodeSize=1}={}){
  const n=nodes.length;
  const stride=n<=200?1:n<=400?2:n<=800?4:n<=1600?8:n<=2400?12:n<=3500?18:Math.ceil(n/76);
  const frames=[];
  let hash=2166136261,link=0,seen=0;
  function add(x){hash=Math.imul(hash^x,16777619);}
  function string(s){add(s.length);for(let i=0;i<s.length;i++)add(s.charCodeAt(i));}
  function mark(count,t){
    while(link<edges.length && edges[link][1]<count && (nodes[edges[link][1]].linkT??nodes[edges[link][1]].t)<=t)link++;
    add(link);
    frames.push({count,t,links:link,key:[count,link,hash>>>0].join('/')});
  }
  const subdivisions=Math.max(1,Math.floor(180/Math.max(1,n)));
  add(13);add(Math.round(groupSpacing*10));add(Math.round(nodeSize*10));add(+flat);add(+(n>3500));
  for(const [i,p] of nodes.entries()){
    string(p.path);string(p.group);string(p.sub||'');string(p.date);add(+p.ring);
    while(seen<edges.length && edges[seen][1]===i)add(edges[seen++][0]+1);
    add(-1);
    if(i===0 || (i+1)%stride===0 || i===n-1){
      for(let j=0;j<subdivisions;j++)mark(i+1,p.t+j*((nodes[i+1]?.t??57)-p.t)/subdivisions);
    }
  }
  if(n){
    const t=frames.at(-1).t;
    const steps=Math.max(1,Math.ceil((60-t)/.32));
    for(let k=1;k<=steps;k++)mark(n,t+(60-t)*k/steps);
  }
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

// Damped particles with a short-range repulsion grid. No home positions:
// a group's centre is measured again from its members at each iteration.
function* motionSteps({nodes,edges,plan,flat,prefix,groupSpacing=1,nodeSize=1},progress){
  const {sin,cos,sqrt,min,max,PI}=Math;
  const dim=flat?2:3,N=nodes.length,large=N>3500;
  const frames=prefix.slice(),byName=new Map(),groups=[],points=[];
  const born=new Int32Array(edges.length),degree=new Uint32Array(N);
  const grid=new Map(),next=new Int32Array(N);
  const rounds=large?5:9;
  const separation=.92+.24*groupSpacing;
  let links=0,core=0,ring=0;
  function random(i){
    let x=Math.imul(i+1327,0x9e3779b1);
    x=Math.imul(x^(x>>>16),0x85ebca6b);
    return ((x^(x>>>13))>>>0)/4294967296;
  }
  function restore(frame){
    const xyz=unpackFrame(frame);
    for(const p of points){
      p.x=xyz[p.i*dim];p.y=xyz[p.i*dim+1];p.z=flat?0:xyz[p.i*dim+2];
    }
  }
  function repel(p){
    const x=Math.floor(p.x/23),y=Math.floor(p.y/23);
    for(let u=x-1;u<=x+1;u++)for(let v=y-1;v<=y+1;v++){
      for(let j=grid.get(u*100000+v)??-1;j>=0;j=next[j]){
        const q=points[j],a=p.x-q.x,b=p.y-q.y,d2=a*a+b*b;
        if(d2>=529)continue;
        const d=sqrt(d2+.0001);
        const gap=(p.r+q.r)*1.16;
        const force=(.24*max(0,gap-d)+.68*(1-d/23)**2*(p.g===q.g?1:2.1*groupSpacing))/d;
        p.fx+=a*force;p.fy+=b*force;q.fx-=a*force;q.fy-=b*force;
      }
    }
    const key=x*100000+y;
    next[p.i]=grid.get(key)??-1;grid.set(key,p.i);
  }
  function centres(){
    for(const g of groups)g.x=g.y=g.z=g.fx=g.fy=0;
    for(const p of points)if(!p.ring){
      p.g.x+=p.x;p.g.y+=p.y;p.g.z+=p.z;
    }
    for(const g of groups){
      g.x/=g.size;g.y/=g.size;g.z/=g.size;
      g.radius=g.spread*sqrt(g.size);
      // Directional variation in cohesion lets connected clouds stretch
      // along different axes without prescribing a location or boundary.
      g.ax=.0021*cos(2*g.angle);g.ay=.0021*sin(2*g.angle);
    }
    // Soft pressure between overlapping clouds, based only on their current
    // masses and separation. For many tiny groups the grid does this work.
    if(groups.length>128)return;
    for(let i=0;i<groups.length;i++){
      const g=groups[i];
      for(let j=0;j<i;j++){
        const h=groups[j],x=g.x-h.x,y=g.y-h.y,d=sqrt(.74*x*x+1.36*y*y+.001);
        const f=.0036*max(0,(g.radius+h.radius)*separation-d)/d;
        g.fx+=x*f;g.fy+=y*f;h.fx-=x*f;h.fy-=y*f;
      }
    }
  }
  for(const [k,spec] of plan.entries()){
    const {count}=spec;
    const active=plan[k-1]?.links||0;
    while(links<active){
      const [a,b]=edges[links];degree[a]++;degree[b]++;
      born[links++]=k;
    }
    if(points.length && k>=prefix.length)centres();
    for(let i=points.length;i<count;i++){
      const n=nodes[i],a=2*PI*random(4*i),u=cos(a),v=sin(a);
      let g=byName.get(n.group);
      if(!g){
        const d=15+sqrt(core)*6;
        g={size:0,spread:5.7+2.6*random(i+300),angle:random(i+277)*PI,x:1.28*d*u,y:d*v,z:0};
        byName.set(n.group,g);
        if(!n.ring)groups.push(g);
      }
      g.size++;
      const near=points[n.source],from=near||g;
      const reach=n.ring?0:near?12:9+sqrt(g.size)*4*random(4*i+1);
      const phase=random(4*i+2)*2*PI;
      let layer=0;
      for(const ch of n.sub||'')layer=Math.imul(layer^ch.charCodeAt(0),16777619);
      const p={i,g,ring:n.ring,u,v,phase,layer:sin(layer),born:k,
        x:from.x+u*reach,y:from.y+v*reach,z:flat?0:from.z+8*sin(phase)};
      if(n.ring){
        const d=18+sqrt(core+ring*.5)*6.2;
        p.x=1.48*d*u;p.y=d*v;ring++;
      }else core++;
      points.push(p);
    }
    if(k<prefix.length-1)continue;
    if(k===prefix.length-1){restore(prefix[k]);continue;}
    const size=sqrt(max(1,core)),halo=12+5.1*sqrt(core+.4*ring);
    for(const p of points){
      p.r=flatRadius({degree:degree[p.i],ring:p.ring},nodeSize);
      p.vx=p.vy=p.vz=0;
    }
    for(let step=0;step<rounds;step++){
      centres();grid.clear();
      for(const p of points){
        if(p.i%512===0)yield;
        const {i,g,x,y,z}=p;
        if(p.ring){
          const d=sqrt(x*x/2.19+y*y+.01);
          const f=.032*(halo*(1+.07*sin(p.phase))-d)/d;
          p.fx=x*f-y*.0016;p.fy=y*f+x*.00076;p.fz=-.01*z;
        }else{
          const drift=.00072;
          p.fx=g.fx+(g.x-x)*(.0027+g.ax)+(g.y-y)*g.ay-x*.00075-y*drift;
          p.fy=g.fy+(g.y-y)*(.0027-g.ax)+(g.x-x)*g.ay-y*.00195+x*drift;
          p.fz=(g.z-z)*.006+.004*((.65*p.layer+sin(p.phase))*size-z);
          // A note launches from a neighbour with a seeded tangent. Its
          // momentum decays before the newly visible links pull it back.
          if(nodes[i].source>=0 && degree[i]===0){
            const kick=(large?4.7:2.45)*max(0,1-(k-p.born+step/rounds)/(large?2.3:4.2));
            p.fx+=p.u*kick;p.fy+=p.v*kick;
          }
        }
        repel(p);
      }
      for(let e=0;e<links;e++){
        if(e%2048===0)yield;
        const [i,j]=edges[e],p=points[i],q=points[j];
        const x=q.x-p.x,y=q.y-p.y,z=q.z-p.z,d=sqrt(x*x+y*y+z*z+.001);
        const local=p.g===q.g;
        const heat=max(0,1-(k-born[e]+step/rounds)/(large?2.5:5.2));
        const strength=(local?.0032:.00037)+heat*(local?.047:.049);
        const f=(d-(local?12:27))*strength/d;
        const a=f/sqrt(max(1,degree[i]*.42)),b=f/sqrt(max(1,degree[j]*.42));
        p.fx+=x*a;p.fy+=y*a;p.fz+=z*a;
        q.fx-=x*b;q.fy-=y*b;q.fz-=z*b;
      }
      for(const p of points){
        const drag=flat?.61:.56;
        p.vx=(p.vx+p.fx)*drag;p.vy=(p.vy+p.fy)*drag;p.vz=flat?0:(p.vz+p.fz)*drag;
        const speed=sqrt(p.vx*p.vx+p.vy*p.vy+p.vz*p.vz);
        const scale=min(1,(large?7:min(3.4,1.08+size*.065))/(speed||1));
        p.x+=p.vx*scale;p.y+=p.vy*scale;p.z+=p.vz*scale;
      }
    }
    const out=new Float32Array(count*dim);
    for(const p of points){
      out[p.i*dim]=p.x;out[p.i*dim+1]=p.y;
      if(!flat)out[p.i*dim+2]=p.z;
    }
    const packed=packFrame(out);
    frames.push({...packed,key:spec.key});
    restore(packed);
    if(k%4===0 || k===plan.length-1)progress?.((k+1)/plan.length);
    yield;
  }
  return {hash:plan.at(-1)?.key,frames};
}

async function motionJob(graph,cache,signal,flat,progress){
  const {nodes,edges}=graph;
  const plan=motionPlan(nodes,edges,flat,graph);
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
  const next=hit?cache:await runWorker({plan,flat,prefix,edges,groupSpacing:graph.groupSpacing,nodeSize:graph.nodeSize,
    nodes:nodes.map(({source,group,sub,ring})=>({source,group,sub,ring}))},signal,progress);
  if(!next || signal.aborted)return null;
  const frames=next.frames.map((packed,k)=>{
    const {count,links,t}=plan[k];
    return {t,count,links,xyz:unpackFrame(packed)};
  });
  return {cache:next,plan,frames,reused:prefix.length};
}
