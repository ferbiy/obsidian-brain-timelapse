import { mkdirSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const topics = [
  ['Atlas','Coasts','Trails','Tidal pools','Стежка до озера'],
  ['Botany','Canopy','Seeds','Greenhouse study','Папороті'],
  ['Daily log','Dawn','Dusk','Morning pages','Вечірній запис'],
  ['Design','Patterns','Objects','Ceramic sketches','Ескіз лампи'],
  ['Kitchen','Recipes','Garden','Lemon tart','Рецепт борщу'],
  ['Observatory','Orbits','Charts','Lunar atlas','Зоряний пил'],
  ['Projects','Kites','Gliders','Project Falcon notes','Паперове крило'],
  ['Sound','Wind','Rain','Field recordings','Мелодія дощу']
];
let seed=95421;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
function generate(count) {
  const notes=[];
  const end=Date.UTC(2026,11,15);
  const split=Date.UTC(2025,0,1),start=Date.UTC(2016,0,1);
  const sparse=count===5?1:360;
  const pools=topics.map(()=>[]);
  for(let i=0;i<count;i++){
    const daily=i<sparse;
    const topic=daily?2:[0,1,3,4,5,6,7][(i-sparse)%7];
    const [folder,a,b,en,uk]=topics[topic];
    const u=daily?i/sparse:(i-sparse)/(count-sparse);
    const date=new Date(u<.24?start+(split-start)*u/.24:split+(end-split)*(u-.24)/.76).toISOString().slice(0,10);
    const title=(i%3?en:uk)+' '+String(i+1).padStart(4,'0');
    const kind=i%20;
    const stamp=kind<14 ? ['date','created','date_created','dates','published'][i%5]+': '+(i%5===3?'['+date+']':date)+'\n' : '';
    const prefix=kind>=14 && kind<=16 ? date.replaceAll('-',['-','','_'][kind-14])+'/' : '';
    const path=folder+'/'+(i%2?a:b)+'/'+prefix+title+'.md';
    notes.push({path,title,topic,links:[],text:'---\n'+stamp+'tags: ['+a.toLowerCase()+', sample]\n---\n\n# '+title+'\n\n'+
      (kind===17?'Observation on '+date+'.\n\n':'')});
    pools[topic].push(i);
  }
  for(const [i,n] of notes.entries()){
    if(count===5){if(i)n.links.push(i-1);continue;}
    if(n.topic===2){if(i%24===0)n.links.push(sparse+i);continue;}
    const amount=i%3===0?2:3;
    const local=pools[n.topic];
    while(n.links.length<amount){
      const j=random()<.77?local[Math.floor(random()*local.length)]:sparse+Math.floor(random()*(count-sparse));
      if(i!==j && !n.links.includes(j) && !notes[j].links.includes(i))n.links.push(j);
    }
  }
  return notes.map((n,i)=>{
    const wiki=n.links.map(j=>'[['+notes[j].title+']]').join(' · ');
    const markdown=i%113===0 && count>5?'\n\n[Related note]('+encodeURI(notes[count-1-i].path)+')':'';
    return [n.path,n.text+wiki+markdown+'\n'];
  });
}
for(const [dir,count] of [['test-vault',1500],['test-vault-tiny',5],['test-vault-empty',0]]){
  const marker=dir+'/.synthetic-brain-timelapse';
  if(existsSync(dir) && !existsSync(marker))throw Error('Refusing to overwrite an existing folder: '+dir);
  const plugin=dir+'/.obsidian/plugins/brain-timelapse';
  mkdirSync(plugin,{recursive:true});
  writeFileSync(marker,'Disposable synthetic test fixture.\n');
  for(const [path,body] of generate(count)){
    mkdirSync(dirname(dir+'/'+path),{recursive:true});
    writeFileSync(dir+'/'+path,body);
  }
  for(const path of ['main.js','manifest.json','styles.css'])copyFileSync(path,plugin+'/'+path);
  writeFileSync(dir+'/.obsidian/community-plugins.json','["brain-timelapse"]\n');
  console.log(dir,count);
}
