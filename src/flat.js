// Orthographic playback. Rendering, picking and fit share CSS-pixel coordinates.
function makeFlatScene(canvas,graph,quality,output){
  const c=canvas.getContext('2d',{alpha:false,willReadFrequently:true}),root=canvas.parentElement;
  const win=canvas.ownerDocument.defaultView;
  const frame={t:0,count:0,links:0};
  let nodes,edges,groups,sample,spacing,rect,fit,scale,ox,oy,background,line,accent;
  let frozen,bounds,panX=0,panY=0,zoom=1,selection=-1,hoverGroup=-1,hoverNode=-1;
  function refreshTheme(){
    const css=win.getComputedStyle(canvas);
    const token=(name,fallback)=>css.getPropertyValue(name).trim()||fallback;
    background=token('--bt-panel','#f9f9fb');
    line=token('--graph-line',token('--bt-muted','#656675'));
    accent=token('--graph-node-focused',token('--bt-accent','#7055cd'));
  }
  function resize(next){
    const w=canvas.clientWidth||800,h=canvas.clientHeight||600;
    const density=output?output.height/1080:Math.min(win.devicePixelRatio||1,next==='high'?2:1,2880/Math.max(w,h));
    const width=Math.round(w*density),height=Math.round(h*density);
    if(canvas.width!==width || canvas.height!==height){
      canvas.width=width;canvas.height=height;
    }
    c.setTransform(width/w,0,0,height/h,0,0);
    if(output){
      rect={left:output.pad+48,right:w-48,top:45,bottom:h-100};
      rect.w=rect.right-rect.left;rect.h=rect.bottom-rect.top;
      return;
    }
    const box=canvas.getBoundingClientRect();
    const area=cls=>root.querySelector('.bt-'+cls)?.getBoundingClientRect();
    const legend=area('legend'),info=area('info'),tools=area('corner'),controls=area('controls');
    const margin=Math.max(9,Math.min(w,h)*.022);
    const left=Math.max(legend?.right||0,info?.right||0)-box.left+margin;
    const top=(tools?.bottom||box.top)-box.top+margin;
    const right=w-margin*1.6,bottom=(controls?.top||box.top+h)-box.top-margin;
    // In a narrow split, place the diagram below the date and above the
    // collapsed legend. Keep the legend column clear whenever it expands.
    rect={left,top,right,bottom};
    if(w<=640 && root.querySelector('.bt-legend.bt-collapsed')){
      rect.left=margin;rect.top=Math.max(top,(info?.bottom||0)-box.top+margin);
      rect.bottom=Math.min(bottom,(legend?.top||box.top+h)-box.top-margin);
    }
    rect.w=Math.max(1,rect.right-rect.left);rect.h=Math.max(1,rect.bottom-rect.top);

  }
  function setGraph(next){
    const indices=new Map(next.groups.map((g,i)=>[g.name,i]));
    frame.width=linkWidth(next.linkThickness);
    groups=next.groups;
    sample=motionTrack(next,2);
    spacing=screenSpacing(next.nodes.length,next.groupSpacing);
    const nodeScale=markerScale(next);
    nodes=next.nodes.map((n,i)=>({
      i,r:markerRadius(n,nodeScale)*(n.ring?1.13:.847),t:n.t,linkT:n.linkT,approx:n.approx,group:indices.get(n.group),title:n.title,path:n.path
    }));
    edges=next.edges;
    hoverNode=hoverGroup=-1;
    resize(quality);
  }
  function project(){
    bounds=sample(frame.t,frame.count);
    fit=Math.min(rect.w/bounds.width,rect.h/bounds.height,4.5)*.815;
    scale=fit/zoom;
    ox=rect.left+rect.w/2+panX-bounds.x*scale;
    oy=rect.top+rect.h/2+panY-bounds.y*scale;
    if(frozen){
      const h=canvas.clientHeight;
      scale=frozen.scale*h;
      ox=(rect.left+rect.right)/2+frozen.dx*h;
      oy=(rect.top+rect.bottom)/2+frozen.dy*h;
    }
    for(let i=0;i<frame.count;i++){
      const n=nodes[i];
      const x=bounds.coords[i*3],y=bounds.coords[i*3+1];
      const cx=frozen?.x??bounds.x,cy=frozen?.y??bounds.y;
      const lens=rimScale((x-cx)*(frozen?.fit??fit),(y-cy)*(frozen?.fit??fit),rect.w*.477,rect.h*.477);
      spacing.x[i]=ox+(cx+(x-cx)*lens)*scale;
      spacing.y[i]=oy+(cy+(y-cy)*lens)*scale;
      spacing.r[i]=Math.min(13,n.r*scale)*(.42+.58*clamp((frame.t-n.t)*5));
    }
    spacing.separate(frame.count);
    for(let i=0;i<frame.count;i++){
      const n=nodes[i];
      n.px=spacing.x[i];n.py=spacing.y[i];n.size=spacing.r[i];
    }
  }
  function pick(x,y){
    if(x<rect.left || x>rect.right || y<rect.top || y>rect.bottom)return null;
    let best=Infinity,hit=null;
    for(let i=0;i<frame.count;i++){
      const n=nodes[i],d=(n.px-x)**2+(n.py-y)**2;
      if(d<best && d<Math.max(5,n.size)**2){best=d;hit=n;}
    }
    return hit;
  }
  function draw(){
    c.fillStyle=background;
    c.fillRect(0,0,canvas.clientWidth,canvas.clientHeight);
    c.save();
    c.beginPath();c.rect(rect.left,rect.top,rect.w,rect.h);c.clip();
    const focus=hoverNode>=0 && hoverNode<frame.count?nodes[hoverNode]:null;
    const group=hoverGroup>=0?hoverGroup:selection;
    const filtered=!!focus || group>=0;
    const width=frame.width;
    const density=Math.min(1,Math.sqrt(1000/Math.max(1,frame.links)))/Math.sqrt(Math.max(1,width));
    const neighbors=new Set();
    // Batch quiet links by kind. A single stroke also bounds opacity where
    // many nearly coincident links would otherwise build up a grey patch.
    const local=new win.Path2D(),cross=new win.Path2D(),lit=new win.Path2D();
    for(let i=0;i<frame.links;i++){
      const [a,b]=edges[i],p=nodes[a],q=nodes[b];
      const related=focus?(a===focus.i || b===focus.i):group>=0 && (p.group===group || q.group===group);
      if(related){neighbors.add(a);neighbors.add(b);}
      const age=frame.t-q.linkT;
      if(!filtered && age<1.10){
        c.strokeStyle=groups[q.group].color;
        c.lineWidth=1.2*width;
        c.globalAlpha=(.1+.67*(1-age/1.10)**2)*Math.sqrt(density);
        c.beginPath();c.moveTo(p.px,p.py);c.lineTo(q.px,q.py);c.stroke();
      }else{
        const path=related?lit:p.group===q.group?local:cross;
        path.moveTo(p.px,p.py);path.lineTo(q.px,q.py);
      }
    }
    c.strokeStyle=line;
    c.lineWidth=.68*width;
    c.globalAlpha=.135*density*(filtered?.19:1);c.stroke(cross);
    c.lineWidth=.83*width;
    c.globalAlpha=.32*density*(filtered?.19:1);c.stroke(local);
    if(filtered){
      c.strokeStyle=focus?accent:groups[group].color;
      c.globalAlpha=focus?.94:.54;c.lineWidth=width*(focus?1.65:1.04);c.stroke(lit);
    }
    for(let i=0;i<frame.count;i++){
      const n=nodes[i],r=n.size,x=n.px,y=n.py;
      if(x+r<rect.left || y+r<rect.top || x-r>rect.right || y-r>rect.bottom)continue;
      const color=groups[n.group].color;
      c.globalAlpha=!filtered || n===focus || (!focus && n.group===group)?1:neighbors.has(i)?.78:.15;
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);
      c.fillStyle=color;c.fill();
      if(n.approx){
        c.beginPath();c.arc(x,y,r*.58,0,Math.PI*2);c.fillStyle=background;c.fill();
      }
    }
    if(focus){
      c.globalAlpha=1;c.lineWidth=1.6;c.strokeStyle=accent;
      c.beginPath();c.arc(focus.px,focus.py,focus.size+2.6,0,Math.PI*2);c.stroke();
    }
    c.restore();
  }
  function place(time){
    frame.t=time;
    let count=0,links=0;
    while(count<nodes.length && nodes[count].t<=time)count++;
    while(links<edges.length && nodes[edges[links][1]].linkT<=time)links++;
    frame.count=count;frame.links=links;
    project();
    return frame;
  }
  function paint(time){
    place(time);draw();
    return frame;
  }
  refreshTheme();
  setGraph(graph);
  return {
    cameraState(){
      const h=canvas.clientHeight;
      return {kind:'flat',x:bounds.x,y:bounds.y,fit:fit*1080/h,scale:scale/h,dx:(ox-(rect.left+rect.right)/2)/h,dy:(oy-(rect.top+rect.bottom)/2)/h};
    },
    freeze(state,t){
      frozen=null;
      if(!state)return;
      if(state.kind==='flat')frozen=state;
      else {place(t);frozen=this.cameraState();}
    },
    mode:'Canvas 2D',place,paint,pick,setGraph,refreshTheme,
    resize(next){quality=next;resize(next);},
    setThickness(value){frame.width=linkWidth(value);},
    setColors(next){groups=next;},
    select(i){selection=i;},
    hoverNode(hit){const i=hit?.i??-1;if(i!==hoverNode){hoverNode=i;draw();}},
    hoverGroup(i){if(i!==hoverGroup){hoverGroup=i;draw();}},
    orbit(dx,dy,wheel=0,x,y){
      panX+=dx;panY+=dy;
      if(!wheel)return;
      // Keep the point under the cursor stationary during wheel zoom.
      const next=clamp(zoom*Math.exp(clamp(wheel*.0012,-.5,.5)),.04,4);
      const u=x===undefined?0:x-rect.left-rect.w/2,v=y===undefined?0:y-rect.top-rect.h/2;
      panX=u+(panX-u)*zoom/next;panY=v+(panY-v)*zoom/next;zoom=next;
    },
    reset(){panX=panY=0;zoom=1;},
    screenPoint(i){const n=nodes[i];return [n.px,n.py,n.size];},
    dispose(){canvas.width=canvas.height=1;}
  };
}
