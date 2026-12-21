import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const currencySource=readFileSync(new URL('../src/pocket-change.js',import.meta.url));
const currencyUrl=`data:text/javascript;base64,${currencySource.toString('base64')}`;
const legacySource=readFileSync(new URL('../src/legacy-music.js',import.meta.url));
const legacyUrl=`data:text/javascript;base64,${legacySource.toString('base64')}`;
const actorSource=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const actorUrl=`data:text/javascript;base64,${actorSource.toString('base64')}`;
const poiSource=readFileSync(new URL('../src/poi-interactions.js',import.meta.url));
const poiUrl=`data:text/javascript;base64,${poiSource.toString('base64')}`;
const environmentSource=readFileSync(new URL('../src/world-environment.js',import.meta.url));
const environmentUrl=`data:text/javascript;base64,${environmentSource.toString('base64')}`;
const artSource=readFileSync(new URL('../src/blip-graffiti-studio.js',import.meta.url));
const artUrl=`data:text/javascript;base64,${artSource.toString('base64')}`;
const source=readFileSync(new URL('../src/world-sync.js',import.meta.url),'utf8')
  .replace("'./pocket-change.js'",`'${currencyUrl}'`)
  .replace("'./legacy-music.js'",`'${legacyUrl}'`)
  .replace(/'\.\/characters-ai\.js(?:\?[^']*)?'/,`'${actorUrl}'`)
  .replace(/'\.\/poi-interactions\.js(?:\?[^']*)?'/,`'${poiUrl}'`)
  .replace("'./blip-graffiti-studio.js'",`'${artUrl}'`)
  .replace("'./world-environment.js'",`'${environmentUrl}'`);
const {createWorldSync,isOnlineWorld}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const {interpolateWorldActor}=await import(`data:text/javascript;base64,${actorSource.toString('base64')}`);
const {createBlipBrain,detectNewWorldStructures,chooseGraffitiConcept,recordBlipArtCompletion,
  queueBlipOffering,createCatBrains,createEstateZineState,publishEstateZine,collectEstateZine,
  selectCosmicFeedResearch}=await import(actorUrl);
const {BOOMBOX_TRACKS,readBoomboxPlaybackState,validBoomboxPlaybackState,isPhoneRingWindow,
  phoneRingCooldownMs,rollPhoneOutcome,isHatchbackAlarmTrigger,
  rollCosmicTelescopeUfoSighting,
  createArcadeCabinetController,validLaunderetteState,createCosmicGardenState,
  validCosmicGardenState,plantCosmicSeed,createBoomboxBeatsState,composeBoomboxBeat,
  createSculptureRecipe,validSculptures}=await import(poiUrl);
const {captureSharedGraffiti,validGarageCoOpState}=await import(artUrl);

test('boombox state accepts the six catalog tracks and safely migrates older selections',()=>{
  assert.equal(BOOMBOX_TRACKS.length,6);
  const state={version:1,trackId:'jazzy-boom-bap',playlistIndex:3,playing:false};
  assert.deepEqual(readBoomboxPlaybackState(JSON.stringify(state)),state);
  assert.equal(readBoomboxPlaybackState('file:catchy-garage.mp3').trackId,'catchy-garage');
  assert.equal(readBoomboxPlaybackState('mute').playing,false);
  assert.equal(validBoomboxPlaybackState(JSON.stringify({...state,playlistIndex:6})),false);
  assert.equal(validBoomboxPlaybackState(JSON.stringify({...state,trackId:'unknown'})),false);
});

test('cosmic telescope UFO sightings are dusk/night-only with a 20 percent threshold',()=>{
  assert.equal(rollCosmicTelescopeUfoSighting({night:false,random:()=>0}),false);
  assert.equal(rollCosmicTelescopeUfoSighting({night:true,random:()=>0}),true);
  assert.equal(rollCosmicTelescopeUfoSighting({night:true,random:()=>.199}),true);
  assert.equal(rollCosmicTelescopeUfoSighting({night:true,random:()=>.2}),false);
  assert.throws(()=>rollCosmicTelescopeUfoSighting({night:true,random:()=>1}),/RNG/);
});

test('boombox track, playlist index and play state synchronize as one validated value',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  const state=JSON.stringify({version:1,trackId:'soulful-boom-bap',playlistIndex:5,playing:true});
  host.sync.setValue('underpassBoomboxTrack',state);await settle();
  assert.equal(guest.values.filter(([name])=>name==='underpassBoomboxTrack').at(-1)[1],state);
  host.sync.setValue('underpassBoomboxTrack',JSON.stringify({version:1,trackId:'unknown',playlistIndex:0,playing:true}));
  assert.match(host.errors.at(-1).message,/Invalid shared value/);
  room.runSaves();await settle();
  assert.equal(room.writes.at(-1).values.underpassBoomboxTrack,state);
});

test('composed beats are validated, persisted, and managed only by the host',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  const state=composeBoomboxBeat(createBoomboxBeatsState(),{now:1,random:()=>.5});
  host.sync.setValue('underpassBoomboxBeats',JSON.stringify(state));await settle();
  assert.deepEqual(JSON.parse(guest.values.filter(([name])=>name==='underpassBoomboxBeats').at(-1)[1]),state);
  guest.sync.setValue('underpassBoomboxBeats',JSON.stringify(createBoomboxBeatsState()));
  host.sync.setValue('underpassBoomboxBeats',JSON.stringify({...state,tracks:[{...state.tracks[0],drums:[255]}]}));
  assert.match(host.errors.at(-1).message,/Invalid shared value/);
  room.runSaves();await settle();
  assert.deepEqual(JSON.parse(room.writes.at(-1).values.underpassBoomboxBeats),state);
  host.sync.setValue('underpassBoomboxBeats',JSON.stringify(createBoomboxBeatsState()));await settle();
  assert.equal(JSON.parse(guest.values.filter(([name])=>name==='underpassBoomboxBeats').at(-1)[1]).tracks.length,0);
});

test('sculpture recipes synchronize, persist, reject guests and clear on reset',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  const recipe=createSculptureRecipe({id:'sculpture-test',concept:'Moon',parts:['crate','cone','wheel'],
    mood:'curious',inspiration:'Lunar orbit',position:{x:1,y:.04,z:2},at:100});
  const value=JSON.stringify([recipe]);
  assert.equal(validSculptures([recipe]),true);
  host.sync.setValue('underpassSculptures',value);await settle();
  assert.equal(guest.values.filter(([name])=>name==='underpassSculptures').at(-1)[1],value);
  guest.sync.setValue('underpassSculptures','[]');
  assert.equal(host.values.filter(([name])=>name==='underpassSculptures').length,0);
  host.sync.setValue('underpassSculptures',JSON.stringify([{...recipe,x:Infinity}]));
  assert.match(host.errors.at(-1).message,/Invalid shared value/);
  room.runSaves();await settle();
  assert.equal(room.writes.at(-1).values.underpassSculptures,value);
  host.sync.setValue('underpassSculptures','[]');await settle();
  assert.equal(guest.values.filter(([name])=>name==='underpassSculptures').at(-1)[1],'[]');
  assert.equal(validSculptures(Array(5).fill(recipe)),false);
});

test('Flats phone windows, randomized cooldowns, rare outcomes, and car alarm triggers are bounded',()=>{
  assert.equal(isPhoneRingWindow(1080),true);
  assert.equal(isPhoneRingWindow(239),true);
  assert.equal(isPhoneRingWindow(240),false);
  assert.equal(isPhoneRingWindow(1079),false);
  assert.equal(phoneRingCooldownMs(()=>0),480000);
  assert.equal(phoneRingCooldownMs(()=>.999),719760);
  assert.equal(rollPhoneOutcome(()=>.74),'common');
  assert.equal(rollPhoneOutcome(()=>.75),'rare');
  assert.equal(rollPhoneOutcome(()=>.95),'deep_orbit');
  assert.throws(()=>rollPhoneOutcome(()=>1),/RNG/);
  const bounds={minX:0,maxX:3,minZ:0,maxZ:2,centerX:1.5,centerZ:1};
  assert.equal(isHatchbackAlarmTrigger({x:1,y:1.3,z:1},bounds,1.3),true);
  assert.equal(isHatchbackAlarmTrigger({x:1,y:0,z:1},bounds,1.3,{x:.5,y:0,z:1}),true);
  assert.equal(isHatchbackAlarmTrigger({x:8,y:0,z:8},bounds,1.3),false);
});

test('estate interaction state, hidden transmission, and 108.4 MHz tuner values sync from the host',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  const interaction={version:1,nextRingAt:2000,ringUntil:1500,deepOrbitUnlocked:true,
    deepSignalUntil:1800,alarmUntil:0,alarmCooldownUntil:0,vendingCanUntil:0};
  const state=JSON.stringify(interaction);
  host.sync.setValue('underpassEstateInteractions',state);await settle();
  assert.equal(guest.values.filter(([name])=>name==='underpassEstateInteractions').at(-1)[1],state);
  host.sync.setValue('underpassEstateInteractions',JSON.stringify({...interaction,alarmUntil:-1}));
  assert.match(host.errors.at(-1).message,/Invalid shared value/);
  const unlocked=JSON.stringify(['deep-orbit-relay']);
  host.sync.setValue('underpassRadioTransmissions',unlocked);await settle();
  assert.equal(guest.values.filter(([name])=>name==='underpassRadioTransmissions').at(-1)[1],unlocked);
  const tuner=JSON.stringify({frequency:108.4,locked:false,activePart:null,parts:[]});
  host.sync.setValue('underpassUfoTuner',tuner);await settle();
  assert.equal(guest.values.filter(([name])=>name==='underpassUfoTuner').at(-1)[1],tuner);
  host.sync.setValue('underpassUfoTuner',JSON.stringify({frequency:111,locked:false,activePart:null,parts:[]}));
  assert.match(host.errors.at(-1).message,/Invalid shared value/);
});

test('launderette cycle and hoodie-buff expiry are validated and host-managed',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  const state=JSON.stringify({version:1,cycleUntil:15000,buffUntil:0});
  assert.equal(validLaunderetteState(JSON.parse(state)),true);
  host.sync.setValue('underpassLaunderetteState',state);await settle();
  assert.equal(guest.values.filter(([name])=>name==='underpassLaunderetteState').at(-1)[1],state);
  const count=host.values.filter(([name])=>name==='underpassLaunderetteState').length;
  guest.sync.setValue('underpassLaunderetteState',state);
  assert.equal(host.values.filter(([name])=>name==='underpassLaunderetteState').length,count);
  host.sync.setValue('underpassLaunderetteState',JSON.stringify({...JSON.parse(state),buffUntil:-1}));
  assert.match(host.errors.at(-1).message,/Invalid shared value/);
});

test('cosmic garden growth is validated, host-managed, and synchronized',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  let garden=createCosmicGardenState(1000);
  garden=plantCosmicSeed(garden,1,1000).state;
  const state=JSON.stringify(garden);
  assert.equal(validCosmicGardenState(state),true);
  host.sync.setValue('underpassCosmicGarden',state);await settle();
  assert.equal(guest.values.filter(([name])=>name==='underpassCosmicGarden').at(-1)[1],state);
  const count=host.values.filter(([name])=>name==='underpassCosmicGarden').length;
  guest.sync.setValue('underpassCosmicGarden',state);
  assert.equal(host.values.filter(([name])=>name==='underpassCosmicGarden').length,count);
  host.sync.setValue('underpassCosmicGarden',JSON.stringify({...garden,scoops:5}));
  assert.match(host.errors.at(-1).message,/Invalid shared value/);
  room.runSaves();await settle();
  assert.equal(room.writes.at(-1).values.underpassCosmicGarden,state);
});

test('zine archives are host-managed, synchronized and saved',async()=>{
  const room=fakeRoom();
  let zines=publishEstateZine(createEstateZineState(),{brain:createBlipBrain(null,()=>.5),now:1000});
  const host=peer(room,'host',100,action=>{
    if(action.type!=='collect-zine')return{ok:false,message:'Unknown action'};
    const next=collectEstateZine(zines,action.number);
    if(!next)return{ok:false,message:'Issue unavailable'};
    zines=next;host.sync.setValue('underpassEstateZines',JSON.stringify(zines));
    return{ok:true,message:'Collected',zineState:zines};
  }),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  host.sync.setValue('underpassEstateZines',JSON.stringify(zines));await settle();
  assert.equal(JSON.parse(guest.values.filter(([name])=>name==='underpassEstateZines').at(-1)[1]).pending.number,1);
  guest.sync.setValue('underpassEstateZines',JSON.stringify(collectEstateZine(zines,1)));
  assert.equal(host.values.filter(([name])=>name==='underpassEstateZines').length,0);
  const result=await guest.sync.requestShopAction({type:'collect-zine',number:1});await settle();
  assert.equal(result.ok,true);assert.equal(result.zineState.pending,null);
  assert.equal((await guest.sync.requestShopAction({type:'collect-zine',number:1})).ok,false);
  room.runSaves();await settle();
  assert.equal(JSON.parse(room.writes.at(-1).values.underpassEstateZines).archive[0].number,1);
  host.sync.setValue('underpassEstateZines',JSON.stringify({...zines,archive:Array(13).fill(zines.archive[0])}));
  assert.match(host.errors.at(-1).message,/Invalid shared value/);
});

test('seasonal weather state is validated, host-managed, and synchronized',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  const state=JSON.stringify({version:1,mode:'snow',fromMix:{clear:1,drizzle:0,rain:0,snow:0},
    transitionStartedAt:1000,transitionDurationMs:30000,nextFrontAt:900000,manualUntil:0});
  host.sync.setValue('underpassWeatherState',state);await settle();
  assert.equal(guest.values.filter(([name])=>name==='underpassWeatherState').at(-1)[1],state);
  guest.sync.setValue('underpassWeatherState',state);
  assert.equal(host.values.filter(([name])=>name==='underpassWeatherState').length,0);
  host.sync.setValue('underpassWeatherState',JSON.stringify({...JSON.parse(state),manualUntil:-1}));
  assert.match(host.errors.at(-1).message,/Invalid shared value/);
});

test('cat brain drives and spot memory synchronize and persist only from the host',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  const brains=createCatBrains();
  brains.binx.drives.curiosity=77;
  brains.chip.recentSpots.push('Bus shelter bench');
  const state=JSON.stringify(brains);
  host.sync.setValue('underpassCatBrains',state);await settle();
  assert.equal(guest.values.filter(([name])=>name==='underpassCatBrains').at(-1)[1],state);
  const count=host.values.filter(([name])=>name==='underpassCatBrains').length;
  guest.sync.setValue('underpassCatBrains',state);
  assert.equal(host.values.filter(([name])=>name==='underpassCatBrains').length,count);
  host.sync.setValue('underpassCatBrains',JSON.stringify({...brains,
    chip:{...brains.chip,drives:{...brains.chip.drives,hunger:101}}}));
  assert.match(host.errors.at(-1).message,/Invalid shared value/);
  room.runSaves();await settle();
  assert.equal(room.writes.at(-1).values.underpassCatBrains,state);
});

test('orbital telemetry synchronizes and persists only as valid host-owned brain state',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  const brain=createBlipBrain(null,()=>.5);
  brain.orbitalTelemetry={latitude:12.5,longitude:-45.2,altitude:418,velocity:27650,
    observedAt:2000000000000,receivedAt:2000000001000};
  const state=JSON.stringify(brain);
  host.sync.setValue('underpassBlipBrain',state);await settle();
  assert.equal(guest.values.filter(([name])=>name==='underpassBlipBrain').at(-1)[1],state);
  guest.sync.setValue('underpassBlipBrain',JSON.stringify({...brain,orbitalTelemetry:null}));
  await settle();
  assert.equal(host.values.filter(([name])=>name==='underpassBlipBrain').length,0);
  host.sync.setValue('underpassBlipBrain',JSON.stringify({...brain,
    orbitalTelemetry:{...brain.orbitalTelemetry,longitude:181}}));
  assert.match(host.errors.at(-1).message,/Invalid shared value/);
  room.runSaves();await settle();
  assert.equal(room.writes.at(-1).values.underpassBlipBrain,state);
});

test('shared world loads and persists a brain saved before the pond was added',async()=>{
  const brain=createBlipBrain(null,()=>.5);
  brain.spatialMemory.flats.visits=7;
  delete brain.spatialMemory['estate-pond'];
  const room=fakeRoom({walls:{},values:{underpassBlipBrain:JSON.stringify(brain)}});
  const host=peer(room,'host',100),initial=await host.sync.start();
  const restored=JSON.parse(initial.values.underpassBlipBrain);
  assert.equal(restored.spatialMemory.flats.visits,7);
  assert.equal(restored.spatialMemory['estate-pond'].knownName,'Captured Sky-Puddle');
  host.sync.activate();
  room.runSaves();await settle();
  assert.deepEqual(JSON.parse(room.writes.at(-1).values.underpassBlipBrain),restored);
});

test('discovered building names synchronize and persist only from the elected host',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  const brain=createBlipBrain(null,()=>.5);
  Object.assign(brain.spatialMemory.arcade,{isNewStructure:false,discovered:true,
    knownName:'Retro Arcade',nameLearned:true,observations:3,lastObservedAt:5000});
  detectNewWorldStructures(brain,{all:()=>[{id:'observatory',label:'New Observatory',tags:['glass']}]});
  const state=JSON.stringify(brain);
  host.sync.setValue('underpassBlipBrain',state);await settle();
  assert.equal(guest.values.filter(([name])=>name==='underpassBlipBrain').at(-1)[1],state);
  assert.equal(JSON.parse(guest.values.filter(([name])=>name==='underpassBlipBrain').at(-1)[1])
    .spatialMemory.observatory.knownName,'Spinning-Window Box');
  guest.sync.setValue('underpassBlipBrain',JSON.stringify({...brain,
    spatialMemory:{...brain.spatialMemory,arcade:{...brain.spatialMemory.arcade,knownName:'Wrong Name'}}}));
  await settle();
  assert.equal(host.values.filter(([name])=>name==='underpassBlipBrain').length,0);
  room.runSaves();await settle();
  assert.equal(room.writes.at(-1).values.underpassBlipBrain,state);
  host.sync.setValue('underpassBlipBrain',JSON.stringify({...brain,
    spatialMemory:{...brain.spatialMemory,arcade:{...brain.spatialMemory.arcade,knownName:'Wrong Name'}}}));
  assert.match(host.errors.at(-1).message,/Invalid shared value/);
});

test('arcade play charges exactly 50p and offline checkpoints synchronize from the ready host',async()=>{
  let balance=75,insufficient=0;
  const arcade=createArcadeCabinetController({getBalance:()=>balance,
    charge:fee=>{if(balance<fee)return false;balance-=fee;return true},
    onInsufficient:()=>insufficient++});
  assert.deepEqual(arcade.play(),{ok:true});
  assert.equal(balance,25);
  assert.equal(arcade.play().message,'Need 50p Pocket Change');
  assert.equal(insufficient,1);
  assert.throws(()=>createArcadeCabinetController({getBalance:()=>-1,charge:()=>true}).play(),/balance/);

  const room=fakeRoom();let hostReady=0,guestReady=0;
  const host=peer(room,'host',100,undefined,undefined,undefined,()=>hostReady++);
  const guest=peer(room,'guest',200,undefined,undefined,undefined,()=>guestReady++);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  host.sync.activate();
  assert.equal(hostReady,1);
  assert.equal(guestReady,0);
  const checkpoint=JSON.stringify({version:1,lastActiveAt:123456});
  host.sync.setValue('underpassOfflineCatchup',checkpoint);await settle();
  assert.equal(guest.values.filter(([name])=>name==='underpassOfflineCatchup').at(-1)[1],checkpoint);
  guest.sync.setValue('underpassOfflineCatchup',JSON.stringify({version:1,lastActiveAt:999999}));
  assert.equal(host.values.filter(([name])=>name==='underpassOfflineCatchup').length,0);
  host.sync.setValue('underpassOfflineCatchup',JSON.stringify({version:1,lastActiveAt:-1}));
  assert.match(host.errors.at(-1).message,/Invalid shared value/);
});

test('Blip world markers are validated and synchronized only by the live host',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  const marker={id:'marker-1',kind:'chalk_glyph',note:'A quiet place',x:2,y:.04,z:3,at:1000};
  const state=JSON.stringify([marker]);
  host.sync.setValue('underpassBlipMarkers',state);await settle();
  assert.equal(guest.values.filter(([name])=>name==='underpassBlipMarkers').at(-1)[1],state);
  host.sync.setValue('underpassBlipMarkers',JSON.stringify([{...marker,kind:'unknown'}]));
  assert.match(host.errors.at(-1).message,/Invalid shared value/);
  const errorCount=host.errors.length;
  guest.sync.setValue('underpassBlipMarkers',state);
  assert.equal(host.errors.length,errorCount);
  room.runSaves();await settle();
  assert.equal(room.writes.at(-1).values.underpassBlipMarkers,state);
});

function fakeRoom(initial={walls:{},values:{}}){
  const channels=new Set(),messages=[],writes=[],timers=new Map();
  let nextTimer=0,data=structuredClone(initial);
  function presence(){
    const result={};
    for(const channel of channels)if(channel.presence)result[channel.presence.id]=[channel.presence];
    return result;
  }
  function updatePresence(){
    for(const channel of channels)channel.handlers.get('presence:sync')?.();
  }
  function createClient(url,key,options){
    assert.match(url,/\.supabase\.co$/);assert.match(key,/^sb_publishable_/);
    assert.equal(options.auth.persistSession,false);
    return {
      channel(name,options){
        assert.equal(name,'last-stop-somewhere');assert.equal(options.config.broadcast.ack,false);
        const channel={handlers:new Map(),presence:null,state:'joined',subscriber:null,
          on(type,filter,fn){this.handlers.set(`${type}:${filter.event}`,fn);return this},
          subscribe(fn){channels.add(this);this.subscriber=fn;fn('SUBSCRIBED');return this},
          async track(value){this.presence=value;updatePresence();return 'ok'},
          async untrack(){this.presence=null;updatePresence();return 'ok'},
          presenceState:presence,
          async send(message){
            messages.push(message);
            for(const other of channels)if(other!==this){
              other.handlers.get(`broadcast:${message.event}`)?.({payload:structuredClone(message.payload)});
            }
            return 'ok';
          }};
        return channel;
      },
      from(){
        return {
          select(){return {eq(){return {async single(){return {data:{data:structuredClone(data)},error:null}}}}}},
          update(update){return {eq(){return {select(){return {async single(){
            data=structuredClone(update.data);writes.push(data);return {data:{id:'main'},error:null};
          }}}}}}}
        };
      },
      async removeChannel(channel){channels.delete(channel);updatePresence()}
    };
  }
  function disconnect(channel){channels.delete(channel);updatePresence()}
  function setTimer(fn,delay){const id=++nextTimer;timers.set(id,{fn,delay});if(delay===250)queueMicrotask(()=>{
    if(timers.has(id)){timers.delete(id);fn()}
  });return id}
  function clearTimer(id){timers.delete(id)}
  function runSaves(){
    for(const [id,timer] of [...timers])if(timer.delay===5000){timers.delete(id);timer.fn()}
  }
  return{createClient,channels,messages,writes,disconnect,setTimer,clearTimer,runSaves};
}

function peer(room,id,joinedAt,onShopAction,onOfferingRequest,onVisitorRitualRequest,onHostReady,onGarageCoopRequest,onVideoResearchRequest,onLexiconRequest,onVisionReactionRequest){
  const values=[],walls=[],poses=[],statuses=[],errors=[];let sequence=0;
  const sync=createWorldSync({createClient:room.createClient,now:()=>typeof joinedAt==='function'?joinedAt():joinedAt,
    makeId:()=>`${id}-${++sequence}`,
    setTimer:room.setTimer,clearTimer:room.clearTimer,
    onValue:(...args)=>values.push(args),onWall:(...args)=>walls.push(args),onPose:pose=>poses.push(pose),
    onStatus:status=>statuses.push(status),onError:error=>errors.push(error),onShopAction,onOfferingRequest,
    onVisitorRitualRequest,onHostReady,onGarageCoopRequest,onVideoResearchRequest,onLexiconRequest,onVisionReactionRequest});
  return{sync,values,walls,poses,statuses,errors};
}
async function settle(){for(let i=0;i<100;i++)await Promise.resolve()}

test('recorded Earth research synchronizes and reloads with producer-sized text and feed metadata',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  function section(start,end){
    const from=html.indexOf(start),to=html.indexOf(end,from);
    assert.ok(from>=0&&to>from);
    return html.slice(from,to);
  }
  const noop=()=>{};
  const context={earthResearch:[],personality:{},worldStore:{
    setItem:(name,value)=>host.sync.setValue(name,value)
  },console,submitBlipVocabulary:noop,renderEarthResearch:noop,personalityText:(value,max)=>value.slice(0,max),
  observePersonality:noop,refreshPersonality:noop,savePersonality:noop,increaseFamiliarity:noop,changeNeed:noop,
  renderNeeds:noop,saveNeeds:noop,thoughtBubble:{style:{}},log:noop,showToast:noop,createBlipBuild:noop,
  createGraffitiBuild:noop,postFileSave:noop,noteBlipRequestEvent:noop};
  runInNewContext([
    section('    function saveEarthResearch(){','    function renderEarthResearch(){'),
    section('    function alienInterpretation(title,extract){','    async function readCosmicFeed(){'),
    section('    function rememberBlipLink(preview){','    async function readLocalVideoSummary(videoId){')
  ].join('\n'),context);
  const title='T'.repeat(80);
  const interpretation=context.alienInterpretation(title,`${'S'.repeat(159)}.`);
  assert.ok(interpretation.length>240);
  context.recordEarthResearch({title,interpretation,source:'manual',time:'now',at:1});
  const feed={date:'2026-05-03',items:[
    {id:'event-one',title:'Sky survey',summary:'Astronomers mapped the sky.',kind:'on_this_day',year:1962},
    {id:'event-two',title:'Moonlight',summary:'The Moon reflects sunlight.',kind:'cosmic'}
  ]};
  context.recordEarthResearch(selectCosmicFeedResearch(feed,[],2));
  context.recordEarthResearch(selectCosmicFeedResearch(feed,['event-one'],3));
  context.recordEarthResearch({title:'Passing UFO Streak',interpretation:'A light crossed the sky.',
    source:'telescope',time:'now',at:4});
  context.rememberBlipLink({title:'L'.repeat(200),author:'A'.repeat(120),kind:'video'});
  await settle();
  assert.equal(host.errors.length,0);
  assert.equal(guest.errors.length,0);
  const value=guest.values.filter(([name])=>name==='underpassEarthResearch').at(-1)[1];
  const entries=JSON.parse(value);
  assert.equal(entries.length,5);
  assert.ok(entries[4].interpretation.length>240);
  assert.equal(entries[4].title.length,200);
  assert.equal(entries[1].feedDate,'2026-05-03');
  assert.equal(entries[2].feedDate,'');
  room.runSaves();await settle();
  assert.equal(room.writes.at(-1).values.underpassEarthResearch,value);
  const restored=peer(fakeRoom({walls:{},values:{underpassEarthResearch:value}}),'restored',100);
  assert.equal((await restored.sync.start()).values.underpassEarthResearch,value);

  for(const invalid of [
    {...entries[0],title:'x'.repeat(201)},
    {...entries[0],interpretation:'x'.repeat(513)},
    {...entries[1],feedId:'x'.repeat(101)},
    {...entries[1],feedKind:'unknown'},
    {...entries[1],feedDate:'not-a-date'},
    {...entries[0],at:-1}
  ]){
    const errors=host.errors.length;
    host.sync.setValue('underpassEarthResearch',JSON.stringify([invalid]));
    assert.equal(host.errors.length,errors+1);
    assert.match(host.errors.at(-1).message,/Invalid shared value: underpassEarthResearch/);
  }
});

test('guest video research requests reach only the elected host and reject invalid IDs',async()=>{
  const room=fakeRoom(),requests=[];
  const host=peer(room,'host',100,undefined,undefined,undefined,undefined,undefined,id=>requests.push(id));
  const guest=peer(room,'guest',200,undefined,undefined,undefined,undefined,undefined,()=>assert.fail('guest received request'));
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  assert.equal(guest.sync.requestVideoResearch('../not-a-video'),false);
  assert.equal(host.sync.requestVideoResearch('abcdefghijk'),false);
  assert.equal(guest.sync.requestVideoResearch('abcdefghijk'),true);
  await settle();
  assert.deepEqual(requests,['abcdefghijk']);
});

test('guest vision reactions send bounded text only to the host',async()=>{
  const room=fakeRoom(),reactions=[];
  const host=peer(room,'host',100,undefined,undefined,undefined,undefined,undefined,undefined,undefined,
    text=>reactions.push(text));
  const guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  assert.equal(host.sync.requestVisionReaction('The sky is bright.'),false);
  assert.equal(guest.sync.requestVisionReaction('bad\ntext'),false);
  assert.equal(guest.sync.requestVisionReaction('x'.repeat(241)),false);
  assert.equal(guest.sync.requestVisionReaction('The sky is bright.'),true);
  await settle();
  assert.deepEqual(reactions,['The sky is bright.']);
  const payload=room.messages.find(message=>message.event==='vision-reaction-request').payload;
  assert.deepEqual(Object.keys(payload).sort(),['sender','target','text']);
  assert.deepEqual(host.errors,[]);assert.deepEqual(guest.errors,[]);
});

test('guest vocabulary requests deliver only valid words to the host and sync its brain',async()=>{
  const room=fakeRoom(),brain=createBlipBrain(null,()=>.5),requests=[];
  let host;
  host=peer(room,'host',100,undefined,undefined,undefined,undefined,undefined,undefined,words=>{
    requests.push(words);
    brain.lexicon.push({word:words[0],definition:'A sky-sized invitation to wonder.',at:100});
    host.sync.setValue('underpassBlipBrain',JSON.stringify(brain));
  });
  const guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  assert.equal(host.sync.requestLexicon(['galaxy']),false);
  assert.equal(guest.sync.requestLexicon(['not a word']),false);
  assert.equal(guest.sync.requestLexicon(['galaxy','galaxy']),false);
  assert.equal(guest.sync.requestLexicon(['galaxy']),true);
  await settle();
  assert.deepEqual(requests,[['galaxy']]);
  const received=guest.values.filter(([name])=>name==='underpassBlipBrain').at(-1)?.[1];
  assert.equal(JSON.parse(received).lexicon[0].word,'galaxy');
  assert.deepEqual(host.errors,[]);assert.deepEqual(guest.errors,[]);
});

test('brain state is host authoritative, validated, and survives host handoff',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  const brain=createBlipBrain(null,()=>.5);
  const concept=chooseGraffitiConcept(brain,{rank:'King',mood:'curious',wonder:80,canTier:'cosmic'});
  recordBlipArtCompletion(brain,concept);brain.artMemory.totalMurals=2;brain.activeArtConcept=concept;
  brain.heartbeatAt=123456;brain.currentBpmLabel='ALERT · 96 BPM';
  brain.driveScores.curiosity=.82;brain.dailyBuffer=[{type:'rare-coin',text:'Found a £2 coin.',at:123450}];
  brain.coreBeliefs=[{id:'graff-shop',text:'Graff Shop: Feels welcoming.',score:3,at:123440}];
  brain.hobbies.streetArt.xp=35;brain.blipStanding=24;
  const value=JSON.stringify(brain);
  host.sync.setValue('underpassBlipBrain',value);await settle();
  assert.equal(guest.values.filter(([name])=>name==='underpassBlipBrain').at(-1)[1],value);
  assert.equal(JSON.parse(guest.values.filter(([name])=>name==='underpassBlipBrain').at(-1)[1]).artMemory.totalMurals,2);
  assert.equal(JSON.parse(guest.values.filter(([name])=>name==='underpassBlipBrain').at(-1)[1]).activeArtConcept.word,'NEBULA');
  const guestBrain=JSON.parse(guest.values.filter(([name])=>name==='underpassBlipBrain').at(-1)[1]);
  assert.equal(guestBrain.heartbeatAt,123456);
  assert.equal(guestBrain.currentBpmLabel,'ALERT · 96 BPM');
  assert.equal(guestBrain.driveScores.curiosity,.82);
  assert.equal(guestBrain.dailyBuffer[0].text,'Found a £2 coin.');
  assert.equal(guestBrain.coreBeliefs[0].text,'Graff Shop: Feels welcoming.');
  assert.equal(guestBrain.hobbies.streetArt.xp,35);
  assert.equal(guestBrain.blipStanding,24);
  brain.traits.catBondedVsLone=.8;
  guest.sync.setValue('underpassBlipBrain',JSON.stringify(brain));
  assert.equal(host.values.filter(([name])=>name==='underpassBlipBrain').length,0);
  const hostChannel=[...room.channels].find(channel=>channel.presence?.id==='host-1');
  hostChannel.handlers.get('broadcast:value')({payload:{sender:'guest-1',name:'underpassBlipBrain',value:JSON.stringify(brain)}});
  assert.match(host.errors.at(-1).message,/Only the host/);
  host.sync.setValue('underpassBlipBrain','{"version":1}');
  assert.match(host.errors.at(-1).message,/Invalid shared value/);
  await host.sync.setActive(false);await settle();
  assert.equal(guest.sync.isHost(),true);
  guest.sync.setValue('underpassBlipBrain',JSON.stringify(brain));await settle();
  room.runSaves();await settle();
  assert.equal(JSON.parse(room.writes.at(-1).values.underpassBlipBrain).traits.catBondedVsLone,.8);
  assert.equal(JSON.parse(room.writes.at(-1).values.underpassBlipBrain).artMemory.totalMurals,2);
  assert.equal(JSON.parse(room.writes.at(-1).values.underpassBlipBrain).driveScores.curiosity,.82);
});

test('reset-related progress syncs from the host and rejects guest mutations',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  const resetValues={
    underpassAlienBeacons:JSON.stringify({found:[]}),
    underpassRadioTransmissions:JSON.stringify([]),
    underpassBlipGraffitiProgress:JSON.stringify({xp:0,sessions:0,motifs:[],lastWall:null,placements:{east:[],west:[]}}),
    underpassSleepState:JSON.stringify({dreamCount:0,consolidations:0,lastSleepAt:0,dreamInspiredUntil:0})
  };
  for(const [name,value] of Object.entries(resetValues))host.sync.setValue(name,value);
  await settle();
  for(const [name,value] of Object.entries(resetValues)){
    assert.equal(guest.values.filter(([valueName])=>valueName===name).at(-1)[1],value);
    guest.sync.setValue(name,value.replace('[]','["guest-value"]'));
    assert.equal(host.values.filter(([valueName])=>valueName===name).length,0);
  }
  const hostChannel=[...room.channels].find(channel=>channel.presence?.id==='host-1');
  hostChannel.handlers.get('broadcast:value')({payload:{sender:'guest-1',
    name:'underpassAlienBeacons',value:JSON.stringify({found:[]})}});
  assert.match(host.errors.at(-1).message,/Only the host/);
});

test('guest offerings are validated and accepted into host-owned brain state',async()=>{
  const room=fakeRoom(),brain=createBlipBrain(null,()=>.5);
  let host,accepted=0;
  host=peer(room,'host',100,undefined,offering=>{
    accepted++;
    const queued=queueBlipOffering(brain,offering);
    if(queued)host.sync.setValue('underpassBlipBrain',JSON.stringify(brain));
    return queued;
  });

  const guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  const offering={id:'guest-note-1',kind:'note',label:'Guestbook note',text:'Good luck, Blip.',
    position:{x:1,y:0,z:2},createdAt:1000};
  assert.equal(guest.sync.requestOffering({...offering,extra:true}),false);
  assert.equal(host.sync.requestOffering(offering),false);
  assert.equal(guest.sync.requestOffering(offering),true);
  await settle();
  assert.equal(accepted,1);
  assert.deepEqual(brain.pendingOffering,{...offering,phase:'waiting',inspectUntil:0});
  const received=guest.values.filter(([name])=>name==='underpassBlipBrain').at(-1)?.[1];
  assert.deepEqual(JSON.parse(received).pendingOffering,brain.pendingOffering);
  room.runSaves();await settle();
  assert.deepEqual(JSON.parse(room.writes.at(-1).values.underpassBlipBrain).pendingOffering,brain.pendingOffering);
  assert.deepEqual(host.errors,[]);assert.deepEqual(guest.errors,[]);
});

test('visitor ritual signals are host mediated and the resulting brain state syncs to guests',async()=>{
  const room=fakeRoom(),brain=createBlipBrain(null,()=>.5);
  let accepted=0,host;
  host=peer(room,'host',100,undefined,undefined,ritual=>{
    accepted++;
    brain.visitorRitual[ritual].count++;
    brain.visitorRitual[ritual].lastAt=5000;
    host.sync.setValue('underpassBlipBrain',JSON.stringify(brain));
  });
  const guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  assert.equal(guest.sync.requestVisitorRitual('unknown'),false);
  assert.equal(host.sync.requestVisitorRitual('snapper'),false);
  assert.equal(guest.sync.requestVisitorRitual('snapper'),true);
  await settle();
  assert.equal(accepted,1);
  const received=guest.values.filter(([name])=>name==='underpassBlipBrain').at(-1)?.[1];
  assert.equal(JSON.parse(received).visitorRitual.snapper.count,1);
  assert.deepEqual(host.errors,[]);assert.deepEqual(guest.errors,[]);
});

test('garage co-op requests are validated and accepted only by the host; completion state persists',async()=>{
  const room=fakeRoom(),requests=[];
  const host=peer(room,'host',100,undefined,undefined,undefined,undefined,request=>requests.push(request));
  const guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  const request={panelId:'garage-door-3',point:{x:1,y:2,z:3},normal:{x:-1,y:0,z:0},
    uv:{x:.4,y:.5},color:'#e84862'};
  assert.equal(host.sync.requestGarageCoop(request),false);
  assert.equal(guest.sync.requestGarageCoop({...request,extra:true}),false);
  assert.equal(guest.sync.requestGarageCoop(request),true);
  await settle();
  assert.deepEqual(requests,[request]);
  const completed=JSON.stringify({version:1,completedDoors:[{id:'garage-door-3',at:5000}]});
  assert.equal(validGarageCoOpState(JSON.parse(completed)),true);
  host.sync.setValue('underpassGarageCoop',completed);await settle();
  assert.equal(guest.values.filter(([name])=>name==='underpassGarageCoop').at(-1)[1],completed);
  const count=host.values.filter(([name])=>name==='underpassGarageCoop').length;
  guest.sync.setValue('underpassGarageCoop',completed);
  assert.equal(host.values.filter(([name])=>name==='underpassGarageCoop').length,count);
  room.runSaves();await settle();
  assert.equal(room.writes.at(-1).values.underpassGarageCoop,completed);
  assert.deepEqual(host.errors,[]);assert.deepEqual(guest.errors,[]);
});

test('outgoing poses coalesce to the latest packet and wait until the channel is joined',async()=>{
  const room=fakeRoom(),host=peer(room,'pose-host',100);
  await host.sync.start();host.sync.activate();
  const channel=[...room.channels][0];
  channel.state='joining';
  host.sync.sendPose({blip:{x:1}});host.sync.sendPose({blip:{x:2}});host.sync.sendPose({blip:{x:3}});
  await settle();
  assert.equal(room.messages.some(message=>message.event==='pose'),false);
  channel.state='joined';channel.subscriber('SUBSCRIBED');
  await settle();
  const poses=room.messages.filter(message=>message.event==='pose');
  assert.equal(poses.length,1);
  assert.equal(poses[0].payload.pose.blip.x,3);
});

test('only public HTTP pages without a local save API enter online mode',()=>{
  assert.equal(isOnlineWorld({protocol:'https:',hostname:'powrzx.github.io'}),true);
  assert.equal(isOnlineWorld({protocol:'http:',hostname:'localhost'}),false);
  assert.equal(isOnlineWorld({protocol:'http:',hostname:'127.0.0.1'}),false);
  assert.equal(isOnlineWorld({protocol:'http:',hostname:'192.168.1.3'},true),false);
  assert.equal(isOnlineWorld({protocol:'file:',hostname:''}),false);
});

test('presence elects earliest client, replicates state and poses, saves, and fails over',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  await host.sync.start();host.sync.activate();
  await guest.sync.start();guest.sync.activate();await settle();
  assert.equal(host.sync.isHost(),true);assert.equal(guest.sync.isGuest(),true);
  const image=`data:image/webp;base64,${'a'.repeat(130000)}`;
  const panelImage='data:image/webp;base64,panel';
  guest.sync.setWall('east',image);
  guest.sync.setWall('garage',image);
  const panelIds=['garage-door-2','garage-door-3','garage-door-4',
    'garage-left-side','garage-right-side','garage-back-wall'];
  for(const panelId of panelIds)guest.sync.setWall(panelId,panelImage);
  guest.sync.setValue('underpassGuestbook','[{"name":"A","message":"Hello"}]');
  guest.sync.setValue('underpassGeminiKey','must-not-leak');
  guest.sync.setValue('underpassNeeds','{"energy":0}');
  const cat={x:0,y:0,z:0,yaw:0,bubble:null};
  const telemetry={action:'play',tell:'tail high · paws ready',
    drives:{energy:82,hunger:28,playfulness:82,curiosity:92,comfort:58},
    attention:{kind:'sight',label:'pigeons',until:10,x:1,z:2}};
  host.sync.sendPose({blip:{x:1,y:2,z:3,yaw:0,bubble:null,gait:'sprint',gaitReason:'jackpot'},
    cats:{Binx:{...cat,brain:telemetry},Chip:cat}});
  guest.sync.sendPose({blip:{x:9}});
  await settle();
  assert.deepEqual(host.walls.map(([side])=>side).sort(),['east','garage',...panelIds].sort());
  for(const [side,snapshot] of host.walls)assert.equal(snapshot,panelIds.includes(side)?panelImage:image,side);
  assert.deepEqual(host.values,[['underpassGuestbook','[{"name":"A","message":"Hello"}]']]);
  assert.equal(guest.poses.length,1);assert.equal(guest.poses[0].blip.x,1);
  assert.equal(guest.poses[0].blip.gait,'sprint');
  assert.equal(guest.poses[0].blip.gaitReason,'jackpot');
  assert.equal(guest.poses[0].cats.Binx.brain.attention.label,'pigeons');
  host.sync.sendPose({blip:{x:1,y:2,z:3,yaw:0,bubble:null,gait:'teleport'},
    cats:{Binx:cat,Chip:cat}});
  await settle();
  assert.equal(guest.poses.length,1);
  assert.match(guest.errors.at(-1).message,/Invalid shared character state/);
  host.sync.sendPose({blip:{x:1,y:2,z:3,yaw:0,bubble:null},cats:{
    Binx:{...cat,brain:{...telemetry,drives:{...telemetry.drives,energy:101}}},Chip:cat
  }});
  await settle();
  assert.match(guest.errors.at(-1).message,/Invalid shared character state/);
  host.sync.sendPose({blip:{x:1,y:2,z:3,yaw:0,bubble:null},cats:{
    Binx:{...cat,bubble:'MRROOW!'},Chip:cat
  }});
  await settle();
  assert.match(guest.errors.at(-1).message,/Invalid shared character state/);
  assert.equal(room.messages.some(message=>JSON.stringify(message).includes('must-not-leak')),false);
  assert.ok(room.messages.filter(message=>message.event==='wall').length>=3);
  room.runSaves();await settle();
  assert.equal(room.writes.at(-1).walls.east,image);
  assert.equal(room.writes.at(-1).walls.garage,image);
  for(const panelId of panelIds)assert.equal(room.writes.at(-1).walls[panelId],panelImage);
  assert.equal(room.writes.at(-1).values.underpassGuestbook,'[{"name":"A","message":"Hello"}]');
  assert.deepEqual(guest.walls.map(([side])=>side).sort(),['east','garage',...panelIds].sort());
  for(const [side,snapshot] of guest.walls)assert.equal(snapshot,panelIds.includes(side)?panelImage:image,side);
  room.disconnect([...room.channels][0]);await settle();
  assert.equal(guest.sync.isHost(),true);
  room.runSaves();await settle();
  assert.equal(room.writes.at(-1).walls.east,image);
  assert.equal(room.writes.at(-1).walls.garage,image);
  for(const panelId of panelIds)assert.equal(room.writes.at(-1).walls[panelId],panelImage);
  assert.deepEqual(host.errors,[]);assert.equal(guest.errors.length,3);
});

test('a late joiner receives the host’s unsaved wall and values',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  await host.sync.start();host.sync.activate();
  const image='data:image/webp;base64,latest';
  host.sync.setWall('west',image);host.sync.setValue('underpassBoomboxTrack','mute');
  await settle();
  await guest.sync.start();guest.sync.activate();await settle();
  assert.deepEqual(guest.walls,[['west',image]]);
  assert.deepEqual(guest.values,[['underpassBoomboxTrack','mute']]);
});

test('legacy music unlocks, selections and discoveries are removed from shared state',async()=>{
  const retired={id:'music:wrong-side-da-tracks',label:'Old track',opinion:'Old discovery'};
  const keep={id:'other',label:'Other',opinion:'Keep'};
  const room=fakeRoom({walls:{},values:{
    underpassWrongSideTrack:'true',underpassBoomboxTrack:'artifacts',
    underpassAlienMemory:JSON.stringify({familiarity:22,learned:[retired,keep]}),
    underpassDiary:JSON.stringify([{time:'1',text:'New Track Discovered — Artifacts - Wrong Side of da Tracks (cassette-tape).'},
      {time:'2',text:'A different memory'}]),otherFeature:'keep'
  }});
  const host=peer(room,'host',100),guest=peer(room,'guest',200);
  const initial=await host.sync.start();host.sync.activate();
  assert.equal(initial.values.underpassBoomboxTrack,'playlist');
  assert.deepEqual(JSON.parse(initial.values.underpassAlienMemory).learned,[keep]);
  assert.deepEqual(JSON.parse(initial.values.underpassDiary),[{time:'2',text:'A different memory'}]);
  await guest.sync.start();guest.sync.activate();await settle();
  guest.sync.setValue('underpassBoomboxTrack','artifacts');await settle();
  assert.equal(host.values.filter(([name])=>name==='underpassBoomboxTrack').at(-1)[1],'playlist');
  room.runSaves();await settle();
  const saved=room.writes.at(-1).values;
  assert.equal(saved.underpassWrongSideTrack,undefined);
  assert.equal(saved.underpassBoomboxTrack,'playlist');
  assert.equal(saved.otherFeature,'keep');
});

test('host serializes guest spray purchases and synchronizes money, paint and glow',async()=>{
  const room=fakeRoom();let cash=450,level=0,tier='starter',host;
  host=peer(room,'host',100,action=>{
    if(action.type!=='spray'||action.id!=='cosmic'||cash<450)return{ok:false,message:'Insufficient change'};
    cash-=450;level=100;tier='cosmic';
    host.sync.setValue('underpassShopState',JSON.stringify({pence:cash,purchases:[],paintLevel:level,canTier:tier}));
    return{ok:true,message:'Bought Cosmic Glow'};
  });

  const first=peer(room,'first',200),second=peer(room,'second',300);
  for(const client of [host,first,second]){await client.sync.start();client.sync.activate()}
  const results=await Promise.all([
    first.sync.requestShopAction({type:'spray',id:'cosmic'}),
    second.sync.requestShopAction({type:'spray',id:'cosmic'})
  ]);
  assert.deepEqual(results.map(result=>result.ok),[true,false]);
  assert.equal(cash,0);
  first.sync.setValue('underpassShopState',JSON.stringify({pence:999,purchases:[],paintLevel:100,canTier:'pro'}));
  host.sync.setWall('glow-east','data:image/webp;base64,glow');
  await settle();
  for(const guest of [first,second]){
    const state=JSON.parse(guest.values.filter(([name])=>name==='underpassShopState').at(-1)[1]);
    assert.deepEqual(state,{pence:0,purchases:[],paintLevel:100,canTier:'cosmic'});
    assert.deepEqual(guest.walls.at(-1),['glow-east','data:image/webp;base64,glow']);
  }
  room.runSaves();await settle();
  assert.equal(JSON.parse(room.writes.at(-1).values.underpassShopState).pence,0);
  assert.equal(room.writes.at(-1).walls['glow-east'],'data:image/webp;base64,glow');
});

test('shared pickups serialize competing collection, preserve note kinds, survive late joins, and transfer to the new host',async()=>{
  const room=fakeRoom(),item={id:'coin-1',anchor:'flats',value:200,kind:'coin',x:1,y:.08,z:2};
  let state={pence:0,purchases:[],currency:{version:1,nextSpawnAt:50000,recent:[],items:[item]}};
  let host,first,second;
  const collect=owner=>action=>{
    if(action.type!=='coin')return{ok:false,message:'Unknown'};
    if(owner!==host)state=JSON.parse(owner.values.filter(([name])=>name==='underpassShopState').at(-1)[1]);
    const pickup=state.currency.items.find(entry=>entry.id===action.id);
    if(!pickup)return{ok:false,message:'Already collected'};
    state={...state,pence:state.pence+pickup.value,currency:{...state.currency,
      recent:[...state.currency.recent,pickup.anchor].slice(-3),
      items:state.currency.items.filter(entry=>entry.id!==pickup.id)}};
    owner.sync.setValue('underpassShopState',JSON.stringify(state));
    return{ok:true,message:'Collected'};
  };
  host=peer(room,'host',100,action=>collect(host)(action));
  first=peer(room,'first',200,action=>collect(first)(action));
  second=peer(room,'second',300,action=>collect(second)(action));
  for(const client of [host,first,second]){await client.sync.start();client.sync.activate()}
  host.sync.setValue('underpassShopState',JSON.stringify(state));
  const results=await Promise.all([
    first.sync.requestShopAction({type:'coin',id:item.id},'first-request'),
    second.sync.requestShopAction({type:'coin',id:item.id},'second-request')
  ]);
  assert.deepEqual(results.map(result=>result.ok),[true,false]);
  assert.equal((await first.sync.requestShopAction({type:'coin',id:item.id},'first-request')).ok,true);
  assert.equal(state.pence,200);assert.equal(state.currency.items.length,0);
  state={...state,currency:{...state.currency,items:[{...item,id:'note',anchor:'shop',value:500,kind:'note'}]}};
  host.sync.setValue('underpassShopState',JSON.stringify(state));
  const late=peer(room,'late',400);
  await late.sync.start();late.sync.activate();await settle();
  const lateItem=JSON.parse(late.values.filter(([name])=>name==='underpassShopState').at(-1)[1]).currency.items[0];
  assert.equal(lateItem.id,'note');assert.equal(lateItem.kind,'note');assert.equal(lateItem.value,500);
  room.disconnect([...room.channels][0]);await settle();
  assert.equal(first.sync.isHost(),true);
  assert.equal((await second.sync.requestShopAction({type:'coin',id:'note'})).ok,true);
  assert.equal(state.pence,700);assert.equal(state.currency.items.length,0);
  room.runSaves();await settle();
  assert.equal(JSON.parse(room.writes.at(-1).values.underpassShopState).pence,700);
  assert.deepEqual(first.errors,[]);assert.deepEqual(second.errors,[]);
});

test('host merges simultaneous guestbook posts and orders competing wall snapshots',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),first=peer(room,'first',200),second=peer(room,'second',300);
  for(const client of [host,first,second]){await client.sync.start();client.sync.activate()}
  await settle();
  first.sync.setValue('underpassGuestbook',JSON.stringify([{id:'first-entry',name:'A',message:'Hi'}]));
  second.sync.setValue('underpassGuestbook',JSON.stringify([{id:'second-entry',name:'B',message:'Hi'}]));
  first.sync.setWall('east','data:image/webp;base64,first');
  second.sync.setWall('east','data:image/webp;base64,second');
  await settle();
  const guestbooks=[host,first,second].map(client=>JSON.parse(client.values.filter(([name])=>name==='underpassGuestbook').at(-1)[1]));
  for(const entries of guestbooks)assert.deepEqual(entries.map(entry=>entry.id),['first-entry','second-entry']);
  const latest=[host,first,second].map(client=>client.walls.at(-1)[1]);
  assert.deepEqual(latest,['data:image/webp;base64,second','data:image/webp;base64,second','data:image/webp;base64,second']);
});

test('a guest submits only its new guestbook entry, not its stale history',async()=>{
  const entries=Array.from({length:40},(_,i)=>({id:`entry-${i}`,name:'A',message:'Hi'}));
  const room=fakeRoom({walls:{},values:{underpassGuestbook:JSON.stringify(entries)}}),
    host=peer(room,'host',100),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  host.sync.setValue('underpassGuestbook',JSON.stringify([...entries.slice(1),{id:'new-host',name:'B',message:'Hi'}]));
  guest.sync.setValue('underpassGuestbook',JSON.stringify([...entries.slice(1),{id:'new-guest',name:'C',message:'Hi'}]));
  await settle();
  const result=JSON.parse(host.values.filter(([name])=>name==='underpassGuestbook').at(-1)[1]);
  assert.deepEqual(result.map(entry=>entry.id),[...entries.slice(2).map(entry=>entry.id),'new-host','new-guest']);
});

test('a hidden host saves pending changes and yields to a visible peer',async()=>{
  let time=100;
  const room=fakeRoom(),host=peer(room,'host',()=>time),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  host.sync.setValue('underpassBoomboxTrack','mute');
  await host.sync.setActive(false);
  assert.equal(guest.sync.isHost(),true);
  assert.equal(room.writes.at(-1).values.underpassBoomboxTrack,'mute');
  time=300;
  await host.sync.setActive(true);await settle();
  assert.equal(guest.sync.isHost(),true);
  assert.equal(host.sync.isGuest(),true);
  assert.deepEqual(host.errors,[]);
});

test('saving shared fields preserves unrelated data already present in the row',async()=>{
  const room=fakeRoom({other:{keep:true},walls:{},values:{anotherFeature:'private'}}),host=peer(room,'host',100);
  const initial=await host.sync.start();host.sync.activate();
  assert.equal(initial.values.anotherFeature,undefined);
  host.sync.setValue('underpassBoomboxTrack','mute');room.runSaves();await settle();
  assert.deepEqual(room.writes.at(-1).other,{keep:true});
  assert.equal(room.writes.at(-1).values.anotherFeature,'private');
  assert.equal(room.messages.some(message=>JSON.stringify(message).includes('private')),false);
});

test('a saved private API key prevents joining and is never rebroadcast or overwritten',async()=>{
  const room=fakeRoom({walls:{},values:{underpassGeminiKey:'private'}}),host=peer(room,'host',100);
  await assert.rejects(host.sync.start(),/private key/);
  assert.equal(room.messages.length,0);assert.equal(room.writes.length,0);
});

test('a denied save is reported and retried instead of being treated as successful',async()=>{
  const room=fakeRoom(),baseCreateClient=room.createClient;
  room.createClient=(...args)=>{
    const client=baseCreateClient(...args),baseFrom=client.from;
    client.from=(...fromArgs)=>{
      const table=baseFrom(...fromArgs);
      table.update=()=>({eq:()=>({select:()=>({single:async()=>({data:null,error:new Error('RLS denied update')})})})});
      return table;
    };
    return client;
  };
  const host=peer(room,'host',100),previousError=console.error;
  console.error=()=>{};
  try{
    await host.sync.start();host.sync.activate();
    host.sync.setValue('underpassBoomboxTrack','mute');
    room.runSaves();await settle();
    assert.match(host.errors[0].message,/RLS denied/);
    room.runSaves();await settle();
    assert.equal(host.errors.length,2);
  }finally{console.error=previousError}
});

test('remote actors interpolate along the shortest rotation and reject invalid positions',()=>{
  const actor={position:{x:0,y:0,z:0},rotation:{y:Math.PI-.1}};
  assert.equal(interpolateWorldActor(actor,{x:10,y:2,z:-3,yaw:-Math.PI+.1},.1),true);
  assert.ok(actor.position.x>0&&actor.position.x<10);
  assert.ok(actor.rotation.y>Math.PI-.1);
  assert.equal(interpolateWorldActor(actor,{x:NaN,y:0,z:0,yaw:0},.1),false);
  const walking={position:{x:0,y:0,z:0},rotation:{y:0}};
  const sprinting={position:{x:0,y:0,z:0},rotation:{y:0}};
  interpolateWorldActor(walking,{x:2,y:0,z:0,yaw:0,gait:'walk'},.1);
  interpolateWorldActor(sprinting,{x:2,y:0,z:0,yaw:0,gait:'sprint'},.1);
  assert.ok(sprinting.position.x>walking.position.x&&sprinting.position.x<2);
});

test('shared graffiti requests WebP and reports unsupported encoders',()=>{
  assert.equal(captureSharedGraffiti({toDataURL:(type,quality)=>{
    assert.equal(type,'image/webp');assert.equal(quality,.8);return 'data:image/webp;base64,test';
  }}),'data:image/webp;base64,test');
  assert.throws(()=>captureSharedGraffiti({toDataURL:()=> 'data:image/png;base64,test'}),/WebP/);
});
