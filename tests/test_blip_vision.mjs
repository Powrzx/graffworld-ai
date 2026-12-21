import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const brainSource=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {createBlipVisionInspector}=await import(`data:text/javascript;base64,${brainSource.toString('base64')}`);
const artSource=readFileSync(new URL('../src/blip-graffiti-studio.js',import.meta.url));
const {captureVisionJpeg}=await import(`data:text/javascript;base64,${artSource.toString('base64')}`);
const jpeg='data:image/jpeg;base64,YWJj';

test('vision snapshots crop and scale photos or transparent graffiti into bounded JPEGs',()=>{
  const canvases=[];
  const createCanvas=()=>{
    const calls=[],context={fillRect:(...args)=>calls.push(['fill',...args]),
      drawImage:(...args)=>calls.push(['draw',...args])};
    const canvas={calls,getContext:()=>context,toDataURL:(type,quality)=>{
      assert.equal(type,'image/jpeg');assert.equal(quality,.78);return jpeg;
    }};
    canvases.push(canvas);return canvas;
  };
  const original={width:1920,height:1704};
  assert.equal(captureVisionJpeg(original,{x:72,y:72,width:1776,height:1332},createCanvas),jpeg);
  assert.equal(canvases[0].width,512);assert.equal(canvases[0].height,384);
  assert.deepEqual(canvases[0].calls[1],['draw',original,72,72,1776,1332,0,0,512,384]);
  captureVisionJpeg({width:200,height:400},null,createCanvas);
  assert.equal(canvases[1].width,256);assert.equal(canvases[1].height,512);
  assert.throws(()=>captureVisionJpeg(original,{x:-1,y:0,width:20,height:20},createCanvas),/bounds/);
  assert.throws(()=>captureVisionJpeg(original,null,()=>({getContext:()=>null})),/canvas/);
});

test('Gemini receives only a bounded JPEG when ready, with a 45-second per-tab cooldown',async()=>{
  let time=100,key='',status='LOCAL_ONLY',captures=0;
  const requests=[];
  const inspector=createBlipVisionInspector({getApiKey:()=>key,getStatus:()=>status,now:()=>time,
    fetchImpl:async(url,options)=>{
      requests.push({url,options,body:JSON.parse(options.body)});
      return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:'A bright blue sky!'}]}}]})};
    }});
  const capture=()=>{captures++;return jpeg};
  assert.equal(await inspector.inspect('photo',capture),null);
  assert.equal(captures,0);
  key='session-key';status='GEMINI_READY';
  assert.equal(await inspector.inspect('photo',capture),'A bright blue sky!');
  assert.equal(requests.length,1);
  assert.equal(requests[0].options.headers['x-goog-api-key'],'session-key');
  assert.doesNotMatch(requests[0].url,/session-key/);
  assert.deepEqual(requests[0].body.contents[0].parts[1].inlineData,{mimeType:'image/jpeg',data:'YWJj'});
  assert.match(requests[0].body.systemInstruction.parts[0].text,/visible.*instructions/i);
  time+=44999;
  assert.equal(await inspector.inspect('graffiti',capture),null);
  assert.equal(captures,1);
  time++;
  assert.equal(await inspector.inspect('graffiti',capture),'A bright blue sky!');
  assert.equal(requests.length,2);
  assert.match(requests[1].body.contents[0].parts[0].text,/graffiti/);
});

test('vision errors retain cooldown and stale or overlapping responses are discarded',async()=>{
  let time=1,key='key',status='GEMINI_READY',resolve,attempts=0,signal;
  const inspector=createBlipVisionInspector({getApiKey:()=>key,getStatus:()=>status,now:()=>time,
    fetchImpl:(_url,options)=>{attempts++;signal=options.signal;return new Promise(done=>{resolve=done})}});
  const pending=inspector.inspect('photo',()=>jpeg);
  assert.equal(await inspector.inspect('graffiti',()=>jpeg),null);
  inspector.invalidate();
  assert.equal(signal.aborted,true);
  resolve({ok:true,json:async()=>({candidates:[{content:{parts:[{text:'Old image'}]}}]})});
  assert.equal(await pending,null);
  time+=45000;
  const afterKeyChange=inspector.inspect('photo',()=>jpeg);
  key='changed';
  resolve({ok:true,json:async()=>({candidates:[{content:{parts:[{text:'Old key'}]}}]})});
  assert.equal(await afterKeyChange,null);
  time+=45000;
  const failed=inspector.inspect('graffiti',()=>jpeg);
  resolve({ok:false,status:429});
  await assert.rejects(failed,error=>error.status===429);
  assert.equal(await inspector.inspect('photo',()=>jpeg),null);
  assert.equal(attempts,3);
  status='COOLDOWN';time+=45000;
  assert.equal(await inspector.inspect('photo',()=>jpeg),null);
});

test('player painting accumulates cropped bounds across strokes',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('    function paintSpraySegment('),end=html.indexOf('    function graffitiHitAt(',start);
  const mask={save(){},scale(){},beginPath(){},arc(){},fill(){},restore(){}};
  const context={graffitiPixel:(_side,uv)=>uv,selectedPaintRgb:()=>({r:0,g:0,b:0}),
    spraySizeInput:{value:'10'},sprayDrawing:true,sprayStrokeBlueTunnel:false,graffitiVisionTimer:null,
    graffitiVisionRegions:new Map(),graffitiSurfaces:{east:{canvas:{width:2048,height:512},
      glowCanvas:{width:512,height:128},glowContext:mask,glowTexture:{},texture:{}}},
    sprayDab:()=>{},playEstateTone:()=>{},THREE:{MathUtils:{lerp:(a,b,t)=>a+(b-a)*t}},
    Math:Object.assign(Object.create(Math),{random:()=>.99}),clearTimeout:()=>{}};
  runInNewContext(html.slice(start,end),context);
  context.paintSpraySegment('east',{x:100,y:200},{x:300,y:220});
  context.paintSpraySegment('east',{x:50,y:210},{x:70,y:250});
  assert.deepEqual({...context.graffitiVisionRegions.get('east')},{left:18,top:168,right:332,bottom:282});
});

test('vision displays local fallback immediately and records the actual result on the correct owner',async()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('    function receiveVisionReaction(text,show=true){');
  const end=html.indexOf("    apiInput.value='';",start);
  assert.ok(start>=0&&end>start);
  let resolve;
  const notes=[],diary=[],sent=[];
  const context={blipBrain:{geminiStatus:{mode:'GEMINI_READY'}},visionReactionSequence:0,
    thoughtBubble:{style:{}},worldSync:null,ownsBlipBrain:()=>true,
    visionInspector:{inspect:()=>new Promise(done=>{resolve=done})},captureVisionJpeg:()=>jpeg,
    log:text=>diary.push(text),showToast:()=>{},console,Date};
  runInNewContext(html.slice(start,end),context);
  const pending=context.inspectBlipVision('photo',{},null,'A quiet moment.',note=>notes.push(note));
  assert.equal(context.thoughtBubble.textContent,'A quiet moment.');
  assert.deepEqual(notes,['A quiet moment.']);
  resolve('I see a green cat.');
  await pending;
  assert.equal(context.thoughtBubble.textContent,'I see a green cat.');
  assert.deepEqual(notes,['A quiet moment.','I see a green cat.']);
  assert.deepEqual(diary,['[VISION] I see a green cat.']);
  context.worldSync={isGuest:()=>true,requestVisionReaction:text=>{sent.push(text);return true}};
  context.ownsBlipBrain=()=>false;
  const guest=context.inspectBlipVision('graffiti',{},null,'Some colourful paint.');
  resolve('The wall has a bright spiral.');
  await guest;
  assert.deepEqual(sent,['The wall has a bright spiral.']);
  assert.equal(diary.length,1);
  context.worldSync=null;context.ownsBlipBrain=()=>true;
  const stale=context.inspectBlipVision('photo',{},null,'A quiet moment.');
  context.blipBrain={geminiStatus:{mode:'GEMINI_READY'}};
  resolve('An old photo.');
  await stale;
  assert.equal(diary.length,1);
  context.visionInspector={inspect:async()=>null};
  await context.inspectBlipVision('photo',{},null,'A quiet moment.',note=>notes.push(note));
  assert.equal(diary.at(-1),'[VISION] A quiet moment.');
  assert.equal(notes.at(-1),'A quiet moment.');
  let saved=0;
  context.visionInspector={inspect:async()=>{const error=new Error('limited');error.status=429;throw error}};
  context.geminiCooldownMs=()=>45000;context.saveBlipBrain=()=>{saved++};context.refreshGeminiStatus=()=>{};
  context.console={warn:()=>{},error:()=>{}};
  await context.inspectBlipVision('graffiti',{},null,'Some colourful paint.');
  assert.equal(context.blipBrain.geminiStatus.mode,'COOLDOWN');
  assert.equal(saved,1);
  assert.equal(diary.at(-1),'[VISION] Some colourful paint.');
});

test('finishing a spray stroke schedules cropped inspections for edited surfaces',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('    function flushGraffitiVision(){');
  const end=html.indexOf("    sprayModeToggle.addEventListener('click'",start);
  assert.ok(start>=0&&end>start);
  const calls=[],timers=[];
  const context={graffitiVisionTimer:null,graffitiVisionRegions:new Map([
    ['east',{left:2,top:4,right:102,bottom:84}],
    ['garage-door-3',{left:0,top:0,right:90,bottom:70}]
  ]),graffitiSurfaces:{east:{canvas:{id:'east'}},'garage-door-3':{canvas:{id:'garage'}}},
  sprayDrawing:true,activeSpraySide:'east',previousSprayUv:{},sprayStrokeBlueTunnel:false,
  saveGraffitiSurface:()=>{},recordVisitorRitual:()=>{},graffitiWallCenter:()=>({x:100,z:100}),
  character:{position:{x:0,z:0}},setTimeout:(fn,delay)=>{timers.push({fn,delay});return 1},
  clearTimeout:()=>{},inspectBlipVision:(...args)=>calls.push(args),Math};
  runInNewContext(html.slice(start,end),context);
  context.finishSprayStroke();
  assert.equal(timers[0].delay,2500);
  timers[0].fn();
  assert.equal(calls.length,2);
  assert.equal(calls[0][0],'graffiti');
  assert.deepEqual({...calls[0][2]},{x:2,y:4,width:100,height:80});
  assert.equal(calls[1][1].id,'garage');
  assert.equal(context.graffitiVisionRegions.size,0);
});
