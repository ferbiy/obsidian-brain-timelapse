function translator(settings, doc) {
  const uk = settings.language==='uk' || (settings.language==='auto' && /^uk\b/i.test(doc.documentElement.lang));
  return (en,ua)=>uk ? ua : en;
}
function element(parent, tag, cls, text) {
  const el=parent.ownerDocument.createElement(tag);
  if(cls)el.className='bt-'+cls;
  if(text!==undefined)el.textContent=text;
  parent.append(el);
  return el;
}
function label(el,name) {
  el.title=name;
  el.setAttribute('aria-label',name);
}
function formatTime(seconds) {
  return Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
}
function createPlayer(root, graph, settings, openNote, previous={}, force2D=false) {
  const doc=root.ownerDocument, win=doc.defaultView, tr=translator(settings,doc);
  const duration=settings.duration;
  const months=tr('January February March April May June July August September October November December',
    'Січень Лютий Березень Квітень Травень Червень Липень Серпень Вересень Жовтень Листопад Грудень').split(' ');
  let time=previous.time ?? 60, playing=false, visible=false, intersecting=true;
  let last=0, raf=0, drag=null, hover=null, disposed=false, selected=-1, slow=0;
  let choice=previous.choice ?? settings.quality;
  let quality=choice==='auto' ? (graph.nodes.length>3500?'low':'high') : choice;
  root.replaceChildren();
  let canvas=element(root,'canvas','scene');
  let scene;
  try {
    scene=makeScene(canvas,graph,quality,force2D);
  } catch {
    canvas.remove();
    canvas=element(root,'canvas','scene');
    scene=makeScene(canvas,graph,'low',true);
  }
  const fallback=scene.mode==='Canvas 2D';
  canvas.setAttribute('aria-label',tr('Drag to orbit, scroll to zoom, click a note to open it','Тягніть для обертання, прокручуйте для масштабу, натисніть на нотатку, щоб відкрити її'));
  const info=element(root,'div','info');
  const year=element(info,'div','year');
  const month=element(info,'div','month');
  const stats=element(info,'div','stats');
  function stat(name) {
    const box=element(stats,'div');
    const value=element(box,'strong');
    element(box,'span',null,name);
    return value;
  }
  const notes=stat(tr('Notes','Нотатки')), links=stat(tr('Links','Зв’язки'));
  const tools=element(root,'div','tools');
  function button(parent,cls,name,icon) {
    const b=element(parent,'button',cls);
    b.type='button'; label(b,name);
    if(icon)setIcon(b,icon);
    return b;
  }
  const camera=button(tools,'camera',tr('Reset camera','Скинути камеру'),'orbit');
  const cameraText=element(camera,'span');
  function cameraMode(free) {
    cameraText.textContent=free ? tr('Reset view','Скинути вигляд') : tr('Cinematic','Кінокамера');
    label(camera,free ? tr('Resume cinematic camera','Повернути кінокамеру') : tr('Switch to free orbit','Увімкнути вільне обертання'));
    camera.classList.toggle('bt-free',free);
  }
  cameraMode(false);
  const select=element(tools,'select','quality');
  label(select,tr('Quality','Якість'));
  for(const [key,name] of Object.entries(fallback ? {low:'Canvas 2D'} :
    {auto:tr('Auto','Авто'), high:tr('High','Висока'), low:tr('Low','Низька')})) {
    element(select,'option',null,name).value=key;
  }
  select.disabled=fallback;
  select.value=fallback?'low':choice;
  const legend=element(root,'div','legend');
  const heading=button(legend,'heading',tr('Toggle legend','Показати або сховати легенду'),'chevron-down');
  element(heading,'span',null,settings.groupBy==='tag'?tr('Tags','Теги'):tr('Folders','Папки'));
  const entries=element(legend,'div','entries');
  const items=graph.groups.map((g,i)=>{
    const name=g.name==='(root)'?tr('(root)','(корінь)'):g.name==='(untagged)'?tr('(untagged)','(без тегу)'):g.name;
    const b=button(entries,'group',name);
    b.setAttribute('aria-pressed','false');
    element(b,'i','dot').style.setProperty('--bt-dot',g.color);
    element(b,'span',null,name);
    element(b,'small',null,g.size);
    b.onclick=()=>{
      selected=selected===i?-1:i;
      scene.select(selected);
      entries.classList.toggle('bt-filtered',selected>=0);
      items.forEach((item,j)=>item.setAttribute('aria-pressed',String(j===selected)));
      draw();
    };
    return b;
  });
  const key=element(legend,'div','key');
  element(key,'i','dot');
  element(key,'span',null,tr('≈ approximate date','≈ приблизна дата'));
  function collapse(value) {
    legend.classList.toggle('bt-collapsed',value);
    heading.setAttribute('aria-expanded',String(!value));
  }
  collapse(root.clientWidth<=640 || root.clientHeight<440);
  heading.onclick=()=>collapse(!legend.classList.contains('bt-collapsed'));
  const tip=element(root,'div','tooltip');
  tip.hidden=true;
  const controls=element(root,'div','controls');
  const toggle=button(controls,'play',tr('Play','Відтворити'));
  const track=element(controls,'div','track');
  const bars=element(track,'div','bars');
  const slider=element(track,'input','slider');
  slider.type='range';slider.min='0';slider.max=String(duration);slider.step='any';
  label(slider,tr('Time','Час'));
  const ticks=element(track,'div','ticks');
  const clock=element(controls,'output','clock');
  const elapsed=element(clock,'b');
  element(clock,'span',null,' / '+formatTime(duration));
  function markTrack() {
    ticks.replaceChildren();bars.replaceChildren();
    const length=track.clientWidth || 600;
    // Keep the start and favor labels at the beginning of longer year segments.
    const years=graph.months.filter(m=>!m.t || !m.index);
    let lastX=-Infinity;
    for(const [i,m] of years.entries()){
      const x=m.t/60;
      const next=years[i+1];
      if(i && next && (next.t-m.t)*length/60<39 && (years[i+2]?.t??60)-next.t>next.t-m.t)continue;
      if(x*length-lastX>=39 && x*length<length-25){
        const tick=element(ticks,'span',null,m.year);
        tick.style.setProperty('--bt-x',100*x+'%');
        lastX=x*length;
      }
    }
    const bins=new Uint32Array(Math.max(8,Math.floor(length/5)));
    // Bar height represents all activity in the month under that playback position.
    let cursor=0;
    for(const [index,m] of graph.months.entries()) {
      let activity=0;
      const end=graph.months[index+1]?.t??58;
      while(cursor<graph.nodes.length && graph.nodes[cursor].t<end)activity+=1+graph.nodes[cursor++].degree;
      const left=Math.floor(m.t/60*bins.length);
      const right=Math.ceil(end/60*bins.length);
      for(let j=left;j<right;j++)bins[j]=Math.max(bins[j],activity);
    }
    const peak=Math.log1p(Math.max(...bins));
    for(const n of bins)element(bars,'i').style.setProperty('--bt-h',Math.round(2+21*Math.log1p(n)/peak)+'px');
  }
  markTrack();
  function showHit() {
    const hit=hover && scene.pick(...hover);
    tip.hidden=!hit;
    canvas.classList.toggle('bt-hit',!!hit);
    if(!hit)return;
    tip.textContent=hit.title;
    tip.style.setProperty('--bt-x',clamp(hover[0]+14,4,root.clientWidth-tip.offsetWidth-5)+'px');
    tip.style.setProperty('--bt-y',Math.max(4,hover[1]-tip.offsetHeight-12)+'px');
  }

  const fmt=new Intl.NumberFormat(tr('en','uk'));
  function draw() {
    if(!visible || disposed)return;
    const frame=scene.paint(time);
    const m=graph.months.findLast(x=>x.t<=time);
    year.textContent=m.year;
    month.textContent=months[m.index];
    notes.textContent=fmt.format(frame.count);
    links.textContent=fmt.format(frame.links);
    slider.value=String(time/60*duration);
    elapsed.textContent=formatTime(time/60*duration);
    slider.setAttribute('aria-valuetext',month.textContent+' '+m.year);
    track.style.setProperty('--bt-progress',time/60*100+'%');
    if(hover)showHit();
  }
  function play(value) {
    playing=value;
    label(toggle,playing?tr('Pause','Пауза'):tr('Play','Відтворити'));
    setIcon(toggle,playing?'pause':'play');
    last=0;
    win.cancelAnimationFrame(raf);
    if(playing && visible)raf=win.requestAnimationFrame(tick);
  }
  function tick(now) {
    if(!visible || disposed || !playing)return;
    // A queued animation frame may run before the observers report a hidden tab.
    if(doc.hidden || !root.getClientRects().length){visibility();return;}
    const dt=last?now-last:0;
    last=now;
    if(choice==='auto' && quality==='high' && !fallback){
      slow=dt>25 ? slow+dt : Math.max(0,slow-dt);
      if(slow>1300){quality='low';scene.resize(quality);}
    }
    time=Math.min(60,time+dt*.06/duration);
    draw();
    if(time>=60)play(false);
    else raf=win.requestAnimationFrame(tick);
  }
  function reset() {scene.reset();cameraMode(false);}
  toggle.onclick=()=>{
    if(!playing && time>=60){time=0;reset();}
    play(!playing);draw();
  };
  slider.oninput=()=>{play(false);time=clamp(+slider.value/duration)*60;draw();};
  camera.onclick=()=>{
    if(camera.classList.contains('bt-free'))reset();
    else {scene.orbit(0,0);cameraMode(true);}
    draw();
  };
  select.onchange=()=>{
    choice=select.value;
    quality=choice==='auto'?(graph.nodes.length>3500?'low':'high'):choice;
    slow=0;scene.resize(quality);draw();
  };
  canvas.onpointerdown=e=>{
    if(e.button!==0)return;
    drag={x:e.clientX,y:e.clientY,moved:false};
    canvas.setPointerCapture(e.pointerId);
    hover=null;showHit();
  };
  canvas.onpointermove=e=>{
    if(!drag){hover=[e.offsetX,e.offsetY];showHit();return;}
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved && Math.hypot(dx,dy)<4)return;
    drag={x:e.clientX,y:e.clientY,moved:true};
    scene.orbit(dx,dy);cameraMode(true);
    if(!playing)draw();
  };
  canvas.onpointerleave=()=>{hover=null;showHit();};
  canvas.onlostpointercapture=()=>{drag=null;};
  canvas.onpointerup=e=>{
    if(drag && !drag.moved) {
      const hit=scene.pick(e.offsetX,e.offsetY);
      if(hit)openNote(hit.path);
    }
    drag=null;
  };
  canvas.onwheel=e=>{
    e.preventDefault();
    scene.orbit(0,0,e.deltaY*(e.deltaMode===1?18:1));cameraMode(true);draw();
  };
  function visibility() {
    if(disposed)return;
    const show=!doc.hidden && intersecting && !!root.getClientRects().length && root.clientWidth>0 && root.clientHeight>0;
    if(show===visible)return;
    visible=show;
    play(playing);
    if(show)draw();
  }
  const resize=new win.ResizeObserver(()=>{
    if(disposed)return;
    visibility();
    if(visible){scene.resize(quality);markTrack();draw();}
  });
  resize.observe(root);
  const observer=new win.IntersectionObserver(([entry])=>{intersecting=entry.isIntersecting;visibility();});
  observer.observe(root);
  doc.addEventListener('visibilitychange',visibility);
  function close() {
    if(disposed)return;
    disposed=true;
    win.cancelAnimationFrame(raf);
    observer.disconnect();resize.disconnect();
    doc.removeEventListener('visibilitychange',visibility);
    canvas.removeEventListener('webglcontextlost',contextLost);
    scene.dispose();
    root.replaceChildren();
  }
  const player={scene,close,state:()=>({time,playing,choice,visible})};
  function contextLost(e){
    e.preventDefault();
    if(disposed)return;
    close();
    Object.assign(player,createPlayer(root,graph,settings,openNote,{time,choice},true));
  }
  canvas.addEventListener('webglcontextlost',contextLost);
  play(!!previous.playing);
  visibility();
  return player;
}
