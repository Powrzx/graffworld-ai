import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const supplySource=readFileSync(new URL('../src/spray-supply.js',import.meta.url));
const {sprayCanItems,readSpraySupply,buySprayCan,bestAffordableSprayCan,consumeSprayStroke}=
  await import(`data:text/javascript;base64,${supplySource.toString('base64')}`);
const aiSource=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {findNearbyPaintCoin,findVisibleCurrencyDrop,chooseLuckyCoinZone,createBlipBrain,chooseGraffitiConcept}=
  await import(`data:text/javascript;base64,${aiSource.toString('base64')}`);
const {recordBlipArtCompletion,recordBlipEpisode,recordBlipSprayUse,boostBlipZoneFondness}=
  await import(`data:text/javascript;base64,${aiSource.toString('base64')}`);

test('matte starter supply and purchases use exact prices, refills and affordability',()=>{
  assert.deepEqual(readSpraySupply({}),{level:100,tier:'matte'});
  assert.deepEqual(readSpraySupply({paintLevel:62,canTier:'starter'}),{level:62,tier:'matte'});
  const empty={level:0,tier:'starter'};
  assert.equal(buySprayCan(empty,249,'budget'),null);
  assert.equal(buySprayCan(empty,100,'invalid'),null);
  assert.deepEqual(buySprayCan(empty,250,'budget').supply,{level:60,tier:'budget'});
  assert.equal(buySprayCan({level:75,tier:'starter'},250,'budget').supply.level,100);
  assert.deepEqual(sprayCanItems.map(item=>item.price),[250,350,450]);
  assert.deepEqual([249,250,349,350,449,450].map(value=>bestAffordableSprayCan(value)?.id||null),
    [null,'budget','budget','pro','pro','cosmic']);
  assert.equal(buySprayCan(empty,450,'cosmic').pence,0);
  assert.equal(buySprayCan(empty,350,'pro').supply.level,100);
  assert.deepEqual(readSpraySupply({paintLevel:27.5,canTier:'cosmic'}),{level:27.5,tier:'cosmic'});
});

test('paint consumption stops exactly at zero',()=>{
  const supply={level:.75,tier:'starter'};
  assert.equal(consumeSprayStroke(supply),true);
  assert.equal(supply.level,.25);
  assert.equal(consumeSprayStroke(supply),true);
  assert.equal(supply.level,0);
  assert.equal(consumeSprayStroke(supply),false);
});

test('Blip spots unclaimed currency in its vision cone and scans farther with rank or alertness',()=>{
  const drops=[
    {id:'ahead',value:5,position:{x:0,z:10}},
    {id:'side',value:200,position:{x:8,z:0}},
    {id:'claimed',value:500,claimedBy:'Player',position:{x:0,z:2}},
    {id:'far',value:10,position:{x:0,z:13}}
  ];
  assert.equal(findVisibleCurrencyDrop(drops,{x:0,y:0,z:0},0)?.id,'ahead');
  assert.equal(findVisibleCurrencyDrop(drops,{x:0,y:0,z:0},0,{heartbeat:'ALERT · 96 BPM'})?.id,'ahead');
  assert.equal(findVisibleCurrencyDrop(drops,{x:0,y:0,z:0},0,{hobbyXp:35})?.id,'ahead');
  assert.equal(findVisibleCurrencyDrop(drops,{x:0,y:0,z:0},0,{hobbyXp:35,isBlocked:point=>point.z===10})?.id,'far');
  assert.equal(findVisibleCurrencyDrop(drops,{x:0,y:0,z:0},0,{isBlocked:point=>point.z===10}),null);
  assert.equal(findVisibleCurrencyDrop([{id:'peripheral',position:{x:2.7,z:0}}],
    {x:0,y:0,z:0},0)?.id,'peripheral');
});

test('live painting passes rank, mood, can tier and deliberate art choices to the generator',async()=>{
  const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=source.indexOf('    function beginAlienGraffitiPainting('),end=source.indexOf('    const alienSprayArmRotation=',start);
  const artSource=readFileSync(new URL('../src/blip-graffiti-studio.js',import.meta.url));
  const {generateAlienPiece}=await import(`data:text/javascript;base64,${artSource.toString('base64')}`);
  const context={generateAlienPiece,chooseGraffitiConcept,createBlipBrain};
  runInNewContext(`
    let activeAlienGraffiti=null,emptySprayShakeUntil=0,launderetteState={buffUntil:0};
    const graffitiWidth=2048,graffitiHeight=512,blipSpraySupply={level:100,tier:'cosmic'};
    const graffitiSurfaces={east:{canvas:{width:2048,height:512}}};
    const THREE={MathUtils:{clamp:(n,min,max)=>Math.max(min,Math.min(max,n))}};
    const clock={elapsedTime:1},personality={mood:'cozy',lastResearch:null};
    const novelty={vibe:{label:'Art Grind'}},needs={wonder:90},graffitiStudioState={motifs:[]};
    const alienSprayCanGroup={rotation:{z:0}},alienSprayMist={},alienSprayGlow={color:{set(){}}};
    const color={set(){}},alienSprayCanMaterial={color,emissive:color},alienSprayNozzle={material:{emissive:color}},mistMaterial={color};
    const thoughtBubble={style:{}},alienModel=null,boomboxTrack='',boomboxPlaying=false;
    const blipBrain=createBlipBrain(null,()=>.5);blipBrain.traits.boldVsMethodicalPainter=.1;
    const estateInteractionState={version:1,deepOrbitUnlocked:false};
    const character={position:{x:0,z:0}},boombox={position:{x:0,z:0}},worldZones={},soundOn=true,boomboxVolume=1;
    function activePlaylistTrack(){return 'garage'}
    function isUkGaragePlaying(){return true}
    function isGarageGraffitiPanelId(){return false}
    function resolveBlipMemoryZoneId(){return null}
    function ownsBlipBrain(){return true}
    function saveBlipBrain(){} function renderBlipLearning(){}
    function saveLaunderetteState(){} function syncFreshHoodieVisual(){}
    function graffitiSkillLevel(){return 'KING'}
    function alienGraffitiCenterUv(){return {}} function graffitiPixel(){return {x:1024,y:256}}
    function log(){} function scheduleAlienFreeWill(){} function startEmptySprayShake(){}
    function playEstateTone(){} function recordBrainHobbySession(){}
    ${source.slice(start,end)}
    beginAlienGraffitiPainting('east');
    globalThis.result=activeAlienGraffiti;
  `,context);
  assert.equal(context.result.width,540);
  assert.equal(context.result.shakeRemaining,.8);
  assert.equal(context.result.artConcept.word,'STRAY');
  assert.equal(context.result.artConcept.palette[0],'#ffbd70');
  assert.equal(context.result.artConcept.glowAccent,true);
  assert.ok(context.result.strokes.some(stroke=>stroke.role==='motif-planet'));
  assert.ok(context.result.strokes.some(stroke=>stroke.role==='forcefield'&&context.result.artConcept.palette.includes(stroke.stroke)));
});

test('Blip shakes before painting and only cosmic accents enter the glow mask',async()=>{
  const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=source.indexOf('    const alienSprayArmRotation='),end=source.indexOf('    const thoughtBubble=',start);
  const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
  const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
  const run=tier=>{
    const context={THREE,consumeSprayStroke,tier};
    runInNewContext(`
      let activeAlienGraffiti={side:'east',elapsed:0,duration:10,shakeRemaining:.8,nextStroke:0,paintSavedAt:0,
        artConcept:{glowAccent:tier==='cosmic'},
        strokes:['cloud','forcefield','highlight'].map(role=>({role,tip:{x:200,y:200}})),
        center:{x:512,y:256},width:1024,height:512};
      const blipSpraySupply={level:100,tier},graffitiWidth=2048,graffitiHeight=512,masks=[];
      const paint={save(){},restore(){},translate(){},scale(){}};
      const mask={...paint,globalCompositeOperation:''};
      const graffitiSurfaces={east:{context:paint,texture:{},glowContext:mask,
        canvas:{width:2048,height:512},glowCanvas:{width:512,height:128},glowTexture:{}}};
      const alienSprayCanGroup={position:new THREE.Vector3(),rotation:{z:0}},characterMotion={rotation:{x:0}};
      const alienSprayMist={visible:false},alienSprayGlow={visible:false},mistPositions=new Float32Array(72),mistGeometry={attributes:{position:{}}};
      function drawBlipStroke(ctx,stroke){if(ctx===mask)masks.push([stroke.role,ctx.globalCompositeOperation])}
      function saveShopState(){} function renderGraffShopSupply(){} function playEstateTone(){}
      ${source.slice(start,end)}
      updateAlienGraffiti(.4,1);
      const duringShake={level:blipSpraySupply.level,next:activeAlienGraffiti.nextStroke,mist:alienSprayMist.visible};
      updateAlienGraffiti(.5,1.5);updateAlienGraffiti(3.5,5);updateAlienGraffiti(3.5,8.5);
      globalThis.result={duringShake,level:blipSpraySupply.level,mist:alienSprayMist.visible,
        angle:alienSprayCanGroup.rotation.z,masks};
    `,context);
    return context.result;
  };
  const cosmic=run('cosmic');
  assert.equal(cosmic.duringShake.level,100);
  assert.equal(cosmic.duringShake.next,0);
  assert.equal(cosmic.duringShake.mist,false);
  assert.equal(cosmic.level,98.5);
  assert.equal(cosmic.mist,true);
  assert.equal(cosmic.angle,0);
  assert.deepEqual(Array.from(cosmic.masks,pair=>Array.from(pair)),[
    ['cloud','destination-out'],['forcefield','source-over'],['highlight','source-over']]);
  assert.ok(run('budget').masks.every(pair=>pair[1]==='destination-out'));
});

test('empty can stops a piece mid-session, saves partial paint, and restores the pose',()=>{
  const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=source.indexOf('    function startEmptySprayShake('),end=source.indexOf('    const thoughtBubble=',start);
  const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
  return import(`data:text/javascript;base64,${threeSource.toString('base64')}`).then(THREE=>{
    const context={THREE,consumeSprayStroke};
    runInNewContext(`
      let saved=0,painted=0,scheduled=0,atWaypoint=false,waypointPause=0,emptySprayShakeUntil=0;
      const blipSpraySupply={level:.5,tier:'starter'},graffitiWidth=2048,graffitiHeight=512;
      const canvas={save(){},restore(){},translate(){},scale(){}};
      const graffitiSurfaces={east:{context:canvas,texture:{},glowContext:canvas,
        canvas:{width:2048,height:512},glowCanvas:{width:512,height:128},glowTexture:{}}};
      const base=new THREE.Quaternion(),arm={quaternion:new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),1)};
      let activeAlienGraffiti={side:'east',elapsed:0,duration:2,nextStroke:0,paintSavedAt:0,artConcept:{glowAccent:false},
        strokes:[{tip:{x:1,y:1}},{tip:{x:2,y:2}}],center:{x:0,y:0},width:1024,height:512,arm,armBase:base};
      const alienSprayCanGroup={visible:true,position:new THREE.Vector3(),rotation:{z:0}},characterMotion={rotation:{x:1}};
      const alienSprayMist={visible:true},alienSprayGlow={visible:true};
      const thoughtBubble={style:{}},mistPositions=new Float32Array(72),mistGeometry={attributes:{position:{}}};
      const blipBrain={activeGoalPlan:null};
      const estateInteractionState={version:1,deepOrbitUnlocked:false};
      function ownsBlipBrain(){return false}
      function recordBlipSprayUse(){return false}
      function drawBlipStroke(){painted++} function saveShopState(){} function renderGraffShopSupply(){}
      function saveGraffitiSurface(){saved++} function showToast(){} function playAlienAnimation(){}
      function playEstateTone(){} function recordBrainHobbySession(){}
      function scheduleAlienFreeWill(){scheduled++}
      ${source.slice(start,end)}
      updateAlienGraffiti(.1,1);
      const shaking=alienSprayCanGroup.visible&&!alienSprayMist.visible;
      updateAlienGraffiti(.1,1.1);const shakeAngle=alienSprayCanGroup.rotation.z;
      updateAlienGraffiti(.1,3);
      globalThis.result={saved,painted,scheduled,activeAlienGraffiti,visible:alienSprayCanGroup.visible,shaking,shakeAngle,
        arm:arm.quaternion.toArray(),base:base.toArray(),thought:thoughtBubble.textContent,level:blipSpraySupply.level};
    `,context);
    const result=context.result;
    assert.equal(result.level,0);assert.equal(result.activeAlienGraffiti,null);
    assert.equal(result.saved,1);assert.equal(result.painted,2);assert.equal(result.scheduled,1);
    assert.equal(result.shaking,true);assert.notEqual(result.shakeAngle,0);
    assert.equal(result.visible,false);assert.deepEqual(Array.from(result.arm),Array.from(result.base));
    assert.match(result.thought,/empty/i);
  });
});

test('the last stroke can finish the artwork and empty the can at the same time',async()=>{
  const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=source.indexOf('    function startEmptySprayShake('),end=source.indexOf('    const thoughtBubble=',start);
  const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
  const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
  const context={THREE,consumeSprayStroke};
  runInNewContext(`
    let activeAlienGraffiti={side:'east',elapsed:0,duration:2,nextStroke:0,paintSavedAt:0,motif:'star',
      artConcept:{style:'bubble',word:'BLIP',palette:['#52d9b8','#a88bff'],motif:'cosmic',
        complexity:1,glowAccent:false,inspirationNote:'Wonder is pulling the colours toward the crash site'},
      strokes:[{tip:{x:1,y:1}}],center:{x:1,y:1},width:1024,height:512};
    let atWaypoint=false,waypointPause=0,emptySprayShakeUntil=0,lastAlienGraffitiAt=0,xp=0;
    const blipSpraySupply={level:.5,tier:'starter'},graffitiWidth=2048,graffitiHeight=512;
    const canvas={save(){},restore(){},translate(){},scale(){}};
    const graffitiSurfaces={east:{context:canvas,texture:{},glowContext:canvas,
      canvas:{width:2048,height:512},glowCanvas:{width:512,height:128},glowTexture:{}}};
    const graffitiStudioState={motifs:[],placements:{east:[]}},billboardState={graffitiSessions:0};
    const alienSprayCanGroup={visible:true,position:new THREE.Vector3(),rotation:{z:0}};
    const alienSprayMist={visible:true},alienSprayGlow={visible:true},characterMotion={rotation:{x:0}};
    const thoughtBubble={style:{}},mistPositions=new Float32Array(72),mistGeometry={attributes:{position:{}}};
    function advanceBrainStep(){}
    const blipBrain={activeGoalPlan:null};
    const estateInteractionState={version:1,deepOrbitUnlocked:false};
    function ownsBlipBrain(){return false}
    function recordBlipSprayUse(){return false}
    function drawBlipStroke(){} function saveShopState(){} function renderGraffShopSupply(){}
    function saveGraffitiSurface(){} function showToast(){} function playAlienAnimation(){} function scheduleAlienFreeWill(){}
    function playEstateTone(){} function recordBrainHobbySession(){}
    function recordDiscovery(){} function recordWallGraffitiXp(){xp++} function postFileSave(){}
    function updateBillboardPosterStatus(){} function observePersonality(){} function inspectBlipVision(){}
    ${source.slice(start,end)}
    updateAlienGraffiti(.1,1);
    globalThis.result={activeAlienGraffiti,xp,level:blipSpraySupply.level,
      shaking:alienSprayCanGroup.visible&&!alienSprayMist.visible,thought:thoughtBubble.textContent};
  `,context);
  assert.equal(context.result.activeAlienGraffiti,null);
  assert.equal(context.result.level,0);assert.equal(context.result.xp,1);
  assert.equal(context.result.shaking,true);assert.match(context.result.thought,/£2\.50/);
});

test('host completion learns the mural concept and records an episodic memory',async()=>{
  const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=source.indexOf('    function startEmptySprayShake('),end=source.indexOf('    const thoughtBubble=',start);
  const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
  const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
  const context={THREE,consumeSprayStroke,createBlipBrain,chooseGraffitiConcept,recordBlipArtCompletion,
    recordBlipEpisode,recordBlipSprayUse,boostBlipZoneFondness};
  runInNewContext(`
    const blipBrain=createBlipBrain(null,()=>.5);
    const artConcept=chooseGraffitiConcept(blipBrain,{rank:'King',mood:'curious',wonder:80,canTier:'cosmic'});
    blipBrain.activeArtConcept=artConcept;
    const blipSpraySupply={level:.5,tier:'cosmic'},graffitiWidth=2048,graffitiHeight=512;
    const canvas={save(){},restore(){},translate(){},scale(){}};
    const graffitiSurfaces={billboard:{context:canvas,texture:{},glowContext:canvas,
      canvas:{width:2048,height:512},
      glowCanvas:{width:512,height:128},glowTexture:{}}};
    let activeAlienGraffiti={side:'billboard',elapsed:0,duration:.1,shakeRemaining:0,nextStroke:0,paintSavedAt:0,
      strokes:[{role:'letter-fill',tip:{x:1,y:1}}],center:{x:1,y:1},width:1024,height:512,canTier:'cosmic',artConcept};
    let saved=0,episodes=[];
    let atWaypoint=false,waypointPause=0,lastAlienGraffitiAt=0;
    const character={position:{x:0,z:0}},worldZones={},clock={elapsedTime:2};
    const graffitiStudioState={motifs:[],placements:{east:[],west:[]},sessions:0};
    const billboardState={graffitiSessions:0};
    const alienSprayCanGroup={visible:true,position:new THREE.Vector3(),rotation:{z:0}};
    const alienSprayMist={visible:true},alienSprayGlow={visible:true},characterMotion={rotation:{x:0}};
    const thoughtBubble={style:{}},mistPositions=new Float32Array(72),mistGeometry={attributes:{position:{}}};
    const personality={mood:'curious',lastResearch:null},needs={};
    const estateInteractionState={version:1,deepOrbitUnlocked:false};
    function ownsBlipBrain(){return true}
    function saveBlipBrain(){saved++} function renderBlipLearning(){} function renderBlipIntent(){}
    function recordBrainEpisode(type,text,cooldown){recordBlipEpisode(blipBrain,type,text,Date.now(),cooldown);episodes.push(text)}
    function resolveBlipMemoryZoneId(){return 'skatepark'} function increaseFamiliarity(){}
    function drawBlipStroke(){} function saveShopState(){} function renderGraffShopSupply(){}
    function saveGraffitiSurface(){} function showToast(){} function playAlienAnimation(){}
    function playEstateTone(){} function recordBrainHobbySession(){}
    function scheduleAlienFreeWill(){} function log(){} function recordDiscovery(){}
    function recordWallGraffitiXp(){} function postFileSave(){} function updateBillboardPosterStatus(){}
    const vision=[];
    function observePersonality(){} function advanceBrainStep(){}
    function inspectBlipVision(...args){vision.push(args)}
    ${source.slice(start,end)}
    updateAlienGraffiti(.2,2);
    globalThis.result={murals:blipBrain.artMemory.totalMurals,signature:blipBrain.artMemory.signatureStyle,
      motif:blipBrain.artMemory.favoriteMotif,activeConcept:blipBrain.activeArtConcept,
      episode:episodes[0],episodeType:blipBrain.episodicMemories[0]?.type,saved,vision};
  `,context);
  assert.equal(context.result.murals,1);
  assert.equal(context.result.motif,'cosmic');
  assert.equal(context.result.activeConcept,null);
  assert.equal(context.result.episodeType,'graffiti-piece');
  assert.equal(context.result.vision.length,1);
  assert.equal(context.result.vision[0][0],'graffiti');
  assert.equal(context.result.vision[0][1].width,2048);
  assert.match(context.result.episode,/Cosmic Glow bubble piece with cosmic glyphs on the estate billboard/);
  assert.ok(context.result.saved>=2);
});

test('empty-can AI patrols varied zones, detects nearby coins, and seeks an affordable refill',async()=>{
  const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
  const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
  const start=source.indexOf('    const paintPatrolZones=');
  const end=source.indexOf('    async function triggerAlienFreeWill(',start);
  assert.ok(start>=0&&end>start);
  const context={THREE,bestAffordableSprayCan,findNearbyPaintCoin,createBlipBrain,
    chooseLuckyCoinZone:()=> 'underpass',coinIsInBlipSpotlight:()=>true};
  runInNewContext(`
      let pocketChangePence=0,coins=[],alienDecisionTarget=null,activeNeedsGoal=null,atWaypoint=false,
        waypointPause=0,nextAlienDecisionAt=0;
      const ignoredCurrencyDrops=new Map();
      const graffShop={target:{position:new THREE.Vector3(10,0,0),lookAt:new THREE.Vector3(11,1,0)}};
      const character={position:new THREE.Vector3()},clock={elapsedTime:10},alienBlockedSpots=[];
      const blipSpraySupply={level:0},offeringQueue=[],worldZones={all:()=>['graff-shop','flats','underpass','skatepark','chippy']
        .map((id,i)=>({id,label:id,position:()=>new THREE.Vector3((i+1)*20,0,0)}))};
      const playerPlacement={find:(x,z)=>({x,y:0,z})};
      let isSleeping=false,activeAlienGraffiti=null;
      const blipBrain=createBlipBrain(null,()=>.5);
      blipBrain.activeGoalPlan={steps:['scavenge','restock'],index:0,targetPence:250};
      const thoughtBubble={style:{}};
      function ownsBlipBrain(){return true}
      function advanceBrainStep(){blipBrain.activeGoalPlan.index++}
      function isRecentRoamSpot(){return false}
      function hillAccessWaypoints(){return []} function shopAccessWaypoints(){return []}
      function underpassAccessWaypoints(){return []} function playAlienAnimation(){}
      function findWalkableGround(){return 0} function isOpenGroundSpot(){return true}
      function findRandomOpenGroundTarget(){return null} function getNeedsGoal(){return null}
      ${source.slice(start,end)}
      globalThis.plan=(cash,coinPositions)=>{
        character.position.set(0,0,0);pocketChangePence=cash;
        blipBrain.activeGoalPlan.index=cash>=250?1:0;
        coins=coinPositions.map((x,i)=>({id:String(i),group:{position:new THREE.Vector3(x,0,0)}}));
        assignPaintSupplyGoal();return {target:alienDecisionTarget,until:nextAlienDecisionAt};
      };
      globalThis.patrol=()=>{
        pocketChangePence=0;coins=[];const visited=[];
        for(let i=0;i<5;i++){
          assignPaintSupplyGoal();visited.push(alienDecisionTarget.objectName);
          character.position.copy(alienDecisionTarget.position);
        }
        return visited;
      };
      globalThis.scan=(cash,coinPositions,time)=>{
        pocketChangePence=cash;coins=coinPositions.map((x,i)=>({id:String(i),group:{position:new THREE.Vector3(x,0,0)}}));
        updatePaintSupplySearch(time);return alienDecisionTarget;
      };
  `,context);
  assert.equal(context.plan(250,[3]).target.action,'visit_graff_shop');
  const seek=context.plan(20,[8,2]);
  assert.equal(seek.target.action,'inspect_coin');assert.equal(seek.target.coinId,'1');
  assert.equal(context.plan(20,[23]).target.action,'scavenge_paint');
  assert.ok(new Set(context.patrol()).size>=3);
  context.plan(20,[]);
  assert.equal(context.scan(20,[23],1).action,'scavenge_paint');
  assert.equal(context.scan(20,[22],2).action,'inspect_coin');
  assert.equal(context.scan(250,[22],3).reached,true);
});

test('coin detection uses a 22-unit radius and ignores blocked or more distant pickups',()=>{
  const coin=(id,x,y=0)=>({id,group:{position:{x,y,z:0}}});
  const coins=[coin('far',23),coin('blocked',1),coin('edge',22),coin('near',7)];
  assert.equal(findNearbyPaintCoin(coins,{x:0,y:0,z:0},point=>point.x===1).id,'near');
  assert.equal(findNearbyPaintCoin([coin('edge',22)],{x:0,y:0,z:0},()=>false).id,'edge');
  assert.equal(findNearbyPaintCoin([coin('far',23),coin('high',20,10)],{x:0,y:0,z:0},()=>false),null);
});

test('manual spraying remains independent and commission code is removed',()=>{
  const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const manual=source.slice(source.indexOf('    function paintSpraySegment('),source.indexOf('    function graffitiHitAt('));
  assert.doesNotMatch(manual,/blipSpraySupply|consumeSprayStroke/);
  assert.doesNotMatch(source,/shopCommission|bossman-commission|recordCommissionPaint/);
});

test('empty paint prioritizes resupply over ordinary needs but not rest',()=>{
  const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=source.indexOf('    function handleAlienDecision('),end=source.indexOf('    function skateDismountAt(',start);
  const context={};
  runInNewContext(`
    const thoughtBubble={style:{}},blipSpraySupply={level:0},offeringQueue=[];
    let goal=null,alienDecisionTarget=null,lastSelectedAction='',activeNeedsGoal=null;
    const calls=[];
    function validateAlienDecision(){} function getNeedsGoal(){return goal}
    function assignPaintSupplyGoal(){calls.push('supply')} function assignNeedsGoal(value){calls.push(value)}
    function assignOfferingTarget(){} function assignAlienTarget(value){return value}
    function observeLocalWorldState(){} function log(){}
    ${source.slice(start,end)}
    globalThis.decide=value=>{goal=value;calls.length=0;handleAlienDecision({thought:'Hi',target_action:'wander'},{});return calls.slice()};
  `,context);
  assert.deepEqual(Array.from(context.decide('snack')),['supply']);
  assert.deepEqual(Array.from(context.decide('rest')),['rest']);
});

test('cosmic mask contributes emissive light only with night blending',async()=>{
  const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
  const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
  const start=source.indexOf('    function addGraffitiOverlay('),end=source.indexOf('    function prepareGraffitiWalls(',start);
  const context={THREE};
  runInNewContext(`
      const graffitiGlowNight={value:0},graffitiSurfaces={east:{texture:{},glowTexture:{}},billboard:{texture:{},glowTexture:{}}};
      ${source.slice(start,end)}
      globalThis.compile=side=>{
        const material=addGraffitiOverlay(new THREE.MeshStandardMaterial(),side);
        const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
        material.onBeforeCompile(shader,{});return shader;
      };
  `,context);
  for(const side of ['east','billboard']){
    const shader=context.compile(side);
    assert.equal(shader.uniforms.graffitiGlowNight.value,0);
    assert.match(shader.fragmentShader,/texture2D\(graffitiGlowMap, vGraffitiUv\)\.a \* graffitiPaint\.a \* graffitiGlowNight/);
    assert.ok(shader.fragmentShader.indexOf('vec4 graffitiPaint')<shader.fragmentShader.indexOf('totalEmissiveRadiance += vec3'));
  }
});
