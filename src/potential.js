// The same sampled potential displaces grid lines, notes and link traces.
// Separable Gaussian kernels bound the work per mass, including on CPU WebGL.
const wellDistance=zoom=>2450*Math.max(1,zoom);
function potentialWells(notes,hubs){
  const {min,max,sqrt,exp,floor}=Math;
  const width=448,height=448,step=9;
  const field=new Float32Array(width*height),row=new Float32Array(width);
  const surface={field,width,height};
  function deposit(x,y,r,weight){
    x=x/step+width/2;y=y/step+height/2;r/=step;
    const start=max(0,floor(x-2.6*r)),end=min(width,floor(x+2.6*r)+1);
    const top=max(0,floor(y-2.6*r)),bottom=min(height,floor(y+2.6*r)+1);
    if(start>=end || top>=bottom)return;
    const k=-1/(r*r);
    for(let i=start;i<end;i++)row[i]=weight*exp(k*(i-x)*(i-x));
    for(let j=top;j<bottom;j++){
      const f=exp(k*(j-y)*(j-y)),base=j*width;
      for(let i=start;i<end;i++)field[base+i]+=f*row[i];
    }
  }
  function depth(x,y){
    x=clamp(x/step+width/2,0,width-1.001);y=clamp(y/step+height/2,0,height-1.001);
    const i=floor(x)+floor(y)*width,u=x-floor(x),v=y-floor(y);
    return (field[i]*(1-u)+field[i+1]*u)*(1-v)+(field[i+width]*(1-u)+field[i+width+1]*u)*v;
  }
  // The domain has a soft shoulder for distant outliers. This bound is in
  // world units and does not change with camera angle, zoom or pane size.
  function limit(u,v){
    const r=Math.hypot(u,v);
    return r<1570?1:(1570+210*Math.tanh((r-1570)/210))/r;
  }
  function project(notes,hubs,data,frame,{W,pad,ox,oy,zoom},view){
    field.fill(0);
    // Invert the original composition once to place the wells. Only the
    // final projection below uses the interactive camera.
    const tilt=.34,focus=2600;
    const density=min(1,1700/max(1,frame.count));
    // Keep terrain and picking independent of changes to render quality.
    const diffuse=.95*clamp((4000-notes.length)/500);
    for(const g of hubs){
      const y=clamp(g.y*.97,-335,380);
      g.v=y/(tilt+y/focus);
      g.u=(1.83*g.x-.48*y+213*exp(-(g.x*g.x+g.y*g.y)/24500))*(1-g.v/focus);
    }
    for(let i=0;i<frame.count;i++){
      const n=notes[i],g=n.hub,k=i*16;
      const stretch=1.41+.47*n.hot;
      let u=g.u+(n.px-g.x)*stretch+n.pullX;
      let v=g.v+1.49*((n.py-g.y)*stretch+n.pullY);
      if(n.ring){
        const y=75+425*Math.tanh(n.py*.0024);
        v=y/(tilt+y/focus);u=1.5*n.px*(1-v/focus);
      }
      const bound=limit(u,v);u*=bound;v*=bound;
      data[k+4]=u;data[k+5]=v;
      const d=min(n.degreeNow,16);
      g.mass+=n.grow*(.25+.008*n.length+.085*d);
      const mass=(.22+.006*n.length+.036*d*d)*n.grow*sqrt(density);
      deposit(u,v,19,2.1*mass);
      if(diffuse)deposit(u,v,44,diffuse*mass);
      data[k+2]=(.98+.15*d+.42*n.phase/6.28)*(n.ring?.71:1);
      n.gain=.84*n.grow/sqrt(max(1,zoom))*(.26+.044*d*d+2.5*n.hot+.55*n.hit)*(.4+.15*n.phase)*sqrt(density);
    }
    for(const g of hubs){
      if(g.ring || !g.mass || g.size<3)continue;
      const center=exp(-(g.x*g.x+g.y*g.y)/26500);
      const wide=frame.foldScale*(.85+.45*center)*clamp(sqrt(g.size/100),.17,1);
      const m=min(1.13,(g.mass*density/223)**.66)*(.71+1.19*center);
      const k=limit(g.u,g.v);
      deposit(g.u*k,g.v*k,320*wide,53*m);
      deposit(g.u*k,g.v*k,201*wide,84*m);
      deposit(g.u*k,g.v*k,89*wide,116*m);
    }
    const {yaw,elevation}=view;
    const a=Math.cos(yaw),b=Math.sin(yaw),s=Math.sin(elevation),c=Math.cos(elevation);
    const fit=min(1,(W-pad)/1920),horizon=oy-125*fit;
    // Dolly back for the overview. At closer distances use a narrower
    // field of view so the near plane never cuts through a well.
    const scale=fit/zoom,distance=wellDistance(zoom);
    Object.assign(surface,{scale,ox,horizon,a,b,s,c,distance});
    for(let i=0;i<frame.count;i++){
      const k=i*16,u=data[k+4],v=data[k+5],z=v*a-u*b,d=depth(u,v);
      notes[i].cameraDepth=z*c-d*s;
      const f=scale/(1-notes[i].cameraDepth/distance);
      data[k]=ox+(a*u+b*v)*f;
      data[k+1]=horizon+(z*s+d*c)*f;
    }
  }
  function gpu({gl,program,ribbon,draw,model,frame,bind,textures}){
    const grid=program(wellSurface+wellGrid),links=ribbon(wellSurface+wellLink);
    const dots=program(wellPoint,wellGlow);
    const map=gl.createTexture();textures.push(map);
    gl.bindTexture(gl.TEXTURE_2D,map);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.R16F,width,height);
    for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    return high=>{
      const s=model().style.surface;
      const setup=u=>{
        bind(u,'heightMap',map,1);
        gl.uniform4f(u.camera,s.ox,s.horizon,s.scale,s.distance);
        gl.uniform4f(u.plane,s.a,s.b,s.s,s.c);
        gl.uniform1f(u.cellSize,step);
        if(u.pitch)gl.uniform1f(u.pitch,high?16:24);
      };
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,map);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,width,height,gl.RED,gl.FLOAT,s.field);
      draw(grid,gl.LINE_STRIP,high?502:334,high?441:185,false,setup);
      draw(links,gl.TRIANGLE_STRIP,frame.links,high?49:13,true,setup);
      draw(dots,gl.POINTS,frame.count);
    };
  }
  return {project,gpu,surface};
}
const wellSurface=`
uniform highp sampler2D heightMap;
uniform vec4 camera;
uniform vec4 plane;
uniform float cellSize;
float depthAt(vec2 p){
  vec2 sz=vec2(textureSize(heightMap,0));
  return texture(heightMap,vec2(.5)+(p/cellSize+.5)/sz).r;
}
vec4 surfaceAt(vec2 p,float d){
  vec2 q=mat2(plane.x,-plane.y,plane.y,plane.x)*p;
  float f=camera.z/(1.-(q.y*plane.w-d*plane.z)/camera.w);
  return position(camera.xy+vec2(q.x,q.y*plane.z+d*plane.w)*f);
}
out vec3 light;
`;
const wellGrid=`
uniform float pitch;
void main(){
  float j=float(gl_InstanceID/2)-floor(2000./pitch);
  float k=float(gl_VertexID)/steps;
  bool vertical=gl_InstanceID%2==0;
  // Trim the invisible corners as well as fading the perimeter. Even
  // at grazing angles every submitted vertex stays in front of the eye.
  float edge=sqrt(max(0.,4000000.-sq(j*pitch)));
  vec2 p=vec2(j*pitch,(2.*k-1.)*edge);
  if(!vertical)p=p.yx;
  float d=depthAt(p),slope=abs(d-depthAt(p+(vertical?vec2(0.,-3.):vec2(-3.,0.))));
  float fade=1.-smoothstep(1340.,1990.,length(p));
  fade*=mix(.45,1.,smoothstep(-1620.,-220.,p.y*plane.x-p.x*plane.y));
  fade*=clamp(camera.z*2.,.34,1.);
  float lum=(.079+.0011*d+.119*min(2.,slope))*(mod(j,5.)==0.?2.1:1.)*fade;
  light=vec3(.48,.71,.96)*lum*scale*exposure;
  gl_Position=surfaceAt(p,d);
}`;
const wellLink=`
layout(location=0) in vec4 edge;
void main(){
  int a=int(edge.x),b=int(edge.y);
  vec2 p=record(a,1).xy,q=record(b,1).xy;
  float age=time-edge.z,grow=smoothstep(0.,.48,age);
  float u=grow*float(gl_VertexID/2)/steps;
  vec2 v=mix(p,q,u);
  float f=hash1(uint(gl_InstanceID)+123u);
  float arch=4.*min(115.,length(q-p)*.122)*(.18+.82*f);
  float lift=u*(1.-u)*arch;
  float pulse=exp(-sq((u-grow)*15.)-age*3.)*16.;
  float energy=mix(.146,.036,edge.w)*(.23+1.6*f*f)*grow*min(1.,2450./camera.w);
  light=vec3(1.,.24,.042)*energy*(1.+pulse)*max(record(a,0).w,record(b,0).w)*exposure*scale;
  vec4 center=surfaceAt(v,depthAt(v)-lift);
  float next=u+.002;
  vec2 w=mix(p,q,next);
  vec4 ahead=surfaceAt(w,depthAt(w)-next*(1.-next)*arch);
  gl_Position=band(center,(ahead.xy-center.xy)*viewport*vec2(1.,-1.));
}`;
const wellPoint=`
out vec3 light;
out float hollow,gain;
void main(){
  vec4 p=record(gl_InstanceID,0),meta=record(gl_InstanceID,3);
  gain=meta.w*p.w*exposure;
  light=tint(meta.x,vec3(1.,.24,.042));hollow=meta.y;
  gl_Position=position(p.xy);
  gl_PointSize=max(4.,p.z*24.*scale);
}`;
const wellGlow=`
in vec3 light;
in float hollow,gain;
void main(){
  float r=length(gl_PointCoord-.5)*24.;
  float d=hollow>.5?sq((r-1.5)*2.):r*r;
  vec3 core=light*(3.25*exp(-d)+.17*exp(-r*r/14.)+.024*exp(-r*r/72.));
  frag=vec4((core+2.*exp(-d*2.9))*gain,1.);
}`;
