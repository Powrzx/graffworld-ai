import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {createBlipGaitController}=await import(`data:text/javascript;base64,${source.toString('base64')}`);

const input={dt:.1,moving:true,distance:12,energy:80,nightBlend:0};

test('Blip chooses contextual gaits and slows near destinations',()=>{
  const choose=options=>createBlipGaitController().update({...input,...options});
  assert.equal(choose({action:'wander'}).gait,'walk');
  for(const value of [50,100,200])assert.equal(choose({action:'inspect_coin',coinValue:value}).gait,'jog');
  assert.equal(choose({action:'inspect_coin',coinValue:500}).gait,'sprint');
  assert.equal(choose({action:'shelter_from_rain',weather:'rain'}).gait,'jog');
  assert.equal(choose({action:'shelter_from_rain',weather:'snow'}).gait,'jog');
  assert.equal(choose({action:'shelter_from_rain',weather:'clear'}).gait,'walk');
  for(const action of ['inspect_pending_offering','greet_visitor','pond_wish']){
    assert.equal(choose({action}).gait,'jog');
  }
  assert.equal(choose({action:'join_binx_zoomies'}).gait,'sprint');
  assert.equal(choose({heartbeat:'ALERT · 96 BPM'}).gait,'sprint');
  assert.equal(choose({action:'inspect_coin',coinValue:500,distance:2.2}).gait,'walk');
  assert.equal(choose({action:'inspect_coin',coinValue:500,energy:25}).gait,'walk');
  assert.equal(choose({action:'inspect_coin',coinValue:500,energy:40,nightBlend:.8}).gait,'walk');
  assert.equal(choose({action:'inspect_coin',coinValue:500,resting:true}).gait,'walk');
});

test('running uses bounded bursts and recovers before starting again',()=>{
  for(const [coinValue,min,max] of [[500,5,10],[100,6,14]]){
    const controller=createBlipGaitController();
    const options={...input,dt:.1,action:'inspect_coin',coinValue};
    let duration=0,state;
    do{state=controller.update(options);duration+=.1}while(state.gait!=='walk'&&duration<20);
    assert.ok(duration>=min&&duration<=max,`burst lasted ${duration}s`);
    assert.equal(state.reason,'recovering');
    assert.equal(controller.update({...options,dt:1}).gait,'walk');
    for(let i=0;i<100&&state.gait==='walk';i++)state=controller.update(options);
    assert.notEqual(state.gait,'walk');
  }
});

test('an approaching visitor can trigger a greeting destination without interrupting a plan',async()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('    function updateVisitorGreeting('),end=html.indexOf('    function noteBlipSoundEvent(',start);
  const three=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
  const THREE=await import(`data:text/javascript;base64,${three.toString('base64')}`);
  const assignments=[],visitor=new THREE.Vector3(6,0,0);
  const context={THREE,cameraMode:'walk',alienModelLoaded:true,conePlayerPosition:visitor,
    character:{position:new THREE.Vector3(),rotation:{}},lastVisitorDistance:Infinity,localVisitorGreetingAt:0,
    blipBrain:{blipStanding:60,visitorRitual:{},activeGoalPlan:null,pendingOffering:null},
    simulationMinutes:12*60,recordVisitorRitual(){},blipVisitorGreeting:()=> 'Hello again!',
    ownsBlipBrain:()=>true,saveBlipBrain(){},thoughtBubble:{style:{}},greetingWaveUntil:0,
    greetingWaveArm:null,greetingWaveBase:null,alienModel:null,playAlienAnimation(){},playEstateTone(){},
    isSleeping:false,activeAlienGraffiti:null,skateRide:null,isThinking:false,alienDecisionTarget:null,
    assignBrainDestination:(...args)=>{assignments.push(args);return true}};
  runInNewContext(html.slice(start,end),context);
  context.updateVisitorGreeting(1);
  visitor.x=5;context.updateVisitorGreeting(2);
  visitor.x=4.4;context.updateVisitorGreeting(3);
  assert.equal(assignments.length,1);
  assert.equal(assignments[0][1],'greet_visitor');
  context.localVisitorGreetingAt=0;context.blipBrain.activeGoalPlan={goal:'rest'};
  visitor.x=6;context.updateVisitorGreeting(4);
  visitor.x=4.4;context.updateVisitorGreeting(5);
  assert.equal(assignments.length,1);
});

test('a nearby pond wish creates a destination without interrupting an active goal',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('    function tossEstatePondWish('),end=html.indexOf('    function useEstateInteraction(',start);
  const assignments=[],pond={interactionPosition:{x:1,z:0},zonePosition:{x:1,z:0},lookAt:{x:2,z:0},triggerWish(){}};
  const context={worldDressing:{estatePond:pond},camera:{position:{x:1,z:0}},character:{position:{x:0,z:0}},
    worldSync:null,pocketChangePence:10,saveShopState:()=>true,renderPocketChange(){},playPondMicroSoundscape(){},
    ownsBlipBrain:()=>true,changeNeed(){},saveNeeds(){},renderNeeds(){},increaseFamiliarity(){},recordBrainEpisode(){},
    learnBlipLexicon:()=>[],blipBrain:{activeGoalPlan:null,pendingOffering:null},observePersonality(){},
    thoughtBubble:{style:{}},showToast(){},isSleeping:false,activeAlienGraffiti:null,skateRide:null,isThinking:false,
    alienDecisionTarget:null,assignBrainDestination:(...args)=>{assignments.push(args);return true}};
  runInNewContext(html.slice(start,end),context);
  assert.equal(context.tossEstatePondWish(),true);
  assert.equal(assignments[0][1],'pond_wish');
  context.blipBrain.activeGoalPlan={goal:'rest'};
  assert.equal(context.tossEstatePondWish(),true);
  assert.equal(assignments.length,1);
});

test('moving sprint animation keeps its accelerated stride between stuck checks',async()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('        const speed=(followingDecision?');
  const end=html.indexOf('      }else{\n        alienAnimationActions.walk?.setEffectiveTimeScale(1);',start);
  assert.ok(start>=0&&end>start);
  const three=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
  const THREE=await import(`data:text/javascript;base64,${three.toString('base64')}`);
  const rates=[],position=new THREE.Vector3();
  const context={THREE,followingDecision:true,alienDecisionTarget:{pace:1,action:'inspect_coin'},
    currentBlipGait:{gait:'sprint',multiplier:1.85},needs:{energy:80},
    time:1,dt:.01,snackBuffs:{freezeUntil:0,zoomUntil:0},collisionMeshes:[],groundY:0,
    dx:10,dz:0,distance:10,character:{position,rotation:{}},characterMotion:{rotation:{x:0}},
    characterHeight:1,steerAlien:()=>({x:1,z:0}),
    moveWithSolidCollisions:(point,dx,dz)=>({x:point.x+dx,z:point.z+dz}),
    alienGroundHeight:()=>0,playAlienAnimation(){},alienAnimationActions:{walk:{setEffectiveTimeScale:value=>rates.push(value)}},
    alienStuckAnchor:new THREE.Vector3(),alienStuckElapsed:0,recoverAlienFromStuck(){},blipMoved:false};
  runInNewContext(`(function(){${html.slice(start,end)}})()`,context);
  assert.deepEqual(rates,[1.85]);
});
