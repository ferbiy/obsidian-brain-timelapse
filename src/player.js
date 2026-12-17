function appLanguage(){
  const {getLanguage,moment}=require('obsidian');
  for(const read of [()=>getLanguage?.(),()=>moment?.locale?.(),()=>localStorage.getItem('language')]){
    try {
      const language=read();
      if(typeof language==='string' && language.trim())return language;
    } catch { /* Older hosts and restricted storage can lack these APIs. */ }
  }
  return 'en';
}
function translator(settings) {
  const language=settings.language==='auto'?appLanguage():settings.language;
  return (en,ua)=>/^uk(?:[-_]|$)/i.test(language)?ua:en;
}
function empty(el){
  if(el.empty)el.empty();
  else el.replaceChildren();
}
function element(parent, tag, cls, text) {
  const name=cls?'bt-'+cls:'';
  let el;
  if(tag==='div' && parent.createDiv)el=parent.createDiv(name?{cls:name}:{});
  else if(parent.createEl)el=parent.createEl(tag,name?{cls:name}:{});
  else {
    el=parent.ownerDocument.createElement(tag);
    if(name)el.className=name;
    parent.append(el);
  }
  if(text!==undefined)el.textContent=text;
  return el;
}
function label(el,name) {
  el.title=name;
  el.setAttribute('aria-label',name);
}
function formatTime(seconds) {
  return Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
}
function panelNames(tr){
  return {
    showToolbar:tr('Show toolbar','Показувати панель інструментів'),
    showYear:tr('Show year and counts','Показувати рік і лічильники')
  };
}
function scaleNames(tr){
  return {
    groupSpacing:tr('Group spacing','Відстань між групами'),
    nodeSize:tr('Node size','Розмір вузлів'),
    linkThickness:tr('Link thickness','Товщина зв’язків')
  };
}
const multiple=value=>value.toFixed(1)+'×';

function createPlayer(root, graph, settings, openNote, previous={}, changeStyle, openExport, configure) {
  const doc=root.ownerDocument, win=doc.defaultView, tr=translator(settings);
  const {duration,style}=settings;
  const planar=planarStyle(style);
  root.dataset.style=style;
  let groups=displayGroups(graph.groups,style,root);
  const months=tr('January February March April May June July August September October November December',
    'Січень Лютий Березень Квітень Травень Червень Липень Серпень Вересень Жовтень Листопад Грудень').split(' ');
  let time=previous.time ?? 60, playing=false, visible=false;
  let last=0, raf=0, drag=null, hover=null, disposed=false, selected=groups.findIndex(g=>g.name===previous.highlighted), slow=0;
  let choice=previous.choice ?? settings.quality;
  let quality=choice==='auto' ? (graph.nodes.length>3500?'low':'high') : choice;
  empty(root);
  let canvas=element(root,'canvas','scene');
  let scene;
  try {
    scene=makeScene(canvas,{...graph,groups},quality,style);
  } catch {
    canvas.remove();
    canvas=element(root,'canvas','scene');
    scene=makeScene(canvas,{...graph,groups},'low',style,true);
  }
  scene.select(selected);
  let fallback=!planar && scene.mode==='Canvas 2D';
  canvas.setAttribute('aria-label',planar?tr('Drag to pan, scroll to zoom, click a note to open it','Тягніть для переміщення, прокручуйте для масштабу, натисніть на нотатку, щоб відкрити її'):tr('Drag to orbit, Shift-drag or right-drag to pan, scroll or pinch to zoom, click a note to open it','Тягніть для обертання, з Shift або правою кнопкою для переміщення, змінюйте масштаб колесом або двома пальцями, натисніть на нотатку, щоб відкрити її'));
  const overlay=element(root,'div','overlay');
  const sidebar=element(overlay,'div','sidebar');
  const info=element(sidebar,'div','info');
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
  const corner=element(root,'div','corner');
  const tools=element(corner,'div','tools');
  function button(parent,cls,name,icon) {
    const b=element(parent,'button',cls);
    b.type='button'; label(b,name);
    if(icon)setIcon(b,icon);
    return b;
  }
  const looks=element(tools,'select','style');
  label(looks,tr('Style','Стиль'));
  for(const [key,name] of Object.entries(styleNames(tr)))element(looks,'option',null,name).value=key;
  looks.value=style;
  looks.onchange=()=>changeStyle(looks.value);
  const camera=button(tools,'camera',tr('Reset camera','Скинути камеру'),'orbit');
  const cameraText=element(camera,'span');
  function cameraMode(free) {
    if(planar){
      cameraText.textContent=tr('Center','По центру');
      label(camera,tr('Center graph','Центрувати граф'));
      return;
    }
    cameraText.textContent=free ? tr('Reset view','Скинути вигляд') : tr('Cinematic','Кінокамера');
    label(camera,free ? tr('Reset view','Скинути вигляд') : tr('Switch to free orbit','Увімкнути вільне обертання'));
    camera.classList.toggle('bt-free',free);
  }
  cameraMode(false);
  const select=element(tools,'select','quality');
  label(select,tr('Quality','Якість'));
  function updateQualityMenu(){
    fallback=!planar && scene.mode==='Canvas 2D';
    empty(select);
    for(const [key,name] of Object.entries(fallback ? {low:'Canvas 2D'} :
      {auto:tr('Auto','Авто'), high:tr('High','Висока'), low:tr('Low','Низька')})) {
      element(select,'option',null,name).value=key;
    }
    select.disabled=fallback;
    select.value=fallback?'low':choice;
  }
  updateQualityMenu();
  const tune=button(tools,'tune',tr('Graph appearance','Вигляд графа'),'sliders-horizontal');
  const panel=element(tools,'div','adjustments');
  const controlsByKey=new Map();
  for(const [key,name] of Object.entries(scaleNames(tr))){
    const row=element(panel,'label','adjustment');
    element(row,'span',null,name);
    const out=element(row,'output');
    const input=element(row,'input',key);
    input.type='range';input.min='.5';input.max='2';input.step='.1';
    label(input,name);
    const update=value=>{
      input.value=String(value);out.textContent=multiple(value);
      input.setAttribute('aria-valuetext',out.textContent);
    };
    update(settings[key]);
    controlsByKey.set(key,update);
    input.oninput=()=>configure(key,+input.value);
  }
  const defaults=button(panel,'reset-scales',tr('Reset to defaults','Відновити типові значення'));
  defaults.textContent=defaults.title;
  defaults.onclick=()=>{for(const key of controlsByKey.keys())configure(key,1);};
  function adjust(key,value){
    controlsByKey.get(key)(value);
    if(key==='linkThickness'){
      graph={...graph,linkThickness:value};
      scene.setThickness(value);
      draw();
    }
  }
  const exportLabel=tr('Export video','Експорт відео');
  const exportButton=button(tools,'export',exportLabel,'download');
  element(exportButton,'span',null,exportLabel);
  exportButton.onclick=openExport;
  // Keep the panel switch outside the toolbar so it is always reachable.
  const panels=button(corner,'panels',tr('View panels','Панелі перегляду'),'more-horizontal');
  const options=element(corner,'div','panel-options');
  const checks={};
  function showPanels(values){
    tools.hidden=!values.showToolbar;
    info.hidden=!values.showYear;
    for(const [key,input] of Object.entries(checks))input.checked=values[key];
    if(tools.hidden)popup(null);
    if(style==='flat')resize();
  }
  for(const [key,name] of Object.entries(panelNames(tr))){
    const row=element(options,'label');
    const input=checks[key]=element(row,'input',key);
    input.type='checkbox';
    element(row,'span',null,name);
    input.onchange=()=>{
      configure(key,input.checked);
      popup(null);
      panels.focus();
    };
  }
  const popups=[[tune,panel],[panels,options]];
  function popup(active){
    for(const [trigger,box] of popups){
      box.hidden=box!==active;
      trigger.setAttribute('aria-expanded',String(!box.hidden));
    }
  }
  popup(null);
  for(const [trigger,box] of popups)trigger.onclick=()=>popup(box.hidden?box:null);
  function closePanel(e){
    for(const [trigger,box] of popups){
      if(!box.hidden && !box.contains(e.target) && !trigger.contains(e.target))popup(null);
    }
  }
  corner.onkeydown=e=>{
    if(e.key!=='Escape')return;
    for(const [trigger,box] of popups)if(!box.hidden){
      popup(null);trigger.focus();e.stopPropagation();break;
    }
  };
  doc.addEventListener('pointerdown',closePanel,true);
  doc.addEventListener('focusin',closePanel,true);
  showPanels(settings);
  const legend=element(sidebar,'div','legend');
  const heading=button(legend,'heading',tr('Toggle legend','Показати або сховати легенду'),'chevron-down');
  element(heading,'span',null,settings.groupBy==='tag'?tr('Tags','Теги'):tr('Folders','Папки'));
  const entries=element(legend,'div','entries');
  let items;
  function refreshLegend(){
    empty(entries);
    entries.classList.toggle('bt-filtered',selected>=0);
    items=groups.map((g,i)=>{
      const name=g.name==='(root)'?tr('(root)','(корінь)'):g.name==='(untagged)'?tr('(untagged)','(без тегу)'):g.name;
      const b=button(entries,'group',name);
      b.setAttribute('aria-pressed',String(selected===i));
      element(b,'i','dot').style.setProperty('--bt-dot',g.color);
      element(b,'span',null,name);
      element(b,'small',null,g.size);
      if(scene.hoverGroup){
        b.onpointerenter=()=>scene.hoverGroup(i);
        b.onpointerleave=()=>scene.hoverGroup(-1);
      }
      b.onclick=()=>{
        selected=selected===i?-1:i;
        scene.select(selected);
        entries.classList.toggle('bt-filtered',selected>=0);
        items.forEach((item,j)=>item.setAttribute('aria-pressed',String(j===selected)));
        draw();
      };
      return b;
    });
  }
  refreshLegend();
  const key=element(legend,'div','key');
  element(key,'i','dot');
  element(key,'span',null,tr('≈ approximate date','≈ приблизна дата'));
  function collapse(value) {
    legend.classList.toggle('bt-collapsed',value);
    heading.setAttribute('aria-expanded',String(!value));
  }
  collapse(root.clientWidth<=640 || root.clientHeight<440);
  heading.onclick=()=>{
    collapse(!legend.classList.contains('bt-collapsed'));
    if(style==='flat')resize();
  };
  const tip=element(root,'div','tooltip');
  tip.hidden=true;
  const controls=element(overlay,'div','controls');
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
    empty(ticks);empty(bars);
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
    scene.hoverNode?.(hit);
    tip.hidden=!hit;
    canvas.classList.toggle('bt-hit',!!hit);
    if(!hit)return;
    tip.textContent=hit.title;
    tip.style.setProperty('--bt-x',clamp(hover[0]+14,4,root.clientWidth-tip.offsetWidth-5)+'px');
    tip.style.setProperty('--bt-y',Math.max(4,hover[1]-tip.offsetHeight-12)+'px');
  }

  const fmt=new Intl.NumberFormat(tr('en','uk'));
  function showDate(){
    const m=graph.months.findLast(x=>x.t<=time);
    year.textContent=m.year;
    month.textContent=months[m.index];
  }
  function draw() {
    if(!visible || disposed)return;
    const frame=scene.paint(time);
    showDate();
    notes.textContent=fmt.format(frame.count);
    links.textContent=fmt.format(frame.links);
    slider.value=String(time/60*duration);
    elapsed.textContent=formatTime(time/60*duration);
    slider.setAttribute('aria-valuetext',month.textContent+' '+year.textContent);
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
    if(doc.hidden || !root.getClientRects().length){setVisible(false);return;}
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
  // Integrate wheel input in log space. A trackpad can send several
  // fractional events between frames. Don't repaint for every event.
  let wheelFrame=0,pending=0,wheelX,wheelY,wheelTime;
  function stopWheel(){
    win.cancelAnimationFrame(wheelFrame);
    wheelFrame=pending=0;
  }
  function wheelStep(now){
    const elapsed=clamp(now-wheelTime,8,90);
    wheelTime=now;
    const step=Math.abs(pending)<1?pending:pending*(1-Math.exp(-elapsed/45));
    pending-=step;
    scene.orbit(0,0,step,wheelX,wheelY);
    wheelFrame=pending?win.requestAnimationFrame(wheelStep):0;
    if(!playing)draw();
  }
  function reset() {stopWheel();scene.reset();cameraMode(false);}
  toggle.onclick=()=>{
    if(!playing && time>=60)time=0;
    play(!playing);draw();
  };
  function seek(seconds){
    if(!Number.isFinite(seconds))return;
    play(false);
    time=clamp(seconds/duration)*60;
    draw();
  }
  slider.oninput=()=>seek(+slider.value);
  camera.onclick=()=>{
    if(planar || camera.classList.contains('bt-free'))reset();
    else {scene.orbit(0,0);cameraMode(true);}
    draw();
  };
  select.onchange=()=>{
    choice=select.value;
    quality=choice==='auto'?(graph.nodes.length>3500?'low':'high'):choice;
    slow=0;scene.resize(quality);draw();
  };
  canvas.onpointerdown=e=>{
    if(!e.isPrimary || (e.button!==0 && e.button!==2))return;
    stopWheel();
    drag={x:e.clientX,y:e.clientY,moved:false,pan:e.button===2 || e.shiftKey};
    canvas.setPointerCapture(e.pointerId);
    hover=null;showHit();
  };
  canvas.onpointermove=e=>{
    if(!drag){hover=[e.offsetX,e.offsetY];showHit();return;}
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved && Math.hypot(dx,dy)<4)return;
    drag.x=e.clientX;drag.y=e.clientY;drag.moved=true;
    scene.orbit(dx,dy,0,undefined,undefined,drag.pan);cameraMode(true);
    if(!playing)draw();
  };
  canvas.onpointerleave=()=>{hover=null;showHit();};
  canvas.onlostpointercapture=()=>{drag=null;};
  canvas.onpointerup=e=>{
    if(drag && !drag.moved && !drag.pan) {
      const hit=scene.pick(e.offsetX,e.offsetY);
      if(hit)openNote(hit.path);
    }
    drag=null;
  };
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onwheel=e=>{
    e.preventDefault();
    if(!e.deltaY)return;
    const unit=e.deltaMode===1?18:e.deltaMode===2?canvas.clientHeight:1;
    const delta=e.deltaY*unit;
    if(planar){
      scene.orbit(0,0,delta,e.offsetX,e.offsetY);
      draw();return;
    }
    // Chromium reports pinch as ctrl+wheel in small logarithmic deltas.
    wheelX=e.offsetX;wheelY=e.offsetY;
    if(pending*delta<0)pending=0;
    pending=clamp(pending+delta*(e.ctrlKey?6.25:1),-3000,3000);
    if(!wheelFrame){
      scene.orbit(0,0);cameraMode(true);
      wheelTime=win.performance.now();
      wheelFrame=win.requestAnimationFrame(wheelStep);
    }
  };
  function setVisible(show) {
    if(disposed || show===visible)return;
    visible=show;
    if(!show)stopWheel();
    play(playing);
    if(show){
      // Measure the populated date panel before fitting Flat.
      if(style==='flat')showDate();
      resize();
    }
  }
  function resize(){
    if(!disposed && visible){scene.resize(quality);markTrack();draw();}
  }
  function close() {
    if(disposed)return;
    disposed=true;
    stopWheel();
    win.cancelAnimationFrame(raf);
    canvas.removeEventListener('webglcontextlost',contextLost);
    canvas.removeEventListener('webglcontextrestored',contextRestored);
    themeObserver?.disconnect();
    doc.removeEventListener('pointerdown',closePanel,true);
    doc.removeEventListener('focusin',closePanel,true);
    scene.dispose();
    delete root.dataset.style;
    empty(root);
  }
  function setGraph(next){
    const highlighted=graph.groups[selected]?.name;
    graph=next;
    selected=graph.groups.findIndex(g=>g.name===highlighted);
    scene.select(selected);
    groups=displayGroups(graph.groups,style,root);
    scene.setGraph({...graph,groups});
    if(choice==='auto' && graph.nodes.length>3500 && quality!=='low'){
      quality='low';
      scene.resize(quality);
    }
    refreshLegend();
    markTrack();
    draw();
  }
  function recolor(overrides){
    const updated=graph.groups.map((g,i)=>({
      ...g,...groupColor(overrides[g.name],i)
    }));
    graph={...graph,groups:updated};
    refreshColors();
  }
  function refreshColors(){
    groups=displayGroups(graph.groups,style,root);
    items.forEach((b,i)=>b.querySelector('.bt-dot').style.setProperty('--bt-dot',groups[i].color));
    scene.setColors(groups);
    draw();
  }
  function themeKey(){
    const css=win.getComputedStyle(canvas);
    return [doc.body.classList.contains('theme-dark'),...['--background-primary','--graph-node','--graph-line','--graph-node-focused','--bt-accent','--text-muted']
      .map(token=>css.getPropertyValue(token))].join('/');
  }
  let theme=planar?themeKey():null;
  function refreshTheme(){
    if(disposed || !planar)return;
    const key=themeKey();
    if(key===theme)return;
    theme=key;
    scene.refreshTheme();
    refreshColors();
  }
  const themeObserver=planar?new win.MutationObserver(refreshTheme):null;
  themeObserver?.observe(doc.body,{attributes:true,attributeFilter:['class','style']});
  themeObserver?.observe(doc.documentElement,{attributes:true,attributeFilter:['class','style']});
  const player={scene,style,showPanels,adjust,close,seek,pause:()=>{stopWheel();play(false);},setGraph,recolor,setVisible,resize,refreshTheme,get graph(){return graph;},
    state:()=>({time,playing,choice,visible,highlighted:graph.groups[selected]?.name})};
  function contextLost(e){
    e.preventDefault();
    if(disposed)return;
    scene.contextLost(quality);
    updateQualityMenu();
    draw();
  }
  function contextRestored(){
    if(disposed)return;
    scene.contextRestored(quality);
    updateQualityMenu();
    draw();
  }
  canvas.addEventListener('webglcontextlost',contextLost);
  canvas.addEventListener('webglcontextrestored',contextRestored);
  play(!!previous.playing);
  return player;
}
