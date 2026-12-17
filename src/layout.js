function solveInChunks(input,signal,progress) {
  const steps=motionSteps(input,progress);
  return new Promise((resolve,reject)=>{
    let timer;
    function finish(value,error) {
      clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
      if(error)reject(error);
      else resolve(value);
    }
    function cancel(){finish(null);}
    function run(){
      const until=performance.now()+7;
      try {
        do {
          const step=steps.next();
          if(step.done)return finish(step.value);
        } while(performance.now()<until);
        timer=setTimeout(run,0);
      } catch(error){finish(null,error);}
    }
    if(signal.aborted)return cancel();
    signal.addEventListener('abort',cancel);
    timer=setTimeout(run,0);
  });
}

// The Blob only contains static functions. Vault data travels by structured clone.
function workerMain(e){
  const steps=motionSteps(e.data,progress=>self.postMessage({progress}));
  let result;
  do{result=steps.next();}while(!result.done);
  self.postMessage(result.value);
}

async function runWorker(input,signal,progress){
  if(signal.aborted)return null;
  let url,worker,cancel;
  try {
    const code=[flatRadius,packFrame,unpackFrame,motionSlots,motionSteps].join('\n')+
      '\nself.onmessage='+workerMain.toString();
    url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
    worker=new Worker(url);
    return await new Promise((resolve,reject)=>{
      cancel=()=>resolve(null);
      signal.addEventListener('abort',cancel);
      worker.onmessage=e=>typeof e.data.progress==='number'?progress?.(e.data.progress):resolve(e.data);
      worker.onerror=worker.onmessageerror=e=>{
        e.preventDefault?.();
        reject(new Error('Worker unavailable'));
      };
      worker.postMessage(input);
    });
  } catch {
    // Includes Blob policy restrictions, worker startup, cloning and execution errors.
    return solveInChunks(input,signal,progress);
  } finally {
    if(cancel)signal.removeEventListener('abort',cancel);
    worker?.terminate();
    if(url)URL.revokeObjectURL(url);
  }
}
function changePaths(positions,oldPath,newPath) {
  if(oldPath===newPath)return false;
  let changed=false;
  for(const path of Object.keys(positions)) {
    if(path!==oldPath && !path.startsWith(oldPath+'/'))continue;
    const destination=newPath && normalizePath(newPath+path.slice(oldPath.length));
    if(destination===path)continue;
    if(destination)positions[destination]=positions[path];
    delete positions[path];
    changed=true;
  }
  return changed;
}
