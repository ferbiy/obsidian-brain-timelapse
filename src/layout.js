// Self-contained: the same pure solver runs in a Blob worker and the Node tests.
function solveLayout({nodes, edges, positions}) {
  const tau = 2*Math.PI;
  let seed = 93751;
  function rand() { seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; }
  const normal = () => Math.sqrt(-2*Math.log(1-rand())) * Math.cos(tau*rand());
  const scatter = (p,s) => p.map(v => v + s*normal());
  const groups = [...new Set(nodes.filter(n=>!n.ring).map(n=>n.group))].sort();
  const anchors = new Map(groups.map((g,i) => {
    const a = i*2.399963, r = groups.length===1 ? 0 : .42+.5*Math.sqrt(i/groups.length);
    return [g, [r*Math.cos(a), .79*r*Math.sin(a), .29*Math.sin(a*2.7)]];
  }));
  const subgroups = new Map();
  const rings = nodes.filter(n=>n.ring).length;
  let rank = 0;
  const points = nodes.map((n,i) => {
    const saved = positions[n.path];
    const fixed = Array.isArray(saved) && saved.length===4 && saved[3]===+n.ring
      && saved.every(x=>Number.isFinite(x) && Math.abs(x)<10);
    let target;
    if (n.ring) {
      // Interleave three tilted streams in date order. No folder has a reserved lane.
      const u = rank/Math.max(1,rings), lane = rank++%3;
      const a = u*7.7 + lane*tau/3 + .024*normal();
      const r = 1.24 + .62*u + .054*Math.sin(3*a+u*5);
      target = scatter([r*Math.cos(a), .23*Math.sin(a+.7)*r+.126*Math.sin(3*a+lane), .93*r*Math.sin(a)], .038);
    } else {
      const key = JSON.stringify([n.group,n.sub]);
      if (!subgroups.has(key)) subgroups.set(key,scatter(anchors.get(n.group),n.sub ? .145 : 0));
      target = subgroups.get(key);
    }
    const x = fixed ? saved.slice(0,3) : n.ring ? target : scatter(target,.21);
    return {i,x,target,fixed,ring:n.ring,v:[0,0,0],neighbors:[]};
  });
  const core = points.filter(p=>!p.ring);
  const moving = core.filter(p=>!p.fixed);
  const incremental = points.some(p=>p.fixed);
  const springs = [];
  for (const [i,j] of edges) {
    const a=points[i], b=points[j];
    if (a.fixed && b.fixed) continue;
    if (a.fixed) b.neighbors.push(a);
    if (b.fixed) a.neighbors.push(b);
    if (a.ring || b.ring) continue;
    const same = nodes[i].group===nodes[j].group;
    const w = Math.pow(10/Math.max(10,nodes[i].degree,nodes[j].degree),.48);
    springs.push({a,b,same,w});
  }
  for (const p of moving) {
    if (!p.neighbors.length) continue;
    const center = [0,0,0];
    for (const other of p.neighbors) for(let k=0;k<3;k++) center[k]+=other.x[k]/p.neighbors.length;
    p.target = center.map((v,k)=>.88*v+.12*p.target[k]);
    p.x = scatter(center,.068);
  }

  // Local softened repulsion. A cell list bounds work on large imports.
  const steps = !moving.length ? 0 : incremental ? 32 : core.length>3000 ? 58 : 104;
  const cells = new Map();
  const width = .18*Math.min(1,Math.sqrt(1800/Math.max(1,core.length)));
  const key = (x,y,z) => (x*1024+y)*1024+z;
  const strength = .0000084*Math.min(1,1800/Math.max(1,core.length));
  for (let step=0;step<steps;step++) {
    cells.clear();
    for (const p of core) {
      const id = key(Math.floor(p.x[0]/width),Math.floor(p.x[1]/width),Math.floor(p.x[2]/width));
      if (!cells.has(id)) cells.set(id,[]);
      cells.get(id).push(p);
    }
    for (const a of moving) {
      const {x,v} = a;
      for(let k=0;k<3;k++) v[k]=.65*v[k]+.029*(a.target[k]-x[k]);
      const cx=Math.floor(x[0]/width),cy=Math.floor(x[1]/width),cz=Math.floor(x[2]/width);
      for(let i=cx-1;i<=cx+1;i++) for(let j=cy-1;j<=cy+1;j++) for(let k=cz-1;k<=cz+1;k++) {
        const cell = cells.get(key(i,j,k));
        if (!cell) continue;
        for (const b of cell) {
          if (a===b) continue;
          const dx=x[0]-b.x[0],dy=x[1]-b.x[1],dz=x[2]-b.x[2];
          const r2=dx*dx+dy*dy+dz*dz+.00043;
          if (r2>width*width) continue;
          const force=strength/(r2*Math.sqrt(r2)*(1+9*r2));
          v[0]+=dx*force; v[1]+=dy*force; v[2]+=dz*force;
        }
      }
    }
    for (const {a,b,same,w} of springs) {
      const d=Math.hypot(a.x[0]-b.x[0],a.x[1]-b.x[1],a.x[2]-b.x[2]) || .001;
      const pull=w*(same ? .022 : .007)*(1-(same ? .135 : .35)/d);
      for(let k=0;k<3;k++) {
        const f=(b.x[k]-a.x[k])*pull;
        if(!a.fixed) a.v[k]+=f;
        if(!b.fixed) b.v[k]-=f;
      }
    }
    const cool=Math.min(1,(steps-step)/28);
    for(const p of moving) for(let k=0;k<3;k++) p.x[k]+=cool*Math.max(-.035,Math.min(.035,p.v[k]));
  }
  return Object.fromEntries(points.map(p=>[nodes[p.i].path,[...p.x.map(v=>+v.toFixed(6)),+p.ring]]));
}

function layoutJob(graph, positions, signal) {
  const {nodes,edges}=graph;
  if (!nodes.length) return {};
  // A warm open or a change to the player settings needs no worker or structured clone.
  if (Object.keys(positions).length===nodes.length && nodes.every(n=>{
    const p=positions[n.path];
    return Array.isArray(p) && p.length===4 && p[3]===+n.ring
      && p.every(x=>Number.isFinite(x) && Math.abs(x)<10);
  })) return positions;
  const input = nodes.map(({path,group,sub,degree,ring})=>({path,group,sub,degree,ring}));
  const code = 'self.onmessage = e => self.postMessage((' + solveLayout.toString() + ')(e.data))';
  const url = URL.createObjectURL(new Blob([code], {type:'text/javascript'}));
  return new Promise((resolve,reject) => {
    let worker;
    function finish(value, error) {
      signal.removeEventListener('abort',cancel);
      worker?.terminate();
      URL.revokeObjectURL(url);
      if (error) reject(error);
      else resolve(value);
    }
    function cancel() { finish(null); }
    try {
      worker = new Worker(url);
      signal.addEventListener('abort',cancel);
      worker.onmessage = e=>finish(e.data);
      worker.onerror = e=>finish(null, new Error(e.message || 'Layout worker failed'));
      worker.postMessage({nodes:input,edges,positions});
    } catch (error) { finish(null,error); }
  });
}
function changePaths(positions, oldPath, newPath) {
  for (const path of Object.keys(positions)) {
    if (path!==oldPath && !path.startsWith(oldPath+'/')) continue;
    if (newPath) positions[normalizePath(newPath+path.slice(oldPath.length))] = positions[path];
    delete positions[path];
  }
}
