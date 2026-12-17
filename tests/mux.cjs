// Exercise the AVC path even when Chromium only ships a VP9 encoder.
// Reuse the initial IDR and AVC configuration from an existing synthetic clip.
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const api=require('./obsidian.cjs')();
const {videoMuxer,videoConfigs,exportRange,saveVideo}=new Function('module','require',
  fs.readFileSync('main.js','utf8')+'\nreturn {videoMuxer,videoConfigs,exportRange,saveVideo};')({},()=>api);
function probe(file,options,input){
  return JSON.parse(execFileSync('ffprobe',['-v','error','-of','json',...options,file],{input}));
}
async function run(){
  const source='docs/motion/classic.mp4';
  const [{pos,size,flags}]=probe(source,['-read_intervals','%+#1','-show_entries','packet=pos,size,flags']).packets;
  assert.ok(flags.startsWith('K'));
  const original=fs.readFileSync(source),offset=original.indexOf('avcC');
  assert.ok(offset>4);
  const description=original.subarray(offset+4,offset-4+original.readUInt32BE(offset-4));
  const packet=original.subarray(+pos,+pos+Number(size));
  const mock={VideoFrame:class {},VideoEncoder:{isConfigSupported:async()=>({supported:true})}};
  const [avc,vp9]=await videoConfigs(mock,720,30);
  assert.ok(avc.codec.startsWith('avc1') && vp9.codec.startsWith('vp09'));
  assert.deepEqual(await videoConfigs({},720,30),[]);
  const mux=videoMuxer({...avc,width:960,height:600});
  for(let i=0;i<3;i++)mux.add({type:'key',timestamp:Math.round(1e6*i/30),byteLength:packet.length,copyTo:a=>a.set(packet)},
    i?{}:{decoderConfig:{description}});
  const file=await mux.finish(3).arrayBuffer();
  const [stream]=probe('pipe:0',['-count_frames','-show_streams'],Buffer.from(file)).streams;
  assert.equal(stream.codec_name,'h264');
  assert.equal(stream.width,960);assert.equal(stream.height,600);
  assert.equal(+stream.nb_read_frames,3);assert.equal(+stream.duration,.1);
  console.log('AVC sample table and decoder configuration passed');
  const signal=new AbortController().signal;
  const vault={getAllLoadedFiles:()=>[],getAbstractFileByPath:()=>null,createBinary:path=>{vault.path=path;}};
  const blob=new Blob([file],{type:'video/mp4'});
  await assert.rejects(saveVideo(null,vault,blob,'missing',signal));
  assert.equal(vault.path,undefined);
  await saveVideo(null,vault,blob,'/',signal);
  assert.match(vault.path,/^timelapse-.*\.mp4$/);
  const nodes=[{date:'2020-01-01',t:0},{date:'2020-02-20',t:20},{date:'2020-02-20',t:21},{date:'2021-08-03',t:56}];
  const months=[{year:2020,index:2,t:26}];
  assert.deepEqual(exportRange(nodes,nodes[0].date,nodes.at(-1).date,months),[0,60]);
  assert.equal(exportRange(nodes,'2020-01-02','2020-01-03',months),null);
  const [a,b]=exportRange(nodes,'2020-02-20','2020-02-20',months);
  assert.ok(a===20 && b>21 && b<26);
  console.log('Date selection and vault destination checks passed');
}
run().catch(error=>{console.error(error);process.exitCode=1;});
