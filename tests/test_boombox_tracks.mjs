import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const start=html.indexOf("    let boomboxTrack='playlist'");
const end=html.indexOf("    const weather=document.querySelector('#weatherSelect');",start);
const audioStart=html.indexOf('    function playableCrateTracks(){');
const audioEnd=html.indexOf('    updateTrackSwitcher();\n    void loadAudioCrate();',audioStart);
assert.ok(start>=0&&end>start&&audioStart>=0&&audioEnd>audioStart);
const poiSource=readFileSync(new URL('../src/poi-interactions.js',import.meta.url));
const poiUrl=`data:text/javascript;base64,${poiSource.toString('base64')}`;
const {BOOMBOX_TRACKS,readBoomboxPlaybackState}=await import(poiUrl);

function makeBoombox(savedTrack='playlist'){
  const context={BOOMBOX_TRACKS,readBoomboxPlaybackState,savedTrack,console};
  runInNewContext(`
    const menu={children:[],replaceChildren(){this.children=[]},append(item){this.children.push(item)}};
    const switcher={textContent:''},createdAudio=[];
    const document={querySelector(selector){return selector==='#trackMenuList'?menu:switcher},
      createElement(){return {dataset:{},classList:{toggle(){}},append(){}}}};
    const worldStore={getItem:()=>savedTrack,setItem(key,value){this.value=value}},thoughtBubble={style:{}};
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
    function updateBoomboxIndicator(){} function observePersonalityAudio(){}
    function changeNeed(){} function renderNeeds(){} function saveNeeds(){} function log(){}
    ${html.slice(start,end)}
    ${html.slice(audioStart,audioEnd)}
    loadAudioCrate();
    globalThis.api={play:playSelectedBoomboxTrack,active:activePlaylistTrack,end(){
      const selected=boomboxTrack==='playlist'?activePlaylistTrack():boomboxTrack;
      trackAudio.get(selected)?.emit('ended');
    },cycle:cycleBoomboxTrack,select:setBoomboxTrack,
      fail(id){trackAudio.get(id)?.emit('error')},
      snapshot:()=>({boomboxTrack,playlistIndex,crateTracks,menu:menu.children,switcher:switcher.textContent,
        loaded:[...trackAudio.keys()],createdAudio})};
  `,context);
  return context.api;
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
