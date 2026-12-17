// Adapted from the supplied WebGL2 scene. Every instance owns its canvas and GPU state.
function makeScene(canvas, graph, quality, style, force2D=false, exportSize=null) {
  if(style==='flat')return makeFlatScene(canvas,graph,quality,exportSize);
  const planar=planarStyle(style),stars=style==='constellation',quiet=style!=='wow';
  const physics=physicsStyles[style],terrain=style==='potential';
  let model;
  let panX=0,panY=0;
  let edges,events,poses,colors,sample,spacing,bounds,energy,nodeScale;
  const H=1080, focal=1530, TAU=2*Math.PI;
  let W,ox,oy,pad,selection=-1,manual=null,zoom=1,view,frozen;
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
      n.custom=groups[n.category].custom;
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
    frame.width=linkWidth(next.linkThickness);
    nodeScale=markerScale(next);
    frame.marker=.79*(next.nodeSize??1);
    frame.foldScale=.94/Math.pow(next.groupSpacing??1,.21);
    state=914136;
    events=next.nodes.map(n=>({
      ...n,pos:n.p.slice(0,3),category:indices.get(n.group),phase:rand()*TAU,
      radius:quiet ? pointRadius(n) : (n.ring ? .009 : .012)+.00155*sqrt(min(28,n.degree))
    }));
    poses=new Float32Array(512*Math.ceil(events.length/128));
    colors=new Float32Array(poses.length);
    sample=motionTrack(next,3,style);
    spacing=screenSpacing(events.length,next.groupSpacing);
    energy=new Float32Array(events.length);
    if(physics)model=physicsModel(events,edges,next.groups,physics);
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
      poses[count*4+3]=age;
      recent+=max(0,1-age/.6);
      count++;
    }
    bounds=sample(t,count);
    if(!physics)for(let i=0;i<count;i++)for(let d=0;d<3;d++)poses[4*i+d]=.004*bounds.coords[i*3+d];
    while(links<edges.length && events[edges[links][1]].linkT<=t) links++;
    if(!quiet){
      energy.fill(0,0,count);
      for(let j=links-1;j>=0;j--){
        const [a,b]=edges[j],age=t-events[b].linkT;
        if(age>1.5)break;
        const wave=sin(age*Math.PI*2.7)*sin(age*Math.PI/1.5);
        energy[a]+=wave;energy[b]+=wave;
      }
    }
    Object.assign(frame,{t,count,links,late:clamp(count/1500),activity:clamp(recent/25),wave:clamp(recent/18)*(.5+.5*cos(t*5))});
  }
  function basis([yaw,pitch,roll]){
    const a=cos(yaw),b=sin(yaw),c=cos(pitch),d=sin(pitch),e=cos(roll),f=sin(roll);
    return [e*a-f*d*b,-f*c,e*b+f*d*a, f*a+e*d*b,e*c,f*b-e*d*a,-c*b,d,c*a];
  }
  const proj=(r,x,y,z)=>[x*r[0]+y*r[1]+z*r[2],x*r[3]+y*r[4]+z*r[5],x*r[6]+y*r[7]+z*r[8]];
  // Shallow arcs preserve the gaps between projected clusters. Free orbit
  // still rotates the actual XYZ positions, including their evolving depth.
  const flight=t=>{
    const speed=stars?.066:quiet?.091:.133;
    return [.22*sin(t*speed),.16*cos(t*speed+.6),.047*sin(t*speed*1.1)];
  };
  function camera(t) {
    if(frozen)return frozen.view;
    if(manual){
      // The well field is built from a fixed layout projection. Rotate the
      // resulting terrain, never the positions used to deposit its masses.
      if(terrain)return {...manual.base,yaw:manual.yaw,elevation:manual.elevation};
      const r=basis(manual.angles),eye=proj(r,...manual.target);
      eye[2]+=manual.distance;
      return {r,eye,focus:eye[2]};
    }
    const r=basis(planar?[0,0,0]:flight(t));
    const fit=min((W-pad)*(physics?.76:.80)/bounds.width,H*(physics?.67:.715)/bounds.height);
    const eye=[.004*bounds.x,.004*bounds.y,.004*focal/fit];
    if(planar)return {r,eye,fit:fit/.004/zoom};
    eye[2]+=.004*(bounds.depth*.55+.025*bounds.height);
    const result={r,eye,focus:eye[2]};
    if(terrain)Object.assign(result,{yaw:.22*r[2],elevation:Math.asin(.34)});
    return result;
  }
  function spaceProjection(){
    const {x,y,r}=spacing,rotation=view.r;
    const original=frozen?.screen;
    const originX=original?original.ox+(W-original.W)/2:ox;
    const originY=original?.oy??oy;
    const span=original?original.W-original.pad:W-pad;
    for(let i=0;i<frame.count;i++){
      const j=4*i,n=events[i];
      const p=proj(rotation,poses[j],poses[j+1],poses[j+2]);
      const depth=view.eye[2]-p[2];
      // Apply optical zoom after the camera fit, so a close view cannot
      // drive the eye through a node or change the edge compression.
      const f=planar?view.fit:focal/max(.06,depth)/zoom;
      const dx=f*(p[0]-view.eye[0]),dy=f*(p[1]-view.eye[1]);
      const lens=rimScale(dx*zoom,dy*zoom,span*.48,H*.395);
      x[i]=originX+panX+dx*lens;
      y[i]=originY+panY-dy*lens;
      const size=markerRadius(n,nodeScale)*.004*f*(stars?.819:planar?.79:quiet?.817:.835);
      r[i]=depth<=.055 && !planar?0:min(13,size)*(.55+.45*clamp(poses[j+3]*4))*(1+.27*clamp(energy[i],-.6,1.3));
    }
    spacing.separate(frame.count);
    for(let i=0;i<frame.count;i++){
      const j=i*4;
      colors[j+3]=r[i];
      if(planar)continue;
      // Unproject just the transverse correction. Links, GPU point sprites,
      // picking and the Canvas fallback now share the same corrected pose.
      const p=proj(rotation,poses[j],poses[j+1],poses[j+2]);
      const s=max(.06,view.eye[2]-p[2])/focal;
      if(view.eye[2]-p[2]<=.055)continue;
      const dx=(x[i]-ox)*s+view.eye[0]-p[0],dy=(oy-y[i])*s+view.eye[1]-p[1];
      for(let d=0;d<3;d++)poses[j+d]+=rotation[d]*dx+rotation[3+d]*dy;
    }
  }
  function orbit(dx,dy,wheel=0,x,y,pan=false){
    const units=H/canvas.clientHeight;
    if(planar || pan){
      panX+=dx*units;panY+=dy*units;
    }
    if(planar){
      zoom=clamp(zoom*Math.exp(clamp(wheel*.0012,-.5,.5)),.09,4);
      return;
    }
    if(!manual){
      manual=terrain?{base:view,yaw:view.yaw,elevation:view.elevation}:{
        angles:flight(frame.t),distance:view.eye[2],
        target:[0,1,2].map(j=>view.eye[0]*view.r[j]+view.eye[1]*view.r[j+3])
      };
    }
    if(!pan){
      if(terrain){
        manual.yaw+=dx*.007;
        manual.elevation=clamp(manual.elevation+dy*.005,.08,Math.PI/2);
      }else{
        manual.angles[0]+=dx*.007;
        manual.angles[1]=clamp(manual.angles[1]+dy*.007,-1.55,1.55);
      }
    }
    if(!wheel)return;
    const next=clamp(zoom*Math.exp(wheel*.0016),.065,6);
    if(next===zoom)return;
    // Hold the picked depth under the cursor as the terrain camera
    // dollies. Optical zoom has the same ratio at every depth.
    const centerY=terrain?model.style.surface.horizon-panY:oy;
    const u=x===undefined?0:x*units-ox,v=y===undefined?0:y*units-centerY;
    let ratio=zoom/next;
    if(terrain && x!==undefined && max(zoom,next)>1){
      let nearest=(45*units)**2,z=0;
      for(let i=0;i<frame.count;i++){
        const d=(spacing.x[i]-x*units)**2+(spacing.y[i]-y*units)**2;
        if(d<nearest){nearest=d;z=events[i].cameraDepth;}
      }
      ratio*=(1-z/wellDistance(zoom))/(1-z/wellDistance(next));
    }
    // Ease toward a centered overview only while actively pulling back.
    const center=next>zoom && next>1?((6-next)/(6-max(zoom,1)))**2:1;
    panX=(u+(panX-u)*ratio)*center;
    panY=(v+(panY-v)*ratio)*center;
    zoom=next;
  }
  function project(i) {
    if(i>=frame.count || !spacing.r[i])return null;
    return [spacing.x[i],spacing.y[i],spacing.r[i]];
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
      const contrast=(from.group===to.group?.74:.22)*min(1,sqrt(1900/max(1,edges.length)));
      if(quiet){
        const hub=max(from.degree,to.degree);
        const strength=from.ring||to.ring?.06:max(.07,.22*sqrt(12/max(12,hub)));
        synapses.push(a,b,0,0,0,0,0,strength*contrast,0,0,0,to.linkT-to.t,0,0,0,0,0);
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
      const delay=to.linkT-to.t;
      synapses.push(a,b,rand()*TAU,ring?.44:.48+rand()*.38,...c1,intensity*contrast,...c2,delay,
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
    let targets=[],w,h,high,skyDirty;
    if(physics)return physicsGPU(gl,canvas,frame,()=>model,style,
      {pipeline,texture,target,release,arrays,buffers,textures,targets,floatOK});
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
      const values={thickness:frame.width,time:frame.t,late:frame.late,focus:v.focus,activeWave:frame.activity,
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
      recolor();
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
    pad=exportSize?exportSize.pad:w>640 ? min(W*.29,286*H/h) : 0;
    ox=(W+pad)/2;
    oy=H*(w>640?.48:.49);
    const scale=exportSize?exportSize.height/H:min(nextQuality==='high'?2:1, (nextQuality==='high'?1920:1080)/max(w,h),
      canvas.ownerDocument.defaultView.devicePixelRatio || 1);
    canvas.width=exportSize?.width??max(16,Math.round(w*scale)); canvas.height=exportSize?.height??max(16,Math.round(h*scale));
    if(overlay){overlay.width=canvas.width;overlay.height=canvas.height;}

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
  function place(time) {
    update(time);
    view=camera(time);
    if(physics){
      // A frozen export keeps the source framing in 1080-high scene units,
      // with extra width distributed equally on both sides.
      const screen=frozen?.screen||{W,pad,ox,oy};
      model.place(frame,bounds,view,spacing,{...screen,H,selection,focal,zoom,
        ox:screen.ox+panX+(W-screen.W)/2,oy:screen.oy+panY});
    }
    else spaceProjection();
    return frame;
  }
  function paint(time){
    place(time);
    engine.paint(view);
    return frame;
  }
  return {place,paint,pick,orbit,resize,dispose,setColors,setGraph,contextLost,contextRestored,
    get mode(){return engine.mode;},
    cameraState(){return {kind:physics?style:planar?'ink':'orbit',view,panX,panY,zoom,screen:{W,pad,ox,oy}};},
    freeze(state,t){
      frozen=null;panX=panY=0;
      if(!state)return;
      if(state.kind===(physics?style:planar?'ink':'orbit')){
        frozen=state;panX=state.panX;panY=state.panY;zoom=state.zoom;
      }else{
        place(t);frozen={view};
      }
    },
    lost(){return gl?.isContextLost();},
    reset(){manual=null;zoom=1;panX=panY=0;},
    refreshTheme(){if(planar){previousSize=null;resize(quality);}},
    setThickness(value){frame.width=linkWidth(value);},
    select(i){selection=i;},
    screenPoint(i){return project(i)?.map(x=>x*canvas.clientHeight/H);}
  };
}
