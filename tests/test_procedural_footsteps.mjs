import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../src/poi-interactions.js',import.meta.url));
const {createProceduralFootstepAudio}=await import(`data:text/javascript;base64,${source.toString('base64')}`);

function createAudioState(){
  const connections=[],nodes=[];
  function node(kind){
    const result={kind,connect(destination){connections.push([kind,destination]);return this},
      disconnect(){},start(){},stop(){},frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},
      gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}}};
    nodes.push(result);return result;
  }
  const output={kind:'master'};
  const audioContext={state:'running',currentTime:4,sampleRate:48000,
    createBuffer(_channels,length){return{getChannelData:()=>new Float32Array(length)}},
    createBufferSource:()=>node('source'),
    createBiquadFilter:()=>node('filter'),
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
