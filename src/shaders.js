const head=`#version 300 es
precision highp float;
precision highp int;
uniform float thickness,time,late,activeWave,beat,focus,scale,store,highMode;
uniform vec2 res, origin, screen;
uniform mat3 rotateView;
uniform vec3 eye;
uniform sampler2D xyz,grain,categories,pigments;
vec3 noteColor(float id){
 int i=int(id);
 return texelFetch(pigments,ivec2(i%128,i/128),0).rgb;
}
float noteRadius(float id){
 int i=int(id);
 return texelFetch(pigments,ivec2(i%128,i/128),0).a;
}
uniform float selected;
float matchTopic(float id){
  if(selected<0.)return 1.;
  int i=int(id);
  float number=texelFetch(categories,ivec2(i%128,i/128),0).r*255.;
  return number/255.;
}
const float PI=3.14159265;
float sat(float v){return clamp(v,0.,1.);}
float sq(float v){return v*v;}
vec4 source(float id){
 int i=int(id);
 return texelFetch(xyz,ivec2(i%128,i/128),0);
}
vec3 view(vec3 p){
 vec3 v=rotateView*p-eye;
 return vec3(v.xy,-v.z);
}
vec2 project(vec3 p){
 return origin+vec2(1.,-1.)*1530.*p.xy/max(.06,p.z);
}
vec4 clip(vec2 xy,float z){
 return vec4(xy*vec2(2.,-2.)/screen+vec2(-1.,1.),z>.055?0.:2.,1.);
}
float blur(float z){
 return min(12.,abs(1./max(z,.08)-1./max(.2,focus))*5.2);
}
float noise(vec2 p){return texture(grain,p/256.).x;}
`;
const quad=`
out vec2 uv;
void main(){
 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
const output=`out vec4 frag;\n`;
const atmosphere=`
in vec2 uv;
float fbm(vec2 p){
 float h=0.,w=.52;
 for(int i=0;i<5;i++){
   h+=noise(p)*w;
   p=mat2(1.63,1.21,-1.21,1.63)*p+4.1;
   w*=.5;
 }
 return h;
}
void main(){
 vec2 p=(uv-vec2(.55,.53))*vec2(1.78,1.);
 vec2 drift=vec2(.024,-.009)*time;
 float warp=fbm(p*3.+drift);
 float clouds=fbm(p*5.2+vec2(warp*2.7,-warp*1.6)+drift*1.2);
 float swirl=sin(5.*p.x-.13*time+4.*warp)*.115;
 float bank=exp(-5.*sq(p.y-swirl-p.x*.28)-2.4*sq(p.x));
 float v=pow(clouds,3.)*bank;
 float rays=.4+.6*noise(vec2((p.x-.5)/(1.31-p.y)*26.+time*.13,3.8));
 vec3 col=mix(vec3(.026,.12,.19),vec3(.11,.061,.17),smoothstep(.0,.68,p.x+warp-.1));
 col=col*(v*1.2+.013*bank)+vec3(.026,.065,.09)*rays*exp(-7.*dot(p-vec2(.24,.4),p-vec2(.24,.4)))*.32;
 frag=vec4(col,1.);
}`;
const cellVS=`
layout(location=0) in vec4 info; // index, radius, estimate, ring
layout(location=1) in float phase;
out vec3 dye;
out vec4 style;
out vec4 optics;
void main(){
 vec4 pos=source(info.x);
 vec3 v=view(pos.xyz);
 float z=max(.1,v.z),a=pos.w;
 float flare=exp(-a*4.)*(.46+.54*smoothstep(0.,.045,a));
 float surge=activeWave*pow(.5+.5*cos(length(pos.xyz)*8.5-time*4.8),6.);
 float r=max(.001,noteRadius(info.x));
 float coc=min(.36,blur(z));
 float size=(r*3.1+coc*1.32)*2.;
 gl_PointSize=clamp(size*scale,3.,min(330.,res.y*.43));
 gl_Position=clip(project(v),v.z);
 float light=mix(1.,mix(.94,.43,late),info.w)*(.79+.24*sat(focus/z))*(1.+.4*surge);
 dye=noteColor(info.x)*light;
 style=vec4(info.z,phase,flare,matchTopic(info.x));
 optics=vec4(r,coc,gl_PointSize/scale,surge);
}`;
const cellFS=`
in vec3 dye;
in vec4 style,optics;
void main(){
 vec2 q=(gl_PointCoord-.5)*optics.z;
 float d=length(q);
 float rad=optics.x;
 float spread=optics.y;
 float r=d/rad;
 float aa=clamp((.55/scale+spread*.47)/rad,.028,2.);
 float phi=style.y+time*.17;
 float f=atan(q.y,q.x);
 float edge=1.+(.053*sin(5.*f+phi)+.045*cos(3.*f-phi)+.032*sin(9.*f-phi))*(1.-.72*step(0.7,style.x));
 float x=r/edge;
 float disc=1.-smoothstep(1.-aa,1.+aa,x);
 float clarity=1./(1.+sq(spread/rad));
 float glow=exp(-1.06*r*r)+.18*exp(-.38*r*r);
 float shell=exp(-sq((x-.86)/(.086+aa*.65)));
 float hollow=style.x;
 float inner=exp(-sq(x/(.275+.4*aa)));
 float n=1.;
 if(rad>5.&&r<1.2){
   vec2 tex=q/rad;
   n=.46+noise(tex*7.+vec2(phi*8.,4.))*.81;
   n+=.16*cos(f*13.+phi*2.+sin(f*3.)*2.+r*7.);
 }
 float spec=exp(-dot(q/rad+vec2(.36,.42),q/rad+vec2(.36,.42))*27.);
 float volume=sqrt(max(0.,1.-x*x));
 float rim=(.4+.6*abs(cos(f+phi)))*shell;
 vec3 light=dye*(.065*glow+disc*(.09+.18*volume)*n+rim*.75);
 vec2 dir=q/rad;
 float nucleus=exp(-dot(dir,dir)*55.);
 light+=vec3(.52,.63,.69)*nucleus;
 light+=(dye*1.45+vec3(.68))*inner+(dye+.45)*spec*.85;
 if(hollow>.5){
   light=dye*(.06*glow+1.42*exp(-sq((x-.82)/(.115+aa*.82))))*smoothstep(.22,.69,x);
 }
 float spark=style.z;
 float ray=exp(-abs(q.y)/max(.7,rad*.08)-abs(q.x)/rad)*.8;
 light+=(dye+.17)*spark*(.6*glow+ray+2.*inner);
 float bokeh=exp(-sq(d/(rad+spread)))*.5;
 light=mix(dye*bokeh,light,clarity);
 if(hollow>.5)light*=smoothstep(.35,.68,x);
 float alpha=disc*mix(.88*clarity,1.,hollow);
 frag=vec4(light*store*style.w,alpha*style.w);
}`;
// Screen-space extruded cubic ribbons. Real links read both moving endpoints.
// Local dendrites carry a displacement and terminate freely in space.
const fiberVS=`
layout(location=0) in vec4 ids; // start, end, phase, width
layout(location=1) in vec4 ctrl; // curve 1, intensity
layout(location=2) in vec4 tip;  // curve 2, delay
layout(location=3) in float ring;
layout(location=4) in vec4 ext;
uniform float steps;
out vec3 tint;
out vec4 pulse;
out vec4 shape;
void main(){
 float u=float(gl_VertexID/2)/steps,side=float(gl_VertexID%2)*2.-1.;
 vec4 pa=source(ids.x),pb=source(ids.y);
 bool dendrite=ext.w>0.;
 float age=pb.w-tip.w;
 float speed=1.42+.2*sin(ids.z);
 float head=age*speed;
 float flash=exp(-max(0.,age-.86)*2.);
 float wave=fract(time*.39+ids.z*.73)*1.5-.16;
 float relay=pow(max(0.,cos(time*.72+ids.z)),8.);
 vec3 a=pa.xyz,b=pb.xyz;
 vec3 c1,c2;
 if(dendrite){
   float growth=smoothstep(.02,.85,pa.w);
   b=a+(ext.xyz+.006*vec3(sin(ids.z+time),cos(ids.z+time*.83),0.))*growth;
   c1=a+ctrl.xyz*growth;
   c2=a+tip.xyz*growth;
   flash=0.;head=2.;relay=0.;
 }else{
   vec3 dv=b-a;
   float m=min(1.,length(dv)*4.);
   c1=a+.32*dv+ctrl.xyz*m;
   c2=a+.68*dv+tip.xyz*m;
 }
 float h=1.-u;
 vec3 p=a*h*h*h+3.*c1*h*h*u+3.*c2*h*u*u+b*u*u*u;
 vec3 deriv=(c1-a)*h*h+2.*(c2-c1)*h*u+(b-c2)*u*u;
 vec3 v=view(p),k=rotateView*deriv;
 vec2 tangent=k.xy*v.z+k.z*v.xy;
 vec2 perp=normalize(vec2(tangent.y,tangent.x)+vec2(.0000001));
 float coc=blur(v.z);
 float w=ids.w*clamp(3.9/max(v.z,.2),.55,3.8);
 if(dendrite)w*=.14+.86*h*h;
 else w*=thickness;
 float stretch=1.+(dendrite?0.:1.8*flash*exp(-sq((u-head)*7.)));
 float fringe=max(.85/scale,w*stretch+.65/scale+min(3.,.52*coc));
 gl_Position=clip(project(v)+perp*side*fringe,v.z);
 tint=mix(noteColor(ids.x),noteColor(ids.y),smoothstep(.13,.87,u));
 float alpha=ctrl.w*max(matchTopic(ids.x),matchTopic(ids.y));
 if(dendrite)alpha*=pow(h,.68)*(1.-.33*late);
 else alpha+=.25*flash*max(matchTopic(ids.x),matchTopic(ids.y));
 if(!dendrite)alpha/=sqrt(max(1.,thickness));
 if(ring>.5)alpha*=mix(1.,.51,late);
 pulse=vec4(u,head,wave,relay);
 shape=vec4(side*fringe,w,fringe,alpha);
}`;
const fiberFS=`
in vec3 tint;
in vec4 pulse,shape;
void main(){
 float u=pulse.x;
 float arrive=smoothstep(-.04,.06,pulse.y-u);
 float fresh=exp(-abs(pulse.y-u)*19.);
 float repeatPulse=pulse.w*exp(-abs(pulse.z-u)*30.);
 float strength=shape.w*min(1.5,shape.y*1.85/shape.z);
 float edge=1.-smoothstep(0.,1.,abs(shape.x/shape.z));
 vec3 c=tint*(arrive*.93)+(tint+.18)*(fresh*6.+repeatPulse*1.8);
 frag=vec4(c*strength*edge*store,0.);
}`;
const motesVS=`
layout(location=0) in vec4 off;   // local position, owner
layout(location=1) in vec4 bits;  // seed, size, flux, style
layout(location=2) in vec3 dye;
out vec4 speck;
void main(){
 vec4 anchor=source(off.w);
 vec3 p=anchor.xyz+off.xyz;
 float seed=bits.x;
 float wide=step(1.5,bits.w),trail=step(.5,bits.w)-wide;
 if(wide>.5)p=off.xyz;
 float drift=time*(.22+.12*cos(seed))+seed;
 vec3 eddy=vec3(sin(drift+p.y*4.),cos(drift*1.12+p.z*6.),sin(drift*.81+p.x*4.));
 p+=eddy*mix(.017,.055,wide);
 p+=vec3(cos(drift*1.61),.3*sin(drift),sin(drift*1.61))*.009;
 vec3 v=view(p);
 float life=mix(smoothstep(.0,.84,anchor.w),1.,wide);
 float coc=min(16.,blur(v.z)*mix(1.4,2.4,wide));
 float r=bits.y*clamp(3.6/max(.1,v.z),.56,4.);
 float dia=clamp(r+coc,1./scale,36.);
 gl_Position=clip(project(v),v.z);
 gl_PointSize=dia*scale;
 float energy=bits.z*life*mix(matchTopic(off.w),1.,wide)*mix(1.,.32,late*trail)*(.74+.26*sin(seed+time*.93));
 vec3 tint=wide>.5?dye:mix(noteColor(off.w),vec3(.54,.8,1.),dye.x);
 speck=vec4(tint*energy*pow(r/dia,1.41),min(.9,coc/dia));
}`;
const motesFS=`
in vec4 speck;
void main(){
 vec2 c=gl_PointCoord*2.-1.;
 float r=dot(c,c);
 float value=(1.-smoothstep(.18,1.,r))*(1.+speck.w*.6*smoothstep(.2,.8,r));
 frag=vec4(speck.rgb*store*value,0.);
}`;
const shrink=`
in vec2 uv;
uniform sampler2D image;
uniform vec2 texel;
void main(){
 vec2 d=texel*.91;
 vec3 col=texture(image,uv).rgb*.20;
 col+=.08*(texture(image,uv+d).rgb+texture(image,uv-d).rgb+
       texture(image,uv+vec2(d.x,-d.y)).rgb+texture(image,uv+vec2(-d.x,d.y)).rgb);
 col+=.12*(texture(image,uv+vec2(d.x,0.)).rgb+texture(image,uv-vec2(d.x,0.)).rgb+
       texture(image,uv+vec2(0.,d.y)).rgb+texture(image,uv-vec2(0.,d.y)).rgb);
 frag=vec4(col,1.);
}`;
const finish=`
in vec2 uv;
uniform sampler2D sceneTex,small0,small1,small2,small3,atmo;
vec3 soft(sampler2D image,vec2 p){
 vec2 d=.49/vec2(textureSize(image,0));
 return .25*(texture(image,p+d).rgb+texture(image,p-d).rgb+
       texture(image,p+vec2(d.x,-d.y)).rgb+texture(image,p+vec2(-d.x,d.y)).rgb);
}
void main(){
 vec2 q=uv-.5;
 float vignette=1.-.93*dot(q,q);
 vec2 p=uv+vec2(.00038,-.00015)*dot(q,q);
 vec3 body=texture(sceneTex,uv).rgb;
 if(highMode>.5){
   vec2 shift=q*dot(q,q)*.0024;
   body.r=texture(sceneTex,p+shift).r;
   body.b=texture(sceneTex,p-shift).b;
 }
 vec3 glow=texture(small0,uv).rgb*.31+texture(small1,uv).rgb*.42;
 if(highMode>.5)glow+=soft(small2,uv)*.65+soft(small3,uv)*1.21;
 else glow+=texture(small2,uv).rgb*.64+texture(small3,uv).rgb*1.13;
 vec3 space=texture(atmo,uv).rgb;
 vec3 light=(body+glow*mix(.39,.29,late))/store;
 vec3 rgb=light+space*.49;
 rgb*=vignette;
 // Luminance shoulder preserves chroma at the core of dense bundles.
 float peak=max(rgb.r,max(rgb.g,rgb.b));
 rgb=rgb/(1.+.51*peak);
 rgb=mix(rgb,vec3(1.),.43*smoothstep(1.3,6.,peak));
 rgb=pow(max(vec3(.0),rgb),vec3(.585));
 rgb+=vec3(.009,.016,.037);
 float grit=texelFetch(grain,ivec2(gl_FragCoord.xy+floor(time*24.)*vec2(29,77))&ivec2(255),0).r-.5;
 rgb+=grit*.019;
 frag=vec4(rgb,1.);
}`;
const impulseVS=`
layout(location=0) in vec4 ids;
layout(location=1) in vec4 ctrl;
layout(location=2) in vec4 tip;
out vec4 spark;
void main(){
 vec4 a=source(ids.x),b=source(ids.y);
 float age=b.w-tip.w;
 float u=age*(1.42+.2*sin(ids.z));
 bool repeatFlash=u>1.3;
 if(repeatFlash)u=fract(time*.39+ids.z*.73)*1.5-.16;
 float power=repeatFlash?pow(max(0.,cos(time*.72+ids.z)),8.)*.46:1.;
 power*=smoothstep(0.,.13,u)*(1.-smoothstep(.83,1.,u));
 if(power<.005){
    gl_Position=vec4(0.,0.,2.,1.);gl_PointSize=1.;spark=vec4(0.);return;
 }
 vec3 dv=b.xyz-a.xyz;
 float m=min(1.,length(dv)*4.),h=1.-u;
 vec3 c1=a.xyz+.32*dv+ctrl.xyz*m,c2=a.xyz+.68*dv+tip.xyz*m;
 vec3 v=view(a.xyz*h*h*h+3.*c1*h*h*u+3.*c2*h*u*u+b.xyz*u*u*u);
 gl_Position=clip(project(v),v.z);
 float intensity=min(1.,ctrl.w*4.)*power*max(matchTopic(ids.x),matchTopic(ids.y));
 gl_PointSize=clamp((16.+47.*intensity)*scale,3.,72.);
 spark=vec4(mix(noteColor(ids.x),noteColor(ids.y),u),intensity);
}`;
const glintFS=`
in vec4 spark;
void main(){
 vec2 d=abs(gl_PointCoord-.5)*2.;
 float r=length(d);
 float glare=3.8*exp(-r*r*132.)+.88*exp(-r*r*18.);
 glare+=exp(-d.y*67.-d.x*3.)+.37*exp(-d.x*72.-d.y*6.);
 frag=vec4((spark.rgb+.28)*spark.w*glare*(1.-smoothstep(.6,1.,r))*store,0.);
}`;
const ignitionVS=`
layout(location=0) in vec4 info;
layout(location=1) in float phase;
out vec4 spark;
void main(){
 vec4 n=source(info.x);
 float pulse=exp(-n.w*4.6)*(1.-.56*info.w);
 float shimmer=smoothstep(.94,1.,sin(time*.88+phase))*smoothstep(.015,.021,info.y);
 float strength=(pulse+.18*shimmer)*matchTopic(info.x);
 if(strength<.019){
   gl_Position=vec4(0.,0.,2.,1.);gl_PointSize=1.;spark=vec4(0.);return;
 }
 vec3 v=view(n.xyz);
 gl_Position=clip(project(v),v.z);
 gl_PointSize=scale*clamp(54.+117.*strength,22.,180.);
 spark=vec4(noteColor(info.x),strength);
}`;

// Classic and Constellation draw directly over a cached sky. No postprocessing pass.
const quietSky=`
in vec2 uv;
uniform float stars;
void main(){
  vec2 p=(uv-vec2(.55,.53))*vec2(res.x/res.y,1.);
  float light=exp(-2.2*dot(p,p));
  float warp=noise(p*3.+52.)-.5;
  float cloud=0.;
  for(float k=1.;k<=64.;k*=2.){
    cloud+=(noise((p*vec2(4.,6.)+vec2(warp,p.x*.72))*k+17.)-.5)/pow(k,.55);
  }
  float band=exp(-8.*sq(p.y-.38*p.x+warp*.45));
  float haze=light*band*max(0.,.59+cloud);
  vec3 classic=vec3(.016,.031,.067)+light*vec3(.016,.041,.08)+haze*vec3(.014,.047,.085);
  vec3 sky=vec3(.009,.013,.047)+vec3(.02,.042,.099)*light+
    vec3(.039,.043,.1)*haze+.012*vec3(1.,.51,.85)*band;
  vec3 col=mix(classic,sky,stars);
  vec2 pixel=gl_FragCoord.xy;
  float grainValue=texelFetch(grain,ivec2(pixel)&ivec2(255),0).r;
  col+=(grainValue-.5)*.012;
  // Sparse, fixed pinpricks independent of the graph. Small enough to distinguish from notes.
  for(int j=0;j<2;j++){
    float pitch=j==0?10.:22.;
    vec2 cell=pixel/pitch;
    vec2 id=floor(cell);
    vec3 random=vec3(noise(id+75.5),noise(id.yx+136.5),noise(id+vec2(21.5,49.5)));
    float d=length(fract(cell)-.07-.86*random.xy)*pitch;
    float threshold=(j==0?.79:.87)-stars*(.13+.2*band);
    float intensity=smoothstep(threshold,1.,random.z)*exp(-d*d*(j==0?2.9:1.55));
    col+=vec3(.49,.71,1.)*intensity*mix(.36,.64,stars);
  }
  frag=vec4(col,1.);
}`;
const skyCopy=`
in vec2 uv;
uniform sampler2D backdrop;
void main(){frag=texture(backdrop,uv);}`;
const quietNodeVS=`
layout(location=0) in vec4 info;
layout(location=1) in float phase;
uniform float stars;
out vec3 dye;
out vec4 style;
out float flare;
void main(){
  vec4 pos=source(info.x);
  vec3 v=view(pos.xyz);
  float z=max(.1,v.z);
  float depth=clamp(focus/z,.64,1.55);
  float pulse=exp(-pos.w*5.)*(.44+.56*smoothstep(0.,.04,pos.w));
  float crest=activeWave*pow(.5+.5*cos(length(pos.xyz)*8.-time*4.),6.);
  float r=noteRadius(info.x);
  float bright=(.89+.08*sin(time*1.6+phase))*(.63+.37*depth);
  bright*=mix(1.,mix(1.,.73,late),info.w);
  dye=noteColor(info.x)*matchTopic(info.x)*mix(bright,.85+.4*pow(.5+.5*sin(time*1.9+phase),4.),stars);
  flare=stars*smoothstep(2.7,4.1,info.y)*(.72+.28*sin(phase+time*1.7));
  style=vec4(info.z,pulse,crest,matchTopic(info.x));
  gl_Position=clip(project(v),v.z);
  gl_PointSize=clamp(r*16.*scale,6.,256.);
}`;
const classicFS=`
in vec3 dye;
in vec4 style;
void main(){
  vec2 q=(gl_PointCoord-.5)*16.;
  float r=length(q);
  if(r>8.)discard;
  float halo=(.25*exp(-r*r*.48)+.043*exp(-r*r*.073))*(1.-smoothstep(5.,8.,r));
  float aa=max(.075,fwidth(r)*.65);
  float disk=1.-smoothstep(.88-aa,.92+aa,r);
  float ring=smoothstep(.57-aa,.57+aa,r)*(1.-smoothstep(1.-aa,1.+aa,r));
  vec3 fill=mix(dye,vec3(style.w),.55*exp(-r*r*2.5)+.19*style.y);
  vec3 core=mix(fill*disk,dye*ring*1.25,style.x);
  vec3 fog=dye*halo*(.86+style.y*2.+style.z*.42)*mix(1.,.36,style.x);
  fog+=dye*style.y*exp(-min(abs(q.x),abs(q.y))*8.)*exp(-r*.34);
  frag=vec4((core+fog)*(1.+style.y*.52),max(.13*halo,.95*disk)*style.w);
}`;
const starFS=`
in vec3 dye;
in vec4 style;
in float flare;
void main(){
  vec2 q=abs((gl_PointCoord-.5)*16.);
  float d=length(q),aa=max(.06,fwidth(d)*.48);
  float disk=1.-smoothstep(.84-aa,.84+aa,d);
  float rays=max(0.,1.-min(q.x,q.y)/(.115+aa))*max(0.,1.-d/(1.+5.8*flare));
  float ring=smoothstep(.52-aa,.52+aa,d)*(1.-smoothstep(1.-aa,1.+aa,d));
  float alpha=mix(max(disk,rays),ring,style.x);
  vec3 star=mix(dye,vec3(style.w),(.27+.66*flare)*(1.-style.x));
  frag=vec4(star*alpha,mix(alpha,min(1.,disk+ring),style.x)*style.w);
}`;
const quietLinkVS=`
layout(location=0) in vec4 ids;
layout(location=1) in vec4 ctrl;
layout(location=2) in vec4 tip;
out vec3 tint;
out vec3 flow;
void main(){
  vec4 a=source(ids.x),b=source(ids.y);
  vec3 p=view(a.xyz),q=view(b.xyz);
  vec2 from=project(p),to=project(q);
  vec2 d=to-from;
  float u=float(gl_VertexID/2),side=float(gl_VertexID%2)*2.-1.;
  vec2 perp=normalize(vec2(-d.y,d.x)+.0001);
  gl_Position=clip(mix(from,to,u)+side*perp*thickness/scale,min(p.z,q.z));
  float lit=max(matchTopic(ids.x),matchTopic(ids.y));
  tint=mix(noteColor(ids.x),noteColor(ids.y),u)*ctrl.w*lit;
  flow=vec3((b.w-tip.w)*1.6-u,side,lit);
  tint+=noteColor(ids.y)*.45*exp(-max(0.,b.w-tip.w)*2.4)*lit;
}`;
const quietLinkFS=`
in vec3 tint;
in vec3 flow;
uniform float stars;
void main(){
  float edge=1.-smoothstep(.0,1.,abs(flow.y));
  float flash=exp(-abs(flow.x)*11.);
  float lit=smoothstep(-.05,.10,flow.x);
  vec3 color=mix(tint,tint.bgr*.18+tint*.54+vec3(.005,.009,.014)*flow.z,stars);
  frag=vec4(color*edge*(lit+flash*mix(2.9,.45,stars))/sqrt(max(1.,thickness)),0.);
}`;
const fogVS=`
layout(location=0) in vec4 info;
out vec3 tint;
void main(){
  vec4 pos=source(info.x);
  vec3 v=view(pos.xyz);
  gl_Position=clip(project(v),v.z);
  gl_PointSize=scale*clamp(740./max(v.z,.2),70.,400.)*(1.+.45*exp(-4.*pos.w));
  tint=noteColor(info.x)*mix(.013,.009,info.w)*mix(1.,.25,late)*matchTopic(info.x);
}`;
const fogFS=`
in vec3 tint;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  frag=vec4(tint*exp(-dot(q,q)*5.5),0.);
}`;
