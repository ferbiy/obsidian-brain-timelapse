// Dark matter filaments follow the measured centres of linked groups.
// The density pass uses graph-derived particles only, with no background stars.
function cosmicWeb(){
  const {sin,cos,min,max,exp,sqrt}=Math;
  function project(notes,hubs,data,frame,{W,pad,ox,oy,zoom}){
    const scale=min(1,(W-pad)/1920)/zoom;
    const density=min(1,1550/max(1,frame.count));
    for(const [j,g] of hubs.entries()){
      const a=.21+j*1.72;
      g.ax=cos(a);g.ay=sin(a);
      g.cx=ox+scale*1.94*g.x;
      g.cy=oy+scale*1.36*g.y;
    }
    for(let i=0;i<frame.count;i++){
      const n=notes[i],g=n.hub,k=i*16;
      const dx=n.px-g.x,dy=n.py-g.y;
      const u=g.ax*dx+g.ay*dy,v=g.ax*dy-g.ay*dx;
      const shrink=(.87+.58*clamp(Math.hypot(u,v)/155))*(1+.34*exp(-n.age*1.1));
      const a=u*1.42*shrink,b=(v*1.03+72*sin(u*.013))*shrink;
      let x=1.94*g.x+g.ax*a-g.ay*b,y=1.36*g.y+g.ay*a+g.ax*b;
      if(n.ring){x=n.px*1.53;y=n.py*.97;}
      const launch=(n.ring?15:96)*exp(-4*n.age);
      const wx=38*sin(y*.008+x*.005)+17*sin(y*.027-x*.009)+6*sin(x*.041+y*.074);
      const wy=52*sin(x*.009-y*.003)+18*sin(x*.022+y*.014)+7*sin(x*.045-y*.058);
      data[k]=ox+scale*(x+wx+launch*cos(n.phase)+n.pullX);
      data[k+1]=oy+scale*(y+wy+launch*sin(n.phase)+n.pullY);
      const d=min(n.degreeNow,16),seed=n.phase/6.2832;
      const hub=1+5*exp(-(x*x+y*y)/12500)+.088*max(0,d-5)**2;
      const power=(.21+(d*.19)**2)*(.12+2.85*seed**4);
      const r=(.54+.098*d+.53*seed)*(n.ring?.71:1)*hub**.28;
      data[k+2]=r;
      data[k+4]=g.cx;data[k+5]=g.cy;
      data[k+6]=n.category;data[k+7]=n.hot;
      data[k+8]=density;
      n.gain=.63*power*n.grow*(n.ring?.7:1)*hub*(1+n.hit+3*n.hot)*sqrt(density);
    }
  }
  function gpu({gl,program,ribbon,draw,frame}){
    const spine=ribbon(webCurve),dust=program('#define PARTICLES\n'+webCurve);
    const cores=program(webPoint,webGlow),cloud=program(webDust);
    return high=>{
      draw(spine,gl.TRIANGLE_STRIP,frame.links,high?49:13,true);
      draw(dust,gl.POINTS,frame.links,high?112:6,true);
      draw(cloud,gl.POINTS,frame.count,high?80:8);
      draw(cores,gl.POINTS,frame.count);
    };
  }
  return {project,gpu,finish:physicsResolve(webDensity,'.65')};
}

const webCurve=`
layout(location=0) in vec4 edge;
out vec3 light;
void main(){
  int a=int(edge.x),b=int(edge.y);
  vec4 p=record(a,0),q=record(b,0),s=record(a,1),t=record(b,1);
  uint id=uint(gl_InstanceID),key=id*523u+uint(gl_VertexID);
  float h=hash1(id+112u),j=hash1(id+24u);
  float age=time-edge.z,grow=smoothstep(0.,.56,age);
#ifdef PARTICLES
  float u=(float(gl_VertexID)+hash1(key))/steps;
#else
  float u=float(gl_VertexID/2)/steps;
#endif
  u*=grow;
  float v=4.*u*(1.-u);
  vec2 delta=q.xy-p.xy;
  float len=length(delta);
  vec2 ort=vec2(-delta.y,delta.x)/max(.001,len);
  vec2 c=p.xy+.33*delta,d=q.xy-.33*delta;
  if(edge.w>.5){
    vec2 gap=t.xy-s.xy;
    uint pair=uint(min(s.z,t.z))*91u+uint(max(s.z,t.z))*19u;
    vec2 bend=vec2(-gap.y,gap.x)*(hash1(pair)-.5)*.51*sign(t.z-s.z);
    c=mix(c,s.xy+.28*gap+bend,1.26);
    d=mix(d,t.xy-.28*gap+.86*bend,1.26);
  }
  vec2 bend=ort*min(90.,len*.31)*(j-.5);
  float crinkle=sin(u*11.+h*86.)+.42*sin(u*25.+j*39.)+.19*sin(u*57.+h*13.);
  vec2 pos=bezier(p.xy,c+bend,d+.8*bend,q.xy,u)+ort*v*min(8.,len*.06)*crinkle;
  pos+=vec2(7.*sin(pos.y*.03+pos.x*.021)+3.*sin(pos.y*.078),
            8.*sin(pos.x*.029)+4.*sin(pos.x*.089+pos.y*.033))*v;
  float pulse=exp(-sq((u-grow)*12.)-age*3.)*9.;
  float energy=(.27+2.55*sq(sq(h)))*mix(.67,.57,edge.w)*grow;
  float f=.64+pow(.5+.5*sin(u*51.+h*53.),14.)*2.1;
  float gain=f*energy*(.82+.36*crinkle+pulse)*record(a,2).x;
#ifdef PARTICLES
  float w=(.36+v*(2.+10.*j))*(1.9-.9*grow);
  vec2 scatter=vec2(hash1(key+211u),hash1(key+423u))*2.-1.;
  float band=hash1(key+72u);
  pos+=scatter*w*sqrt(thickness)*(band<.49?.95:band<.80?3.9:10.);
  float strength=hash1(key+600u);
  gl_PointSize=1.;
  gain*=scale*scale*(.41+sq(sq(strength))*5.2);
#else
  gain*=.86*scale;
  vec2 tangent=mix(mix(c+bend-p.xy,d-c-.2*bend,u),mix(d-c-.2*bend,q.xy-d-.8*bend,u),u);
  gl_Position=band(position(pos),tangent);
#endif
  light=vec3(gain*exposure*max(p.w,q.w));
#ifdef PARTICLES
  gl_Position=position(pos);
#endif
}`;
const webPoint=`
out vec3 light;
out float hollow;
void main(){
  vec4 p=record(gl_InstanceID,0),meta=record(gl_InstanceID,3);
  light=tint(meta.x,vec3(1.))*meta.w*p.w*exposure;
  hollow=meta.y;
  gl_PointSize=max(4.,p.z*36.*scale);
  gl_Position=position(p.xy);
}`;
const webGlow=`
in vec3 light;
in float hollow;
void main(){
  float r=length(gl_PointCoord-.5)*36.;
  float core=hollow>.5?exp(-sq((r-1.6)*2.6)):exp(-r*r);
  float d=r*r;
  float intensity=44.*core+1.75*exp(-d*.104)+.12*exp(-d*.0123)+.009*exp(-d*.0021);
  frag=vec4((1.-smoothstep(13.,18.,r))*intensity*light,1.);
}`;
const webDust=`
out vec3 light;
void main(){
  int i=gl_InstanceID;
  vec4 p=record(i,0),meta=record(i,3);
  uint key=uint(i)*379u+uint(gl_VertexID);
  float f=hash1(key+735u),w=(1.+f*f*f*62.)*p.z*(1.+record(i,1).w*2.);
  vec2 offset=vec2(hash1(key),hash1(key+389u))+vec2(hash1(key+321u),hash1(key+52u))-1.;
  float h=hash1(key+554u);
  light=vec3(meta.w*p.w*exposure*scale*scale*(.17+sq(sq(h))*3.6));
  gl_PointSize=1.;gl_Position=position(p.xy+offset*w*2.35);
}`;

// A logarithmic transfer preserves fine violet threads next to gold cores.
const webDensity=`
vec3 film(vec3 d){
  float m=max(d.r,max(d.g,d.b));
  float x=clamp(log2(1.+m*22.)*1.13,0.,13.);
  vec3 c=mix(vec3(1.,2.,6.),vec3(11.,11.,30.),min(1.,x*.5));
  c=mix(c,vec3(41.,39.,86.),clamp((x-2.)*.5,0.,1.));
  c=mix(c,vec3(95.,100.,170.),clamp((x-4.)*.5,0.,1.));
  c=mix(c,vec3(193.,181.,197.),clamp((x-6.)*.5,0.,1.));
  c=mix(c,vec3(255.,210.,137.),clamp((x-8.)*.5,0.,1.));
  c=mix(c,vec3(255.),clamp((x-10.)/3.,0.,1.));
  return c/255.*mix(vec3(1.),d/max(.00001,m),smoothstep(.01,.3,m));
}`;
