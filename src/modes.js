// Sweep one closed string per note along a moving folder spine. Keep the
// zero-angle point in JS so links, hit testing and the GPU agree exactly.
function normalModes(notes,hubs){
  const {sin,cos,sqrt,PI,min,max}=Math;
  const core=hubs.filter(g=>!g.ring);
  for(const n of notes)n.harmonic=3+n.length%4;
  const size=clamp(sqrt(7/max(1,core.length)),.26,1.65);
  const largest=max(1,...core.map(g=>g.size));
  function project(notes,hubs,data,frame,{W,H,pad,ox,oy,zoom},view,links){
    const scale=min((W-pad)/1920,1.04)/zoom;
    const fit=clamp((W-pad)/1220,.38,1);
    for(const [j,g] of hubs.entries()){
      // A central group can carry a longer fold across the open space.
      const central=Math.exp(-(g.x*g.x+g.y*g.y)/28500);
      g.width=frame.foldScale*(1+.64*central)*size*clamp(sqrt(g.size/largest),.28,1);
      g.angle=j*2.39+.65+view.r[2]+.16*sin(frame.t*.24+j);
      g.seed=j*1.72;
    }
    const density=min(1,1500/max(1,frame.count));
    for(let i=0;i<frame.count;i++){
      const n=notes[i],g=n.hub,k=i*16,u=n.u;
      const phase=g.seed+u*2*PI+frame.t*.49;
      const x=(u-.5)*555,y=52*sin(2*PI*u+g.seed)+16*sin(phase);
      const a=g.angle+Math.atan(.59*cos(2*PI*u+g.seed)+.19*cos(phase));
      const ax=cos(a),ay=sin(a);
      let cx=1.76*g.x/fit+g.width*(x*cos(g.angle)-y*sin(g.angle))+.015*(n.px-g.x);
      let cy=1.08*g.y+g.width*(x*sin(g.angle)+y*cos(g.angle))+.015*(n.py-g.y);
      let radius=129*g.width*(.23+.82*sin(u*PI)**1.37)*(.93+.19*sin(phase*2+.32))*(.963+.00033*n.length);
      const twist=u*3.65+g.seed+frame.t*.23;
      if(n.ring){cx=n.px*1.4;cy=n.py*.86;radius=3+n.phase;}
      cx=ox+scale*cx;
      cy=oy+scale*cy;
      radius*=scale*sqrt(n.grow);
      const osc=(.009+.033*n.hit+.075*n.hot)*sin(frame.t*(1.9+.014*n.length+.13*n.degreeNow)+n.phase)+.045*n.drive;
      const r=radius*(1+.29*cos(phase)-.10*sin(phase)+osc*cos(phase*1.7));
      const h=r*(.69*sin(twist)+.28*sin(2*twist+phase)),v=r*cos(twist);
      const depth=.5+.5*cos(u*5+g.seed+frame.t*.25);
      data[k]=cx+ax*h-ay*v;data[k+1]=cy+ay*h+ax*v;
      data[k+2]=n.ring?1.15:1.52;
      data[k+4]=cx;data[k+5]=cy;data[k+6]=ax;data[k+7]=ay;
      data[k+8]=radius;data[k+9]=phase;data[k+10]=twist;data[k+11]=osc;
      n.gain=density*(.23+.153*n.degreeNow+1.94*n.hot+.79*n.hit)*n.grow*(n.ring?.35:.54+.77*depth);
      n.pullX=n.pullY=0;
    }
    // A folded string can face away from its particle. Pull the visible
    // attachments together, including on the far side of the fold.
    for(let i=frame.links-1;i>=0;i--){
      const age=frame.t-links[4*i+2];
      if(age>=1.6)break;
      const a=links[4*i],b=links[4*i+1];
      const dx=data[16*b]-data[16*a],dy=data[16*b+1]-data[16*a+1];
      const k=sin(age*PI/1.6)*Math.exp(-1.3*age)*min(.37,scale*64/(1+Math.hypot(dx,dy)));
      notes[a].pullX+=dx*k;notes[b].pullX-=dx*k;
      notes[a].pullY+=dy*k;notes[b].pullY-=dy*k;
    }
    for(let i=0;i<frame.count;i++){
      const n=notes[i],k=i*16;
      const dx=40*Math.tanh(n.pullX/40),dy=40*Math.tanh(n.pullY/40);
      data[k]+=dx;data[k+1]+=dy;data[k+4]+=dx;data[k+5]+=dy;
    }
  }
  function gpu({gl,program,ribbon,draw,frame}){
    const strings=program(modesLoop),curves=ribbon(modesLink),dots=program(modesPoint,modesGlow);
    return high=>{
      draw(strings,gl.LINE_STRIP,frame.count,high?145:49);
      draw(curves,gl.TRIANGLE_STRIP,frame.links,high?37:11,true);
      draw(dots,gl.POINTS,frame.count);
    };
  }
  return {project,gpu};
}

const modesLoop=`
out vec3 light;
void main(){
  int i=gl_InstanceID;
  vec4 p=record(i,0),b=record(i,1),c=record(i,2),meta=record(i,3);
  float v=2.*PI*float(gl_VertexID)/steps,angle=v+c.z,phase=c.y;
  float mode=meta.z;
  float r=c.x*(1.+.29*cos(3.*v+phase)+.10*sin(2.*v-phase)+c.w*cos(mode*v+phase*1.7));
  float dr=c.x*(-.87*sin(3.*v+phase)+.20*cos(2.*v-phase)-c.w*mode*sin(mode*v+phase*1.7));
  vec2 a=b.zw,n=vec2(-a.y,a.x);
  vec2 shape=n*cos(angle)+a*(.69*sin(angle)+.28*sin(2.*angle+phase));
  vec2 tangent=shape*dr+r*(-n*sin(angle)+a*(.69*cos(angle)+.56*cos(2.*angle+phase)));
  float z=.5+.5*sin(angle+.82);
  float spec=pow(abs(dot(tangent,vec2(.87,-.493)))/max(.001,length(tangent)),18.);
  vec3 color=mix(vec3(.041,.223,.39),tint(meta.x,vec3(.09,.89,.755)),.92*z);
  color=mix(color,vec3(.89,.988,.956),spec*.67+.25*z);
  light=color*(.079+.465*z*z+.53*spec)*p.w*meta.w*exposure*scale;
  gl_Position=position(b.xy+shape*r);
}`;
const modesLink=`
layout(location=0) in vec4 edge;
out vec3 light;
void main(){
  int a=int(edge.x),b=int(edge.y);
  vec4 p=record(a,0),q=record(b,0),s=record(a,1),t=record(b,1);
  float age=time-edge.z,grow=smoothstep(0.,.48,age);
  float u=grow*float(gl_VertexID/2)/steps;
  float span=(q.x-p.x)*(.18+.07*edge.w);
  vec2 c=mix(s.xy,p.xy,.23)+s.zw*span,d=mix(t.xy,q.xy,.23)-t.zw*span;
  float pulse=exp(-sq((u-grow)*12.)-age*3.)*3.5;
  float h=hash1(uint(gl_InstanceID)+11u);
  light=mix(vec3(.09,.89,.755),vec3(.89,.988,.956),h)*
    ((.053-.014*edge.w)*(.24+2.*h*h)+pulse)*grow*max(p.w,q.w)*exposure*scale;
  vec2 tangent=mix(mix(c-p.xy,d-c,u),mix(d-c,q.xy-d,u),u);
  gl_Position=band(position(bezier(p.xy,c,d,q.xy,u)),tangent);
}`;
const modesPoint=`
out vec3 light;
out float hollow;
void main(){
  vec4 p=record(gl_InstanceID,0),meta=record(gl_InstanceID,3);
  light=tint(meta.x,vec3(.89,.988,.956))*p.w*meta.w*exposure;
  hollow=meta.y;
  gl_PointSize=max(4.,p.z*10.*scale);
  gl_Position=position(p.xy);
}`;
const modesGlow=`
in vec3 light;
in float hollow;
void main(){
  float d=length(gl_PointCoord-.5)*10.;
  float hit=hollow>.5?exp(-sq((d-1.42)*2.8)):exp(-d*d);
  frag=vec4(light*(1.97*hit+vec3(.02,.076,.067)*exp(-d*d*.115)),1.);
}`;
