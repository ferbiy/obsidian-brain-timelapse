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
  // The sliders and panel toggles are interactive in the settings fixture.
  class Setting {
    constructor(el){
      this.settingEl=el.appendChild(document.createElement('div'));
      this.controlEl=this.settingEl.appendChild(document.createElement('div'));
    }
    setName(name){this.settingEl.dataset.name=name;return this;}
    setDesc(){return this;}
    setHeading(){return this;}
    addDropdown(){return this;}
    addText(){return this;}
    addColorPicker(){return this;}
    addExtraButton(fn){
      const b=this.controlEl.appendChild(document.createElement('button'));
      fn({setIcon(){return this;},setTooltip(t){b.title=t;return this;},onClick(f){b.onclick=f;}});
      return this;
    }
    addToggle(fn){
      const input=this.controlEl.appendChild(document.createElement('input'));
      input.type='checkbox';
      fn({
        setValue(v){input.checked=v;return this;},
        onChange(f){input.onchange=()=>f(input.checked);return this;}
      });
      return this;
    }
    addSlider(fn){
      const input=this.controlEl.appendChild(document.createElement('input'));
      input.type='range';
      fn({sliderEl:input,
        setLimits(min,max,step){Object.assign(input,{min,max,step});return this;},
        setValue(v){input.value=v;return this;},
        onChange(f){input.oninput=()=>f(+input.value);}
      });
      return this;
    }
  }
  class Modal {
    constructor(app){
      this.app=app;
      this.modalEl=document.createElement('dialog');
      this.modalEl.className='modal';
      this.titleEl=document.createElement('div');this.titleEl.className='modal-title';
      this.contentEl=document.createElement('div');this.contentEl.className='modal-content';
      this.modalEl.append(this.titleEl,this.contentEl);
      this.modalEl.oncancel=e=>{e.preventDefault();this.close();};
    }
    open(){document.body.append(this.modalEl);this.onOpen();this.modalEl.showModal();}
    close(){this.onClose();this.modalEl.close();this.modalEl.remove();}
  }
  class ItemView {
    constructor(leaf){this.app=leaf.app;this.contentEl=document.querySelector('main');}
  }
  class TFile {
    constructor(path,body='',meta={},ctime=Date.now()){
      Object.assign(this,{path,body,meta,stat:{ctime,mtime:ctime,size:new TextEncoder().encode(body).length},basename:path.split('/').pop().slice(0,-3)});
    }
  }
  function setIcon(b,name){
    const paths={download:'M12 3v12m-5-5 5 5 5-5 M4 15v5h16v-5',play:'M6 4 L20 12 L6 20 Z',pause:'M6 4h4v16H6z M14 4h4v16h-4z',
      orbit:'M12 2 A10 10 0 1 1 2 12 A10 10 0 0 1 12 2 M15 12 A3 3 0 1 1 9 12 A3 3 0 1 1 15 12 M20 4 L4 20',
      'more-horizontal':'M4 12h.1M12 12h.1M20 12h.1',
      'sliders-horizontal':'M3 6H8M12 6H21M3 12H14M18 12H21M3 18H6M10 18H21M8 4H12V8H8ZM14 10H18V14H14ZM6 16H10V20H6Z',
      'chevron-down':'M6 9L12 15L18 9'};
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',paths[name]);
    path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','2');
    if(name==='more-horizontal'){path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-width','4');}
    path.setAttribute('stroke-linejoin','round');
    if(name!=='play'&&name!=='pause')path.setAttribute('fill','none');
    svg.append(path); b.replaceChildren(svg);
  }
  return {Plugin,Modal,ItemView,TFile,Setting,setIcon,PluginSettingTab:class {},getAllTags:m=>m.tags||[],
    normalizePath:s=>s.replaceAll('\\','/').replace(/^\/+|\/+$/g,'')};
}
module.exports=mockObsidian;
