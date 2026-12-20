import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../src/poi-interactions.js',import.meta.url));
const {createLaunderetteController,validLaunderetteState,buildingSoundAttenuation,
  createBuildingMicroSoundscapes}=await import(`data:text/javascript;base64,${source.toString('base64')}`);

test('launderette transaction charges exactly 50p and reports insufficient balance',()=>{
  let balance=75,charged=0,buzzes=0;
  const controller=createLaunderetteController({
    getBalance:()=>balance,
    charge:fee=>{charged+=fee;balance-=fee;return true},
    onInsufficient:()=>buzzes++
  });
  assert.deepEqual(controller.startWash(),{ok:true});
  assert.equal(balance,25);
  assert.equal(charged,50);
  assert.deepEqual(controller.startWash(),{ok:false,message:'Need 50p Pocket Change'});
  assert.equal(balance,25);
  assert.equal(charged,50);
  assert.equal(buzzes,1);
});

test('launderette rejects invalid balances and unsaved charges',()=>{
  const invalid=createLaunderetteController({getBalance:()=>-1,charge:()=>true});
  assert.throws(()=>invalid.startWash(),/balance is invalid/);
  const unsaved=createLaunderetteController({getBalance:()=>50,charge:()=>false});
  assert.deepEqual(unsaved.startWash(),{ok:false,message:'Launderette purchase could not be saved'});
});

test('launderette shared state is bounded and building sound attenuation fades smoothly',()=>{
  const state={version:1,cycleUntil:1000,buffUntil:0};
  assert.equal(validLaunderetteState(state),true);
  assert.equal(validLaunderetteState(JSON.stringify(state)),true);
  assert.equal(validLaunderetteState({version:1,cycleUntil:-1,buffUntil:0}),false);
  assert.equal(validLaunderetteState({version:1,cycleUntil:1.5,buffUntil:0}),false);
  assert.equal(validLaunderetteState({version:2,cycleUntil:0,buffUntil:1000}),false);
  assert.equal(validLaunderetteState('{invalid json'),false);
  assert.equal(buildingSoundAttenuation(0,20),1);
  assert.equal(buildingSoundAttenuation(10,20),.5);
  assert.equal(buildingSoundAttenuation(20,20),0);
  assert.throws(()=>buildingSoundAttenuation(-1,20),RangeError);
});

test('procedural building sound loops feed the ambient master and honor mute',()=>{
  const connections=[],nodes=[],output={kind:'ambient-master'};
  const param={value:0,setTargetAtTime(){},setValueAtTime(){}};
  function node(kind){
    const result={kind,gain:{...param},frequency:{...param},
      connect(destination){connections.push([kind,destination]);return this},
      disconnect(){},start(){},stop(){},setPosition(){}};
    nodes.push(result);return result;
  }
  const audioContext={state:'running',currentTime:1,sampleRate:8000,
    createBuffer(_channels,length){return{getChannelData:()=>new Float32Array(length)}},
    createBufferSource:()=>node('buffer'),
    createBiquadFilter:()=>node('filter'),
    createGain:()=>node('gain'),
    createOscillator:()=>node('oscillator'),
    createPanner:()=>node('panner')};
  const state={soundOn:true,ambientVolume:1,audioContext,audioNodes:{masterAmbientGain:output}};
  const soundscapes=createBuildingMicroSoundscapes({getAudioState:()=>state});
  const sources=[{id:'launderette',kind:'launderette',position:{x:1,y:0,z:0}}];
  assert.equal(soundscapes.update(sources,{x:0,y:0,z:0},1),true);
  assert.ok(connections.some(([,destination])=>destination===output));
  assert.ok(nodes.some(node=>node.kind==='panner'));
  state.soundOn=false;
  assert.equal(soundscapes.update(sources,{x:0,y:0,z:0},2),false);
});
