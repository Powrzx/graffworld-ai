import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../src/poi-interactions.js',import.meta.url));
const {createBlipTools,validateBlipToolArguments}=await import(
  `data:text/javascript;base64,${source.toString('base64')}`);

test('Blip tools validate arguments before invoking host handlers',async()=>{
  const calls=[];
  const handlers=Object.fromEntries([
    'search_earth_archive','spend_pocket_change','adjust_boombox','leave_world_marker',
    'direct_graffiti_piece','social_chirp','publish_estate_zine','compose_boombox_beat','assemble_sculpture'
  ].map(name=>[name,async args=>{calls.push([name,args]);return{ok:true,message:`ran ${name}`}}]));
  const tools=createBlipTools(handlers);
  assert.deepEqual(await tools.execute('search_earth_archive',{topic:'  Moon  '}),
    {ok:true,message:'ran search_earth_archive'});
  assert.deepEqual(calls[0],['search_earth_archive',{topic:'Moon'}]);
  assert.deepEqual(validateBlipToolArguments('adjust_boombox',{mode:'track',trackIndex:5}),
    {mode:'track',trackIndex:5});
  assert.deepEqual(validateBlipToolArguments('spend_pocket_change',{item:'launderette'}),
    {item:'launderette'});
  assert.deepEqual(validateBlipToolArguments('publish_estate_zine',{}),{});
  assert.deepEqual(validateBlipToolArguments('publish_estate_zine',undefined),{});
  assert.throws(()=>validateBlipToolArguments('publish_estate_zine',{issue:1}),/Invalid arguments/);
  assert.deepEqual(validateBlipToolArguments('compose_boombox_beat',{}),{});
  assert.throws(()=>validateBlipToolArguments('compose_boombox_beat',{notes:[]}),/Invalid arguments/);
  assert.deepEqual(validateBlipToolArguments('assemble_sculpture',{concept:' Moon ',parts:['crate','cone','wheel']}),
    {concept:'Moon',parts:['crate','cone','wheel']});
  assert.deepEqual(await tools.execute('assemble_sculpture',{concept:' Moon ',parts:['crate','cone','wheel']}),
    {ok:true,message:'ran assemble_sculpture'});
  assert.throws(()=>validateBlipToolArguments('assemble_sculpture',{concept:'Moon',parts:['crate','wheel']}),/Invalid arguments/);
  assert.throws(()=>validateBlipToolArguments('assemble_sculpture',{concept:'Moon',parts:['crate','cone','unknown']}),/Invalid arguments/);
  assert.deepEqual(validateBlipToolArguments('direct_graffiti_piece',{
    wallId:'east',concept:' Moon cat ',palette:['#AABBCC','#112233']
  }),{wallId:'east',concept:'Moon cat',palette:['#aabbcc','#112233']});
  assert.throws(()=>validateBlipToolArguments('adjust_boombox',{mode:'track',trackIndex:6}),/Invalid arguments/);
  assert.throws(()=>validateBlipToolArguments('leave_world_marker',{kind:'chalk_glyph',note:'  '}),/Invalid arguments/);
  assert.throws(()=>validateBlipToolArguments('direct_graffiti_piece',{
    wallId:'east',concept:'x',palette:['red','#112233']
  }),/Invalid arguments/);
  await assert.rejects(tools.execute('not_a_tool',{}),/Unknown Blip tool/);
  assert.equal(calls.length,2);
});

test('Blip tools preserve explicit handler failures and require all handlers',async()=>{
  assert.throws(()=>createBlipTools({}),/handlers are incomplete/);
  const tools=createBlipTools(Object.fromEntries([
    'search_earth_archive','spend_pocket_change','adjust_boombox','leave_world_marker',
    'direct_graffiti_piece','social_chirp','publish_estate_zine','compose_boombox_beat','assemble_sculpture'
  ].map(name=>[name,()=>({ok:false,message:'Not available'})])));
  assert.deepEqual(await tools.execute('spend_pocket_change',{item:'arcade_cabinet'}),
    {ok:false,message:'Not available'});
});
