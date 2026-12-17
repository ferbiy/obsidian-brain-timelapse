// Project-owned MIT muxers. One constant-rate, silent video track, no titles,
// filenames, creation dates or other vault metadata. Keep encoded payloads
// in Blob parts, so finalization does not copy an entire movie into JS.
function videoMuxer({width,height,framerate:fps,codec}){
  const avc=codec.startsWith('avc1');
  const bytes=(...a)=>Uint8Array.of(...a);
  const u16=n=>bytes(n>>>8,n),u32=n=>bytes(n>>>24,n>>>16,n>>>8,n);
  const zero=n=>new Uint8Array(n);
  const text=s=>new TextEncoder().encode(s);
  function join(...parts){
    const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
    let offset=0;
    for(const p of parts){out.set(p,offset);offset+=p.length;}
    return out;
  }
  function words(values){
    const b=new Uint8Array(values.length*4),v=new DataView(b.buffer);
    values.forEach((n,i)=>v.setUint32(i*4,n));
    return b;
  }
  const parts=[],keys=[],sizes=[],times=[];
  let description,buffer=[],bufferBytes=0,clusterTime=0;
  function flush(){
    if(!buffer.length)return;
    const payload=new Blob(buffer);
    if(!avc)times.push(clusterTime);
    parts.push(avc?payload:ebml(0x1f43b675,payload));
    buffer=[];bufferBytes=0;
  }
  function add(chunk,metadata){
    const i=sizes.length,key=chunk.type==='key';
    if((!i && !key) || chunk.timestamp!==Math.round(i*1e6/fps))throw Error('Missing or reordered frame');
    const data=new Uint8Array(chunk.byteLength);
    chunk.copyTo(data);
    sizes.push(data.length);
    if(key)keys.push(i+1);
    if(avc){
      const config=metadata?.decoderConfig?.description;
      if(config){
        const header=new Uint8Array(config);
        if(description && (description.length!==header.length || header.some((v,i)=>description[i]!==v)))
          throw Error('Video configuration changed');
        description=header;
      }
      buffer.push(data);bufferBytes+=data.length;
      if(bufferBytes>=4*1024*1024)flush();
    }else{
      const time=Math.round(chunk.timestamp/1000);
      if(key || time-clusterTime>30000){
        flush();clusterTime=time;
        buffer.push(ebml(0xe7,u32(time)));
      }
      buffer.push(ebml(0xa3,bytes(0x81),u16(time-clusterTime),bytes(key?128:0),data));
    }
  }
  function mp4(){
    if(!description?.length)throw Error('Missing AVC configuration');
    const box=(name,...data)=>{
      const body=join(...data);
      return join(u32(8+body.length),text(name),body);
    };
    const full=(name,flags,...data)=>box(name,u32(flags),...data);
    const ftyp=box('ftyp',text('isom'),u32(512),text('isomiso2avc1mp41'));
    const count=sizes.length,clock=words([0,0,fps,count]);
    const matrix=words([65536,0,0,0,65536,0,0,0,0x40000000]);
    const mvhd=full('mvhd',0,clock,u32(65536),u16(256),zero(10),matrix,zero(24),u32(2));
    const tkhd=full('tkhd',7,words([0,0,1,0,count]),zero(16),matrix,words([width*65536,height*65536]));
    const mdhd=full('mdhd',0,clock,u16(0x55c4),u16(0));
    const hdlr=full('hdlr',0,u32(0),text('vide'),zero(13));
    const dinf=box('dinf',full('dref',0,u32(1),full('url ',1)));
    const sample=box('avc1',zero(6),u16(1),zero(16),u16(width),u16(height),
      words([0x480000,0x480000,0]),u16(1),zero(32),u16(24),u16(65535),box('avcC',description));
    // All samples form one contiguous chunk. The extended mdat size keeps
    // the offset of its first sample fixed even for large exports.
    const length=16+parts.reduce((n,p)=>n+p.size,0);
    const mdat=join(u32(1),text('mdat'),u32(Math.floor(length/2**32)),u32(length));
    const table=box('stbl',full('stsd',0,u32(1),sample),full('stts',0,words([1,count,1])),
      full('stss',0,u32(keys.length),words(keys)),full('stsc',0,words([1,1,count,1])),
      full('stsz',0,u32(0),u32(count),words(sizes)),full('stco',0,words([1,0])));
    const minf=box('minf',full('vmhd',1,zero(8)),dinf,table);
    const moov=box('moov',mvhd,box('trak',tkhd,box('mdia',mdhd,hdlr,minf)));
    // Put the index first for streaming playback. The final field of moov
    // is the single stco entry, measured from the beginning of the file.
    moov.set(u32(ftyp.length+moov.length+mdat.length),moov.length-4);
    return new Blob([ftyp,moov,mdat,...parts],{type:'video/mp4'});
  }
  function ebml(id,...parts){
    const body=new Blob(parts);
    let len=1;
    while(body.size>=2**(7*len)-1)len++;
    const size=new Uint8Array(len);
    for(let i=0;i<len;i++)size[len-1-i]=Math.floor(body.size/256**i);
    size[0]|=128>>(len-1);
    return new Blob([u32(id).slice(4-Math.ceil(Math.log2(id+1)/8)),size,body]);
  }
  function webm(){
    const num=(id,v)=>ebml(id,bytes(v));
    const header=ebml(0x1a45dfa3,num(0x4286,1),num(0x42f7,1),num(0x42f2,4),num(0x42f3,8),
      ebml(0x4282,text('webm')),num(0x4287,4),num(0x4285,2));
    const duration=new DataView(new ArrayBuffer(8));
    duration.setFloat64(0,sizes.length*1000/fps);
    const info=ebml(0x1549a966,ebml(0x2ad7b1,u32(1000000)),ebml(0x4489,duration),
      ebml(0x4d80,text('Brain timelapse')),ebml(0x5741,text('Brain timelapse')));
    const video=ebml(0xe0,ebml(0xb0,u16(width)),ebml(0xba,u16(height)));
    const track=ebml(0xae,num(0xd7,1),num(0x73c5,1),num(0x83,1),ebml(0x86,text('V_VP9')),
      ebml(0x23e383,u32(Math.round(1e9/fps))),video);
    const tracks=ebml(0x1654ae6b,track);
    // Cue positions are relative to the Segment payload. Fixed-width
    // positions let us place the index ahead of the first cluster.
    const cues=start=>{
      const points=parts.map((cluster,i)=>{
        const offset=join(u32(Math.floor(start/2**32)),u32(start));
        start+=cluster.size;
        return ebml(0xbb,ebml(0xb3,u32(times[i])),ebml(0xb7,num(0xf7,1),ebml(0xf1,offset)));
      });
      return ebml(0x1c53bb6b,...points);
    };
    const index=cues(info.size+tracks.size+cues(0).size);
    return new Blob([header,ebml(0x18538067,info,tracks,index,...parts)],{type:'video/webm'});
  }
  return {add,finish(count){
    if(sizes.length!==count)throw Error('Incomplete video');
    flush();
    return avc?mp4():webm();
  }};
}
