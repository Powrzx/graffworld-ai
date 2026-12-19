import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {createBlipBrain,validBlipBrain,scoreBlipActions,planBlipGoal,advanceBlipGoal,blipGoalDescription,
  recordBlipZoneVisit,recordBlipCoinFind,chooseLuckyCoinZone,recordBlipMusicExposure,recordBlipEpisode,
  recordBlipSprayUse,summarizeBlipLearning,BLIP_MEMORY_ZONES,chooseGraffitiConcept,recordBlipArtCompletion}=
  await import(`data:text/javascript;base64,${source.toString('base64')}`);
const input=(changes={})=>({needs:{energy:80,fullness:80,wonder:70,joy:70,calm:80},
  paintLevel:100,pocketChange:0,nightBlend:0,weather:'clear',canBuyFood:false,hasCats:true,canPaint:true,...changes});

test('brain chooses urgent rest, affordable restocking, or food scavenging from live needs',()=>{
  const brain=createBlipBrain(null,()=>.5);
  assert.equal(planBlipGoal(brain,input({paintLevel:0,pocketChange:250})).goal,'restock');
  assert.equal(brain.activeGoalPlan.index,1);
  assert.equal(planBlipGoal(brain,input({paintLevel:0,pocketChange:0,needs:{energy:10,fullness:80,wonder:70,joy:70,calm:80}})).goal,'rest');
  assert.equal(planBlipGoal(brain,input({needs:{energy:80,fullness:10,wonder:70,joy:70,calm:80}})).goal,'forage_food');
  const day=scoreBlipActions(brain,input()).paint;
  brain.traits.nocturnalVsDay=.9;
  assert.ok(scoreBlipActions(brain,input({nightBlend:1})).paint>day);
  assert.ok(scoreBlipActions(brain,input({weather:'rain'})).explore<scoreBlipActions(brain,input()).explore);
});

test('a saved cosmic plan advances only on successful matching steps and reinforces completed habits',()=>{
  const brain=createBlipBrain(null,()=>.5);
  brain.traits.boldVsMethodicalPainter=.7;brain.drives.creativeUrge=.8;
  const plan=planBlipGoal(brain,input({paintLevel:0,pocketChange:0}));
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

test('invalid saved traits and altered plan sequences are rejected',()=>{
  const brain=createBlipBrain(null,()=>.5);
  brain.traits.catBondedVsLone=2;
  assert.equal(validBlipBrain(brain),false);
  assert.throws(()=>createBlipBrain(brain),/Invalid Blip brain/);
  const valid=createBlipBrain(null,()=>.5);
  planBlipGoal(valid,input({paintLevel:0,pocketChange:0}));
  valid.activeGoalPlan.steps[0]='paint';
  assert.equal(validBlipBrain(valid),false);
});

test('legacy brain saves migrate and spatial/musical memories rank learned favorites',()=>{
  const legacy=createBlipBrain(null,()=>.5);
  const versionOne=createBlipBrain({...legacy,version:1});
  const migrated=createBlipBrain({...legacy,version:2,artMemory:undefined,activeArtConcept:undefined});
  assert.equal(versionOne.version,3);
  assert.equal(migrated.version,3);
  assert.deepEqual(Object.keys(migrated.spatialMemory),Object.keys(BLIP_MEMORY_ZONES));
  assert.equal(recordBlipZoneVisit(migrated,'graff-shop',90,95),.08);
  assert.ok(Math.abs(recordBlipCoinFind(migrated,'graff-shop',500)-.34)<1e-10);
  assert.equal(chooseLuckyCoinZone(migrated.spatialMemory,()=>0),'graff-shop');
  for(let i=0;i<6;i++)recordBlipMusicExposure(migrated,{
    id:'garage',label:'Garage Tune',mood:'playful',positive:true,boost:.05
  });
  recordBlipSprayUse(migrated,'cosmic');
  const learning=summarizeBlipLearning(migrated,{sprayTier:'cosmic'});
  assert.match(learning.opinions[0],/Graff Shop/);
  assert.match(learning.opinions[1],/Graff Shop/);
  assert.match(learning.opinions[2],/Garage Tune/);
  assert.match(learning.opinions[3],/Cosmic Glow Can/);
  assert.ok(migrated.musicMemory.garage.affinity>=.7);
  assert.equal(migrated.musicMemory.garage.lastMood,'playful');
  assert.equal(validBlipBrain(migrated),true);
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
  for(let index=0;index<17;index++){
    recordBlipEpisode(brain,'ship-beacon',`Beacon memory ${index}`,10000+index,0);
  }
  assert.equal(brain.episodicMemories.length,16);
  assert.equal(brain.episodicMemories[0].text,'Beacon memory 1');
  assert.equal(validBlipBrain(brain),true);
});
