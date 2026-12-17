const VIEW_TYPE='brain-timelapse';

class TimelapseView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin=plugin;
    this.icon='orbit';
  }
  getViewType(){return VIEW_TYPE;}
  getDisplayText(){return 'Brain timelapse';}
  async onOpen(){
    this.root=element(this.contentEl,'div','view');
    this.contentEl.classList.add('bt-host');
    this.message(this.plugin.tr('Mapping notes…','Побудова графа…'));
    this.plugin.refresh();
  }
  message(text){
    this.player?.close();
    this.player=null;
    this.root.replaceChildren();
    element(this.root,'div','message',text);
  }
  show(graph) {
    if(!this.root)return;
    if(!graph.nodes.length){
      this.message(this.plugin.tr('No Markdown notes to show. Check your excluded folders.',
        'Немає нотаток Markdown для показу. Перевірте виключені папки.'));
      return;
    }
    const state=this.player?.state();
    if(state && this.lastQuality!==this.plugin.settings.quality)delete state.choice;
    this.lastQuality=this.plugin.settings.quality;
    this.player?.close();
    this.player=createPlayer(this.root,graph,this.plugin.settings,path=>{
      const file=this.app.vault.getAbstractFileByPath(path);
      if(file instanceof TFile)void this.app.workspace.getLeaf('tab').openFile(file);
    },state);
  }
  async onClose(){
    this.player?.close();
    this.player=null;
    this.contentEl.classList.remove('bt-host');
    this.contentEl.replaceChildren();
    this.root=null;
    if(!this.plugin.views().length)this.plugin.stopWork();
  }
}

class TimelapseSettings extends PluginSettingTab {
  constructor(app,plugin){super(app,plugin);this.plugin=plugin;}
  display() {
    const p=this.plugin, s=p.settings, tr=p.tr, el=this.containerEl;
    el.replaceChildren();
    const row=name=>new Setting(el).setName(name);
    const dropdownRow=(key,name,options)=>{
      row(name).addDropdown(d=>d.addOptions(options).setValue(s[key]).onChange(value=>{
        p.configure(key,value);
        if(key==='language'||key==='groupBy')this.display();
      }));
    };
    dropdownRow('language',tr('Language','Мова'),{auto:tr('Auto','Авто'),en:'English',uk:'Українська'});
    dropdownRow('quality',tr('Quality','Якість'),{auto:tr('Auto','Авто'),low:tr('Low','Низька'),high:tr('High','Висока')});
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
    const data=await this.loadData() || {};
    this.settings={...DEFAULTS,...data.settings};
    for(const key of ['keys','excluded'])if(typeof this.settings[key]!=='string')this.settings[key]=DEFAULTS[key];
    if(!Number.isInteger(this.settings.duration)||this.settings.duration<1||this.settings.duration>3600)this.settings.duration=60;
    if(!this.settings.colors || typeof this.settings.colors!=='object')this.settings.colors={};
    this.positions=data.positions && typeof data.positions==='object'?data.positions:{};
    this.closed=false;this.ready=false;
    this.memo=new WeakMap();
    this.tr=translator(this.settings,document);
    this.registerView(VIEW_TYPE,leaf=>new TimelapseView(leaf,this));
    const open=()=>this.openGraph();
    const name=this.tr('Open graph timelapse','Відкрити таймлапс графа');
    this.ribbon=this.addRibbonIcon('orbit',name,open);
    this.openCommand=this.addCommand({id:'open-graph-timelapse',name,callback:open});
    this.layoutCommand=this.addCommand({id:'recompute-layout',name:this.tr('Recompute layout','Перерахувати розташування'),callback:async()=>{
      await this.openGraph();
      this.refresh(true);
    }});
    this.addSettingTab(new TimelapseSettings(this.app,this));
    this.register(()=>{this.closed=true;this.stopWork();for(const view of this.views())view.player?.close();});
    this.app.workspace.onLayoutReady(()=>{
      if(this.closed)return;
      const {vault,metadataCache}=this.app;
      const refresh=file=>{if(file)this.memo.delete(file);this.refresh();};
      for(const type of ['create','modify'])this.registerEvent(vault.on(type,refresh));
      this.registerEvent(metadataCache.on('changed',refresh));
      this.registerEvent(metadataCache.on('resolved',()=>this.refresh()));
      this.registerEvent(vault.on('rename',(file,oldPath)=>{
        changePaths(this.positions,oldPath,file.path);
        this.persist();refresh(file);
      }));
      this.registerEvent(vault.on('delete',file=>{
        changePaths(this.positions,file.path,null);
        this.persist();refresh(file);
      }));
      this.ready=true;
      this.refresh();
    });
  }
  views(){
    return this.app.workspace.getLeavesOfType(VIEW_TYPE).map(leaf=>leaf.view)
      .filter(v=>v instanceof TimelapseView && v.root);
  }
  async openGraph(){
    const ws=this.app.workspace;
    let [leaf]=ws.getLeavesOfType(VIEW_TYPE);
    if(!leaf){
      leaf=ws.getLeaf('tab');
      await leaf.setViewState({type:VIEW_TYPE,active:true});
    }
    await ws.revealLeaf(leaf);
  }
  configure(key,value){
    const before=this.tr;
    this.settings={...this.settings,[key]:value};
    this.tr=translator(this.settings,document);
    if(key==='language'){
      const translateCommand=(command,en,uk)=>{
        if(command)command.name=command.name.replace(before(en,uk),this.tr(en,uk));
      };
      translateCommand(this.openCommand,'Open graph timelapse','Відкрити таймлапс графа');
      translateCommand(this.layoutCommand,'Recompute layout','Перерахувати розташування');
      label(this.ribbon,this.tr('Open graph timelapse','Відкрити таймлапс графа'));
    }
    if(key==='groupBy')this.positions={};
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
        await this.saveData({settings:this.settings,positions:this.positions});
      }
    } catch {
      new Notice(this.tr('Could not save timelapse data.','Не вдалося зберегти дані таймлапсу.'));
    } finally {this.saving=false;}
  }
  stopWork(){
    clearTimeout(this.timer);
    this.job?.abort();
    this.job=null;
  }
  refresh(full=false){
    this.stopWork();
    this.full ||= full;
    if(!this.ready || this.closed)return;
    this.timer=setTimeout(()=>this.rebuild(),full?0:280);
  }
  async rebuild(){
    const views=this.views();
    if(!views.length || this.closed)return;
    const job=this.job=new AbortController();
    const signal=job.signal;
    try {
      const graph=await readGraph(this.app,this.settings,this.memo,()=>signal.aborted);
      if(!graph || signal.aborted)return;
      const fingerprint=JSON.stringify([this.settings,graph.nodes,graph.edges]);
      if(!this.full && views.every(v=>v.fingerprint===fingerprint))return;
      const positions=await layoutJob(graph,this.full?{}:this.positions,signal);
      if(!positions || signal.aborted)return;
      this.full=false;
      this.positions=positions;
      this.persist();
      for(const n of graph.nodes)n.p=positions[n.path];
      for(const view of this.views()){
        view.show(graph);
        view.fingerprint=fingerprint;
      }
    } catch(error) {
      if(signal.aborted)return;
      console.error('Brain timelapse',error);
      for(const view of this.views()){
        view.fingerprint=null;
        view.message(this.tr('Unable to build the graph. Try Recompute layout.',
          'Не вдалося побудувати граф. Спробуйте перерахувати розташування.'));
      }
    }
  }
}
module.exports=BrainTimelapse;
