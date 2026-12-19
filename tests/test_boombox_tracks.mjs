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

function makeBoombox(filenames,savedTrack='playlist'){
  const context={filenames,savedTrack,console};
  runInNewContext(`
    const menu={children:[],replaceChildren(){this.children=[]},append(item){this.children.push(item)}};
    const switcher={textContent:''};
    const document={querySelector(selector){return selector==='#trackMenuList'?menu:switcher},
      createElement(){return {dataset:{},classList:{toggle(){}},append(){}}}};
    const worldStore={getItem:()=>savedTrack,setItem(){}},location={protocol:'http:'},fileSaveSupported=true;
    const fetch=async()=>({ok:true,json:async()=>({tracks:filenames})});
    const performance={now:()=>1},thoughtBubble={style:{}};
    const audioNodes={boomboxGain:{}};
    let soundOn=true,boomboxPlaying=true,audioContext={createMediaElementSource:()=>({connect(){}})};
    class Audio {
      constructor(url){this.url=url;this.paused=true;this.ended=false;this.readyState=4}
      addEventListener(){} pause(){this.paused=true} async play(){this.paused=false}
    }
    function showToast(){} function startSound(){soundOn=true;boomboxPlaying=true}
    function updateBoomboxIndicator(){} function observePersonalityAudio(){}
    function changeNeed(){} function renderNeeds(){} function saveNeeds(){} function log(){}
    ${html.slice(start,end)}
    ${html.slice(audioStart,audioEnd)}
    globalThis.api={load:loadAudioCrate,play:playSelectedBoomboxTrack,active:activePlaylistTrack,end:handleTrackEnded,
      cycle:cycleBoomboxTrack,select:setBoomboxTrack,
      snapshot:()=>({boomboxTrack,playlistIndex,crateTracks,menu:menu.children,switcher:switcher.textContent,
        loadedExtra:[...extraTrackAudio.keys()]})};
  `,context);
  return context.api;
}

const files=[
  "N'n'G - Right Before My Eyes - The Remix feat. MC Neat (UK Garage).mp3",
  'Silva Bumpa X Kepler - Test Us (Sterling).mp3'
];

test('the two remaining tracks render, auto-loop, and cycle in both directions',async()=>{
  const api=makeBoombox(files,'artifacts');
  await api.load();
  assert.deepEqual(Array.from(api.snapshot().crateTracks,track=>track.id),['garage','sterling']);
  assert.equal(api.snapshot().boomboxTrack,'playlist');
  assert.deepEqual(Array.from(api.snapshot().menu.filter(item=>item.dataset.track),item=>item.dataset.track),
    ['playlist','garage','sterling','mute']);
  assert.equal(api.active(),'garage');
  api.end();assert.equal(api.active(),'sterling');
  api.end();assert.equal(api.active(),'garage');
  api.cycle(-1);assert.equal(api.active(),'sterling');
  api.cycle(1);assert.equal(api.active(),'garage');
  api.select('sterling');api.cycle(1);assert.equal(api.snapshot().boomboxTrack,'garage');
  api.cycle(-1);assert.equal(api.snapshot().boomboxTrack,'sterling');
  api.select('mute');api.cycle(1);assert.equal(api.snapshot().boomboxTrack,'garage');
});

test('empty and single-track crates do not index outside the track list',async()=>{
  const empty=makeBoombox([],'playlist');await empty.load();
  assert.equal(empty.active(),null);empty.end();empty.cycle(1);empty.cycle(-1);
  assert.ok(empty.snapshot().menu.filter(item=>item.dataset.step).every(item=>item.disabled));
  const one=makeBoombox([files[1]],'garage');await one.load();
  assert.equal(one.snapshot().boomboxTrack,'playlist');
  assert.equal(one.active(),'sterling');
  one.end();one.cycle(1);one.cycle(-1);assert.equal(one.active(),'sterling');
});

test('every hosted manifest track exists, appears in the crate, and can play',async()=>{
  const {tracks}=JSON.parse(readFileSync(new URL('../assets/audio/tracks.json',import.meta.url),'utf8'));
  assert.ok(tracks.length>0);
  for(const name of tracks)assert.ok(statSync(new URL(`../assets/audio/${encodeURIComponent(name)}`,import.meta.url)).size>0);
  const api=makeBoombox(tracks);await api.load();
  assert.deepEqual(Array.from(api.snapshot().crateTracks,track=>track.filename),tracks);
  for(const name of tracks){
    assert.equal(api.active(),`file:${name}`);
    await api.play();
    assert.ok(api.snapshot().loadedExtra.includes(`file:${name}`));
    api.cycle(1);
  }
  assert.equal(api.active(),`file:${tracks[0]}`);
});

test('the scene no longer creates or unlocks the removed collectible',()=>{
  assert.doesNotMatch(html,/cassetteTapeProp|spawnCassetteTape|updateCassetteTape|unlockWrongSideTrack|data-track="artifacts"/);
});
