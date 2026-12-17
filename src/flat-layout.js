// The solver and the renderer use the same units for positions and disc radii.
function flatRadius(n){
  return n.ring ? 2.45+.35*Math.sqrt(Math.min(8,n.degree)) : 3.05+.68*Math.sqrt(Math.min(18,n.degree));
}

// [x, y, reserved radius, ring, group, anchor x, anchor y]. Each pair
// has 23% extra clearance, so a small degree change can use that space.
function validFlatPosition(p,n){
  return Array.isArray(p) && p.length===7 && p[3]===+n.ring && p[4]===n.group &&
    p[2]*1.23>=flatRadius(n) && p[2]<=6 && [0,1,2,5,6].every(i=>Number.isFinite(p[i]) && Math.abs(p[i])<1e7);
}

function* flatLayoutSteps({nodes,edges,positions}){
  const {sin,cos,sqrt,hypot,max,min,PI}=Math;
  const golden=PI*(3-sqrt(5)),tau=PI*2;
  const groups=new Map(),ring=[],result={};
  let work=0;
  const points=[];
  for(const [i,n] of nodes.entries()){
    if(++work%512===0)yield;
    const saved=positions[n.path],fixed=validFlatPosition(saved,n);
    const p={i,fixed,r:fixed?saved[2]:flatRadius(n),near:[],x:0,y:0};
    points.push(p);
    if(n.ring){
      if(fixed){p.x=saved[0];p.y=saved[1];}
      ring.push(p);
      continue;
    }
    if(!groups.has(n.group))groups.set(n.group,{name:n.group,items:[],area:0,x:0,y:0,fixed:false});
    const group=groups.get(n.group);
    if(fixed){
      group.fixed=true;
      group.x=saved[5];group.y=saved[6];
      p.x=saved[0]-group.x;p.y=saved[1]-group.y;
    }
    group.items.push(p);
    group.area+=p.r*p.r;
  }
  for(const [a,b] of edges){
    if(++work%1024===0)yield;
    if(nodes[a].group!==nodes[b].group || nodes[a].ring)continue;
    if(!points[a].fixed)points[a].near.push(points[b]);
    if(!points[b].fixed)points[b].near.push(points[a]);
  }

  // Local spatial index. The largest possible pair of padded radii fits in one cell.
  const cells=new Map(),step=18;
  const key=(x,y)=>x*2000000+y;
  function add(p){
    const id=key(Math.floor(p.x/step),Math.floor(p.y/step));
    if(!cells.has(id))cells.set(id,[]);
    cells.get(id).push(p);
  }
  function nearby(p,repel){
    const u=Math.floor(p.x/step),v=Math.floor(p.y/step);
    for(let x=u-1;x<=u+1;x++)for(let y=v-1;y<=v+1;y++){
      const list=cells.get(key(x,y));
      if(!list)continue;
      for(const q of list){
        if(p===q)continue;
        const dx=p.x-q.x,dy=p.y-q.y,d2=dx*dx+dy*dy;
        const gap=(p.r+q.r)*(repel?1.5:1.23);
        if(d2>=gap*gap)continue;
        if(!repel)return true;
        const d=sqrt(d2)||.001,f=(gap/d-1)*.34;
        p.dx+=dx*f;p.dy+=dy*f;
      }
    }
    return false;
  }
  // Hard collision pass after relaxation. Only new discs search for an open spot.
  function* settle(p){
    const x=p.x,y=p.y;
    for(let k=1;nearby(p,false);k++){
      if(k%128===0)yield;
      const d=.65*p.r*sqrt(k),a=(k+p.i)*golden;
      p.x=x+d*cos(a);p.y=y+d*sin(a);
    }
    add(p);
  }
  const clusters=[...groups.values()];
  for(const g of clusters){
    const moving=g.items.filter(p=>!p.fixed);
    g.changed=!!moving.length;
    const radius=1.85*sqrt(g.area);
    for(const [i,p] of moving.entries()){
      const a=golden*i+g.items.length*.43;
      const d=radius*sqrt((i*.41421356+.31)%1);
      p.x=d*cos(a);p.y=d*sin(a);
      if(g.fixed){
        const neighbors=p.near.filter(q=>q.fixed);
        if(neighbors.length){
          p.x=.08*p.x+neighbors.reduce((s,q)=>s+q.x,0)/neighbors.length;
          p.y=.08*p.y+neighbors.reduce((s,q)=>s+q.y,0)/neighbors.length;
        }
      }
    }
    // Same-group springs shorten local paths. Independent anchor wells keep
    // cross-group links from pulling whole clusters through one another.
    const iterations=!moving.length?0:g.fixed?16:32;
    for(let t=0;t<iterations;t++){
      cells.clear();
      for(const p of g.items)add(p);
      for(const p of moving){
        if(++work%128===0)yield;
        const d=hypot(p.x,p.y)||1;
        const pull=.003+max(0,1-radius/d)*.38;
        p.dx=-p.x*pull;p.dy=-p.y*pull;
        const stiffness=.041/max(1,p.near.length);
        for(const q of p.near){
          const dx=q.x-p.x,dy=q.y-p.y;
          const f=stiffness*(1-2.8*(p.r+q.r)/(hypot(dx,dy)||1));
          p.dx+=dx*f;p.dy+=dy*f;
        }
        nearby(p,true);
      }
      for(const p of moving){
        const k=min(1,5/(hypot(p.dx,p.dy)||1));
        p.x+=p.dx*k;p.y+=p.dy*k;
      }
    }
    cells.clear();
    for(const p of g.items)if(p.fixed)add(p);
    for(const p of moving){
      if(++work%128===0)yield;
      yield* settle(p);
    }
    g.r=0;
    for(const p of g.items)g.r=max(g.r,hypot(p.x,p.y)+p.r);
  }

  // Pack measured cluster envelopes into a landscape shape. Keep cached
  // anchors unless growth actually closes the gap to another cluster.
  clusters.sort((a,b)=>b.fixed-a.fixed || a.changed-b.changed || b.r-a.r || (a.name<b.name?-1:1));
  const placed=[];
  function clear(x,y,r){
    for(const g of placed)if((x-g.x)**2+(y-g.y)**2 < (g.r+r+max(6,.17*min(g.r,r)))**2)return false;
    return true;
  }
  // A shelf bounds placement cost for vaults with thousands of distinct tags.
  const width=sqrt(clusters.reduce((s,g)=>s+(g.r*2.35+9)**2,0)*1.6);
  let rowX=-width/2,rowY=0,rowHeight=0;
  for(const g of clusters){
    if(++work%64===0)yield;
    if(g.fixed && (!g.changed || clear(g.x,g.y,g.r))){
      rowY=max(rowY,g.y+g.r+9);
    }else if(clusters.length>64){
      const size=g.r*2.35+9;
      if(rowX+size>width/2){rowX=-width/2;rowY+=rowHeight;rowHeight=0;}
      g.x=rowX+size/2;g.y=rowY+size/2;
      rowX+=size;rowHeight=max(rowHeight,size);
    }else{
      let best=Infinity;
      for(const h of placed){
        const d=g.r+h.r+max(10,.33*min(g.r,h.r));
        for(let k=0;k<48;k++){
          const a=tau*k/48+.085;
          const x=h.x+d*cos(a),y=h.y+d*sin(a);
          const score=(x/1.57)**2+y*y;
          if(score<best && clear(x,y,g.r)){g.x=x;g.y=y;best=score;}
        }
      }
    }
    placed.push(g);
  }
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const g of clusters)for(const p of g.items){
    const x=g.x+p.x,y=g.y+p.y;
    result[nodes[p.i].path]=[x,y,p.r,0,g.name,g.x,g.y];
    x0=min(x0,x);y0=min(y0,y);x1=max(x1,x);y1=max(y1,y);
  }
  if(!ring.length)return result;

  // Sparse groups occupy an elliptical band outside the actual core. A
  // low-discrepancy angle spreads even the earliest arrivals around the band.
  const cx=clusters.length?(x0+x1)/2:0,cy=clusters.length?(y0+y1)/2:0;
  const aspect=1.58;
  const distance=(x,y)=>hypot((x-cx)/aspect,y-cy);
  let outer=0;
  for(const g of clusters)for(const p of g.items)outer=max(outer,distance(p.x+g.x,p.y+g.y)+p.r);
  const inner=outer+max(16,outer*.105);
  const band=max(16,sqrt(inner*inner+ring.length*16)-inner,outer*.145);
  cells.clear();
  for(const p of ring){
    if(p.fixed && distance(p.x,p.y)>outer+max(9,outer*.05))add(p);
    else p.fixed=false;
  }
  for(const [i,p] of ring.entries()){
    if(++work%128===0)yield;
    if(!p.fixed){
      const a=i*golden;
      const d=sqrt(inner*inner+((inner+band)**2-inner*inner)*((i*.41421356+.31)%1));
      p.x=cx+aspect*d*cos(a);p.y=cy+d*sin(a);
      // Search along and then outside the band, never into the core.
      for(let k=1;nearby(p,false);k++){
        if(k%128===0)yield;
        const b=a+k*golden,r=d+k*.18;
        p.x=cx+aspect*r*cos(b);p.y=cy+r*sin(b);
      }
      add(p);
    }
    result[nodes[p.i].path]=[p.x,p.y,p.r,1,nodes[p.i].group,0,0];
  }
  return result;
}
