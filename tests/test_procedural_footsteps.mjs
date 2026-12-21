import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../src/poi-interactions.js',import.meta.url));
const {createProceduralFootstepAudio,createSprayHissAudio,createBlipFootstepAudio}=await import(`data:text/javascript;base64,${source.toString('base64')}`);

function createAudioState(){
  const connections=[],nodes=[];
  function node(kind){
    const values=[];
    const result={kind,values,connect(destination){connections.push([kind,destination]);return destination},
      disconnect(){},start(){},stop(){},frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},
      gain:{setValueAtTime(value){values.push(value)},linearRampToValueAtTime(value){values.push(value)},
        exponentialRampToValueAtTime(value){values.push(value)}}};
    nodes.push(result);return result;
  }
  const output={kind:'master'};
  const audioContext={state:'running',currentTime:4,sampleRate:48000,
    createBuffer(_channels,length){return{getChannelData:()=>new Float32Array(length)}},
    createBufferSource:()=>node('source'),
    createBiquadFilter:()=>node('filter'),
    createPanner:()=>Object.assign(node('panner'),{setPosition(){}}),
    createGain:()=>node('gain'),
    createOscillator:()=>node('oscillator')};
  const state={soundOn:true,ambientVolume:1,audioContext,audioNodes:{masterAmbientGain:output}};
  return{state,output,connections,nodes};
}

test('footsteps synthesize filtered surface steps into the ambient master bus',()=>{
  const audio=createAudioState(),footsteps=createProceduralFootstepAudio({getAudioState:()=>audio.state});
  assert.equal(footsteps.playStep('snow',1),true);
  assert.ok(audio.connections.some(([,destination])=>destination===audio.output));
  assert.equal(audio.nodes.filter(node=>node.kind==='source').length,1);
  assert.equal(audio.nodes.filter(node=>node.kind==='oscillator').length,1);
  assert.throws(()=>footsteps.playStep('sand'),RangeError);
});

test('all footstep surfaces are substantially louder than the previous mix',()=>{
  const expected={concrete:[.036,.066],grass:[.024,.042],gravel:[.045,.06],
    puddle:[.052,.048],snow:[.048,.054]};
  for(const [surface,baseline] of Object.entries(expected)){
    const audio=createAudioState(),footsteps=createProceduralFootstepAudio({getAudioState:()=>audio.state});
    assert.equal(footsteps.playStep(surface),true);
    const gains=audio.nodes.filter(node=>node.kind==='gain').map(node=>Math.max(...node.values));
    gains.forEach((value,index)=>assert.ok(value>=baseline[index]*2.9&&value<=baseline[index]*3.1));
  }
});

test('spray hiss uses the ambient bus, is rate limited, and respects mute',()=>{
  const audio=createAudioState(),hiss=createSprayHissAudio({getAudioState:()=>audio.state});
  hiss();hiss();
  assert.equal(audio.nodes.filter(node=>node.kind==='source').length,1);
  assert.ok(audio.connections.some(([,destination])=>destination===audio.output));
  assert.ok(audio.nodes.some(node=>node.kind==='gain'&&node.values.includes(.045)));
  audio.state.audioContext.currentTime+=.2;audio.state.soundOn=false;hiss();
  assert.equal(audio.nodes.filter(node=>node.kind==='source').length,1);
});

test('landing sound is a soft double step and mute or SFX volume suppresses generation',()=>{
  const audio=createAudioState(),footsteps=createProceduralFootstepAudio({getAudioState:()=>audio.state});
  assert.equal(footsteps.playLanding('grass'),true);
  assert.equal(audio.nodes.filter(node=>node.kind==='source').length,2);
  assert.equal(audio.nodes.filter(node=>node.kind==='oscillator').length,2);
  audio.state.soundOn=false;
  assert.equal(footsteps.playStep(),false);
  audio.state.soundOn=true;audio.state.ambientVolume=0;
  assert.equal(footsteps.playLanding(),false);
  assert.equal(audio.nodes.filter(node=>node.kind==='source').length,2);
});

test('Blip footsteps are spatial, quicker and firmer at faster gaits, and stop when muted',()=>{
  const observed={};
  for(const [gait,interval] of [['walk',.58],['jog',.4],['sprint',.3]]){
    const audio=createAudioState(),steps=createBlipFootstepAudio({getAudioState:()=>audio.state});
    const options={moving:true,gait,position:{x:1,y:0,z:2},surface:'concrete'};
    assert.equal(steps.update({...options,dt:interval-.01}),false);
    assert.equal(steps.update({...options,dt:.02}),true);
    assert.ok(audio.connections.some(([kind,destination])=>kind==='panner'&&destination===audio.output));
    observed[gait]=audio.nodes.filter(node=>node.kind==='gain').map(node=>Math.max(...node.values));
    audio.state.soundOn=false;
    assert.equal(steps.update({...options,dt:interval}),false);
    steps.update({...options,dt:0,moving:false});
  }
  assert.ok(observed.jog[0]>observed.walk[0]);
  assert.ok(observed.sprint[0]>observed.jog[0]);
});
