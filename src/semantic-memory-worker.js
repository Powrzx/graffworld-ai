let extractor=null;
let queue=Promise.resolve();

self.onmessage=event=>{
  const {id,type,text}=event.data;
  queue=queue.then(async()=>{
    if(type==='init'){
      const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
      env.allowLocalModels=false;
      env.useBrowserCache=false;
      extractor=await pipeline('feature-extraction','Xenova/all-MiniLM-L6-v2',{quantized:true,dtype:'q8'});
      self.postMessage({id,ok:true});
    }else if(type==='embed'){
      if(!extractor)throw new Error('Semantic model is not ready');
      const output=await extractor(text,{pooling:'mean',normalize:true});
      const vector=Float32Array.from(output.data);
      self.postMessage({id,ok:true,vector},[vector.buffer]);
    }
  }).catch(error=>self.postMessage({id,ok:false,error:String(error?.message||error)}));
};
