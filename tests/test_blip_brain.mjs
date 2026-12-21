import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {createBlipBrain,validBlipBrain,validOrbitalTelemetry,createOrbitalTelemetryMonitor,
  scoreBlipActions,planBlipGoal,advanceBlipGoal,blipGoalDescription,
  recordBlipZoneVisit,recordBlipCoinFind,chooseLuckyCoinZone,recordBlipMusicExposure,recordBlipEpisode,
  blipKnownZoneName,
  recordBlipSprayUse,summarizeBlipLearning,BLIP_MEMORY_ZONES,chooseGraffitiConcept,recordBlipArtCompletion,
  recordBlipCoOpGarageMural,
  resetBlipMind,recordBlipHobbySession,blipHobbyLevel,blipStandingTier,queueBlipOffering,
  resolveBlipOffering,validPendingOffering,updateBlipBrainTelemetry,updateBlipCoreBeliefs,
  favoriteBlipMusicTrack,recordBlipWeatherExperience,updateBlipAttentionSpotlight,triggerDaydream,
  recordBlipVisitorRitual,blipVisitorGreeting,BLIP_BUILDING_NAMES,initializeBlipBuildingMemory,
  detectNewWorldStructures,BLIP_GEMINI_TOOL_DECLARATIONS,buildGeminiCognitiveSnapshot,geminiCooldownMs,
  observeBlipBuilding,simulateBlipOfflineTime,wikipediaSummaryEndpoint,isWikipediaSummary}=
  await import(`data:text/javascript;base64,${source.toString('base64')}`);
const input=(changes={})=>({needs:{energy:80,fullness:80,wonder:70,joy:70,calm:80},
  paintLevel:100,pocketChange:0,nightBlend:0,weather:'clear',canBuyFood:false,hasCats:true,canPaint:true,...changes});

test('orbital telemetry polls only the host, validates snapshots, and retains the last reading offline',async()=>{
  let time=2_000_000_000_000,host=false,requests=0;
  const brain=createBlipBrain(null,()=>.5),updates=[],errors=[],timers=new Map();
  const payload=()=>({latitude:51.6,longitude:-1.25,altitude:418.2,velocity:27650,timestamp:time/1000});
  let result=payload();
  const monitor=createOrbitalTelemetryMonitor({getBrain:()=>brain,hasAuthority:()=>host,now:()=>time,
    setTimer:fn=>{const id=Symbol();timers.set(id,fn);return id},clearTimer:id=>timers.delete(id),
    fetchTelemetry:async(url,options)=>{
      requests++;
      assert.equal(url,'https://'+'api.wheretheiss.at/v1/satellites/25544');
      assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');
      if(result instanceof Error)throw result;
      return {ok:true,json:async()=>result};
    },onUpdate:value=>updates.push(value),onError:error=>errors.push(error)});
  monitor.update();assert.equal(requests,0);
  host=true;monitor.update();await new Promise(setImmediate);
  assert.equal(requests,1);assert.equal(updates.length,1);
  assert.equal(brain.orbitalTelemetry.altitude,418.2);
  assert.equal(validOrbitalTelemetry(brain.orbitalTelemetry),true);
  assert.deepEqual(createBlipBrain(JSON.parse(JSON.stringify(brain))).orbitalTelemetry,brain.orbitalTelemetry);
  assert.equal(validBlipBrain({...brain,orbitalTelemetry:{...brain.orbitalTelemetry,latitude:91}}),false);
  time+=899999;monitor.update();assert.equal(requests,1);
  time++;result=new Error('offline');monitor.update();await new Promise(setImmediate);
  assert.equal(requests,2);assert.equal(errors.length,1);assert.equal(updates.length,1);
  assert.equal(brain.orbitalTelemetry.altitude,418.2);
  monitor.update();assert.equal(requests,2);
  time+=900000;result={...payload(),velocity:'27650'};monitor.update();await new Promise(setImmediate);
  assert.equal(errors.length,2);assert.equal(updates.length,1);
  time+=900000;result=payload();monitor.update();await new Promise(setImmediate);
  assert.equal(updates.length,2);assert.equal(timers.size,0);
  assert.equal(resetBlipMind(()=>.5).orbitalTelemetry,null);
});

test('orbital requests cannot update a former host or a reset brain',async()=>{
  let host=true,brain=createBlipBrain(null,()=>.5),resolveRequest;
  const time=2_000_000_000_000,updates=[],errors=[];
  const monitor=createOrbitalTelemetryMonitor({getBrain:()=>brain,hasAuthority:()=>host,now:()=>time,
    fetchTelemetry:()=>new Promise(resolve=>{resolveRequest=resolve}),
    onUpdate:value=>updates.push(value),onError:error=>errors.push(error)});
  const reply=()=>resolveRequest({ok:true,json:async()=>({
    latitude:0,longitude:0,altitude:420,velocity:27600,timestamp:time/1000
  })});
  monitor.update();host=false;monitor.invalidate();reply();await new Promise(setImmediate);
  assert.equal(brain.orbitalTelemetry,null);assert.equal(updates.length,0);
  host=true;monitor.update();brain=createBlipBrain(null,()=>.5);reply();await new Promise(setImmediate);
  assert.equal(brain.orbitalTelemetry,null);assert.equal(updates.length,0);assert.equal(errors.length,0);
});

test('orbital polling times out and rejects stale or repeated observations',async()=>{
  let time=2_000_000_000_000,timer,signal,mode='timeout',updates=0;
  const brain=createBlipBrain(null,()=>.5),errors=[];
  const monitor=createOrbitalTelemetryMonitor({getBrain:()=>brain,hasAuthority:()=>true,now:()=>time,
    setTimer:fn=>{timer=fn;return 1},clearTimer:()=>{},
    fetchTelemetry:async(url,options)=>{
      signal=options.signal;
      if(mode==='timeout')return new Promise(()=>{});
      return {ok:true,json:async()=>({latitude:0,longitude:0,altitude:420,velocity:27600,
        timestamp:mode==='stale'?(time-301000)/1000:time/1000})};
    },onUpdate:()=>updates++,onError:error=>errors.push(error)});
  monitor.update();timer();await new Promise(setImmediate);
  assert.equal(signal.aborted,true);assert.match(errors[0].message,/timed out/);
  time+=900000;mode='stale';monitor.update();await new Promise(setImmediate);
  assert.match(errors[1].message,/not current/);assert.equal(brain.orbitalTelemetry,null);
  time+=900000;mode='fresh';monitor.update();await new Promise(setImmediate);
  assert.equal(updates,1);
  const observed=brain.orbitalTelemetry.observedAt;
  time=observed+1000;brain.orbitalTelemetry.receivedAt=time-900000;
  const repeat=createOrbitalTelemetryMonitor({getBrain:()=>brain,hasAuthority:()=>true,now:()=>time,
    fetchTelemetry:async()=>({ok:true,json:async()=>({latitude:0,longitude:0,altitude:420,velocity:27600,
      timestamp:observed/1000})}),onUpdate:()=>updates++,onError:error=>errors.push(error)});
  repeat.update();await new Promise(setImmediate);
  assert.equal(updates,1);assert.equal(errors.length,2);
  assert.equal(brain.orbitalTelemetry.observedAt,observed);
});

test('Wikipedia archive uses an encoded REST summary path and rejects missing summaries',()=>{
  assert.equal(wikipediaSummaryEndpoint('  C++ / space  '),
    'https://en.wikipedia.org/api/rest_v1/page/summary/C%2B%2B%20%2F%20space');
  assert.throws(()=>wikipediaSummaryEndpoint(''),/must contain/);
  assert.throws(()=>wikipediaSummaryEndpoint('x'.repeat(81)),/must contain/);
  assert.equal(isWikipediaSummary({title:'Moon',extract:'Earth satellite.'}),true);
  assert.equal(isWikipediaSummary({title:'Moon',description:'Earth satellite.'}),true);
  assert.equal(isWikipediaSummary({title:'Not found',extract:'No article.'}),false);
  assert.equal(isWikipediaSummary({
    type:'https://mediawiki.org/wiki/HyperSwitch/errors/not_found',title:'Moon',extract:''
  }),false);
  assert.equal(isWikipediaSummary({title:'Moon'}),false);
});

test('brain chooses urgent rest, affordable restocking, or food scavenging from live needs',()=>{
  const brain=createBlipBrain(null,()=>.5);
  assert.equal(planBlipGoal(brain,input({paintLevel:0,pocketChange:250}),()=>0).goal,'restock');
  assert.equal(brain.activeGoalPlan.index,1);
  assert.equal(planBlipGoal(brain,input({paintLevel:0,pocketChange:0,needs:{energy:10,fullness:80,wonder:70,joy:70,calm:80}}),()=>0).goal,'rest');
  assert.equal(planBlipGoal(brain,input({needs:{energy:80,fullness:10,wonder:70,joy:70,calm:80}}),()=>0).goal,'forage_food');
  const day=scoreBlipActions(brain,input()).paint;
  brain.traits.nocturnalVsDay=.9;
  assert.ok(scoreBlipActions(brain,input({nightBlend:1})).paint>day);
  assert.ok(scoreBlipActions(brain,input({weather:'rain'})).explore<scoreBlipActions(brain,input()).explore);
});

test('low joy or wonder makes the paid arcade a Blip goal only when he can afford it',()=>{
  const brain=createBlipBrain(null,()=>.5);
  const arcadeInput=input({pocketChange:50,arcadeAvailable:true,
    needs:{energy:80,fullness:80,wonder:30,joy:25,calm:80}});
  const plan=planBlipGoal(brain,arcadeInput,()=>0);
  assert.equal(plan.goal,'arcade');
  assert.deepEqual(plan.steps,['travel_arcade','play_arcade']);
  assert.match(blipGoalDescription(brain),/Walk to the arcade cabinet/);
  assert.equal(advanceBlipGoal(brain,'travel_arcade'),true);
  assert.equal(advanceBlipGoal(brain,'play_arcade'),true);
  assert.equal(brain.activeGoalPlan,null);
  assert.equal(scoreBlipActions(brain,{...arcadeInput,pocketChange:49}).arcade,-Infinity);
});

test('launderette is a paid Blip goal only for low calm or recent heavy painting',()=>{
  const brain=createBlipBrain(null,()=>.5);
  const laundryInput=input({pocketChange:50,launderetteAvailable:true,laundryReady:true,hasCats:false,canPaint:false,
    needs:{energy:80,fullness:80,wonder:70,joy:70,calm:20}});
  const plan=planBlipGoal(brain,laundryInput,()=>0);
  assert.equal(plan.goal,'launderette');
  assert.deepEqual(plan.steps,['travel_launderette','wash_launderette']);
  assert.equal(scoreBlipActions(brain,{...laundryInput,pocketChange:49}).launderette,-Infinity);
  assert.equal(scoreBlipActions(brain,{...laundryInput,laundryReady:false}).launderette,-Infinity);
  const calmNeeds={...laundryInput.needs,calm:80};
  assert.equal(scoreBlipActions(brain,{...laundryInput,needs:calmNeeds}).launderette,-Infinity);
  assert.ok(Number.isFinite(scoreBlipActions(brain,{...laundryInput,needs:calmNeeds,paintedHeavily:true}).launderette));
});

test('Estate Pond is a discoverable curiosity goal with a nickname, learned name, and daily memory',()=>{
  const brain=createBlipBrain(null,()=>.5);
  const pondInput=input({hasCats:false,canPaint:false,mood:'curious',estatePondAvailable:true,
    needs:{energy:80,fullness:80,wonder:70,joy:70,calm:80}});
  assert.ok(Number.isFinite(scoreBlipActions(brain,pondInput).pond_gazing));
  const plan=planBlipGoal(brain,pondInput,()=>0);
  assert.equal(plan.goal,'pond_gazing');
  assert.deepEqual(plan.steps,['travel_pond','pond_gaze']);
  assert.match(blipGoalDescription(brain),/Estate Pond ducks/);
  assert.equal(advanceBlipGoal(brain,'travel_pond'),true);
  assert.equal(advanceBlipGoal(brain,'pond_gaze'),true);
  assert.equal(brain.activeGoalPlan,null);

  const firstSight=observeBlipBuilding(brain,'estate-pond',{at:1000});
  assert.equal(firstSight.nickname,'Captured Sky-Puddle');
  const learned=observeBlipBuilding(brain,'estate-pond',{at:22000,earthFamiliarity:65});
  assert.equal(learned.realName,'Estate Pond');
  assert.equal(blipKnownZoneName(brain,'estate-pond'),'Estate Pond');
  assert.equal(recordBlipEpisode(brain,'estate-pond',
    'Watched floating earth-birds drift through a captured patch of sky.',30000),true);
  assert.ok(brain.dailyBuffer.some(entry=>entry.text.includes('floating earth-birds')));
});

test('arcade utility responds to cabinet attention, paint savings, and recent play',()=>{
  const brain=createBlipBrain(null,()=>.5);
  const baseline=input({pocketChange:100,arcadeAvailable:true,now:1000,
    needs:{energy:80,fullness:80,wonder:45,joy:45,calm:80}});
  const unseen=scoreBlipActions(brain,baseline).arcade;
  const seen=scoreBlipActions(brain,{...baseline,position:{x:4,z:2},
    attentionFocus:{kind:'eyeing',label:'Retro Arcade cabinet screen',x:5,z:2,until:2000}}).arcade;
  assert.ok(seen>unseen);

  const creative=createBlipBrain(null,()=>.5);
  creative.drives.creativeUrge=.9;creative.traits.boldVsMethodicalPainter=.9;
  const savingInput=input({paintLevel:0,pocketChange:400,arcadeAvailable:true,
    needs:{energy:80,fullness:80,wonder:30,joy:30,calm:80}});
  const saveScore=scoreBlipActions(creative,savingInput).arcade;
  creative.drives.creativeUrge=.3;
  const splurgeScore=scoreBlipActions(creative,savingInput).arcade;
  assert.ok(saveScore<splurgeScore);

  const satiated=createBlipBrain(null,()=>.5);
  satiated.episodeCooldowns['arcade-play']=1000;
  const justPlayed=scoreBlipActions(satiated,{...baseline,arcadeAvailable:true,pocketChange:100,now:1000}).arcade;
  const noveltyReturned=scoreBlipActions(satiated,{...baseline,arcadeAvailable:true,pocketChange:100,
    now:1000+15*60*1000}).arcade;
  assert.ok(justPlayed<noveltyReturned);
});

test('a saved cosmic plan advances only on successful matching steps and reinforces completed habits',()=>{
  const brain=createBlipBrain(null,()=>.5);
  brain.traits.boldVsMethodicalPainter=.7;brain.drives.creativeUrge=.8;
  const plan=planBlipGoal(brain,input({paintLevel:0,pocketChange:0}),()=>0);
  assert.equal(plan.goal,'restock');assert.equal(plan.targetPence,450);
  assert.match(blipGoalDescription(brain),/£4\.50/);
  const restored=createBlipBrain(JSON.parse(JSON.stringify(brain)));
  assert.equal(advanceBlipGoal(restored,'restock'),false);
  assert.equal(restored.activeGoalPlan.index,0);
  for(const step of ['scavenge','restock','travel_paint'])assert.equal(advanceBlipGoal(restored,step),true);
  assert.equal(restored.traits.boldVsMethodicalPainter,.7);
  assert.equal(advanceBlipGoal(restored,'paint',{boldPaint:true}),true);
  assert.equal(restored.activeGoalPlan,null);
  assert.ok(restored.traits.boldVsMethodicalPainter>.7);
  assert.ok(restored.drives.creativeUrge<.8);
});

test('offline catch-up rotates over all six estate zones and completes learned building names',()=>{
  const brain=createBlipBrain(null,()=>.5),from=1_000_000_000;
  assert.deepEqual(simulateBlipOfflineTime(brain,{from,to:from+4*60*1000}),[]);
  const events=simulateBlipOfflineTime(brain,{from,to:from+24*60*60*1000,random:()=>0});
  assert.equal(events.length,18);
  assert.equal(new Set(events.map(event=>event.zoneId)).size,6);
  for(const id of Object.keys(BLIP_BUILDING_NAMES).filter(id=>id!=='estate-pond')){
    const memory=brain.spatialMemory[id];
    assert.equal(memory.visits,3,id);
    assert.equal(memory.discovered,true,id);
    assert.equal(memory.nameLearned,true,id);
    assert.equal(memory.knownName,BLIP_BUILDING_NAMES[id].realName,id);
  }
  assert.ok(events.some(event=>event.text.startsWith('Aha!')));
  assert.equal(validBlipBrain(brain),true);
  const longEvents=simulateBlipOfflineTime(createBlipBrain(null,()=>.5),{
    from,to:from+72*60*60*1000,random:()=>0
  });
  assert.ok(longEvents[0].at>=from+48*60*60*1000);
});

test('invalid saved traits and altered plan sequences are rejected',()=>{
  const brain=createBlipBrain(null,()=>.5);
  brain.traits.catBondedVsLone=2;
  assert.equal(validBlipBrain(brain),false);
  assert.throws(()=>createBlipBrain(brain),/Invalid Blip brain/);
  const valid=createBlipBrain(null,()=>.5);
  planBlipGoal(valid,input({paintLevel:0,pocketChange:0}),()=>0);
  valid.activeGoalPlan.steps[0]='paint';
  assert.equal(validBlipBrain(valid),false);
});

test('partial saved brains gain missing defaults without losing learned memories',()=>{
  const saved=createBlipBrain(null,()=>.5);
  saved.spatialMemory.flats.visits=12;
  saved.hobbies.urbanScavenging.xp=23;
  saved.dailyBuffer.push({type:'rare-coin',text:'A shiny discovery.',at:1000});
  delete saved.spatialMemory['estate-pond'];
  delete saved.hobbies.urbanScavenging.sessions;
  delete saved.lexicon;
  const restored=createBlipBrain(saved,()=>.5);
  assert.equal(validBlipBrain(restored),true);
  assert.equal(restored.spatialMemory.flats.visits,12);
  assert.equal(restored.spatialMemory['estate-pond'].knownName,'Captured Sky-Puddle');
  assert.equal(restored.hobbies.urbanScavenging.xp,23);
  assert.equal(restored.hobbies.urbanScavenging.sessions,0);
  assert.equal(restored.dailyBuffer[0].text,'A shiny discovery.');
  assert.deepEqual(restored.lexicon,[]);
  assert.equal(saved.spatialMemory['estate-pond'],undefined);
  const partial=createBlipBrain({traits:{curiousVsCautious:.9}},()=>.5);
  assert.equal(partial.traits.curiousVsCautious,.9);
  assert.equal(validBlipBrain(partial),true);
  for(const invalid of [42,'brain',[],{version:99},{traits:{curiousVsCautious:2}}]){
    assert.throws(()=>createBlipBrain(invalid,()=>.5),/Invalid Blip brain/);
  }
});

test('corrupt saved brains fall back without aborting startup or overwriting the save',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const toastStart=html.indexOf('    let toastTimer=null;const toastQueue=[];');
  const toastEnd=html.indexOf('    const topHud=',toastStart);
  const loadStart=html.indexOf("    try{\n      const savedBrain=worldStore.getItem('underpassBlipBrain');");
  const loadEnd=html.indexOf('    const ownsBlipBrain=',loadStart);
  assert.ok(toastStart>=0&&toastEnd>toastStart&&loadStart>toastEnd&&loadEnd>loadStart);
  for(const payload of ['{','null','42']){
    const warnings=[],errors=[];
    const context={createBlipBrain,worldStore:{getItem:()=>payload},
      document:{querySelector:()=>null},console:{warn:(...args)=>warnings.push(args),error:(...args)=>errors.push(args)}};
    runInNewContext(`
      ${html.slice(toastStart,toastEnd)}
      let blipBrain,brainReadFailed=false;
      ${html.slice(loadStart,loadEnd)}
      globalThis.result={blipBrain,brainReadFailed};
    `,context);
    assert.equal(context.result.brainReadFailed,true);
    assert.equal(validBlipBrain(context.result.blipBrain),true);
    assert.equal(errors.length,1);
    assert.equal(warnings.length,1);
  }
});

test('legacy brain saves migrate and spatial/musical memories rank learned favorites',()=>{
  const legacy=createBlipBrain(null,()=>.5);
  const versionOne=createBlipBrain({...legacy,version:1});
  const legacySpatial=Object.fromEntries(Object.entries(legacy.spatialMemory)
    .filter(([id])=>!Object.hasOwn(BLIP_BUILDING_NAMES,id)));
  const migrated=createBlipBrain({...legacy,version:2,spatialMemory:legacySpatial,
    artMemory:undefined,activeArtConcept:undefined});
  const versionFive={...legacy,version:5,spatialMemory:structuredClone(legacySpatial)};
  delete versionFive.attentionFocus;delete versionFive.visitorRitual;
  delete versionFive.daydreamHistory;delete versionFive.daydreamInspiration;
  const versionSix={...legacy,version:6,spatialMemory:Object.fromEntries(
    Object.entries(legacy.spatialMemory).filter(([id])=>!['community-garden','substation-yard','control-yard',
      'launderette','garages','arcade','estate-pond'].includes(id)))};
  const versionSeven={...legacy,version:7,spatialMemory:structuredClone(legacy.spatialMemory)};
  for(const id of Object.keys(BLIP_BUILDING_NAMES)){
    const zone=versionSeven.spatialMemory[id];
    delete zone.isNewStructure;delete zone.discovered;delete zone.knownName;
    delete zone.nameLearned;delete zone.observations;delete zone.lastObservedAt;
  }
  versionSeven.spatialMemory.arcade.visits=1;
  const migratedFive=createBlipBrain(versionFive);
  const migratedSix=createBlipBrain(versionSix);
  const migratedSeven=createBlipBrain(versionSeven);
  assert.equal(versionOne.version,11);
  assert.equal(migrated.version,11);
  assert.equal(migratedFive.version,11);
  assert.equal(migratedSix.version,11);
  assert.equal(migratedSeven.version,11);
  assert.equal(migratedSeven.spatialMemory.arcade.discovered,true);
  assert.equal(migratedSeven.spatialMemory.arcade.isNewStructure,false);
  assert.equal(migratedSeven.spatialMemory.arcade.nameLearned,false);
  assert.deepEqual(Object.keys(migrated.spatialMemory),Object.keys(BLIP_MEMORY_ZONES));
  assert.equal(recordBlipZoneVisit(migrated,'graff-shop',90,95,1000),.2);
  assert.equal(recordBlipZoneVisit(migrated,'graff-shop',90,95,1001),0);
  assert.equal(recordBlipZoneVisit(migrated,'graff-shop',90,95,241000),.02);
  assert.equal(recordBlipCoinFind(migrated,'graff-shop',50,241001),.01);
  assert.equal(recordBlipCoinFind(migrated,'graff-shop',50,481000),.02);
  assert.equal(recordBlipCoinFind(migrated,'graff-shop',100,481001),.08);
  assert.equal(recordBlipCoinFind(migrated,'graff-shop',500,481001),.35);
  assert.equal(chooseLuckyCoinZone(migrated.spatialMemory,()=>0),'graff-shop');
  assert.equal(recordBlipMusicExposure(migrated,{
    id:'garage',label:'Garage Tune',mood:'playful',positive:true,boost:.05,now:1000
  }),.2);
  assert.equal(recordBlipMusicExposure(migrated,{
    id:'garage',label:'Garage Tune',mood:'playful',positive:true,boost:.05,now:1001
  }),0);
  for(let i=1;i<20;i++)recordBlipMusicExposure(migrated,{
    id:'garage',label:'Garage Tune',mood:'playful',positive:true,boost:.05,now:1000+i*300000
  });
  recordBlipSprayUse(migrated,'cosmic');
  const learning=summarizeBlipLearning(migrated,{sprayTier:'cosmic'});
  assert.match(learning.opinions[0],/Graff Shop/);
  assert.match(learning.opinions[1],/Graff Shop/);
  assert.match(learning.opinions[2],/Garage Tune/);
  assert.match(learning.opinions[2],/Favorite boombox track/);
  assert.match(learning.opinions[3],/Cosmic Glow Can/);
  assert.ok(migrated.musicMemory.garage.affinity>=.7);
  assert.equal(migrated.musicMemory.garage.lastMood,'playful');
  assert.equal(migrated.heartbeatIntervalMs,5000);
  assert.equal(migrated.dailyBuffer.length,0);
  assert.deepEqual(Object.keys(migrated.driveScores),['creativeUrge','scavenge','social','curiosity','food','rest']);
  assert.equal(validBlipBrain(migrated),true);
});

test('Gemini brain snapshot is compact, validates its tool set, and persists cooldown and mural direction',()=>{
  const brain=createBlipBrain(null,()=>.5);
  brain.coreBeliefs=[{id:'safe',text:'Warm lights feel safe.',score:3,at:1}];
  brain.treasuredMemories=[{id:'cat',kind:'note',text:'Binx curled beside me.',at:2}];
  brain.hobbies.streetArt.xp=46;
  const snapshot=buildGeminiCognitiveSnapshot({brain,needs:{energy:70,fullness:66,wonder:83,joy:51,calm:90},
    earthFamiliarity:72,blipStanding:34,currentVibe:'Curious',weather:'DRIZZLE',timeOfDay:'DUSK',
    attention:{kind:'eyeing',label:'Neon Blinking Den'},pocketChange:325,worldState:{zone:'arcade'}});
  assert.deepEqual(Object.keys(snapshot.needs),['energy','fullness','wonder','joy','calm']);
  assert.equal(snapshot.attentionSpotlight.label,'Neon Blinking Den');
  assert.deepEqual(snapshot.coreBeliefs,['Warm lights feel safe.']);
  assert.equal(snapshot.sustainedHobbies.streetArt,46);
  assert.equal(snapshot.pocketChange,325);
  assert.equal(snapshot.arcadeChoice.pricePence,50);
  assert.equal(snapshot.arcadeChoice.sprayCanPricesPence[1],450);
  assert.deepEqual(snapshot.drives,{creativeUrge:50,socialBattery:50});
  assert.equal(BLIP_GEMINI_TOOL_DECLARATIONS.length,9);
  assert.ok(BLIP_GEMINI_TOOL_DECLARATIONS.some(tool=>tool.name==='compose_boombox_beat'));
  assert.ok(BLIP_GEMINI_TOOL_DECLARATIONS.some(tool=>tool.name==='assemble_sculpture'));
  assert.match(BLIP_GEMINI_TOOL_DECLARATIONS.find(tool=>tool.name==='spend_pocket_change').description,/only on arrival/);
  assert.equal(geminiCooldownMs(()=>0),45000);
  assert.equal(geminiCooldownMs(()=>.99999),90000);
  assert.throws(()=>geminiCooldownMs(()=>1),/RNG/);
  brain.geminiStatus={mode:'COOLDOWN',cooldownUntil:10000,lastToolInvoked:'social_chirp',
    lastToolSummary:'Called the cats',lastToolAt:5000};
  brain.graffitiDirective={wallId:'east',concept:'A moonlit cat',palette:['#123456','#abcdef'],createdAt:5000};
  assert.equal(validBlipBrain(brain),true);
  assert.equal(createBlipBrain(JSON.parse(JSON.stringify(brain))).geminiStatus.mode,'COOLDOWN');
  assert.equal(validBlipBrain({...brain,graffitiDirective:{...brain.graffitiDirective,wallId:'invalid'}}),false);
});

test('building memory initializes as uncharted, learns real names after sightings, and resets cleanly',()=>{
  const brain=createBlipBrain(null,()=>.5);
  const zones={all:()=>Object.keys(BLIP_BUILDING_NAMES).map(id=>({id,position:()=>({x:1,y:0,z:1})}))};
  assert.equal(initializeBlipBuildingMemory(brain,zones),false);
  assert.equal(brain.spatialMemory.arcade.isNewStructure,true);
  assert.equal(initializeBlipBuildingMemory(brain,zones),false);
  for(const [id,names] of Object.entries(BLIP_BUILDING_NAMES)){
    const memory=brain.spatialMemory[id];
    assert.equal(memory.isNewStructure,true);
    assert.equal(memory.discovered,false);
    assert.equal(memory.knownName,names.nickname);
    assert.equal(memory.nameLearned,false);
  }
  const first=observeBlipBuilding(brain,'launderette',{at:1000,position:{x:1,y:1,z:2}});
  assert.equal(first.type,'first-sight');
  assert.equal(first.nickname,'Spinning-Window Box');
  assert.equal(brain.spatialMemory.launderette.isNewStructure,false);
  assert.equal(brain.spatialMemory.launderette.knownName,'Spinning-Window Box');
  assert.equal(observeBlipBuilding(brain,'launderette',{at:20999}),null);
  assert.equal(observeBlipBuilding(brain,'launderette',{at:21000,earthFamiliarity:20}).type,'observed');
  const learned=observeBlipBuilding(brain,'launderette',{at:41000,earthFamiliarity:20});
  assert.equal(learned.type,'name-learned');
  assert.equal(brain.spatialMemory.launderette.knownName,'24-Hour Launderette');
  assert.equal(brain.spatialMemory.launderette.nameLearned,true);
  assert.equal(validBlipBrain(brain),true);

  const familiar=createBlipBrain(null,()=>.5);
  observeBlipBuilding(familiar,'arcade',{at:1000});
  assert.equal(observeBlipBuilding(familiar,'arcade',{at:21000,earthFamiliarity:65}).type,'name-learned');
  const reset=resetBlipMind(()=>.5);
  for(const [id,names] of Object.entries(BLIP_BUILDING_NAMES)){
    assert.equal(reset.spatialMemory[id].isNewStructure,true);
    assert.equal(reset.spatialMemory[id].discovered,false);
    assert.equal(reset.spatialMemory[id].knownName,names.nickname);
    assert.equal(reset.spatialMemory[id].nameLearned,false);
  }
});

test("zone captions follow Blip's current learned name with familiar-zone fallback",()=>{
  const brain=createBlipBrain(null,()=>.5);
  assert.equal(blipKnownZoneName(brain,'launderette'),'Spinning-Window Box');
  brain.spatialMemory.launderette.knownName='24-Hour Launderette';
  assert.equal(blipKnownZoneName(brain,'launderette'),'24-Hour Launderette');
  assert.equal(blipKnownZoneName(brain,'underpass'),'Underpass');
  assert.equal(blipKnownZoneName(brain,'missing-zone'),null);
  assert.equal(blipKnownZoneName(brain,null),null);
});

test('new registered landmarks get stable names, persist, learn Earth names and reset uncharted',()=>{
  const zones={all:()=>[{id:'observatory.001',label:'New Observatory',tags:['glass','highGround'],
    visualTraits:['metal-framed windows'],position:()=>({x:4,y:2,z:8})}]};
  const brain=createBlipBrain(null,()=>.5);
  assert.equal(detectNewWorldStructures(brain,zones),true);
  const memory=brain.spatialMemory['observatory.001'];
  assert.equal(memory.nickname,'Spinning-Window Box');
  assert.equal(memory.realName,'New Observatory');
  assert.equal(memory.knownName,memory.nickname);
  assert.equal(memory.isNewStructure,true);
  assert.equal(validBlipBrain(brain),true);
  const restored=createBlipBrain(JSON.parse(JSON.stringify(brain)));
  assert.equal(restored.spatialMemory['observatory.001'].nickname,'Spinning-Window Box');
  assert.equal(observeBlipBuilding(restored,'observatory.001',{at:1000,position:{x:4,y:2,z:8}}).type,'first-sight');
  assert.equal(observeBlipBuilding(restored,'observatory.001',{at:21000}).type,'observed');
  assert.equal(observeBlipBuilding(restored,'observatory.001',{at:41000}).type,'name-learned');
  assert.equal(restored.spatialMemory['observatory.001'].knownName,'New Observatory');
  assert.equal(validBlipBrain(restored),true);

  const reset=resetBlipMind(()=>.5,zones);
  assert.equal(reset.spatialMemory['observatory.001'].discovered,false);
  assert.equal(reset.spatialMemory['observatory.001'].isNewStructure,true);
  assert.equal(reset.spatialMemory['observatory.001'].knownName,'Spinning-Window Box');
  assert.equal(detectNewWorldStructures(reset,zones),false);
});

test('attention spotlight respects forward vision, idle scans, and hearing distance',()=>{
  const brain=createBlipBrain(null,()=>.5);
  const position={x:0,y:0,z:0};
  const focus=updateBlipAttentionSpotlight(brain,{position,heading:0,now:1000,visualTargets:[
    {label:'Behind Blip',position:{x:0,y:0,z:-4}},
    {label:'£5 note near Skatepark',position:{x:2,y:0,z:10}}
  ]});
  assert.equal(focus.kind,'eyeing');
  assert.equal(focus.label,'£5 note near Skatepark');
  const none=createBlipBrain(null,()=>.5);
  assert.equal(updateBlipAttentionSpotlight(none,{position,heading:0,now:1000,
    visualTargets:[{label:'Behind Blip',position:{x:0,y:0,z:-4}}]}).kind,'none');
  assert.equal(updateBlipAttentionSpotlight(none,{position,heading:0,idleScan:true,now:2000,
    visualTargets:[{label:'Behind Blip',position:{x:0,y:0,z:-4}}]}).label,'Behind Blip');
  const heard=updateBlipAttentionSpotlight(none,{position,now:3000,
    soundEvents:[{label:'Distant phone ring by Flats',position:{x:0,y:0,z:38}}]});
  assert.equal(heard.kind,'heard');
  assert.equal(heard.label,'Distant phone ring by Flats');
  const outOfRange=createBlipBrain(null,()=>.5);
  assert.equal(updateBlipAttentionSpotlight(outOfRange,{position,now:3000,
    soundEvents:[{label:'Too far away',position:{x:0,y:0,z:38.1}}]}).kind,'none');
  assert.equal(validBlipBrain(brain),true);
});

test('daydreams cross-link memories, inspire graffiti, and visitor rituals earn personalized recognition',()=>{
  const brain=createBlipBrain(null,()=>.5);
  brain.blipStanding=50;
  brain.treasuredMemories=[{id:'warm-binx',kind:'note',text:'Binx napping on the warm bonnet.',at:1000}];
  brain.musicMemory.signal={id:'signal',label:'108.4 MHz deep-orbit static',listens:1,affinity:.7,
    lastMood:'curious',positiveMoments:0};
  const dream=triggerDaydream(brain,{random:()=>0,at:2000});
  assert.match(dream.text,/Binx napping.*108\.4 MHz/);
  assert.deepEqual(dream.motifs,['cats','cosmic']);
  assert.equal(brain.daydreamHistory.length,1);
  const concept=chooseGraffitiConcept(brain,{daydreamInspiration:brain.daydreamInspiration,now:3000});
  assert.equal(concept.motif,'cats');
  assert.deepEqual(concept.motifs,['cats','cosmic']);
  assert.equal(recordBlipVisitorRitual(brain,'beatzDigger',4000),true);
  assert.equal(recordBlipVisitorRitual(brain,'beatzDigger',4001),false);
  assert.equal(blipVisitorGreeting(brain),'Back with more beats, Beatmaker?');
  assert.equal(validBlipBrain(brain),true);
  assert.equal(validBlipBrain({...brain,visitorRitual:{}}),false);
  const fresh=resetBlipMind(()=>.5);
  assert.equal(fresh.attentionFocus.kind,'none');
  assert.equal(fresh.daydreamHistory.length,0);
  assert.equal(fresh.daydreamInspiration,null);
  assert.equal(fresh.visitorRitual.beatzDigger.count,0);
});

test('brain telemetry records bounded drive weights, arousal and recent memories',()=>{
  const brain=createBlipBrain(null,()=>.5);
  recordBlipEpisode(brain,'rare-coin','Found a £2 coin near Graff Shop.',1000);
  const scores=updateBlipBrainTelemetry(brain,input(),5000);
  assert.equal(typeof scores.paint,'number');
  assert.equal(brain.heartbeatAt,5000);
  assert.equal(brain.heartbeatIntervalMs,5000);
  assert.match(brain.currentBpmLabel,/^(CALM|CURIOUS|ALERT) · \d{2,3} BPM$/);
  assert.equal(brain.dailyBuffer[0].text,'Found a £2 coin near Graff Shop.');
  assert.ok(Object.values(brain.driveScores).every(value=>value>=0&&value<=1));
  assert.equal(updateBlipCoreBeliefs(brain,[{id:'graff-shop',label:'Graff Shop',opinion:'Feels welcoming.',
    score:3,at:4000}],5000),true);
  assert.equal(brain.coreBeliefs[0].text,'Graff Shop: Feels welcoming.');
  assert.equal(validBlipBrain(brain),true);
});

test('seasonal weather fronts create validated episodic memories with diminishing repeats',()=>{
  const brain=createBlipBrain(null,()=>.5);
  assert.equal(recordBlipWeatherExperience(brain,'snow',10000),true);
  assert.match(brain.dailyBuffer[0].text,/winter snow flurries/i);
  assert.equal(recordBlipWeatherExperience(brain,'rain',11000),false);
  assert.equal(recordBlipWeatherExperience(brain,'clear',400000),false);
  assert.equal(validBlipBrain(brain),true);
});

test('all six bundled boombox tracks can form distinct listen and affinity memories',()=>{
  const brain=createBlipBrain(null,()=>.5);
  const tracks=[
    ['catchy-garage','Catchy Garage · UK Garage'],
    ['groove-boom-bap','Groove Boom-Bap · Boom-Bap'],
    ['club-garage','Club Garage · UK Garage'],
    ['jazzy-boom-bap','Jazzy Boom-Bap · Boom-Bap'],
    ['soft-garage','Soft Garage · UK Garage'],
    ['soulful-boom-bap','Soulful Boom-Bap · Boom-Bap']
  ];
  for(const [id,label] of tracks)recordBlipMusicExposure(brain,{id,label,now:1000});
  for(let listen=1;listen<=24;listen++){
    recordBlipMusicExposure(brain,{id:'jazzy-boom-bap',label:tracks[3][1],mood:'playful',
      positive:true,boost:.05,now:1000+listen*30000});
  }
  assert.deepEqual(Object.keys(brain.musicMemory).sort(),tracks.map(([id])=>id).sort());
  assert.equal(favoriteBlipMusicTrack(brain).id,'jazzy-boom-bap');
  assert.ok(favoriteBlipMusicTrack(brain).affinity>=.7);
  assert.match(summarizeBlipLearning(brain).opinions[2],/Jazzy Boom-Bap/);
});

test('fresh reset rerolls bounded traits and clears all learned brain progress',()=>{
  const original=createBlipBrain(null,()=>.5);
  original.spatialMemory.flats.visits=12;
  original.musicMemory.track={id:'track',label:'Tune',listens:4,affinity:.9,lastMood:'playful',positiveMoments:3};
  original.episodicMemories.push({type:'rare-coin',text:'Found a £5 note.',at:1000});
  original.artMemory.totalMurals=8;original.sprayMemory.cosmic=2;
  planBlipGoal(original,input({paintLevel:0,pocketChange:0}),()=>0);
  const fresh=resetBlipMind(()=>0);
  assert.equal(fresh.activeGoalPlan,null);
  assert.deepEqual(fresh.spatialMemory.flats,{visits:0,fondness:.5,coinsFound:0,totalPenceFound:0,lastFamiliarityAt:0});
  assert.deepEqual(fresh.musicMemory,{});
  assert.deepEqual(fresh.episodicMemories,[]);
  assert.equal(fresh.artMemory.totalMurals,0);
  assert.deepEqual(fresh.sprayMemory,{starter:0,budget:0,pro:0,cosmic:0});
  assert.equal(fresh.hobbies.streetArt.xp,0);
  assert.equal(fresh.blipStanding,0);
  assert.deepEqual(fresh.treasuredMemories,[]);
  assert.equal(fresh.pendingOffering,null);
  assert.ok(Object.values(fresh.traits).every(value=>value>=.42&&value<=.58));
  assert.ok(planBlipGoal(fresh,input(),()=>.999).goal);
});

test('hobby mastery advances slowly across spaced sessions and standing requires alignment',()=>{
  const brain=createBlipBrain(null,()=>.5);
  assert.equal(blipHobbyLevel(0),'Curious');
  assert.equal(recordBlipHobbySession(brain,'streetArt',1000)>0,true);
  assert.equal(recordBlipHobbySession(brain,'streetArt',1001),0);
  for(let session=1;session<=120;session++){
    recordBlipHobbySession(brain,'streetArt',1000+session*300000);
  }
  assert.equal(blipHobbyLevel(brain.hobbies.streetArt.xp),'Master');
  assert.equal(blipStandingTier(0),'A New Face');
  assert.equal(blipStandingTier(20),'Familiar Face');
  assert.equal(blipStandingTier(50),'Trusted Mate');
  assert.equal(blipStandingTier(80),'Cosmic Kin');
  brain.hobbies.radioAstronomy.xp=35;
  assert.ok(Number.isFinite(scoreBlipActions(brain,input({nightBlend:.8})).radio));
  assert.equal(scoreBlipActions(brain,input({nightBlend:.2})).radio,-Infinity);

  const treat={id:'treat-1',kind:'treat',label:'Chicken Box',text:'A warm snack',
    position:{x:1,y:0,z:2},createdAt:1000};
  assert.equal(validPendingOffering({...treat,phase:'waiting',inspectUntil:0}),true);
  assert.equal(queueBlipOffering(brain,treat),true);
  const reaction=resolveBlipOffering(brain,{mood:'cozy',calm:75,fullness:10,at:2000});
  assert.equal(reaction.accepted,true);
  assert.ok(reaction.standingGain>=1&&reaction.standingGain<=3);
  assert.equal(brain.treasuredMemories.length,1);
  assert.equal(brain.pendingOffering,null);

  assert.equal(queueBlipOffering(brain,{...treat,id:'note-1',kind:'note',label:'A note',
    text:'',createdAt:3000}),true);
  const ignored=resolveBlipOffering(brain,{mood:'overwhelmed',calm:5,at:4000});
  assert.equal(ignored.accepted,false);
  assert.equal(ignored.thought,'Hmm, maybe later...');
  assert.equal(brain.treasuredMemories.length,1);
});

test('co-op garage murals grant capped standing and guaranteed Street Art experience',()=>{
  const brain=createBlipBrain(null,()=>.5);
  const reward=recordBlipCoOpGarageMural(brain,5000);
  assert.deepEqual(reward,{standingGain:6,streetArtXpGain:4,joyGain:10});
  assert.equal(brain.hobbies.streetArt.xp,4);
  assert.equal(brain.hobbies.streetArt.sessions,1);
  brain.blipStanding=98;brain.hobbies.streetArt.xp=99;
  assert.deepEqual(recordBlipCoOpGarageMural(brain,10000),
    {standingGain:2,streetArtXpGain:1,joyGain:10});
  assert.equal(validBlipBrain(brain),true);
});

test('art director uses Blip’s rank, mood, memories, lucky places, music and spray tier',()=>{
  const brain=createBlipBrain(null,()=>.5),now=1000000;
  brain.traits.boldVsMethodicalPainter=.95;
  brain.traits.catBondedVsLone=.9;
  brain.episodicMemories.push({type:'comfy-company',text:'Chilled beside Binx and Chip.',at:now-1000});
  const cats=chooseGraffitiConcept(brain,{rank:'King',mood:'playful',wonder:80,joy:90,canTier:'cosmic',now});
  assert.equal(cats.style,'wildstyle');
  assert.equal(cats.motif,'cats');
  assert.equal(cats.word,'NEBULA');
  assert.deepEqual(cats.palette,['#b5ff56','#fc77b6','#75cfff','#ffdb72']);
  assert.equal(cats.glowAccent,true);
  assert.equal(cats.complexity,3);
  assert.match(cats.inspirationNote,/Binx and Chip/);
  const methodical=chooseGraffitiConcept(brain,{rank:'Toy',mood:'cozy',wonder:15,joy:10,calm:90,canTier:'budget',now});
  assert.equal(methodical.style,'bubble');
  assert.equal(methodical.word,'MEOW');
  assert.equal(methodical.palette[0],'#ffbd70');
  assert.equal(methodical.glowAccent,false);

  brain.traits.catBondedVsLone=.1;
  brain.episodicMemories.length=0;
  brain.spatialMemory.skatepark.fondness=.99;
  assert.equal(chooseGraffitiConcept(brain,{rank:'Bomber',zoneId:'skatepark',now}).motif,'skate');
  brain.musicMemory.favorite={id:'favorite',label:'Favourite Tune',listens:5,affinity:.9,lastMood:'playful',positiveMoments:3};
  assert.equal(chooseGraffitiConcept(brain,{rank:'Bomber',favoriteTrackPlaying:true,now}).motif,'boombox');
  brain.episodicMemories.push({type:'ship-beacon',text:'Recovered a ship beacon.',at:now-1000});
  assert.equal(chooseGraffitiConcept(brain,{rank:'Bomber',wonder:80,now}).motif,'ufo');
  brain.artMemory.totalMurals=2;
  assert.equal(chooseGraffitiConcept(brain,{rank:'Bomber',deepOrbitUnlocked:true,now}).motif,'deep_orbit');
  assert.equal(chooseGraffitiConcept(brain,{rank:'Bomber',deepOrbitUnlocked:false,now}).motif,'ufo');
});

test('recent arcade memories occasionally inspire pixel UFO graffiti',()=>{
  const brain=createBlipBrain(null,()=>.5),now=1000000;
  brain.episodicMemories.push({type:'arcade-play',text:'Played the arcade and watched pixel ships.',at:now-1000});
  const inspired=chooseGraffitiConcept(brain,{rank:'Bomber',wonder:80,now});
  assert.equal(inspired.motif,'ufo');
  assert.match(inspired.inspirationNote,/arcade.*pixel/i);
  brain.artMemory.totalMurals=1;
  const next=chooseGraffitiConcept(brain,{rank:'Bomber',wonder:80,now});
  assert.doesNotMatch(next.inspirationNote,/arcade.*pixel/i);
});

test('completed art evolves signature preferences and persists an active concept',()=>{
  const brain=createBlipBrain(null,()=>.5);
  const concept=chooseGraffitiConcept(brain,{rank:'Bomber',mood:'curious',wonder:80,canTier:'cosmic'});
  brain.activeArtConcept=concept;
  const restored=createBlipBrain(JSON.parse(JSON.stringify(brain)));
  assert.deepEqual(restored.activeArtConcept,concept);
  assert.equal(recordBlipArtCompletion(restored,concept).totalMurals,1);
  assert.equal(restored.artMemory.signatureStyle,concept.style);
  assert.equal(restored.artMemory.favoriteMotif,concept.motif);
  assert.equal(restored.artMemory.favoritePalette,'cosmic');
  assert.equal(restored.activeArtConcept,null);
  assert.equal(validBlipBrain(restored),true);
  restored.activeArtConcept={...concept,word:'INVALID'};
  assert.equal(validBlipBrain(restored),false);
});

test('episodic memories honor per-type cooldowns and retain only the latest sixteen',()=>{
  const brain=createBlipBrain(null,()=>.5);
  assert.equal(recordBlipEpisode(brain,'rare-coin','Found £2 at the Oval.',1000,5000),true);
  assert.equal(recordBlipEpisode(brain,'rare-coin','Found £5 at the Oval.',2000,5000),false);
  assert.equal(recordBlipEpisode(brain,'radio-session','Listened to the night static.',3000,5000),true);
  for(let index=0;index<17;index++){
    recordBlipEpisode(brain,'ship-beacon',`Beacon memory ${index}`,10000+index,0);
  }
  assert.equal(brain.episodicMemories.length,16);
  assert.equal(brain.episodicMemories[0].text,'Beacon memory 1');
  assert.equal(validBlipBrain(brain),true);
});
