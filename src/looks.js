// The same group palette and timeline are shared across layouts.
function styleNames(tr) {
  return {
    classic:tr('Classic','Класичний'),
    flat:tr('Flat','Плаский'),
    constellation:tr('Constellation','Сузір’я'),
    ink:tr('Ink','Туш'),
    wow:'Wow',
    modes:tr('Normal Modes','Нормальні моди'),
    potential:tr('Potential','Потенціал'),
    collapse:tr('Collapse','Колапс')
  };
}
const planarStyle=style=>style==='flat'||style==='ink';

function blendHex(a,b,t){
  const bits=[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t));
  return '#'+bits.map(x=>x.toString(16).padStart(2,'0')).join('');
}

// Adjust the on-screen swatches and graph together. Preserve the underlying overrides.
function displayGroups(groups,style,root){
  const doc=root.ownerDocument,dark=doc.body.classList.contains('theme-dark');
  let base=dark?'#ffffff':'#20232a';
  if(style==='flat'){
    const token=doc.defaultView.getComputedStyle(root).getPropertyValue('--graph-node').trim();
    if(token){
      // Resolve the host's CSS color to sRGB for both the canvas and the swatches.
      const tile=doc.createElement('canvas');
      tile.width=tile.height=1;
      const c=tile.getContext('2d');
      c.fillStyle=token;c.fillRect(0,0,1,1);
      base='#'+Array.from(c.getImageData(0,0,1,1).data.slice(0,3),x=>x.toString(16).padStart(2,'0')).join('');
    }
  }
  return groups.map(g=>{
    if(g.custom)return g;
    let color=g.color;
    if(style==='ink'){
      color=blendHex(color,dark?'#dac9ae':'#473d34',dark?.36:.43);
    }else if(style==='flat'){
      color=blendHex(color,base,dark?.12:.23);
    }else if(style==='constellation'){
      color=blendHex(color,'#e1efff',.28);
    }else if(style==='classic'){
      color=blendHex(color,'#e3eaff',.12);
    }
    return {...g,color};
  });
}

// Offscreen paper and sky textures are deterministic and reused across frames.
function drawingSurface(canvas,style,frame,scene) {
  const c=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  const doc=canvas.ownerDocument;
  const ink=style==='ink',stars=style==='constellation',wow=style==='wow';
  let paper,background,stroke,line,opacity,high;
  const sprites=new Map();
  function resize(quality){
    high=quality==='high';
    const dark=doc.body.classList.contains('theme-dark');
    background=ink?(dark?'#222422':'#f6f0e2'):'#050b19';
    stroke=ink?(dark?'#e1d6bd':'#39342e'):'#d2eaff';
    line=stroke;
    opacity=ink?.30:stars?.29:wow?.31:.2;
    paper=doc.createElement('canvas');
    const w=paper.width=canvas.width,h=paper.height=canvas.height;
    const ctx=paper.getContext('2d');
    ctx.fillStyle=background;
    ctx.fillRect(0,0,w,h);
    let seed=2179;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    if(ink){
      const texture=ctx.getImageData(0,0,w,h),pixels=texture.data;
      for(let j=0;j<pixels.length;j+=4){
        const grain=(rand()+rand()-1)*(dark?7:10);
        for(let k=0;k<3;k++)pixels[j+k]+=grain;
      }
      ctx.putImageData(texture,0,0);
      ctx.strokeStyle=stroke;
      ctx.globalAlpha=.065;
      ctx.lineWidth=.6;
      ctx.beginPath();
      for(let i=0;i<w*h/290;i++){
        const x=rand()*w,y=rand()*h;
        ctx.moveTo(x,y);ctx.lineTo(x+rand()*5-2.5,y+rand()*3-1.5);
      }
      ctx.stroke();
    }else{
      const sky=ctx.createRadialGradient(w*.56,h*.45,0,w*.56,h*.45,w*.72);
      sky.addColorStop(0,stars?'#101b38':'#10223a');sky.addColorStop(1,'#020613');
      ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
      for(let i=0;i<w*h/600;i++){
        ctx.fillStyle='rgba(180,211,255,'+(.06+.36*rand()**5)+')';
        ctx.fillRect(rand()*w,rand()*h,1,1);
      }
    }
  }
  function glow(hex){
    if(sprites.has(hex))return sprites.get(hex);
    const tile=doc.createElement('canvas');
    tile.width=tile.height=64;
    const ctx=tile.getContext('2d'),g=ctx.createRadialGradient(32,32,1,32,32,32);
    g.addColorStop(0,hex+'a0');g.addColorStop(.24,hex+'34');g.addColorStop(1,hex+'00');
    ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
    sprites.set(hex,tile);
    return tile;
  }
  function paint(){
    const {events,edges,project,width,height,selection}=scene();
    c.setTransform(1,0,0,1,0,0);
    c.drawImage(paper,0,0);
    c.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    const pts=Array.from({length:frame.count},(_,i)=>project(i));
    const simplify=!high || frame.count>3500;
    c.lineCap=ink?'round':'butt';
    const fade=1/Math.sqrt(Math.max(1,frame.width));
    c.strokeStyle=line;
    const density=Math.min(1,Math.sqrt(1900/Math.max(1,frame.links)));
    for(let i=0;i<frame.links;i++){
      const [a,b]=edges[i],p=pts[a],q=pts[b];
      if(!p||!q)continue;
      const active=selection<0||events[b].category===selection||events[a].category===selection;
      const age=frame.t-events[b].linkT;
      const weight=events[a].category===events[b].category?.68:.22;
      const fresh=clamp(1-age/1.26);
      c.globalAlpha=fade*(opacity*weight*density+.57*fresh*fresh)*(active?1:.08)*(events[b].ring?.48:1)*clamp(age*10);
      c.lineWidth=frame.width*(ink?.84+1.26*fresh:stars?.65:wow?1.35:1);
      if(!ink)c.strokeStyle=events[b].hex;
      c.beginPath();c.moveTo(p[0],p[1]);
      if(wow){
        c.quadraticCurveTo((p[0]+q[0])*.5+14,(p[1]+q[1])*.5-23,q[0],q[1]);
      }else if(ink){
        // Draw the exact leading section of the quadratic pen stroke.
        const u=clamp(age/.57),v=1-u,bend=Math.sin(i*37.27)*.056;
        const x=(p[0]+q[0])*.5+(q[1]-p[1])*bend,y=(p[1]+q[1])*.5+(p[0]-q[0])*bend;
        c.quadraticCurveTo(v*p[0]+u*x,v*p[1]+u*y,
          v*v*p[0]+2*v*u*x+u*u*q[0],v*v*p[1]+2*v*u*y+u*u*q[1]);
      }else c.lineTo(q[0],q[1]);
      c.stroke();
    }
    for(let i=0;i<frame.count;i++){
      if(!pts[i])continue;
      const [x,y,r]=pts[i],n=events[i];
      const active=selection<0||n.category===selection;
      c.globalAlpha=active?1:.12;
      if(!ink && !stars && !simplify && !n.approx)c.drawImage(glow(n.hex),x-6*r,y-6*r,r*12,r*12);
      c.fillStyle=n.approx?background:n.hex;
      c.strokeStyle=n.approx?n.hex:ink?stroke:background;
      c.lineWidth=n.approx?Math.max(1.4,r*.34):ink?.95:1.05;
      c.beginPath();
      if(ink && !simplify){
        const a=n.phase;
        c.ellipse(x,y,r*(1+.075*Math.sin(a)),r*.92,a,0,Math.PI*2);
      }else c.arc(x,y,r,0,Math.PI*2);
      c.fill();
      if(n.approx || ink)c.stroke();
      if(ink && !simplify && !n.approx && n.degree>5){
        c.beginPath();c.arc(x+.17*r,y-.14*r,r*1.24,n.phase,n.phase+4.4);c.stroke();
      }
      if(stars && !n.approx && n.degree>6){
        c.strokeStyle='#e7f2ff';c.lineWidth=.88;
        c.beginPath();c.moveTo(x-3*r,y);c.lineTo(x+3*r,y);c.moveTo(x,y-4*r);c.lineTo(x,y+4*r);c.stroke();
      }
    }
    c.globalAlpha=1;
  }
  return {mode:'Canvas 2D',paint,resize,recolor(){sprites.clear();},release(){sprites.clear();paper=null;}};
}
