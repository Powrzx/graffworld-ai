import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const start=html.indexOf("    let boomboxTrack='playlist'");
const end=html.indexOf("    const weather=document.querySelector('#weatherSelect');",start);
const audioStart=html.indexOf('    function playableCrateTracks(){');
const audioEnd=html.indexOf('    updateTrackSwitcher();\n    void loadAudioCrate();',audioStart);
const resetStart=html.indexOf('      beatReadFailed=false;saveBoomboxBeats(createBoomboxBeatsState());');
const resetEnd=html.indexOf('      for(const side of GARAGE_GRAFFITI_PANEL_IDS)',resetStart);
assert.ok(start>=0&&end>start&&audioStart>=0&&audioEnd>audioStart&&resetStart>=0&&resetEnd>resetStart);
const poiSource=readFileSync(new URL('../src/poi-interactions.js',import.meta.url));
const poiUrl=`data:text/javascript;base64,${poiSource.toString('base64')}`;
const {BOOMBOX_TRACKS,readBoomboxPlaybackState,createBoomboxBeatsState,validBoomboxBeatsState,
  composeBoomboxBeat,createBoomboxBeatPlayer}=await import(poiUrl);

function makeBoombox(savedTrack='playlist',savedBeats=null){
  const beatEvents=[];
  const context={BOOMBOX_TRACKS,readBoomboxPlaybackState,createBoomboxBeatsState,validBoomboxBeatsState,
    createBoomboxBeatPlayer:()=>({start:(track,options)=>beatEvents.push(['start',track.id,options.loop]),
      stop:()=>beatEvents.push(['stop'])}),savedTrack,savedBeats,console};
  runInNewContext(`
    const menu={children:[],replaceChildren(){this.children=[]},append(item){this.children.push(item)}};
    const switcher={textContent:''},createdAudio=[];
    const document={querySelector(selector){return selector==='#trackMenuList'?menu:switcher},
      createElement(){return {dataset:{},classList:{toggle(){}},append(){}}}};
    const stored={underpassBoomboxBeats:savedBeats,underpassBoomboxTrack:savedTrack};
    const worldStore={getItem:key=>stored[key]??null,setItem(key,value){stored[key]=value}},thoughtBubble={style:{}};
    const audioNodes={boomboxGain:{}};
    let soundOn=true,boomboxPlaying=false,audioContext={state:'running',
      createMediaElementSource:()=>({connect(){}})};
    class Audio {
      constructor(){this.dataset={};this.preload='';this.volume=1;this.paused=true;this.loop=false;
        this.listeners=new Map();this.loadCount=0;this.playCount=0;this.src='';createdAudio.push(this)}
      addEventListener(name,fn){if(!this.listeners.has(name))this.listeners.set(name,[]);this.listeners.get(name).push(fn)}
      emit(name){for(const fn of this.listeners.get(name)||[])fn({currentTarget:this})}
      load(){this.loadCount++}
      pause(){this.paused=true}
      async play(){this.paused=false;this.playCount++}
    }
    function showToast(){} function startSound(){soundOn=true;boomboxPlaying=true}
    function ownsBlipBrain(){return true}
    function updateBoomboxIndicator(){} function observePersonalityAudio(){}
    function changeNeed(){} function renderNeeds(){} function saveNeeds(){} function log(){}
    ${html.slice(start,end)}
    ${html.slice(audioStart,audioEnd)}
    function resetBeatCrate(){${html.slice(resetStart,resetEnd)}}
    loadAudioCrate();
    globalThis.api={play:playSelectedBoomboxTrack,active:activePlaylistTrack,end(){
      const selected=boomboxTrack==='playlist'?activePlaylistTrack():boomboxTrack;
      trackAudio.get(selected)?.emit('ended');
    },cycle:cycleBoomboxTrack,select:setBoomboxTrack,reset:resetBeatCrate,
      fail(id){trackAudio.get(id)?.emit('error')},
      snapshot:()=>({boomboxTrack,playlistIndex,crateTracks,menu:menu.children,switcher:switcher.textContent,
        loaded:[...trackAudio.keys()],createdAudio,stored})};
  `,context);
  return {...context.api,beatEvents};
}

test('all six bundled tracks are listed in alternating genres with relative URLs',()=>{
  assert.equal(BOOMBOX_TRACKS.length,6);
  const manifest=JSON.parse(readFileSync(new URL('../assets/audio/tracks.json',import.meta.url),'utf8'));
  assert.deepEqual(BOOMBOX_TRACKS.map(track=>track.filename).sort(),manifest.tracks.slice().sort());
  assert.deepEqual(BOOMBOX_TRACKS.map(track=>track.genre),
    ['UK Garage','Boom-Bap','UK Garage','Boom-Bap','UK Garage','Boom-Bap']);
  for(const track of BOOMBOX_TRACKS){
    assert.equal(track.url,`./assets/audio/${track.filename}`);
    assert.ok(statSync(new URL(`../assets/audio/${track.filename}`,import.meta.url)).size>0);
    assert.match(`${track.title} ${track.genre}`,/UK Garage|Boom-Bap/);
  }
});

test('composed tracks contain eight bars, honor cooldown and cap, and reject malformed patterns',()=>{
  let state=createBoomboxBeatsState();
  state=composeBoomboxBeat(state,{vibe:'cozy',now:1,random:()=>.4});
  assert.equal(state.tracks[0].genre,'Cosmic Boom-Bap');
  assert.equal(state.tracks[0].drums.length,128);
  assert.equal(state.tracks[0].bass.length,128);
  assert.equal(validBoomboxBeatsState(state),true);
  assert.equal(composeBoomboxBeat(state,{now:5000}),null);
  state=composeBoomboxBeat(state,{favorite:'UK Garage',now:900001,random:()=>.4});
  state=composeBoomboxBeat(state,{now:1800001,random:()=>.4});
  assert.equal(state.tracks.length,3);
  assert.equal(composeBoomboxBeat(state,{now:2700001}),null);
  assert.equal(validBoomboxBeatsState({...state,tracks:[{...state.tracks[0],bass:[-1]}]}),false);
  assert.equal(readBoomboxPlaybackState(JSON.stringify({version:1,trackId:state.tracks[2].id,
    playlistIndex:8,playing:true})).trackId,state.tracks[2].id);
});

test('beat sequencer routes synth voices to the supplied output and ends after eight bars',()=>{
  let tick=null,ended=0;const events=[],output={};
  const param=()=>({value:0,setValueAtTime(value,time){events.push(['set',value,time])},
    exponentialRampToValueAtTime(){}});
  const node=()=>({gain:param(),frequency:param(),connect(target){events.push(['connect',target]);return target},
    disconnect(){events.push(['disconnect'])},start(at){events.push(['start',at])},stop(){}});
  const context={currentTime:0,sampleRate:8000,createGain:node,createOscillator:node,
    createBufferSource:node,createBiquadFilter:node,
    createBuffer:()=>({getChannelData:()=>new Float32Array(960)})};
  const state=composeBoomboxBeat(createBoomboxBeatsState(),{now:1,random:()=>.5});
  const player=createBoomboxBeatPlayer({context,output,setTimer:fn=>(tick=fn,1),clearTimer:()=>{tick=null}});
  player.start(state.tracks[0],{onEnded:()=>ended++});
  assert.ok(events.some(event=>event[0]==='connect'&&event[1]===output));
  assert.ok(events.some(event=>event[0]==='start'));
  context.currentTime=.04+128*60/state.tracks[0].bpm/4;
  tick();
  assert.equal(ended,1);
  assert.equal(tick,null);
  player.start(state.tracks[0],{loop:true});
  context.currentTime+=128*60/state.tracks[0].bpm/4;
  tick();assert.equal(ended,1);
  player.stop();assert.equal(tick,null);
});

test('boot does not construct audio elements or request MP3s; selection loads only its track',async()=>{
  const api=makeBoombox();
  const initial=api.snapshot();
  assert.deepEqual(Array.from(initial.crateTracks,track=>track.id),BOOMBOX_TRACKS.map(track=>track.id));
  assert.equal(initial.createdAudio.length,0);
  assert.deepEqual(Array.from(initial.menu.filter(item=>item.dataset.track),item=>item.dataset.track),
    ['playlist',...BOOMBOX_TRACKS.map(track=>track.id),'mute']);
  await api.play();
  const playing=api.snapshot();
  assert.deepEqual(Array.from(playing.loaded),['catchy-garage']);
  assert.equal(playing.createdAudio[0].preload,'none');
  assert.equal(playing.createdAudio[0].src,'./assets/audio/catchy-garage.mp3');
  assert.equal(playing.createdAudio[0].loadCount,1);
  assert.equal(playing.createdAudio[0].playCount,1);
});

test('playlist loops all tracks and manual selection, previous and next switch cleanly',async()=>{
  const api=makeBoombox();await api.play();
  for(let index=0;index<BOOMBOX_TRACKS.length;index++){
    assert.equal(api.active(),BOOMBOX_TRACKS[index].id);
    api.end();await Promise.resolve();
  }
  assert.equal(api.active(),'catchy-garage');
  api.cycle(-1);assert.equal(api.active(),'soulful-boom-bap');
  api.cycle(1);assert.equal(api.active(),'catchy-garage');
  api.select('soft-garage');assert.equal(api.snapshot().boomboxTrack,'soft-garage');
  api.cycle(1);assert.equal(api.snapshot().boomboxTrack,'soulful-boom-bap');
});

test('a failed file advances to the next track instead of leaving playback stuck',async()=>{
  const api=makeBoombox();api.select('club-garage');await Promise.resolve();
  api.fail('club-garage');await Promise.resolve();
  assert.equal(api.snapshot().boomboxTrack,'playlist');
  assert.equal(api.snapshot().playlistIndex,3);
  assert.equal(api.active(),'jazzy-boom-bap');
  assert.ok(api.snapshot().loaded.includes('jazzy-boom-bap'));
});

test('saved beats appear in the crate, play without media files, and stop on mute',async()=>{
  const state=composeBoomboxBeat(createBoomboxBeatsState(),{now:1,random:()=>.5});
  const track=state.tracks[0],playback=JSON.stringify({version:1,trackId:track.id,playlistIndex:6,playing:true});
  const api=makeBoombox(playback,JSON.stringify(state));
  assert.ok(api.snapshot().menu.some(item=>item.dataset.track===track.id));
  await api.play();
  assert.ok(api.beatEvents.some(event=>event[0]==='start'&&event[1]===track.id&&event[2]===true));
  assert.equal(api.snapshot().createdAudio.length,0);
  api.select('mute');
  assert.equal(api.beatEvents.at(-1)[0],'stop');
});

test('reset removes composed tracks and replaces a playing custom selection',async()=>{
  const state=composeBoomboxBeat(createBoomboxBeatsState(),{now:1,random:()=>.5});
  const api=makeBoombox(JSON.stringify({version:1,trackId:state.tracks[0].id,playlistIndex:6,playing:true}),
    JSON.stringify(state));
  await api.play();
  api.reset();
  const result=api.snapshot();
  assert.equal(result.boomboxTrack,'playlist');
  assert.equal(result.crateTracks.length,6);
  assert.equal(JSON.parse(result.stored.underpassBoomboxBeats).tracks.length,0);
  assert.equal(JSON.parse(result.stored.underpassBoomboxTrack).trackId,'playlist');
});
