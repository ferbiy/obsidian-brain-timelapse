const fs=require('node:fs');
const path=require('node:path');
function fixtures(folder) {
  const files=[];
  for(const file of fs.readdirSync(folder,{recursive:true})){
    if(!file.endsWith('.md')||file.startsWith('.'))continue;
    const body=fs.readFileSync(path.join(folder,file),'utf8');
    const frontmatter={};
    const [,yaml]=body.split('---');
    for(const line of yaml.split('\n').filter(Boolean)){
      const [key,value]=line.split(': ');
      frontmatter[key]=value.startsWith('[')?value.slice(1,-1).split(', '):value;
    }
    files.push({path:file.split(path.sep).join('/'),body,meta:{frontmatter,tags:frontmatter.tags.map(t=>'#'+t)}});
  }
  const targets=new Map(files.map(f=>[path.basename(f.path,'.md'),f.path]));
  const resolvedLinks={};
  for(const f of files){
    const links=resolvedLinks[f.path]={};
    for(const [,title] of f.body.matchAll(/\[\[([^\]]+)\]\]/g))links[targets.get(title)]=1;
    for(const [,url] of f.body.matchAll(/\]\(([^)]+)\)/g))links[decodeURI(url)]=1;
  }
  return {files,resolvedLinks};
}
module.exports=fixtures;
