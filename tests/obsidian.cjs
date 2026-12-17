// Minimal host surface for Node and the offline Chromium harness.
function mockObsidian() {
  class Plugin {
    constructor(app){this.app=app;this.cleanups=[];this.commands={};this.writes=0;}
    register(fn){this.cleanups.push(fn);}
    registerEvent(ref){this.register(ref);}
    addCommand(c){this.commands[c.id]=c;return c;}
    registerView(type,make){this.make=make;}
    addRibbonIcon(icon,name,fn){this.open=fn;return document.createElement('button');}
    addSettingTab(tab){this.tab=tab;}
    async loadData(){return this.saved;}
    async saveData(data){this.writes++;this.saved=structuredClone(data);}
  }
  class ItemView {
    constructor(leaf){this.app=leaf.app;this.contentEl=document.querySelector('main');}
  }
  class TFile {
    constructor(path,body='',meta={},ctime=Date.now()){
      Object.assign(this,{path,body,meta,stat:{ctime,mtime:ctime},basename:path.split('/').pop().slice(0,-3)});
    }
  }
  function setIcon(b,name){
    const paths={play:'M6 4 L20 12 L6 20 Z',pause:'M6 4h4v16H6z M14 4h4v16h-4z',
      orbit:'M12 2 A10 10 0 1 1 2 12 A10 10 0 0 1 12 2 M15 12 A3 3 0 1 1 9 12 A3 3 0 1 1 15 12 M20 4 L4 20',
      'chevron-down':'M6 9L12 15L18 9'};
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',paths[name]);
    path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','2');
    path.setAttribute('stroke-linejoin','round');
    if(name!=='play'&&name!=='pause')path.setAttribute('fill','none');
    svg.append(path); b.replaceChildren(svg);
  }
  return {Plugin,ItemView,TFile,setIcon,PluginSettingTab:class {},getAllTags:m=>m.tags||[],
    normalizePath:s=>s.replaceAll('\\','/').replace(/^\/+|\/+$/g,'')};
}
module.exports=mockObsidian;
