class ExportModal extends Modal {
  constructor(view){
    super(view.app);
    this.view=view;
    this.tr=view.plugin.tr;
    this.graph=view.player.graph;
    this.time=view.player.state().time;
    this.state=view.player.scene.cameraState();
    this.style=view.player.style;
    this.controls={};
    this.layouts=new Map([[this.style==='flat',this.graph]]);
  }
  onOpen(){
    const {contentEl:root,controls:fields,graph,tr}=this;
    const doc=root.ownerDocument;
    this.modalEl.classList.add('bt-export-modal');
    this.titleEl.textContent=tr('Export video','Експорт відео');
    const layout=element(root,'div','export-layout');
    const left=element(layout,'div','options');
    const right=element(layout,'div','review');
    function button(parent,cls,text,click){
      const b=element(parent,'button',cls,text);
      b.type='button';b.onclick=click;return b;
    }
    function field(parent,key,name,type,value,values){
      const wrap=element(parent,'label','field');
      element(wrap,'span',null,name);
      const input=fields[key]=element(wrap,type==='select'?'select':'input','out-'+key);
      if(type==='select'){
        for(const [k,v] of Object.entries(values))element(input,'option',null,v).value=k;
      }else input.type=type;
      input.value=value;
      return input;
    }
    function check(parent,key,name,checked=false){
      const wrap=element(parent,'label','check');
      const input=fields[key]=element(wrap,'input','out-'+key);
      input.type='checkbox';input.checked=checked;
      element(wrap,'span',null,name);
      return input;
    }
    const first=graph.nodes[0].date,last=graph.nodes.at(-1).date;
    element(left,'h3',null,tr('Time range','Період'));
    const dates=element(left,'div','pair');
    const from=field(dates,'from',tr('From','Від'),'date',first);
    const to=field(dates,'to',tr('Through','До включно'),'date',last);
    from.min=to.min=first;from.max=to.max=last;
    const length=field(left,'seconds',tr('Output length (seconds)','Тривалість (секунди)'),'number',this.view.plugin.settings.duration);
    length.min=1;length.max=3600;length.step=1;
    element(left,'h3',null,tr('Video','Відео'));
    const formats=element(left,'div','pair');
    const heights={720:'720p',1080:'1080p'};
    if(allows4K(doc))heights[2160]='4K';
    field(formats,'height',tr('Resolution','Роздільність'),'select',1080,heights);
    field(formats,'fps',tr('Frame rate','Частота кадрів'),'select',30,{30:'30 fps',60:'60 fps'});
    field(left,'style',tr('Style','Стиль'),'select',this.style,styleNames(tr));
    field(left,'camera',tr('Camera','Камера'),'select','cinematic',{
      cinematic:tr('Cinematic','Кінокамера'),frozen:tr('Current view frozen','Зафіксувати поточний вигляд')});
    element(left,'h3',null,tr('Destination','Куди зберегти'));
    check(left,'vault',tr('Save into the vault','Зберегти у сховищі'));
    this.folderArea=element(left,'div','folder-area');
    this.folderArea.hidden=true;
    this.destination=element(left,'div','hint',tr('Downloads a video to your device.','Завантаження відео на пристрій.'));
    this.preview=element(right,'canvas','preview');
    this.preview.width=960;this.preview.height=540;
    this.preview.setAttribute('aria-label',tr('Video preview','Перегляд відео'));
    this.caption=element(right,'div','caption');
    const heading=element(right,'div','privacy-heading');
    element(heading,'h3',null,tr('Privacy','Приватність'));
    button(heading,'safe',tr('Share-safe','Для поширення'),()=>{
      fields.names.checked=fields.titles.checked=true;
      this.refresh();
    });
    const privacy=element(right,'div','privacy');
    check(privacy,'names',tr('Hide group names','Приховати назви груп'),true);
    check(privacy,'legend',tr('Hide legend','Приховати легенду'));
    check(privacy,'titles',tr('Hide note titles','Приховати назви нотаток'),true);
    check(privacy,'counts',tr('Hide counters','Приховати лічильники'));
    check(privacy,'date',tr('Hide date and year','Приховати дату й рік'));
    check(privacy,'axis',tr('Hide timeline axis','Приховати шкалу часу'));
    element(right,'div','hint',tr('Showing titles adds the newest note’s title. The timeline includes year labels.',
      'Якщо назви видимі, додається назва найновішої нотатки. Шкала часу містить роки.'));
    const footer=element(root,'div','export-footer');
    const feedback=element(footer,'div','feedback');
    this.progress=element(feedback,'progress','encoding');
    this.progress.hidden=true;
    this.progress.setAttribute('aria-label',tr('Export progress','Перебіг експорту'));
    this.status=element(feedback,'div','export-status');
    this.status.setAttribute('role','status');
    this.cancel=button(footer,'cancel',tr('Close','Закрити'),()=>{
      if(this.job)this.job.abort();else this.close();
    });
    this.start=button(footer,'start',tr('Export video','Експортувати відео'),()=>this.export());
    this.start.classList.add('mod-cta');
    layout.oninput=event=>{
      if(event.target===fields.vault){
        this.folderArea.hidden=!fields.vault.checked;
        this.destination.hidden=fields.vault.checked;
        if(fields.vault.checked && !fields.folder){
          const folders=this.app.vault.getAllLoadedFiles().filter(f=>Array.isArray(f.children) && f.path!=='/');
          const choices=Object.fromEntries([['',tr('Choose a folder','Виберіть папку')],['/',tr('Vault root','Корінь сховища')],
            ...folders.map(f=>[f.path,f.path]).sort(([a],[b])=>a.localeCompare(b))]);
          field(this.folderArea,'folder',tr('Folder','Папка'),'select','',choices);
        }
      }
      this.refresh();
    };
    this.refresh();
  }
  options(){
    const f=this.controls;
    const result={time:this.time,state:this.state,range:exportRange(this.graph.nodes,f.from.value,f.to.value,this.graph.months),
      seconds:+f.seconds.value,height:+f.height.value,fps:+f.fps.value,style:f.style.value,camera:f.camera.value,
      folder:f.vault.checked?f.folder?.value:null};
    for(const key of ['names','legend','titles','counts','date','axis'])result[key]=f[key].checked;
    return result;
  }
  refresh(){
    if(this.job || this.closed)return;
    const {tr,preview}=this;
    this.pending?.abort();
    this.pending=new AbortController();
    clearTimeout(this.timer);
    this.start.disabled=true;
    this.status.textContent='';
    this.caption.textContent=tr('Preparing preview…','Підготовка кадру…');
    // Clear the previous frame immediately when a privacy option changes.
    preview.getContext('2d').clearRect(0,0,preview.width,preview.height);
    this.timer=setTimeout(()=>this.renderPreview(this.pending.signal),90);
  }
  async renderPreview(signal){
    const {tr,controls,preview}=this,doc=preview.ownerDocument;
    const o=this.options();
    const invalid=message=>{this.status.textContent=message;this.caption.textContent='';};
    if(!o.range)return invalid(tr('Select a valid range containing notes.','Виберіть період із нотатками.'));
    if(!o.seconds || !controls.seconds.validity.valid)return invalid(tr('Enter 1–3,600 whole seconds.','Введіть від 1 до 3 600 цілих секунд.'));
    try{
      const flat=o.style==='flat';
      if(!this.layouts.has(flat)){
        const motion=await motionJob(this.graph,this.view.plugin.motion[flat?'plane':'space'],signal,flat);
        if(signal.aborted || !motion)return;
        const graph={...this.graph,frames:motion.frames};
        if(!flat){
          const last=graph.frames.at(-1).xyz;
          graph.nodes=graph.nodes.map((n,i)=>({...n,p:Array.from(last.subarray(3*i,3*i+3),x=>.004*x)}));
        }
        this.layouts.set(flat,graph);
      }
      const configs=await videoConfigs(doc.defaultView,o.height,o.fps);
      if(signal.aborted)return;
      const graph=this.layouts.get(flat);
      const t=o.range[0]+.65*(o.range[1]-o.range[0]);
      const surface=exportSurface(doc,graph,o.style,540,o,tr);
      try{preview.getContext('2d').drawImage(surface.seek(t),0,0);}
      finally{surface.close();}
      this.caption.textContent=tr('Preview','Перегляд')+'  ·  '+o.height*16/9+' × '+o.height+'  ·  '+o.seconds*o.fps+tr(' frames',' кадрів');
      if(!configs.length){
        this.status.textContent=tr('No compatible video encoder. Try a lower resolution or update Obsidian’s desktop installer.',
          'Немає сумісного кодека. Зменште роздільність або оновіть інсталятор Obsidian.');
        return;
      }
      if(o.folder===''){
        this.status.textContent=tr('Choose a vault folder.','Виберіть папку сховища.');
        return;
      }
      this.status.textContent=configs[0].codec.startsWith('avc1')?'MP4 · H.264':'WebM · VP9';
      this.plan={graph,options:o,configs};
      this.start.disabled=false;
    }catch{
      if(!signal.aborted)invalid(tr('Preview unavailable. Try another style.','Перегляд недоступний. Виберіть інший стиль.'));
    }
  }
  async export(){
    if(this.job || this.start.disabled)return;
    const {tr,plan:{graph,options:o,configs},progress,status}=this;
    const doc=this.contentEl.ownerDocument;
    const job=this.job=new AbortController();
    const {signal}=job;
    const inputs=this.contentEl.querySelectorAll('input,select,.bt-safe,.bt-start');
    inputs.forEach(input=>input.disabled=true);
    this.cancel.textContent=tr('Cancel','Скасувати');
    progress.hidden=false;progress.value=0;
    let surface,saving=false;
    try{
      surface=exportSurface(doc,graph,o.style,o.height,o,tr);
      let blob;
      for(const config of configs){
        const codec=config.codec.startsWith('avc1')?'H.264':'VP9';
        status.textContent=tr('Encoding','Кодування')+' · '+codec;
        try{
          blob=await encodeVideo(doc.defaultView,config,surface,o,signal,(value,eta)=>{
            progress.value=value;
            status.textContent=codec+' · '+Math.floor(100*value)+'% · '+(value===1?tr('Finishing…','Завершення…'):
              formatTime(Math.ceil(eta))+tr(' remaining',' залишилося'));
          });
          break;
        }catch(error){
          if(signal.aborted || config===configs.at(-1))throw error;
        }
      }
      signal.throwIfAborted();
      saving=true;
      const path=await saveVideo(doc,this.app.vault,blob,o.folder,signal);
      status.textContent=path?tr('Saved to ','Збережено у ')+path:tr('Download started','Завантаження розпочато');
    }catch{
      status.textContent=signal.aborted?tr('Export canceled','Експорт скасовано'):
        saving?tr('Could not save video. Check the destination.','Не вдалося зберегти відео. Перевірте папку.'):
        tr('Encoding failed. Try a lower resolution.','Помилка кодування. Зменште роздільність.');
    }finally{
      surface?.close();
      this.job=null;
      inputs.forEach(input=>input.disabled=false);
      progress.hidden=true;
      this.cancel.textContent=tr('Close','Закрити');
    }
  }
  onClose(){
    this.closed=true;
    clearTimeout(this.timer);
    this.pending?.abort();this.job?.abort();
    this.view.exportDialog=null;
    empty(this.contentEl);
  }
}
