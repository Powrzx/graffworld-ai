import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {createBlipBrain,collectBlipRecallMemories,createSemanticMemoryEngine,triggerDaydream}=
  await import(`data:text/javascript;base64,${source.toString('base64')}`);

function fakeWorker(vectors){
  return {
    terminated:false,
    postMessage({id,type,text}){
      queueMicrotask(()=>{
        if(this.terminated)return;
        const vector=new Float32Array(384);
        const values=vectors[text]||[0,0,1];
        vector.set(values);
        this.onmessage({data:{id,ok:true,vector:type==='embed'?vector:undefined}});
      });
    },
    terminate(){this.terminated=true}
  };
}

test('semantic recall ranks conceptual matches, includes all memory sources, and steers dreams',async()=>{
  const brain=createBlipBrain(null,()=>.5);
  brain.treasuredMemories=[{id:'cat',kind:'note',text:'Binx curls up and purrs.',at:1}];
  brain.coreBeliefs=[{id:'safety',text:'Shelter makes me feel safe.',score:3,at:1}];
  brain.dailyBuffer=[{text:'A glowing flower appeared.',at:1,type:'seasonal-weather'}];
  const research=[{title:'Orbit',interpretation:'A satellite travels around Earth.'}];
  const memories=collectBlipRecallMemories(brain,research);
  assert.deepEqual(memories.map(entry=>entry.kind),['note','belief','daily','research']);
  const mapping={
    'Binx curls up and purrs.':[1,0,0],
    'Shelter makes me feel safe.':[0,.9,.1],
    'A glowing flower appeared.':[.9,.1,0],
    'Orbit: A satellite travels around Earth.':[0,0,1],
    'feline companionship':[1,0,0]
  };
  const engine=createSemanticMemoryEngine({createWorker:()=>fakeWorker(mapping)});
  assert.deepEqual(await engine.recall('feline companionship',memories),[]);
  await engine.start();engine.indexMemories(memories);
  await new Promise(setImmediate);
  const matches=await engine.recall('feline companionship',memories);
  assert.equal(matches[0].text,'Binx curls up and purrs.');
  assert.equal(matches[0].mode,'semantic');
  assert.ok(matches[0].score>.99);
  const dream=triggerDaydream(brain,{at:100,recalledMemories:matches});
  assert.match(dream.text,/Binx curls up and purrs.*glowing flower/);
  engine.stop();assert.equal(engine.state,'fallback');
});

test('fallback uses keywords immediately and disabling discards outstanding embeddings',async()=>{
  const entries=[{text:'Quiet rain on the roof',kind:'daily'},{text:'Chip eats a snack',kind:'note'}];
  const engine=createSemanticMemoryEngine({createWorker:()=>fakeWorker({})});
  const fallback=await engine.recall('rain on the roof',entries);
  assert.equal(fallback[0].text,entries[0].text);
  assert.equal(fallback[0].mode,'keyword');
  await engine.start();
  const pending=engine.recall('new question',entries);
  engine.stop();
  const result=await pending;
  assert.equal(engine.state,'fallback');
  assert.ok(result.every(entry=>entry.mode==='keyword'));
});

test('model failures return to fallback without breaking recall',async()=>{
  const errors=[];
  const engine=createSemanticMemoryEngine({createWorker:()=>{throw new Error('offline')},onError:e=>errors.push(e)});
  await engine.start();
  assert.equal(engine.state,'fallback');assert.match(errors[0].message,/offline/);
  const result=await engine.recall('warm cat',[{text:'A warm cat sleeps.',kind:'daily'}]);
  assert.equal(result[0].mode,'keyword');
});

test('a stalled model worker times out and releases pending recall',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const errors=[];
  const worker={postMessage({id,type}){
    if(type==='init')queueMicrotask(()=>this.onmessage({data:{id,ok:true}}));
  },terminate(){this.terminated=true}};
  const engine=createSemanticMemoryEngine({createWorker:()=>worker,onError:error=>errors.push(error)});
  await engine.start();
  const result=engine.recall('warm cat',[{text:'A warm cat sleeps.',kind:'daily'}]);
  t.mock.timers.tick(1500);
  assert.equal((await result)[0].mode,'keyword');
  t.mock.timers.tick(13500);
  assert.equal(engine.state,'fallback');assert.equal(worker.terminated,true);
  assert.match(errors[0].message,/timed out/);
});

test('worker loads the requested quantized model and computes normalized mean embeddings locally',async()=>{
  const workerSource=readFileSync(new URL('../src/semantic-memory-worker.js',import.meta.url),'utf8')
    .replace("import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1')",'fakeImport()');
  const messages=[],calls=[],env={};
  const self={postMessage:message=>messages.push(message)};
  const fakeImport=async()=>({env,pipeline:async(...args)=>{
    calls.push(args);
    return async(text,options)=>{calls.push([text,options]);return{data:new Float32Array(384).fill(1)}};
  }});
  runInNewContext(workerSource,{self,fakeImport,Float32Array,Promise,Error,String});
  assert.equal(calls.length,0);
  self.onmessage({data:{id:1,type:'init'}});await new Promise(setImmediate);
  assert.equal(calls[0][0],'feature-extraction');
  assert.equal(calls[0][1],'Xenova/all-MiniLM-L6-v2');
  assert.equal(calls[0][2].quantized,true);assert.equal(calls[0][2].dtype,'q8');
  assert.equal(env.useBrowserCache,false);
  self.onmessage({data:{id:2,type:'embed',text:'A private memory.'}});await new Promise(setImmediate);
  assert.equal(calls[1][0],'A private memory.');
  assert.equal(calls[1][1].pooling,'mean');assert.equal(calls[1][1].normalize,true);
  assert.equal(messages[1].vector.length,384);
});

test('experience and daydream recall use current mood and weather without writing after host loss',async()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf("    let latestRecallCue='',latestRecall=[],recallSequence=0;");
  const end=html.indexOf('    function renderBlipIntent()',start);
  assert.ok(start>=0&&end>start);
  const calls=[],matches=[{text:'A cat by the window.',kind:'note',score:.8,mode:'semantic'}];
  let host=true,resolve;
  const bubble={textContent:'',style:{}};
  const context={semanticMemory:{recall:(cue,memories)=>{
    calls.push({cue,memories});return new Promise(done=>{resolve=done});
  }},ownsBlipBrain:()=>host,blipBrain:{pendingOffering:null},earthResearch:[{title:'Sky'}],
  collectBlipRecallMemories:(brain,research)=>research,
  alienDecisionTarget:null,activeAlienGraffiti:null,skateRide:null,isSleeping:false,nightBlend:0,
  weatherSnowIntensity:0,weatherRainIntensity:0,weatherDrizzleIntensity:0,nextDaydreamAt:0,
  THREE:{MathUtils:{randFloat:()=>90000}},personality:{mood:'curious'},weatherMode:'rain',
  triggerDaydream:(brain,options)=>{calls.push(options);return{text:'A remembered galaxy dream.'}},
  thoughtBubble:bubble,log:text=>calls.push({diary:text}),saveBlipBrain:()=>calls.push('saved'),console,
  Math:Object.assign(Object.create(Math),{random:()=>0})};
  runInNewContext(html.slice(start,end),context);
  context.noteBlipRecall('Visiting the garden');resolve(matches);await Promise.resolve();
  assert.equal(calls[0].cue,'Visiting the garden');
  assert.equal(context.maybeTriggerDaydream(1,1000),true);
  assert.match(calls[1].cue,/Visiting the garden.*curious.*rain/);
  resolve(matches);await Promise.resolve();
  assert.equal(calls[2].recalledMemories,matches);
  assert.match(bubble.textContent,/remembered galaxy dream/);
  assert.ok(calls.some(item=>item.diary==='[DREAM] A remembered galaxy dream.'));
  context.nextDaydreamAt=0;host=false;
  assert.equal(context.maybeTriggerDaydream(1,2000),true);
  resolve(matches);await Promise.resolve();
  assert.equal(calls.filter(item=>item==='saved').length,1);
});

test('model startup waits for complete scene and respects Battery Saver',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('      if(environmentLoaded&&navigationReady&&characterAssetsReady&&!semanticSceneReady){');
  const end=html.indexOf('      if(!tabHidden)animationFrameId=',start);
  assert.ok(start>=0&&end>start);
  let starts=0;const deferred=[];
  const context={environmentLoaded:true,navigationReady:false,characterAssetsReady:true,
    semanticSceneReady:false,batterySaverEnabled:false,
    semanticMemory:{start:()=>starts++},setTimeout:fn=>deferred.push(fn)};
  const code=html.slice(start,end);
  runInNewContext(code,context);assert.equal(deferred.length,0);
  context.navigationReady=true;context.batterySaverEnabled=true;
  runInNewContext(code,context);assert.equal(deferred.length,0);assert.equal(starts,0);
  context.semanticSceneReady=false;context.batterySaverEnabled=false;
  runInNewContext(code,context);assert.equal(deferred.length,1);
  context.batterySaverEnabled=true;deferred[0]();assert.equal(starts,0);
});
