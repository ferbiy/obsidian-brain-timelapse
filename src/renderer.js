// Adapted from the supplied WebGL2 scene. Every instance owns its canvas and GPU state.
function makeScene(canvas, graph, quality, style, force2D=false) {
  if(style==='flat')return makeFlatScene(canvas,graph,quality);
  const planar=planarStyle(style),stars=style==='constellation',quiet=style!=='wow';
  let panX=0,panY=0;
  let edges,events,poses,colors;
  const H=1080, focal=1530, TAU=2*Math.PI;
  let W,ox,oy,pad,selection=-1,angles=null,zoom=1,view;
  const {sin,cos,sqrt,max,min,pow}=Math;
  const mix=(x,y,k)=>x+(y-x)*k;
  const mul=(v,s)=>v.map(x=>x*s),add=(v,w)=>v.map((x,j)=>x+w[j]);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=v=>mul(v,1/(Math.hypot(...v)||1));
  const dir=()=>norm([gauss(),gauss(),gauss()]);
  const loc=(a,b,t)=>a.map((x,j)=>mix(x,b[j],t));
  const dist=(a,b)=>Math.hypot(...a.map((x,j)=>x-b[j]));
  let state=914136;
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  const gauss=()=>sqrt(-2*Math.log(1-rand()))*cos(TAU*rand());
  function setColors(groups) {
    const linear=groups.map(g=>g.color.slice(1).match(/../g).map(x=>max(.012,pow(parseInt(x,16)/255,quiet?1:1.8))));
    for(const [i,n] of events.entries()){
      n.hex=groups[n.category].color;
      colors.set(linear[n.category],i*4);
    }
    engine?.recolor?.();
  }
  function pointRadius(n){
    const degree=min(n.degree,18);
    if(stars)return (n.ring?1.45:1.76)+.16*degree+.29*sqrt(max(0,degree-5));
    if(planar)return (n.ring?2.45:3.15)+sqrt(degree)*.74;
    return (n.ring?2.25:2.86)+sqrt(degree)*.54;
  }
  function setGraph(next){
    const indices=new Map(next.groups.map((g,i)=>[g.name,i]));
    edges=next.edges;
    state=914136;
    events=next.nodes.map(n=>({
      ...n,pos:n.p.slice(0,3),category:indices.get(n.group),phase:rand()*TAU,
      start:add(mul(n.p.slice(0,3),.85),mul(dir(),.09)),bend:mul(dir(),.076),
      radius:quiet ? pointRadius(n) : (n.ring ? .009 : .012)+.00155*sqrt(min(28,n.degree))
    }));
    poses=new Float32Array(512*Math.ceil(events.length/128));
    colors=new Float32Array(poses.length);
    track.clear();
    bufferSeed=state;
    engine?.uploadGraph?.();
    setColors(next.groups);
  }
  const frame={t:0,count:0,links:0};
  function update(t) {
    let count=0,links=0,recent=0;
    for(const n of events) {
      const age=t-n.t;
      if(age<0)break;
      const u=1-pow(1-clamp(age/(quiet?.78:.94)),3),bend=4*u*(1-u),j=count*4;
      for(let k=0;k<3;k++){
        const anchor=n.source>=0?mix(poses[n.source*4+k],n.pos[k],.075):n.start[k];
        poses[j+k]=mix(anchor,n.pos[k],u)+bend*n.bend[k]+(quiet?0:.006*sin(n.phase+k*2.35+t*.74));
      }
      poses[j+3]=age;
      recent+=max(0,1-age/.6);
      count++;
    }
    while(links<edges.length && edges[links][1]<count) links++;
    Object.assign(frame,{t,count,links,late:clamp(count/1500),activity:clamp(recent/25),wave:clamp(recent/18)*(.5+.5*cos(t*5))});
  }
  function basis([yaw,pitch,roll]){
    const a=cos(yaw),b=sin(yaw),c=cos(pitch),d=sin(pitch),e=cos(roll),f=sin(roll);
    return [e*a-f*d*b,-f*c,e*b+f*d*a, f*a+e*d*b,e*c,f*b-e*d*a,-c*b,d,c*a];
  }
  const proj=(r,x,y,z)=>[x*r[0]+y*r[1]+z*r[2],x*r[3]+y*r[4]+z*r[5],x*r[6]+y*r[7]+z*r[8]];
  const flight=t=>stars ? [.024*(t-60)-.18,.56+.1*sin(t*.097),-.1+.13*cos(t*.084)] :
    quiet ? [.046*(t-60)-.10,.48+.17*sin(t*.167-.6)-.09*clamp((t-47)/13),.139+.125*cos(.132*t)] :
    [.077*(t-60),.48+.18*sin(.212*t),.11+.17*cos(.18*t+.6)];
  // Sample bounds lazily. Symmetric smoothing also works when seeking backwards.
  const track=new Map();
  function bounds(t,r) {
    const sx=(W-pad)*.45/focal, sy=H*.37/focal;
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,near=-Infinity;
    for(const n of events) {
      if(n.t>t+.7)break;
      const [x,y,z]=proj(r,...n.pos);
      x0=min(x0,x-z*sx);x1=max(x1,x+z*sx);
      y0=min(y0,y-z*sy);y1=max(y1,y+z*sy);
      near=max(near,z);
    }
    return [(x0+x1)/2,(y0+y1)/2,max(near+1.05,(x1-x0)/(2*sx),(y1-y0)/(2*sy))];
  }
  // Ink projects the saved 3D coordinates onto a stationary plane.
  // Panning and zooming never change the projection or introduce perspective.
  function planarCamera(){
    const r=basis([.16,.64,.04]);
    if(!track.has('plane')){
      let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
      for(const n of events){
        const [x,y]=proj(r,...n.pos);
        left=min(left,x);right=max(right,x);bottom=min(bottom,y);top=max(top,y);
      }
      const fit=min((W-pad)*.89/max(1.05,right-left),H*.72/max(.86,top-bottom));
      track.set('plane',{x:(left+right)/2,y:(top+bottom)/2,fit});
    }
    const {x,y,fit}=track.get('plane');
    return {r,eye:[x,y,1],fit:fit/zoom};
  }
  function camera(t) {
    if(planar)return planarCamera();
    const r=basis(angles||flight(t));
    if(angles)return {r,eye:angles.eye,focus:angles.eye[2]};
    const eye=[0,0,0];
    let sum=0;
    for(let i=Math.floor(t*4)-4;i<=Math.floor(t*4)+4;i++){
      const w=max(0,1-((i-t*4)/4)**2)**3;
      const at=clamp(i/4,0,60);
      if(!track.has(at))track.set(at,bounds(at,basis(flight(at))));
      const b=track.get(at);
      for(let k=0;k<3;k++)eye[k]+=w*b[k];
      sum+=w;
    }
    for(let k=0;k<3;k++)eye[k]/=sum;
    return {r,eye,focus:eye[2]};
  }
  function orbit(dx,dy,wheel=0) {
    if(planar){
      panX+=dx*H/canvas.clientHeight;
      panY+=dy*H/canvas.clientHeight;
      zoom=clamp(zoom*Math.exp(clamp(wheel*.0012,-.5,.5)),.09,4);
      return;
    }
    if(!angles){
      angles=flight(frame.t);
      angles.target=[0,1,2].map(j=>view.eye[0]*view.r[j]+view.eye[1]*view.r[j+3]);
      angles.distance=view.eye[2];
    }
    angles[0]+=dx*.007;
    angles[1]=clamp(angles[1]+dy*.007,-1.55,1.55);
    zoom=clamp(zoom*Math.exp(clamp(wheel*.0012,-.5,.5)),.09,4);
    angles.eye=proj(basis(angles),...angles.target);
    angles.eye[2]+=angles.distance*zoom;
  }
  function project(i) {
    const j=i*4;
    const [x,y,z]=proj(view.r,poses[j],poses[j+1],poses[j+2]);
    if(planar){
      const size=events[i].radius*pow(zoom,-.55)*(1+.4*Math.exp(-poses[j+3]*5));
      return [ox+panX+view.fit*(x-view.eye[0]),oy+panY-view.fit*(y-view.eye[1]),size];
    }
    const depth=view.eye[2]-z;
    if(depth<=.055)return null;
    const f=focal/depth;
    return [ox+f*(x-view.eye[0]),oy-f*(y-view.eye[1]),quiet ? clamp(events[i].radius*pow(5.3/depth,.7),1.6,17):clamp(events[i].radius*f,2.1,48)];
  }
  function pick(px,py) {
    const scale=H/canvas.clientHeight;
    let best=Infinity,hit=null;
    for(let i=0;i<frame.count;i++){
      if(selection>=0 && events[i].category!==selection)continue;
      const p=project(i);
      if(!p)continue;
      const d=(px*scale-p[0])**2+(py*scale-p[1])**2;
      if(d<best && d<max(7*scale,p[2])**2){best=d;hit=events[i];}
    }
    return hit;
  }
  function basic(target) {
    return drawingSurface(target,style,frame,()=>({events,edges,project,width:W,height:H,selection}));
  }
  function makeBuffers(){
    const cells=[],tiny=[],extra=[],roots=[],synapses=[];
    state=bufferSeed;
    // Every third mote is in the base pass. More are added at high quality.
    let serial=0;
    function mote(p,i,r,flux,type,c){
      (++serial%3?extra:tiny).push(...p,i,rand()*TAU,r,flux,type,...c);
    }
    for(let i=0;i<(quiet?0:8000);i++){
      const p=[gauss()*2.55,gauss()*1.38,(rand()-.6)*6];
      mote(p,0,.62+rand()**5*3.2,.044+rand()**4*.33,2,loc([.19,.33,.72],[.42,.84,.96],rand()));
    }
    for(const [i,n] of events.entries()){
      cells.push(i,n.radius,+n.approx,+n.ring,n.phase);
      const density=stars?0:quiet?min(n.ring?22:9,Math.ceil(30000/events.length)):min(n.ring?47:23,Math.ceil(65000/events.length));
      for(let j=0;j<density;j++){
        const s=(.017+.22*rand()**1.5)*(n.ring?.69:1.);
        let p=[gauss()*s,gauss()*s,gauss()*s];
        const c=[rand()*.28,0,0];
        mote(p,i,.65+rand()**3*1.8,.045+rand()**2*.49,+n.ring,c);
      }
      // Tapered dendrites are confined to the vicinity of their own soma.
      const count=quiet||n.ring?0:min(6,Math.ceil(11000/events.length));
      for(let j=0;j<count;j++){
        const arm=dir(),side=norm(cross(arm,dir()));
        const length=.065*(.7+rand()*.88);
        const bend=mul(side,length*(rand()-.5)*.8);
        const tip=add(mul(arm,length),mul(bend,.25));
        const first=add(mul(arm,length*.34),bend);
        const second=add(mul(arm,length*.58),mul(bend,-.68));
        const w=.67*(.58+rand());
        roots.push(i,i,rand()*TAU,w,...first,.36,...second,0,
          0,...tip,1);
        if(j%2===0){
          const fork=add(mul(tip,.78),mul(side,length*.23));
          roots.push(i,i,rand()*TAU,w*.62,...first,.24,...mul(second,.9),0,
            0,...fork,1);
        }
      }
      n.arms=roots.length/17;n.base=tiny.length/11;n.extra=extra.length/11;
    }
    for(const [a,b] of edges){
      const from=events[a],to=events[b],ring=from.ring;
      if(quiet){
        const hub=max(from.degree,to.degree);
        const strength=from.ring||to.ring?.06:max(.07,.22*sqrt(12/max(12,hub)));
        synapses.push(a,b,0,0,0,0,0,strength,0,0,0,rand()*.11,0,0,0,0,0);
        continue;
      }
      const axis=norm(add(to.pos,mul(from.pos,-1))),d=dist(from.pos,to.pos);
      const normal=norm(cross(axis,dir()));
      const bend=mul(normal,(.025+d*.14)*(.65+.61*rand()));
      let c1=add(bend,mul(dir(),d*.054)),c2=add(mul(bend,rand()*1.86-.65),mul(dir(),d*.077));
      const hub=max(from.degree,to.degree);
      const h=ring?from.pos:axis;
      if(ring){
        // Fiber bundles sweep around the disc, with a second curve near the hub.
        c1=[-.47*h[2],.23*sin(from.phase),.47*h[0]];
        c2=[-.3*h[2],-.29*h[1]+.06*cos(from.phase),.30*h[0]];
      }else if(from.group!==to.group){
        c1=add(mul(bend,.53),[-.12*from.pos[1],.13*d,.095*sin(from.pos[0]*5)]);
        c2=add(mul(bend,.35),[.11*to.pos[1],.084*d,-.075*cos(to.pos[1]*3)]);
      }
      const intensity=ring?.042:max(.095,.33*sqrt(9/max(hub,9)));
      const delay=rand()*(ring?1.38:hub>25?.36:.085);
      synapses.push(a,b,rand()*TAU,ring?.44:.48+rand()*.38,...c1,intensity,...c2,delay,
        +ring,0,0,0,0);
    }
    return [cells,tiny,extra,roots,synapses].map(a=>new Float32Array(a));
  }
  function gpu(canvas,gl){
    const programs=[],buffers=[],arrays=[],textures=[];
    const floatOK=!!gl.getExtension('EXT_color_buffer_float');
    const storage=floatOK?gl.RGBA16F:gl.RGBA8;
    const store=floatOK?1:.48;

    function pipeline(v,f){
      const prog=gl.createProgram();
      programs.push(prog);
      function attach(type,code){
        const sh=gl.createShader(type);
        gl.shaderSource(sh,head+code);gl.compileShader(sh);
        if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
        gl.attachShader(prog,sh);gl.deleteShader(sh);
      }
      attach(gl.VERTEX_SHADER,v);attach(gl.FRAGMENT_SHADER,output+f);gl.linkProgram(prog);
      if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
      const map={};
      for(let i=0;i<gl.getProgramParameter(prog,gl.ACTIVE_UNIFORMS);i++){
        const n=gl.getActiveUniform(prog,i).name;map[n]=gl.getUniformLocation(prog,n);
      }
      const info={prog,map};return info;
    }
    const cell=quiet?pipeline(quietNodeVS,stars?starFS:classicFS):pipeline(cellVS,cellFS);
    const strand=quiet?pipeline(quietLinkVS,quietLinkFS):pipeline(fiberVS,fiberFS);
    const fog=quiet&&!stars?pipeline(fogVS,fogFS):null;
    const backdrop=quiet?pipeline(quad,skyCopy):null;
    const mote=stars?null:pipeline(motesVS,motesFS),sky=pipeline(quad,quiet?quietSky:atmosphere);
    const impulse=!quiet&&pipeline(impulseVS,glintFS),ignition=!quiet&&pipeline(ignitionVS,glintFS);
    const down=!quiet&&pipeline(quad,shrink),final=!quiet&&pipeline(quad,finish);
    const empty=gl.createVertexArray();
    arrays.push(empty);
    function buffer(widths,instanced=false){
      const vao=gl.createVertexArray(),b=gl.createBuffer();
      arrays.push(vao);buffers.push(b);
      gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,b);
      const stride=widths.reduce((a,b)=>a+b)*4;
      let offset=0;
      for(const [i,k] of widths.entries()){
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i,k,gl.FLOAT,false,stride,offset);
        if(instanced)gl.vertexAttribDivisor(i,1);
        offset+=k*4;
      }
      return vao;
    }
    const neurons=buffer([4,1]),m1=buffer([4,4,3]),m2=buffer([4,4,3]);
    const dendrites=buffer([4,4,4,1,4],true),curves=buffer([4,4,4,1,4],true);
    function texture(w,h,format=gl.RGBA8,type=gl.UNSIGNED_BYTE,pixels=null,smooth=true,repeat=false){
      const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
      for(const a of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,a,smooth?gl.LINEAR:gl.NEAREST);
      for(const a of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,a,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D,0,format,w,h,0,format===gl.R8?gl.RED:gl.RGBA,type,pixels);
      return tex;
    }
    const random=texture(256,256,gl.R8,gl.UNSIGNED_BYTE,Uint8Array.from({length:65536},()=>rand()*255),true,true);
    const positionMap=texture(1,1,gl.RGBA32F,gl.FLOAT,null,false);
    const pigments=texture(1,1,gl.RGBA32F,gl.FLOAT,null,false);
    const categories=texture(1,1,gl.R8,gl.UNSIGNED_BYTE,null,false);
    let influence,selectedAt,edgeCount;
    function uploadGraph(){
      // Keep programs, framebuffers and VAOs alive across vault updates.
      makeBuffers().forEach((data,i)=>{
        gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);
        gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      });
      const height=poses.length/512;
      for(const tex of [positionMap,pigments]){
        gl.bindTexture(gl.TEXTURE_2D,tex);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,128,height,0,gl.RGBA,gl.FLOAT,null);
      }
      influence=new Uint8Array(poses.length/4);
      gl.bindTexture(gl.TEXTURE_2D,categories);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,128,height,0,gl.RED,gl.UNSIGNED_BYTE,null);
      selectedAt=edgeCount=-1;
    }
    function recolor(){
      gl.bindTexture(gl.TEXTURE_2D,pigments);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,128,poses.length/512,gl.RGBA,gl.FLOAT,colors);
    }
    uploadGraph();
    recolor();
    function showNeighbors(){
      if(selection<0||selectedAt===selection&&edgeCount===frame.links)return;
      selectedAt=selection;edgeCount=frame.links;
      for(let i=0;i<events.length;i++) influence[i]=events[i].category===selection?255:9;
      for(let i=0;i<edgeCount;i++){
        const [a,b]=edges[i],start=events[a].category===selection,end=events[b].category===selection;
        if(start!==end)influence[start?b:a]=99;
      }
      gl.bindTexture(gl.TEXTURE_2D,categories);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,128,poses.length/512,gl.RED,gl.UNSIGNED_BYTE,influence);
    }
    textures.push(random,positionMap,categories,pigments);
    let targets=[],w,h,high,skyDirty;
    function release(){
      for(const t of targets){gl.deleteTexture(t.tex);gl.deleteFramebuffer(t.fb);}
      for(const obj of textures)gl.deleteTexture(obj);
      for(const obj of arrays)gl.deleteVertexArray(obj);
      for(const obj of buffers)gl.deleteBuffer(obj);
      for(const obj of programs)gl.deleteProgram(obj);
    }
    function target(w,h,format=storage){
      const tex=texture(w,h,format,format===gl.RGBA16F?gl.HALF_FLOAT:gl.UNSIGNED_BYTE);
      const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer unavailable');
      return {fb,tex,w,h};
    }
    function resize(quality){
      high=quality==='high';w=canvas.width;h=canvas.height;
      for(const t of targets){gl.deleteTexture(t.tex);gl.deleteFramebuffer(t.fb)}
      if(quiet){
        targets=[target(w,h,gl.RGBA8)];
        skyDirty=true;
        return;
      }
      targets=[0,1,2,3,4].map(k=>target(max(1,w>>k),max(1,h>>k)));
      targets.push(target(max(1,w>>2),max(1,h>>2)));
    }
    let uniforms;
    function bindTarget(t){
      gl.bindFramebuffer(gl.FRAMEBUFFER,t?.fb??null);
      gl.viewport(0,0,t?.w??w,t?.h??h);
    }
    function sampler(name,tex,unit){
      gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.uniform1i(uniforms[name],unit);
    }
    function use(shader,v){
      gl.useProgram(shader.prog);uniforms=shader.map;
      const u=uniforms;
      const values={time:frame.t,late:frame.late,focus:v.focus,activeWave:frame.activity,
        beat:frame.wave,highMode:+high,stars:+stars,store:quiet?1:store,scale:h/H};
      for(const name in values)if(u[name])gl.uniform1f(u[name],values[name]);
      if(u.screen)gl.uniform2f(u.screen,W,H);
      if(u.origin)gl.uniform2f(u.origin,ox,oy);
      if(u.eye)gl.uniform3fv(u.eye,v.eye);
      if(u.rotateView){
        const r=v.r;
        gl.uniformMatrix3fv(u.rotateView,false,[r[0],r[3],r[6],r[1],r[4],r[7],r[2],r[5],r[8]]);
      }
      if(u.res)gl.uniform2f(u.res,w,h);
      if(u.xyz)sampler('xyz',positionMap,0);
      if(u.selected)gl.uniform1f(u.selected,selection);
      if(u.categories)sampler('categories',categories,9);
      if(u.pigments)sampler('pigments',pigments,8);
      if(u.grain)sampler('grain',random,1);
    }
    function points(vao,count){
      gl.bindVertexArray(vao);gl.drawArrays(gl.POINTS,0,count);
    }
    function fibers(vao,count,k){
      if(!count)return;
      gl.uniform1f(uniforms.steps,k);
      gl.bindVertexArray(vao);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(k+1),count);
    }
    function triangle(){gl.bindVertexArray(empty);gl.drawArrays(gl.TRIANGLES,0,3)}
    function paintQuiet(v,n){
      if(skyDirty){
        bindTarget(targets[0]);use(sky,v);triangle();
        skyDirty=false;
      }
      bindTarget(null);use(backdrop,v);sampler('backdrop',targets[0].tex,0);triangle();
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE_MINUS_DST_COLOR,gl.ONE);
      if(!stars){
        if(high){use(fog,v);points(neurons,frame.count);}
        use(mote,v);points(m1,n.base);
        if(high)points(m2,n.extra);
      }
      use(strand,v);
      gl.bindVertexArray(curves);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,frame.links);
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      use(cell,v);points(neurons,frame.count);
      gl.disable(gl.BLEND);
    }
    function paint(v){
      const n=events[frame.count-1];
      gl.activeTexture(gl.TEXTURE0);
      showNeighbors();
      gl.bindTexture(gl.TEXTURE_2D,positionMap);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,128,poses.length/512,gl.RGBA,gl.FLOAT,poses);
      gl.disable(gl.BLEND);
      if(quiet)return paintQuiet(v,n);
      bindTarget(targets[5]);use(sky,v);triangle();
      bindTarget(targets[0]);
      gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      use(mote,v);points(m1,n.base);if(high)points(m2,n.extra);
      use(strand,v);
      if(high)fibers(dendrites,n.arms,7);
      fibers(curves,frame.links,high?20:7);
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      use(cell,v);points(neurons,frame.count);
      gl.blendFunc(gl.ONE,gl.ONE);
      use(ignition,v);points(neurons,frame.count);
      if(high&&frame.links){
        use(impulse,v);gl.bindVertexArray(curves);
        gl.drawArraysInstanced(gl.POINTS,0,1,frame.links);
      }
      gl.disable(gl.BLEND);
      use(down,v);
      for(let k=1;k<=4;k++){
        const old=targets[k-1];
        bindTarget(targets[k]);sampler('image',old.tex,0);
        gl.uniform2f(uniforms.texel,1/old.w,1/old.h);triangle();
      }
      bindTarget(null);use(final,v);
      sampler('sceneTex',targets[0].tex,0);
      for(let k=0;k<4;k++)sampler('small'+k,targets[k+1].tex,k+2);
      sampler('atmo',targets[5].tex,6);triangle();
    }
    return {resize,paint,release,uploadGraph,recolor,mode:quiet?'WebGL2 '+style:floatOK?'WebGL2 HDR':'WebGL2 LDR'};
  }
  const gl=force2D || planar ? null : canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false});
  let engine,previousSize,overlay,bufferSeed;
  setGraph(graph);
  function resize(nextQuality) {
    const w=canvas.clientWidth||800,h=canvas.clientHeight||600;
    const size=[w,h,nextQuality,canvas.ownerDocument.defaultView.devicePixelRatio].join('/');
    if(size===previousSize)return;
    previousSize=size;
    quality=nextQuality;
    W=H*w/h;
    pad=w>640 ? min(W*.27,208*H/h) : 0;
    ox=(W+pad)/2;
    oy=H*(w>640?.44:.49);
    const scale=min(nextQuality==='high'?2:1, (nextQuality==='high'?1920:1080)/max(w,h),
      canvas.ownerDocument.defaultView.devicePixelRatio || 1);
    canvas.width=max(16,Math.round(w*scale)); canvas.height=max(16,Math.round(h*scale));
    if(overlay){overlay.width=canvas.width;overlay.height=canvas.height;}
    track.clear();
    engine.resize(nextQuality);
  }
  function dispose() {
    if(!gl)engine?.release?.();
    if(gl && !gl.isContextLost()){
      engine?.release?.();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
    overlay?.remove();
    canvas.width=canvas.height=1;
  }
  function contextLost(nextQuality){
    if(overlay)return;
    overlay=element(canvas.parentElement,'canvas','scene');
    overlay.classList.add('bt-backup');
    canvas.after(overlay);
    engine=basic(overlay);
    previousSize=null;
    resize(nextQuality);
  }
  function contextRestored(nextQuality){
    if(!overlay || gl.isContextLost())return;
    const fallback=engine;
    try {
      engine=gpu(canvas,gl);
      previousSize=null;
      resize(nextQuality);
      overlay.remove();
      overlay=null;
    } catch {
      if(engine!==fallback)engine.release();
      engine=fallback;
    }
  }
  try {
    engine=gl?gpu(canvas,gl):basic(canvas);
    resize(quality);
  } catch(error) {
    dispose();
    throw error;
  }
  function paint(time) {
    update(time);
    view=camera(time);
    engine.paint(view);
    return frame;
  }
  return {paint,pick,orbit,resize,dispose,setColors,setGraph,contextLost,contextRestored,
    get mode(){return engine.mode;},
    reset(){angles=null;zoom=1;panX=panY=0;},
    refreshTheme(){if(planar){previousSize=null;resize(quality);}},
    select(i){selection=i;},
    screenPoint(i){return project(i)?.map(x=>x*canvas.clientHeight/H);}
  };
}
