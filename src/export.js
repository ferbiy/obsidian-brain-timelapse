// Dates are inclusive. Sample the existing weighted clock, retaining its
// treatment of dense months, quiet years and the final settling interval.
function exportRange(nodes,from,to,months){
  if(!from || !to || from>to || from<nodes[0].date || to>nodes.at(-1).date)return null;
  const first=nodes.find(n=>n.date>=from);
  if(!first || first.date>to)return null;
  const next=nodes.find(n=>n.date>to);
  if(!next)return [first.t,60];
  // Avoid running the year counter through a long gap after the end date.
  const limit=Number(to.slice(0,4))*12+Number(to.slice(5,7));
  const later=months.find(m=>m.year*12+m.index>=limit);
  return [first.t,Math.min(next.t,later?.t??60)-1e-7];
}

function exportSurface(doc,graph,style,height,options,tr){
  const width=height*16/9;
  const stage=element(doc.body,'div','view');
  stage.classList.add('bt-offscreen');
  stage.dataset.style=style;
  stage.setAttribute('aria-hidden','true');
  const groups=displayGroups(graph.groups,style,stage);
  const css=doc.defaultView.getComputedStyle(stage);
  const light=planarStyle(style) && !doc.body.classList.contains('theme-dark');
  const ink=light?'#282835':'#eef4ff',muted=light?'#595a69':'#b0c1db';
  const accent=light?'#6248b9':'#8de7df';
  const output={width,height,pad:options.legend && options.date && options.counts?0:340};
  let source=element(stage,'canvas','scene'),scene;
  const quality=graph.nodes.length>3500?'low':'high';
  try {
    try{scene=makeScene(source,{...graph,groups},quality,style,false,output);}
    catch{
      source.remove();source=element(stage,'canvas','scene');
      scene=makeScene(source,{...graph,groups},quality,style,true,output);
    }
    scene.freeze(options.camera==='frozen'?options.state:null,options.time);
  }catch(error){stage.remove();throw error;}
  const canvas=doc.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const c=canvas.getContext('2d',{alpha:false});
  const locale=tr('en','uk');
  const month=new Intl.DateTimeFormat(locale,{month:'long'});
  const fmt=new Intl.NumberFormat(locale);
  const font=css.getPropertyValue('--font-interface').trim()||'system-ui, sans-serif';
  function line(text,x,y,size,color=ink,weight=450,limit=310){
    c.fillStyle=color;c.font=weight+' '+size+'px '+font;
    if(c.measureText(text).width>limit){
      let t=Array.from(text).slice(0,80);
      while(t.length && c.measureText(t.join('')+'…').width>limit)t.pop();
      text=t.join('')+'…';
    }
    c.fillText(text,x,y);
  }
  function dot(x,y,r,color){
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
  }
  function seek(t){
    const frame=scene.paint(t);
    if(scene.lost?.())throw Error('Graphics context lost');
    c.setTransform(height/1080,0,0,height/1080,0,0);
    c.drawImage(source,0,0,1920,1080);
    let y=90;
    if(!options.date){
      const m=graph.months.findLast(m=>m.t<=t);
      line(String(m.year),66,147,102,ink,320);
      line(month.format(new Date(m.year,m.index,1)).toLocaleUpperCase(locale),72,198,26,accent,600);
      y=271;
    }
    if(!options.counts){
      line(fmt.format(frame.count)+' '+tr('notes','нотаток'),72,y,26);
      line(fmt.format(frame.links)+' '+tr('links','зв’язків'),72,y+38,26);
      y+=100;
    }
    if(!options.legend){
      const step=42,rows=Math.floor((918-y)/step);
      for(const [i,g] of groups.slice(0,rows).entries()){
        dot(83,y-8,7,g.color);
        line(options.names?tr('Group ','Група ')+(i+1):g.name,107,y,24,ink,470,246);
        y+=step;
      }
      if(groups.length>rows)line('+'+(groups.length-rows),107,y,22,muted);
    }
    if(!options.titles)line(graph.nodes[frame.count-1].title,425,78,26,ink,500,1390);
    if(!options.axis){
      const x=72,w=1776,at=x+w*t/60;
      c.fillStyle=light?'#30365238':'#adc6e543';c.fillRect(x,987,w,4);
      c.fillStyle=accent;c.fillRect(x,987,at-x,4);
      dot(at,989,9,accent);
      let last=-Infinity;
      for(const m of graph.months){
        const u=x+w*m.t/60;
        if((!m.t || !m.index) && u-last>80 && u<x+w-48){
          line(String(m.year),u,1032,20,muted);last=u;
        }
      }
    }
    return canvas;
  }
  return {seek,close(){scene.dispose();stage.remove();canvas.width=canvas.height=1;}};
}

function allows4K(doc){
  const canvas=doc.createElement('canvas');
  const gl=canvas.getContext('webgl2');
  if(!gl)return false;
  const [w,h]=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  const ok=Math.min(w,gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))>=3840 && h>=2160;
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return ok;
}

async function videoConfigs(win,height,fps){
  if(!win.VideoEncoder || !win.VideoFrame)return [];
  const level=height===720?(fps===30?'1f':'20'):height===1080?(fps===30?'28':'2a'):(fps===30?'33':'34');
  const common={width:height*16/9,height,framerate:fps,latencyMode:'quality',
    bitrate:(height===720?4500000:height===1080?8500000:26000000)*(fps===60?1.5:1)};
  const supported=[];
  for(const config of [{...common,codec:'avc1.4200'+level,avc:{format:'avc'}},
    {...common,codec:'vp09.00.10.08'}]){
    try{if((await win.VideoEncoder.isConfigSupported(config)).supported)supported.push(config);}
    catch { /* Older Electron builds can reject unknown codec strings. */ }
  }
  return supported;
}

async function encodeVideo(win,config,surface,options,signal,progress){
  const mux=videoMuxer(config);
  const fps=config.framerate,total=options.seconds*fps;
  const [start,end]=options.range;
  const timestamp=i=>Math.round(i*1e6/fps);
  let failure;
  const encoder=new win.VideoEncoder({
    output(chunk,metadata){
      try{mux.add(chunk,metadata);}catch(error){failure=error;}
    },
    error(error){failure=error;}
  });
  const close=()=>{if(encoder.state!=='closed')encoder.close();};
  signal.addEventListener('abort',close);
  const now=()=>win.performance.now();
  const began=now();
  try{
    encoder.configure(config);
    let lastYield=began;
    for(let i=0;i<total;i++){
      signal.throwIfAborted();
      if(failure)throw failure;
      const canvas=surface.seek(start+(end-start)*i/(total-1));
      const frame=new win.VideoFrame(canvas,{timestamp:timestamp(i),duration:timestamp(i+1)-timestamp(i)});
      try{encoder.encode(frame,{keyFrame:i%(2*fps)===0});}
      finally{frame.close();}
      // Bound the codec queue and yield even on fast hardware, leaving the
      // desktop event loop available for progress, cancellation and paints.
      if(encoder.encodeQueueSize>3 || now()-lastYield>=24 || i===total-1){
        do{
          await new Promise(resolve=>win.setTimeout(resolve,4));
          signal.throwIfAborted();
          if(failure)throw failure;
        }while(encoder.encodeQueueSize>3);
        lastYield=now();
        progress((i+1)/total,(lastYield-began)/1000*(total-i-1)/(i+1));
      }
    }
    await encoder.flush();
    signal.throwIfAborted();
    if(failure)throw failure;
    return mux.finish(total);
  }finally{
    signal.removeEventListener('abort',close);
    close();
  }
}

async function saveVideo(doc,vault,blob,folder,signal){
  const ext=blob.type==='video/mp4'?'mp4':'webm';
  const name='timelapse-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+ext;
  signal.throwIfAborted();
  if(folder!==null){
    const data=await blob.arrayBuffer();
    signal.throwIfAborted();
    if(folder!=='/' && !vault.getAllLoadedFiles().some(f=>f.path===folder && Array.isArray(f.children)))throw Error('Folder unavailable');
    const path=folder==='/'?name:normalizePath(folder+'/'+name);
    if(vault.getAbstractFileByPath(path))throw Error('File exists');
    await vault.createBinary(path,data);
    return path;
  }
  const url=URL.createObjectURL(blob);
  const a=element(doc.body,'a');
  a.download=name;a.href=url;
  try{a.click();}
  finally{
    a.remove();
    // Give Chromium time to consume the URL even if the dialog closes.
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  return null;
}
