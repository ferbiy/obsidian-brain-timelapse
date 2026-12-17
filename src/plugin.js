const VIEW_TYPE='brain-timelapse';

class TimelapseView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin=plugin;
    this.icon='orbit';
  }
  getViewType(){return VIEW_TYPE;}
  getDisplayText(){return 'Brain timelapse';}
  async onOpen(){this.initializeTimelapse(this.plugin);}
  initializeTimelapse(plugin){
    this.stop();
    this.plugin=plugin;
    this.fingerprint=null;
    this.seen=-1;
    this.visible=false;
    empty(this.contentEl);
    this.root=element(this.contentEl,'div','view');
    this.contentEl.classList.add('bt-host');
    this.message(plugin.tr('Mapping notes…','Побудова графа…'));
    // Observe the view even while it has only a loading or empty message.
    const doc=this.root.ownerDocument,win=doc.defaultView;
    let intersecting=true;
    const sync=()=>{
      if(!this.root || this.plugin!==plugin || plugin.closed)return;
      const visible=intersecting && !doc.hidden && !!this.root.getClientRects().length &&
        this.root.clientWidth>0 && this.root.clientHeight>0;
      this.player?.setVisible(visible);
      if(visible===this.visible)return;
      this.visible=visible;
      plugin.visibilityChanged();
    };
    const observer=new win.IntersectionObserver(([entry])=>{intersecting=entry.isIntersecting;sync();});
    const resize=new win.ResizeObserver(()=>{sync();if(this.visible)this.player?.resize();});
    observer.observe(this.root);
    resize.observe(this.root);
    doc.addEventListener('visibilitychange',sync);
    this.disconnect=()=>{
      resize.disconnect();
      observer.disconnect();
      doc.removeEventListener('visibilitychange',sync);
    };
    sync();
    // Some hosts attach leaf.view only after onOpen returns.
    queueMicrotask(()=>{if(this.visible && this.plugin===plugin)plugin.visibilityChanged();});
  }
  stop(){
    this.exportDialog?.close();
    this.disconnect?.();
    this.disconnect=null;
    this.player?.close();
    this.player=null;
    this.visible=false;
  }
  suspend(){
    this.stop();
    if(this.root)this.message(this.plugin.tr('Brain timelapse is disabled.','Brain timelapse вимкнено.'));
  }
  message(text){
    this.player?.close();
    this.player=null;
    empty(this.root);
    element(this.root,'div','message',text);
  }
  progress(fraction){
    if(!this.root)return;
    let panel=this.root.querySelector('.bt-progress');
    if(fraction==null){panel?.remove();return;}
    if(!panel){
      panel=element(this.root,'div','progress');
      element(panel,'span');
      element(panel,'progress').setAttribute('aria-label',this.plugin.tr('Layout','Розташування'));
    }
    panel.firstChild.textContent=this.plugin.tr('Calculating motion','Обчислення руху')+' '+Math.round(fraction*100)+'%';
    panel.lastChild.value=fraction;
  }
  show(graph) {
    if(!this.root)return;
    if(!graph.nodes.length){
      this.exportPending=false;
      this.message(this.plugin.tr('No Markdown notes to show. Check your excluded folders.',
        'Немає нотаток Markdown для показу. Перевірте виключені папки.'));
      return;
    }
    const settings=this.plugin.settings;
    const ui=[settings.style,settings.language,settings.groupBy,settings.quality,settings.duration].join('/');
    if(this.player && this.ui===ui){
      this.player.setGraph(graph);
      if(this.exportPending)this.openExport();
      return;
    }
    this.ui=ui;
    const state=this.player?.state();
    if(state && this.lastQuality!==settings.quality)delete state.choice;
    this.lastQuality=settings.quality;
    this.player?.close();
    this.player=createPlayer(this.root,graph,settings,path=>{
      const file=this.app.vault.getAbstractFileByPath(path);
      if(file instanceof TFile)void this.app.workspace.getLeaf('tab').openFile(file);
    },state,value=>this.plugin.configure('style',value),()=>this.openExport(),(key,value)=>this.plugin.configure(key,value));
    this.player.setVisible(this.visible);
    if(this.exportPending)this.openExport();
  }
  openExport(){
    if(!this.player){
      if(this.root?.querySelector('.bt-message') && this.fingerprint){
        new Notice(this.plugin.tr('No notes to export.','Немає нотаток для експорту.'));
      }else this.exportPending=true;
      return;
    }
    if(this.exportDialog)return;
    // Export captures a layout snapshot. Wait for a just-edited slider
    // even if the debounce timer has not started the worker yet.
    const {graph}=this.player,{settings}=this.plugin;
    this.exportPending=graph.nodeSize!==settings.nodeSize || graph.groupSpacing!==settings.groupSpacing;
    if(this.exportPending)return;
    this.player.pause();
    this.exportDialog=new ExportModal(this);
    this.exportDialog.open();
  }
  async onClose(){
    this.stop();
    this.contentEl.classList.remove('bt-host');
    empty(this.contentEl);
    this.root=null;
    this.plugin.visibilityChanged();
  }
}

class TimelapseSettings extends PluginSettingTab {
  constructor(app,plugin){super(app,plugin);this.plugin=plugin;}
  display() {
    const p=this.plugin, s=p.settings, tr=p.tr, el=this.containerEl;
    empty(el);
    const row=name=>new Setting(el).setName(name);
    const dropdownRow=(key,name,options)=>{
      row(name).addDropdown(d=>d.addOptions(options).setValue(s[key]).onChange(value=>{
        p.configure(key,value);
        if(key==='language'||key==='groupBy')this.display();
      }));
    };
    dropdownRow('language',tr('Language','Мова'),{auto:tr('Auto','Авто'),en:'English',uk:'Українська'});
    dropdownRow('style',tr('Style','Стиль'),styleNames(tr));
    dropdownRow('quality',tr('Quality','Якість'),{auto:tr('Auto','Авто'),low:tr('Low','Низька'),high:tr('High','Висока')});
    for(const [key,name] of Object.entries(panelNames(tr))){
      row(name).addToggle(toggle=>toggle.setValue(s[key]).onChange(value=>p.configure(key,value)));
    }
    for(const [key,name] of Object.entries(scaleNames(tr))){
      const setting=row(name);
      setting.addSlider(slider=>{
        slider.setLimits(.5,2,.1).setValue(s[key]);
        const out=element(setting.controlEl,'output','multiple');
        const update=value=>{
          out.textContent=multiple(value);
          slider.sliderEl.setAttribute('aria-valuetext',out.textContent);
        };
        label(slider.sliderEl,name);
        update(s[key]);
        slider.onChange(value=>{update(value);p.configure(key,value);});
        setting.addExtraButton(b=>b.setIcon('rotate-ccw').setTooltip(tr('Reset','Скинути')).onClick(()=>{
          slider.setValue(1);update(1);p.configure(key,1);
        }));
      });
    }
    row(tr('Animation length in seconds','Тривалість анімації в секундах')).addText(t=>{
      t.inputEl.type='number'; t.inputEl.min='1';t.inputEl.max='3600';
      t.setValue(String(s.duration));
      t.inputEl.onchange=()=>{
        const value=Math.round(Number(t.inputEl.value));
        if(value>=1 && value<=3600)p.configure('duration',value);
        t.setValue(String(p.settings.duration));
      };
    });
    row(tr('Notes','Нотатки')).setHeading();
    dropdownRow('groupBy',tr('Group by','Групувати за'),{folder:tr('Top-level folder','Папкою верхнього рівня'),tag:tr('First tag','Першим тегом')});
    const textRow=(key,name,desc)=>row(name).setDesc(desc).addText(t=>{
      t.setValue(s[key]);
      t.inputEl.onchange=()=>{p.configure(key,t.inputEl.value);this.display();};
    });
    textRow('keys',tr('Date properties','Властивості дати'),tr('Comma-separated, in priority order.','Через кому в порядку пріоритету.'));
    textRow('excluded',tr('Excluded folders','Виключені папки'),tr('Comma-separated names or vault-relative paths.','Назви або шляхи від кореня сховища через кому.'));
    row(tr('Group colors','Кольори груп')).setHeading();
    const excluded=foldersFor(s);
    const groups=groupList(p.app.vault.getMarkdownFiles().map(file=>
      classify(file,p.app.metadataCache.getFileCache(file)||{},s,excluded)).filter(Boolean),s.colors);
    let offset=0;
    const more=()=>{
      for (const g of groups.slice(offset,offset+50)) {
        const name=g.name;
        const setting=row(name);
        setting.addColorPicker(c=>c.setValue(g.color).onChange(value=>{
          if(validColor(value))p.configure('colors',{...p.settings.colors,[name]:value});
        }));
        setting.addExtraButton(b=>b.setIcon('rotate-ccw').setTooltip(tr('Reset color','Скинути колір')).onClick(()=>{
          const colors={...p.settings.colors};
          delete colors[name];
          p.configure('colors',colors);
          this.display();
        }));
      }
      offset+=50;
      if(offset<groups.length){
        const next=new Setting(el);
        next.addButton(b=>b.setButtonText(tr('Show more','Показати ще')).onClick(()=>{next.settingEl.remove();more();}));
      }
    };
    more();
  }
}

class BrainTimelapse extends Plugin {
  async onload() {
    this.closed=false;
    this.ready=false;
    this.resolved=false;
    this.revision=0;
    this.layoutVersion=0;
    this.full=false;
    // Resolution can finish before layout readiness, including during loadData.
    this.registerEvent(this.app.metadataCache.on('resolved',()=>{
      this.resolved=true;
      this.refresh();
    }));
    const data=await this.loadData() || {};
    this.settings={...DEFAULTS,...data.settings};
    for(const key of ['showToolbar','showYear'])if(typeof this.settings[key]!=='boolean')this.settings[key]=DEFAULTS[key];
    for(const key of Object.keys(graphScales(DEFAULTS)))this.settings[key]=scaleValue(this.settings[key]);
    for(const key of ['keys','excluded'])if(typeof this.settings[key]!=='string')this.settings[key]=DEFAULTS[key];
    if(!Number.isInteger(this.settings.duration)||this.settings.duration<1||this.settings.duration>3600)this.settings.duration=60;
    if(!this.settings.colors || typeof this.settings.colors!=='object')this.settings.colors={};
    this.positions=data.positions && typeof data.positions==='object'?data.positions:{};
    this.flatPositions=data.flatPositions && typeof data.flatPositions==='object'?data.flatPositions:{};
    this.motion={space:data.motion?.space,plane:data.motion?.plane};
    this.memo=new WeakMap();
    this.tr=translator(this.settings);
    if(!Object.hasOwn(styleNames(this.tr),this.settings.style))this.settings.style=DEFAULTS.style;
    this.registerView(VIEW_TYPE,leaf=>new TimelapseView(leaf,this));
    const open=()=>this.openGraph();
    const name=this.tr('Open graph timelapse','Відкрити таймлапс графа');
    this.ribbon=this.addRibbonIcon('orbit',name,open);
    this.openCommand=this.addCommand({id:'open-graph-timelapse',name,callback:open});
    this.exportCommand=this.addCommand({id:'export-timelapse-as-video',
      name:this.tr('Export timelapse as video','Експортувати таймлапс як відео'),callback:async()=>{
        const leaf=await this.openGraph();
        leaf.view?.openExport?.();
      }});
    this.layoutCommand=this.addCommand({id:'recompute-layout',name:this.tr('Recompute layout','Перерахувати розташування'),callback:async()=>{
      await this.openGraph();
      this.refresh(true);
    }});
    this.toolbarCommand=this.addCommand({id:'toggle-toolbar',name:this.tr('Toggle toolbar','Показати або сховати панель інструментів'),
      callback:()=>this.configure('showToolbar',!this.settings.showToolbar)});
    this.yearCommand=this.addCommand({id:'toggle-year',name:this.tr('Toggle year and counts','Показати або сховати рік і лічильники'),
      callback:()=>this.configure('showYear',!this.settings.showYear)});
    this.addSettingTab(new TimelapseSettings(this.app,this));
    this.register(()=>{
      this.closed=true;
      this.stopWork();
      if(this.scaleTimer || this.colorTimer){
        clearTimeout(this.scaleTimer);
        clearTimeout(this.colorTimer);
        this.colorTimer=null;
        this.persist();
      }
      for(const view of this.views())view.suspend();
    });
    this.app.workspace.onLayoutReady(()=>{
      if(this.closed)return;
      const {vault,metadataCache}=this.app;
      const refresh=file=>{if(file)this.memo.delete(file);this.refresh();};
      if(this.app.workspace.on)this.registerEvent(this.app.workspace.on('css-change',()=>{
        for(const view of this.views())view.player?.refreshTheme();
      }));
      this.registerEvent(vault.on('create',refresh));
      this.registerEvent(metadataCache.on('changed',refresh));
      this.registerEvent(vault.on('rename',(file,oldPath)=>{
        this.updatePaths(oldPath,file.path);
        refresh(file);
      }));
      this.registerEvent(vault.on('delete',file=>{
        this.updatePaths(file.path,null);
        refresh(file);
      }));
      // A retained view can belong to a previous module instance after a reload.
      for(const {view} of this.app.workspace.getLeavesOfType(VIEW_TYPE)){
        if(view?.initializeTimelapse && (view.plugin!==this || !view.disconnect))view.initializeTimelapse(this);
      }
      this.ready=true;
      this.refresh();
    });
  }
  updatePaths(oldPath,newPath){
    const changed=changePaths(this.positions,oldPath,newPath);
    if(changePaths(this.flatPositions,oldPath,newPath) || changed)this.persist();
  }
  views(){
    return this.app.workspace.getLeavesOfType(VIEW_TYPE).map(leaf=>leaf.view)
      .filter(v=>v?.plugin===this && v.root && v.initializeTimelapse);
  }
  async openGraph(){
    const ws=this.app.workspace;
    let [leaf]=ws.getLeavesOfType(VIEW_TYPE);
    if(!leaf){
      leaf=ws.getLeaf('tab');
      await leaf.setViewState({type:VIEW_TYPE,active:true});
    }
    await ws.revealLeaf(leaf);
    return leaf;
  }
  configure(key,value){
    if(Object.hasOwn(graphScales(DEFAULTS),key)){
      value=scaleValue(value);
      if(this.settings[key]===value)return;
      this.settings={...this.settings,[key]:value};
      const views=this.views();
      for(const v of views)v.player?.adjust(key,value);
      clearTimeout(this.scaleTimer);
      this.scaleTimer=setTimeout(()=>{this.scaleTimer=null;this.persist();},180);
      if(key==='linkThickness')return;
      // Preserve the note index across a burst, including a superseded worker.
      // A vault event drops this snapshot via refresh() before the next build.
      const current=views.find(v=>v.player && v.seen===this.revision);
      this.layoutVersion++;
      this.motion={};this.positions={};this.flatPositions={};
      this.refresh(false,this.pendingGraph??current?.player.graph);
      return;
    }
    const before=this.tr;
    this.settings={...this.settings,[key]:value};
    if(key==='showToolbar' || key==='showYear'){
      for(const view of this.views())view.player?.showPanels(this.settings);
      this.persist();
      return;
    }
    if(key==='style'){
      this.persist();
      const current=this.views().find(v=>v.visible && v.player && v.seen===this.revision);
      // Reuse the indexed graph when it is current. A hidden tab may still
      // hold coordinates from the other layout, so let it catch up on show.
      if(!current || this.job || this.timer){this.refresh(false,this.pendingGraph);return;}
      this.revision++;
      void this.rebuild(current.player.graph);
      return;
    }
    if(key==='colors'){
      clearTimeout(this.colorTimer);
      this.colorTimer=setTimeout(()=>{
        this.colorTimer=null;
        for(const view of this.views())view.player?.recolor(this.settings.colors);
        this.persist();
      },150);
      return;
    }
    this.tr=translator(this.settings);
    if(key==='language'){
      const translateCommand=(command,en,uk)=>{
        if(command)command.name=command.name.replace(before(en,uk),this.tr(en,uk));
      };
      translateCommand(this.openCommand,'Open graph timelapse','Відкрити таймлапс графа');
      translateCommand(this.exportCommand,'Export timelapse as video','Експортувати таймлапс як відео');
      translateCommand(this.layoutCommand,'Recompute layout','Перерахувати розташування');
      translateCommand(this.toolbarCommand,'Toggle toolbar','Показати або сховати панель інструментів');
      translateCommand(this.yearCommand,'Toggle year and counts','Показати або сховати рік і лічильники');
      label(this.ribbon,this.tr('Open graph timelapse','Відкрити таймлапс графа'));
    }
    if(key==='groupBy'){this.positions={};this.flatPositions={};this.motion={};}
    this.persist();
    this.refresh();
  }
  async persist(){
    // Coalesce bursts while a prior save is in flight.
    this.dirty=true;
    if(this.saving)return;
    this.saving=true;
    try {
      while(this.dirty){
        this.dirty=false;
        await this.saveData({settings:this.settings,positions:this.positions,flatPositions:this.flatPositions,motion:this.motion});
      }
    } catch {
      new Notice(this.tr('Could not save timelapse data.','Не вдалося зберегти дані таймлапсу.'));
    } finally {this.saving=false;}
  }
  stopWork(){
    clearTimeout(this.timer);
    this.timer=null;
    this.job?.abort();
    this.job=null;
    for(const view of this.views())view.progress?.(null);
  }
  refresh(full=false,indexed){
    this.pendingGraph=indexed;
    this.stopWork();
    this.full ||= full;
    this.revision++;
    this.visibilityChanged();
  }
  visibilityChanged(){
    if(this.closed || !this.ready)return;
    const visible=this.views().filter(v=>v.visible);
    if(!visible.length){this.stopWork();return;}
    if(this.job || this.timer || visible.every(v=>v.seen===this.revision))return;
    this.timer=setTimeout(()=>{
      this.timer=null;
      void this.rebuild(this.pendingGraph);
    },this.full?0:280);
  }
  metadataReady(){
    if(this.resolved)return true;
    const {vault,metadataCache:cache}=this.app;
    // A plugin enabled after indexing may never see that initial event.
    // Require file metadata and completed resolution for every outgoing source.
    const complete=vault.getMarkdownFiles().every(file=>{
      const meta=cache.getFileCache(file);
      if(!meta)return false;
      const outgoing=meta.links?.length || meta.embeds?.length || meta.frontmatterLinks?.length;
      if(!outgoing)return true;
      return Object.keys(cache.resolvedLinks[file.path]||{}).length>0 ||
        Object.keys(cache.unresolvedLinks?.[file.path]||{}).length>0;
    });
    if(complete)this.resolved=true;
    return complete;
  }
  async rebuild(indexed){
    if(this.closed || !this.ready || !this.views().some(v=>v.visible))return;
    const job=this.job=new AbortController();
    const signal=job.signal;
    try {
      if(!this.metadataReady())return;
      const graph=indexed?{...indexed,nodes:indexed.nodes.map(n=>({...n}))}:
        await readGraph(this.app,this.settings,this.memo,()=>signal.aborted);
      if(!graph || signal.aborted)return;
      Object.assign(graph,graphScales(this.settings));
      const hash=graphHash(graph,this.settings);
      const views=this.views().filter(v=>v.visible);
      if(!views.length)return;
      if(this.full)this.layoutVersion++;
      const flat=this.settings.style==='flat',cache=flat?'flatPositions':'positions';
      const fingerprint=hash+'/'+this.layoutVersion+'/'+this.settings.style;
      if(views.every(v=>v.fingerprint===fingerprint)){
        for(const view of views)view.seen=this.revision;
        return;
      }
      const mode=flat?'plane':'space';
      const result=await motionJob(graph,this.full?null:this.motion[mode],signal,flat,fraction=>{
        if(!signal.aborted)for(const view of views)view.progress?.(fraction);
      });
      if(!result || signal.aborted)return;
      this.full=false;
      graph.linkThickness=this.settings.linkThickness;
      graph.frames=result.frames;
      const last=graph.frames.at(-1)?.xyz,positions={};
      for(const [i,n] of graph.nodes.entries()){
        const j=i*(flat?2:3);
        n.p=positions[n.path]=flat?[last[j],last[j+1],flatRadius(n,graph.nodeSize),+n.ring,n.group]:
          [last[j]*.004,last[j+1]*.004,last[j+2]*.004,+n.ring,n.group];
      }
      if(result.cache!==this.motion[mode]){
        this.motion[mode]=result.cache;
        this[cache]=positions;
        this.persist();
      }
      // The color debounce can finish while the worker is running.
      graph.groups.forEach((g,i)=>{
        Object.assign(g,groupColor(this.settings.colors[g.name],i));
      });
      for(const view of this.views()){
        if(!view.visible)continue;
        if(view.fingerprint!==fingerprint)view.show(graph);
        view.fingerprint=fingerprint;
        view.seen=this.revision;
      }
    } catch(error) {
      if(signal.aborted)return;
      console.error('Brain timelapse',error);
      for(const view of this.views()){
        if(!view.visible)continue;
        view.fingerprint=null;
        view.message(this.tr('Unable to build the graph. Try Recompute layout.',
          'Не вдалося побудувати граф. Спробуйте перерахувати розташування.'));
      }
    } finally {
      if(this.job===job){
        this.pendingGraph=null;
        this.job=null;
        for(const view of this.views())view.progress?.(null);
      }
    }
  }
}
module.exports=BrainTimelapse;
