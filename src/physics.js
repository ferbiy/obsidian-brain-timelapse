// Special projections of the shared motion track. Rebuild only on a graph
// change. Every pose and every damped impulse is a function of timeline time.
const physicsStyles={modes:normalModes,potential:potentialWells,collapse:cosmicWeb};

function physicsModel(notes,edges,groups,makeStyle){
  const hubs=groups.map(g=>({size:g.size,rank:0}));
  const data=new Float32Array(2048*Math.ceil(notes.length/128));
  const links=new Float32Array(edges.length*4);
  for(const n of notes){
    n.hub=hubs[n.category];
    n.hub.ring=n.ring;
    n.u=(n.hub.rank++ + .5)/n.hub.size;
    n.length=Math.min(450,Math.round(100*Math.log1p((n.bytes??100)/100)));
  }
  for(let i=0;i<edges.length;i++){
    const [a,b]=edges[i];
    links.set([a,b,notes[b].linkT,+(notes[a].category!==notes[b].category)],4*i);
  }
  const style=makeStyle(notes,hubs);
  function place(frame,bounds,view,points,screen){
    const {count,t}=frame,{coords}=bounds,{r,eye}=view;
    const {focal,selection}=screen;
    for(const g of hubs)g.x=g.y=g.weight=g.mass=0;
    for(let i=0;i<count;i++){
      const n=notes[i],g=n.hub,k=i*3;
      const x=coords[k]*.004,y=coords[k+1]*.004,z=coords[k+2]*.004;
      const f=focal/Math.max(.055,eye[2]-r[6]*x-r[7]*y-r[8]*z);
      n.px=(r[0]*x+r[1]*y+r[2]*z-eye[0])*f;
      n.py=(eye[1]-r[3]*x-r[4]*y-r[5]*z)*f;
      n.age=t-n.t;
      const a=clamp(n.age*3);
      n.grow=a*a*(3-2*a);
      n.hot=n.grow*Math.exp(-n.age*3.7);
      n.degreeNow=n.hit=n.drive=n.pullX=n.pullY=0;
      g.x+=n.px*n.grow;g.y+=n.py*n.grow;g.weight+=n.grow;
      n.light=selection<0||selection===n.category?1:.035;
    }
    for(const g of hubs){
      g.x/=g.weight||1;g.y/=g.weight||1;
    }
    for(let i=0;i<frame.links;i++){
      const a=notes[links[i*4]],b=notes[links[i*4+1]],age=t-b.linkT;
      const grow=clamp(age*3);
      a.degreeNow+=grow;b.degreeNow+=grow;
      if(age>1.8)continue;
      const drive=Math.sin(age*(8+.018*(a.length+b.length)))*grow*Math.exp(-1.9*age);
      const pull=Math.sin(Math.min(Math.PI,age*3.4))*Math.exp(-1.85*age);
      const dx=b.px-a.px,dy=b.py-a.py,k=pull*Math.min(.23,43/(Math.hypot(dx,dy)+1));
      a.pullX+=dx*k;a.pullY+=dy*k;b.pullX-=dx*k;b.pullY-=dy*k;
      a.hit+=pull;b.hit+=pull;a.drive+=drive;b.drive+=drive;
    }
    // Four texels per note. The attachment point is also the hover target.
    style.project(notes,hubs,data,frame,screen,view,links);
    const marker=frame.marker*clamp(screen.zoom**(-.45),.52,3.2);
    for(let i=0;i<count;i++){
      const n=notes[i],k=i*16;
      data[k+2]*=marker;
      points.x[i]=data[k];points.y[i]=data[k+1];points.r[i]=Math.max(1,data[k+2]);
      data[k+3]=n.light;
      data[k+12]=n.custom?parseInt(n.hex.slice(1),16):-1;
      data[k+13]=+n.approx;
      data[k+14]=n.harmonic??n.phase;
      data[k+15]=n.gain;
    }
  }
  return {place,data,links,style};
}

const physicsHead=`
uniform highp sampler2D records;
uniform float steps, exposure;
uniform vec2 viewport;
vec4 record(int id,int k){
  return texelFetch(records,ivec2((id%128)*4+k,id/128),0);
}
vec4 position(vec2 xy){return vec4(xy*vec2(2.,-2.)/viewport+vec2(-1.,1.),0.,1.);}
vec3 tint(float rgb,vec3 base){
  if(rgb<0.)return base;
  int i=int(rgb);
  return vec3(i>>16,(i>>8)&255,i&255)/255.;
}
float hash1(uint i){
  i^=i>>16;i*=0x7feb352du;i^=i>>15;i*=0x846ca68bu;i^=i>>16;
  return float(i>>8)/16777216.;
}
vec2 bezier(vec2 a,vec2 b,vec2 c,vec2 d,float t){
  float s=1.-t;
  return s*s*(s*a+3.*t*b)+t*t*(3.*s*c+t*d);
}
`;
const physicsLine=`
in vec3 light;
void main(){frag=vec4(light,1.);}
`;
// Unlike native WebGL lines, an instanced strip has a reliable pixel
// width on every driver. Fade a half-pixel fringe on either side.
const bandVertex=`
out float lateral;
vec4 band(vec4 center,vec2 tangent){
  float side=float(gl_VertexID%2)*2.-1.;
  lateral=side*(thickness+.9)*.5;
  vec2 normal=normalize(vec2(-tangent.y,tangent.x)+vec2(.000001));
  center.xy+=normal*lateral*vec2(2.,-2.)/(scale*viewport);
  return center;
}
`;
const bandFragment=`
in vec3 light;
in float lateral;
void main(){
  float coverage=clamp(.5*(thickness+1.)-abs(lateral),0.,1.);
  frag=vec4(light*coverage/sqrt(max(1.,thickness)),1.);
}`;

function physicsResolve(film,bloom='.32'){return `
in vec2 uv;
uniform sampler2D sceneTex, nearTex, farTex, hazeTex;
uniform float exposure;
${film}
void main(){
  vec3 core=texture(sceneTex,uv).rgb;
  vec3 fog=.36*texture(nearTex,uv).rgb+.41*texture(farTex,uv).rgb+.52*texture(hazeTex,uv).rgb;
  vec2 offset=vec2(.81,.67)*(uv*2.-1.);
  float lens=max(.25,1.-.28*sq(dot(offset,offset)));
  vec3 d=max(vec3(0.),(core+${bloom}*fog)*lens/exposure);
  float grainValue=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  frag=vec4(film(d)+grainValue*.011,1.);
}`;}
const physicsFinish=physicsResolve(`vec3 film(vec3 d){
  return vec3(.012,.020,.031)+pow(1.-exp(-d),vec3(.71));
}`);

// Instanced curves and sprites read a single dynamic note texture. The link
// buffer stays resident across seeks. All styles share the same HDR resolve.
function physicsGPU(gl,canvas,frame,model,name,resources){
  const {pipeline,texture,target,release,arrays,buffers,textures,targets,floatOK}=resources;
  const empty=gl.createVertexArray(),lines=gl.createVertexArray(),buffer=gl.createBuffer();
  arrays.push(empty,lines);buffers.push(buffer);
  gl.bindVertexArray(lines);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
  gl.vertexAttribDivisor(0,1);
  const records=texture(1,1,gl.RGBA32F,gl.FLOAT,null,false);
  textures.push(records);
  const down=pipeline(quad,shrink),final=pipeline(quad,model().style.finish||physicsFinish);
  const exposure=floatOK?1:.23;
  let high,scale,viewport;
  function uploadGraph(){
    const {links,data}=model();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,links,gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D,records);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,512,data.length/2048,0,gl.RGBA,gl.FLOAT,null);
  }
  uploadGraph();
  function resize(quality){
    high=quality==='high';
    for(const t of targets){gl.deleteTexture(t.tex);gl.deleteFramebuffer(t.fb);}
    targets.length=0;
    const factor=high?clamp(2048/Math.max(canvas.width,canvas.height),1,2):1;
    const w=Math.round(canvas.width*factor),h=Math.round(canvas.height*factor);
    for(let i=0;i<=4;i++)targets.push(target(Math.max(1,w>>i),Math.max(1,h>>i)));
    scale=h/1080;viewport=[1080*canvas.width/canvas.height,1080];
  }
  function bind(u,name,tex,index){
    gl.activeTexture(gl.TEXTURE0+index);gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.uniform1i(u[name],index);
  }
  function use(shader){
    gl.useProgram(shader.prog);
    const u=shader.map;
    if(u.records)bind(u,'records',records,0);
    if(u.viewport)gl.uniform2fv(u.viewport,viewport);
    if(u.exposure)gl.uniform1f(u.exposure,exposure);
    if(u.scale)gl.uniform1f(u.scale,scale);
    if(u.thickness)gl.uniform1f(u.thickness,frame.width);
    if(u.time)gl.uniform1f(u.time,frame.t);
    return u;
  }
  function draw(shader,mode,n,steps=1,edges=false,configure){
    if(!n)return;
    const u=use(shader);
    if(configure)configure(u);
    const strip=mode===gl.TRIANGLE_STRIP;
    if(u.steps)gl.uniform1f(u.steps,steps-(strip||mode===gl.LINE_STRIP?1:0));
    gl.bindVertexArray(edges?lines:empty);
    gl.drawArraysInstanced(mode,0,strip?2*steps:steps,n);
  }
  const program=(v,f=physicsLine)=>pipeline(physicsHead+v,f);
  const ribbon=v=>program(bandVertex+v,bandFragment);
  const render=model().style.gpu({gl,program,ribbon,draw,model,frame,bind,textures});
  function outputTo(t){
    gl.bindFramebuffer(gl.FRAMEBUFFER,t?.fb??null);
    gl.viewport(0,0,t?.w??canvas.width,t?.h??canvas.height);
  }
  function paint(){
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,records);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,512,Math.ceil(frame.count/128),gl.RGBA,gl.FLOAT,model().data);
    outputTo(targets[0]);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    render(high);
    gl.disable(gl.BLEND);gl.bindVertexArray(empty);
    const u=use(down);
    for(let i=1;i<targets.length;i++){
      const prev=targets[i-1];
      outputTo(targets[i]);bind(u,'image',prev.tex,0);
      gl.uniform2f(u.texel,1/prev.w,1/prev.h);gl.drawArrays(gl.TRIANGLES,0,3);
    }
    outputTo(null);
    const out=use(final);
    for(const [i,key] of ['sceneTex','nearTex','farTex','hazeTex'].entries())bind(out,key,targets[[0,1,2,4][i]].tex,i);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  return {resize,paint,release,uploadGraph,mode:'WebGL2 '+name};
}
