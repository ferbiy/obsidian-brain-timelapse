const { Plugin, Modal, ItemView, PluginSettingTab, Setting, Notice, TFile, normalizePath, getAllTags, setIcon } = require('obsidian');
const DEFAULTS = {
  keys: 'date, created, date_created, dates, published',
  excluded: '_templates, templates', groupBy: 'folder', language: 'en',
  groupSpacing: 1, nodeSize: 1, linkThickness: 1,
  showToolbar: true, showYear: true,
  duration: 60, style: 'potential', quality: 'auto', colors: {}
};
function graphScales({groupSpacing=1,nodeSize=1,linkThickness=1}){
  return {groupSpacing,nodeSize,linkThickness};
}
function scaleValue(value){
  return Number.isFinite(value)?clamp(Math.round(value*10)/10,.5,2):1;
}
const PALETTE = ['#ff7960','#48baff','#ff506d','#b089ff','#43edd3',
  '#f774c4','#ffc074','#618eff','#a5ffac','#c0d0e4'];
const list = s => s.split(',').map(x => x.trim()).filter(Boolean);
const clamp = (x, a=0, b=1) => Math.max(a, Math.min(b, x));
const validColor = s => typeof s === 'string' && /^#[a-f\d]{6}$/i.test(s);

function palette(i) {
  if (i < PALETTE.length) return PALETTE[i];
  const hue = i * 137.508 % 360;
  return '#' + [0,8,4].map(n => {
    const k = (n + hue/30) % 12;
    return Math.round(255*(.69 - .26*clamp(Math.min(k-3, 9-k), -1, 1))).toString(16).padStart(2,'0');
  }).join('');
}
function localDay(ms) {
  const d = new Date(ms);
  return [d.getFullYear(), d.getMonth()+1, d.getDate()].map(x=>String(x).padStart(2,'0')).join('-');
}
function findDate(value, today, earliest=false) {
  if (Array.isArray(value)) {
    for (const entry of value) {
      const match = findDate(entry, today);
      if (match) return match;
    }
    return null;
  }
  if (value instanceof Date && Number.isFinite(+value)) value = value.toISOString();
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const pattern = /(?:^|[^0-9])(20\d\d)([-_]?)(\d\d)\2(\d\d)(?!\d)/g;
  let best = null;
  for (const [,y,,m,d] of String(value).matchAll(pattern)) {
    const day = [y,m,d].join('-');
    if (day > today || (best && day >= best)) continue;
    const date = new Date(day + 'T00:00:00Z');
    if (!Number.isFinite(+date) || date.toISOString().slice(0,10) !== day) continue;
    if (!earliest) return day;
    best = day;
  }
  return best;
}
async function dateOf(vault, file, meta, keys, today, memo) {
  for (const key of keys) {
    const date = findDate(meta.frontmatter?.[key], today);
    if (date) return {date, approx:false};
  }
  const pathDate = findDate(file.path, today);
  if (pathDate) return {date:pathDate, approx:false};
  let saved = memo.get(file);
  if (!saved || saved.mtime !== file.stat.mtime || saved.today !== today) {
    try {
      const mtime = file.stat.mtime;
      const body = (await vault.cachedRead(file)).replace(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/, '');
      saved = {mtime, today, date:findDate(body, today, true)};
      memo.set(file, saved);
    } catch {
      // A file can disappear during indexing. The next vault event prunes it.
      saved = {};
    }
  }
  return {date:saved.date || findDate(localDay(file.stat.ctime), today) || today, approx:true};
}
function foldersFor(settings) {
  return list(settings.excluded).map(s => normalizePath(s).toLowerCase()).filter(Boolean);
}
function classify(file, meta, settings, excluded) {
  const parts = file.path.split('/').slice(0,-1);
  const folders = parts.map(s => s.toLowerCase());
  const path = folders.join('/') + '/';
  if (excluded.some(s => s.includes('/') ? path.startsWith(s+'/') : folders.includes(s))) return null;
  const tag = settings.groupBy === 'tag' ? getAllTags(meta)?.[0] : null;
  const group = settings.groupBy === 'tag' ? tag || '(untagged)' : parts[0] || '(root)';
  return {group, sub:parts[1] || ''};
}
function groupColor(value,index) {
  const custom=validColor(value);
  return {custom,color:custom?value:palette(index)};
}
function groupList(nodes, colors) {
  const sizes = new Map();
  for (const n of nodes) sizes.set(n.group, (sizes.get(n.group)||0) + 1);
  return [...sizes].sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([name,size], i) => ({name, size, ...groupColor(colors[name],i), links:0}));
}
async function readGraph(app, settings, memo=new WeakMap(), cancelled=()=>false) {
  const {vault, metadataCache:cache} = app;
  const today = localDay(Date.now()), keys = list(settings.keys), excluded = foldersFor(settings);
  const files = vault.getMarkdownFiles(), nodes = [];
  let next = 0;
  async function readBatch() {
    while (next < files.length && !cancelled()) {
      const file = files[next++], meta = cache.getFileCache(file) || {};
      const info = classify(file, meta, settings, excluded);
      if (!info) continue;
      const stamp = await dateOf(vault, file, meta, keys, today, memo);
      // Approximate body length from metadata without reading every dated file.
      const bytes=Math.max(0,(file.stat.size??0)-(meta.frontmatterPosition?.end?.offset??0));
      nodes.push({...info, ...stamp, bytes, path:file.path, title:file.basename, degree:0, source:-1});
    }
  }
  await Promise.all(Array.from({length:8}, readBatch));
  if (cancelled()) return null;
  nodes.sort((a,b) => a.date.localeCompare(b.date) || (a.path < b.path ? -1 : 1));
  const groups = groupList(nodes, settings.colors);
  const byName = new Map(groups.map(g => [g.name,g]));
  const index = new Map(nodes.map((n,i) => [n.path,i]));
  const edges = [], seen = new Set();
  for (const [i,n] of nodes.entries()) {
    for (const path of Object.keys(cache.resolvedLinks[n.path] || {})) {
      const j = index.get(path);
      if (j === undefined || j === i) continue;
      const a = Math.min(i,j), b = Math.max(i,j), key = a*nodes.length+b;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push([a,b]);
      nodes[a].degree++;
      nodes[b].degree++;
      byName.get(nodes[a].group).links++;
      if (nodes[b].group !== nodes[a].group) byName.get(nodes[b].group).links++;
    }
  }
  edges.sort(([a,b],[c,d]) => b-d || a-c);
  for (const [a,b] of edges) if (nodes[b].source < 0) nodes[b].source = a;
  for (const n of nodes) {
    const g = byName.get(n.group);
    n.ring = g.size >= .15*nodes.length && g.links < .3*g.size;
    n.hex = g.color;
  }
  return {nodes, edges, groups, months:timing(nodes, edges),...graphScales(settings)};
}

// A small calendar budget crosses quiet gaps. The rest follows births and link arrivals.
// Render time always spans 60 units so changing playback speed preserves the same frames.
function timing(nodes, edges) {
  if (!nodes.length) return [];
  const month = n => +n.date.slice(0,4)*12 + Number(n.date.slice(5,7))-1;
  const first = month(nodes[0]), last = month(nodes.at(-1));
  const arrivals = new Uint32Array(nodes.length);
  for (const [,b] of edges) arrivals[b]++;
  const weights = nodes.map((_,i) => 1 + .85*Math.log1p(arrivals[i]));
  const total = weights.reduce((s,w) => s+w,0);
  const months = [];
  let t = 0, i = 0;
  for (let m=first; m<=last; m++) {
    months.push({year:Math.floor(m/12), index:m%12, t:t*56.5/58});
    while (i<nodes.length && month(nodes[i])===m) {
      // Give both endpoints time to enter before engaging their springs.
      nodes[i].t = t*56.5/58;
      nodes[i].linkT = nodes[i].t+1.25;
      t += 50 * weights[i++] / total;
    }
    t += 8/(last-first+1);
  }
  return months;
}

// Hash only the inputs that affect the view. Colors are uploaded independently.
function graphHash({nodes,edges},settings){
  let hash=2166136261;
  function add(value){hash=Math.imul(hash^value,16777619);}
  function string(value){
    add(value.length);
    for(let i=0;i<value.length;i++)add(value.charCodeAt(i));
  }
  string(settings.language);string(settings.groupBy);string(settings.quality);
  add(Math.round(settings.groupSpacing*10));add(Math.round(settings.nodeSize*10));
  add(settings.duration);add(nodes.length);add(edges.length);
  for(const n of nodes){
    string(n.path);string(n.date);string(n.group);string(n.sub);add(+n.approx);add(n.bytes);
  }
  for(const [a,b] of edges){add(a);add(b);}
  return hash>>>0;
}
