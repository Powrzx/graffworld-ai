import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../src/poi-interactions.js',import.meta.url));
const {createMasterAudioBus,installAudioUnlock}=await import(`data:text/javascript;base64,${source.toString('base64')}`);
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('master gain feeds a configured compressor before the output',()=>{
  const connections=[],destination={};
  const master={gain:{},connect(node){connections.push([this,node])}};
  const limiter={threshold:{},knee:{},ratio:{},attack:{},release:{},
    connect(node){connections.push([this,node])}};
  const bus=createMasterAudioBus({destination,createGain:()=>master,createDynamicsCompressor:()=>limiter});
  assert.equal(bus.master,master);
  assert.equal(master.gain.value,.42);
  assert.ok(limiter.threshold.value<=-10&&limiter.ratio.value>=10);
  assert.deepEqual(connections,[[master,limiter],[limiter,destination]]);
});

test('first gesture unlock retries failures, avoids concurrent resumes, and respects mute',async()=>{
  const listeners=new Map(),errors=[];
  const target={
    addEventListener(type,handler,options){assert.equal(options.capture,true);listeners.set(type,handler)},
    removeEventListener(type,handler,capture){assert.equal(capture,true);assert.equal(listeners.get(type),handler);listeners.delete(type)}
  };
  let enabled=true,calls=0,resolveResume;
  installAudioUnlock({target,isEnabled:()=>enabled,onError:error=>errors.push(error),
    unlock:()=>{calls++;return new Promise(resolve=>{resolveResume=resolve})}});
  assert.equal(listeners.size,3);
  enabled=false;listeners.get('pointerdown')();assert.equal(calls,0);
  enabled=true;listeners.get('keydown')();listeners.get('touchstart')();assert.equal(calls,1);
  resolveResume(false);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(listeners.size,3);
  listeners.get('touchstart')();assert.equal(calls,2);
  enabled=false;resolveResume(true);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(listeners.size,3);
  enabled=true;listeners.get('pointerdown')();resolveResume(true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(listeners.size,0);
  assert.deepEqual(errors,[]);
});

test('unlock reports rejected resumes and retries on a later gesture',async()=>{
  const listeners=new Map(),errors=[];
  const target={addEventListener:(type,fn)=>listeners.set(type,fn),removeEventListener:type=>listeners.delete(type)};
  let calls=0;
  installAudioUnlock({target,isEnabled:()=>true,onError:error=>errors.push(error.message),
    unlock:()=>++calls===1?Promise.reject(new Error('blocked')):true});
  listeners.get('pointerdown')();await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(errors,['blocked']);assert.equal(listeners.size,3);
  listeners.get('keydown')();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls,2);assert.equal(listeners.size,0);
});

test('audio defaults on and automatic unlock preserves a saved paused boombox',async()=>{
  assert.match(html,/id="soundToggle"[^>]*>🔊 SOUND: ON/);
  assert.match(html,/id="soundMasterToggle"[^>]*aria-pressed="true">ON/);
  assert.match(html,/let soundOn=true;/);
  assert.doesNotMatch(html,/getItem\('underpassSoundEnabled'\)/);
  assert.match(html,/unlock:\(\)=>audioContext\?\.state==='running'\|\|startSound\(\{preservePlayback:true\}\)/);
  const start=html.indexOf('    function startSound('),end=html.indexOf('    function stopSound(',start);
  assert.ok(start>=0&&end>start);
  let plays=0,saves=0;
  const audioContext={state:'suspended',resume(){this.state='running';return Promise.resolve()}};
  const context={audioContext,soundOn:true,boomboxPlaying:false,boomboxTrack:'playlist',
    boomboxAudioUnlocked:false,boomboxAutoplayBlocked:false,failedTrackIds:new Set(),
    updateAmbientSoundscape(){},applyAmbientVolume(){},updateBoomboxIndicator(){},
    updateBoomboxSpatialAudio(){},playSelectedBoomboxTrack(){plays++},updateSoundUi(){},
    saveSoundPreferences(){saves++},saveBoomboxTrack(){saves++},showToast(){},console};
  runInNewContext(html.slice(start,end),context);
  assert.equal(await context.startSound({preservePlayback:true}),true);
  assert.equal(context.boomboxPlaying,false);
  assert.equal(plays,0);assert.equal(saves,0);
  assert.equal(await context.startSound(),true);
  assert.equal(context.boomboxPlaying,true);
  assert.equal(plays,1);assert.equal(saves,2);
});
