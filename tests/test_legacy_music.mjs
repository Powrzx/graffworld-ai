import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../src/legacy-music.js',import.meta.url));
const {isRetiredMusicKey,migrateRetiredMusicValue}=
  await import(`data:text/javascript;base64,${source.toString('base64')}`);

test('legacy track preferences migrate without changing other selections',()=>{
  assert.equal(isRetiredMusicKey('underpassWrongSideTrack'),true);
  assert.equal(isRetiredMusicKey('underpassBoomboxTrack'),false);
  for(const old of ['artifacts','file:Wrong Side of da Tracks.mp3']){
    assert.equal(migrateRetiredMusicValue('underpassBoomboxTrack',old),'playlist');
  }
  for(const current of ['playlist','mute','garage','sterling','file:another.mp3']){
    assert.equal(migrateRetiredMusicValue('underpassBoomboxTrack',current),current);
  }
});

test('retired memories and generated diary entries are removed without deleting unrelated history',()=>{
  const memory={familiarity:42,learned:[{id:'music:wrong-side-da-tracks'},{id:'keep'}]};
  assert.deepEqual(JSON.parse(migrateRetiredMusicValue('underpassAlienMemory',JSON.stringify(memory))),
    {familiarity:42,learned:[{id:'keep'}]});
  const personality={mood:'curious',opinions:[{id:'music:artifacts'},{id:'music:garage'}]};
  assert.deepEqual(JSON.parse(migrateRetiredMusicValue('underpassPersonality',JSON.stringify(personality))),
    {mood:'curious',opinions:[{id:'music:garage'}]});
  const diary=[
    {time:'1',text:'Blip: New Track Discovered — Artifacts - Wrong Side of da Tracks (cassette-tape).'},
    {time:'2',text:'New Discovery — Artifacts - Wrong Side of da Tracks. A tune.'},
    {time:'3',text:'A personal memory about music.'}
  ];
  assert.deepEqual(JSON.parse(migrateRetiredMusicValue('underpassDiary',JSON.stringify(diary))),[diary[2]]);
  assert.throws(()=>migrateRetiredMusicValue('underpassDiary','{'),SyntaxError);
});
