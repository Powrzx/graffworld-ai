import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const supplySource=readFileSync(new URL('../src/spray-supply.js',import.meta.url));
const {sprayCanItems,readSpraySupply,buySprayCan,bestAffordableSprayCan,consumeSprayStroke}=
  await import(`data:text/javascript;base64,${supplySource.toString('base64')}`);
const aiSource=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {findNearbyPaintCoin}=await import(`data:text/javascript;base64,${aiSource.toString('base64')}`);

test('starter supply and purchases use exact prices, refills and affordability',()=>{
  assert.deepEqual(readSpraySupply({}),{level:100,tier:'starter'});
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
      const graffitiSurfaces={east:{context:canvas,texture:{},glowContext:canvas,glowCanvas:{width:512,height:128},glowTexture:{}}};
      const base=new THREE.Quaternion(),arm={quaternion:new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),1)};
      let activeAlienGraffiti={side:'east',elapsed:0,duration:2,nextStroke:0,paintSavedAt:0,
        strokes:[{tip:{x:1,y:1}},{tip:{x:2,y:2}}],center:{x:0,y:0},width:1024,height:512,arm,armBase:base};
      const alienSprayCanGroup={visible:true,position:new THREE.Vector3(),rotation:{z:0}},characterMotion={rotation:{x:1}};
      const alienSprayMist={visible:true},alienSprayGlow={visible:true};
      const thoughtBubble={style:{}},mistPositions=new Float32Array(72),mistGeometry={attributes:{position:{}}};
      function drawBlipStroke(){painted++} function saveShopState(){} function renderGraffShopSupply(){}
      function saveGraffitiSurface(){saved++} function showToast(){} function playAlienAnimation(){}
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
      strokes:[{tip:{x:1,y:1}}],center:{x:1,y:1},width:1024,height:512};
    let atWaypoint=false,waypointPause=0,emptySprayShakeUntil=0,lastAlienGraffitiAt=0,xp=0;
    const blipSpraySupply={level:.5,tier:'starter'},graffitiWidth=2048,graffitiHeight=512;
    const canvas={save(){},restore(){},translate(){},scale(){}};
    const graffitiSurfaces={east:{context:canvas,texture:{},glowContext:canvas,glowCanvas:{width:512,height:128},glowTexture:{}}};
    const graffitiStudioState={motifs:[],placements:{east:[]}},billboardState={graffitiSessions:0};
    const alienSprayCanGroup={visible:true,position:new THREE.Vector3(),rotation:{z:0}};
    const alienSprayMist={visible:true},alienSprayGlow={visible:true},characterMotion={rotation:{x:0}};
    const thoughtBubble={style:{}},mistPositions=new Float32Array(72),mistGeometry={attributes:{position:{}}};
    function drawBlipStroke(){} function saveShopState(){} function renderGraffShopSupply(){}
    function saveGraffitiSurface(){} function showToast(){} function playAlienAnimation(){} function scheduleAlienFreeWill(){}
    function recordDiscovery(){} function recordWallGraffitiXp(){xp++} function postFileSave(){}
    function updateBillboardPosterStatus(){} function observePersonality(){}
    ${source.slice(start,end)}
    updateAlienGraffiti(.1,1);
    globalThis.result={activeAlienGraffiti,xp,level:blipSpraySupply.level,
      shaking:alienSprayCanGroup.visible&&!alienSprayMist.visible,thought:thoughtBubble.textContent};
  `,context);
  assert.equal(context.result.activeAlienGraffiti,null);
  assert.equal(context.result.level,0);assert.equal(context.result.xp,1);
  assert.equal(context.result.shaking,true);assert.match(context.result.thought,/£2\.50/);
});

test('empty-can AI patrols varied zones, detects nearby coins, and seeks an affordable refill',async()=>{
  const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
  const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
  const start=source.indexOf('    const paintPatrolZones=');
  const end=source.indexOf('    async function triggerAlienFreeWill(',start);
  assert.ok(start>=0&&end>start);
  const context={THREE,bestAffordableSprayCan,findNearbyPaintCoin};
  runInNewContext(`
      let pocketChangePence=0,coins=[],alienDecisionTarget=null,activeNeedsGoal=null,atWaypoint=false,
        waypointPause=0,nextAlienDecisionAt=0;
      const graffShop={target:{position:new THREE.Vector3(10,0,0),lookAt:new THREE.Vector3(11,1,0)}};
      const character={position:new THREE.Vector3()},clock={elapsedTime:10},alienBlockedSpots=[];
      const blipSpraySupply={level:0},offeringQueue=[],worldZones={all:()=>['graff-shop','flats','underpass','skatepark','chippy']
        .map((id,i)=>({id,label:id,position:()=>new THREE.Vector3((i+1)*20,0,0)}))};
      const playerPlacement={find:(x,z)=>({x,y:0,z})};
      let isSleeping=false,activeAlienGraffiti=null;
      const thoughtBubble={style:{}};
      function isRecentRoamSpot(){return false}
      function hillAccessWaypoints(){return []} function shopAccessWaypoints(){return []}
      function underpassAccessWaypoints(){return []} function playAlienAnimation(){}
      function findWalkableGround(){return 0} function isOpenGroundSpot(){return true}
      function findRandomOpenGroundTarget(){return null} function getNeedsGoal(){return null}
      ${source.slice(start,end)}
      globalThis.plan=(cash,coinPositions)=>{
        character.position.set(0,0,0);pocketChangePence=cash;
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
  assert.equal(new Set(context.patrol()).size,5);
  context.plan(20,[]);
  assert.equal(context.scan(20,[23],1).action,'scavenge_paint');
  assert.equal(context.scan(20,[22],2).action,'inspect_coin');
  assert.equal(context.scan(250,[22],3).action,'visit_graff_shop');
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
