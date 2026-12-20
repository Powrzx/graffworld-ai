import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function section(start,end){
  const first=source.indexOf(start),last=source.indexOf(end,first);
  assert.ok(first>=0&&last>first,`missing source section: ${start}`);
  return source.slice(first,last);
}

const visitors=section('    let chipChippyVisitActive=','    function graffitiWallCenter(');
const chipArrival=section("if(companion.name==='Chip'&&companion.mode==='chippy-approach'){",
  "            if(companion.mode==='football-chase'");
const blipArrival=section("if(alienDecisionTarget.action==='visit_chippy_van'){",
  "          }else if(alienDecisionTarget.action==='inspect_coin'){")+'}';
const blipArrivalGuard=section('followingDecision&&distance<=.12&&!alienDecisionTarget.reached){',
  '\n          alienDecisionTarget.reached=true;').replace(/\)\{$/,'');

function createWorld(){
  const context={};
  runInNewContext(`
    class Vector3{
      constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z}
      clone(){return new Vector3(this.x,this.y,this.z)}
      add(v){this.x+=v.x;this.y+=v.y;this.z+=v.z;return this}
    }
    const THREE={Vector3,MathUtils:{randFloat:(min,max)=>(min+max)/2,clamp:(value,min,max)=>Math.max(min,Math.min(max,value))}};
    const novelty={score:()=>1};
    const blipSpraySupply={level:100};
    const character={position:new Vector3(1,0,1)};
    const chip={name:'Chip',loaded:true,mode:'wander',target:null,initialActivityChosen:true,
      pauseUntil:0,actor:{position:new Vector3(2,0,2),rotation:{y:0}}};
    const chippyVan={open:true,blipAssigned:false,nextBlipVisit:0,nextChipVisit:0,
      blipSpot:new Vector3(19,0,25),chipSpot:new Vector3(21,0,25),
      group:{position:new Vector3(20,0,27)},
      hatch:{getWorldPosition:()=>new Vector3(19.3,1.7,26)}};
    let alienDecisionTarget=null,isSleeping=false,isThinking=false,pendingFreeWill=false,
      activeNeedsGoal=null,activeAlienGraffiti=null,skateRide=null,gravityLeak=null,
      foodComaPending=false,weatherMode='clear',weatherSnowIntensity=0,rainIntensity=0,
      offeringPauseUntil=0,needsGoal=null,
      nextAlienDecisionAt=0,atWaypoint=false,waypointPause=0,shopOpen=false,busStop=null;
    const offeringQueue=[],thoughtBubble={style:{}},calls={menu:0,purchases:[],vocals:[],bubbles:[],animations:[]};
    const document={querySelector:()=>({classList:{contains:()=>shopOpen}})};
    function getCompanion(){return chip}
    function getNeedsGoal(){return needsGoal}
    function findWalkableGround(){return 0}
    function isOpenGroundSpot(){return true}
    function companionGroundTarget(cat,x,z,y){return new Vector3(x,y,z)}
    function hillAccessWaypoints(){return []}
    function underpassAccessWaypoints(){return []}
    function shopAccessWaypoints(position){return [{position}]}
    function setCompanionTarget(cat,position,mode){cat.target=position&&position.clone();cat.mode=mode}
    function playAlienAnimation(name){calls.animations.push(name)}
    function setCompanionBubble(cat,text,time){calls.bubbles.push({text,time})}
    function playCompanionVocal(cat,kind,time){calls.vocals.push({kind,time})}
    function openChippyMenu(){calls.menu++}
    function blipAutonomousPurchase(location){calls.purchases.push(location)}
    ${visitors}
    function arriveChip(time,distance){
      const companion=chip,actor=chip.actor;
      if(companion.target&&distance<=.34){
        companion.target=null;
        ${chipArrival}
      }
    }
    function arriveBlip(time,distance){
      const followingDecision=Boolean(alienDecisionTarget);
      if(${blipArrivalGuard}&&!alienDecisionTarget.waypoints.length){
        alienDecisionTarget.reached=true;
        ${blipArrival}
      }
    }
    globalThis.world={
      update:updateChippyVisitors,arriveChip,arriveBlip,van:chippyVan,chip,character,calls,
      state:()=>({alienDecisionTarget,nextAlienDecisionAt,atWaypoint,waypointPause}),
      set:(key,value)=>{
        switch(key){
          case 'alienDecisionTarget':alienDecisionTarget=value;break;
          case 'isSleeping':isSleeping=value;break;
          case 'isThinking':isThinking=value;break;
          case 'pendingFreeWill':pendingFreeWill=value;break;
          case 'activeNeedsGoal':activeNeedsGoal=value;break;
          case 'needsGoal':needsGoal=value;break;
          case 'activeAlienGraffiti':activeAlienGraffiti=value;break;
          case 'skateRide':skateRide=value;break;
          case 'gravityLeak':gravityLeak=value;break;
          case 'foodComaPending':foodComaPending=value;break;
          case 'weatherMode':weatherMode=value;weatherSnowIntensity=value==='snow'?1:0;
            rainIntensity=value==='rain'?1:0;break;
          case 'shopOpen':shopOpen=value;break;
          case 'offering':offeringQueue.push(value);break;
          case 'nextAlienDecisionAt':nextAlienDecisionAt=value;break;
          case 'busStop':busStop=value;break;
          case 'paintLevel':blipSpraySupply.level=value;break;
        }
      }
    };
  `,context);
  return context.world;
}

test('open van schedules routed visits without moving either character',()=>{
  const w=createWorld();
  w.update(10);
  const target=w.state().alienDecisionTarget;
  assert.equal(target.action,'visit_chippy_van');
  assert.equal(target.reached,false);
  assert.equal(target.position.x,w.van.blipSpot.x);
  assert.equal(w.van.blipAssigned,true);
  assert.ok(w.van.nextBlipVisit>10);
  assert.equal(w.chip.mode,'chippy-approach');
  assert.equal(w.chip.target.x,w.van.chipSpot.x);
  assert.ok(w.van.nextChipVisit>10);
  assert.equal(w.character.position.x,1);
  assert.equal(w.chip.actor.position.x,2);
  assert.equal(w.calls.menu,0);
});

test('empty paint defers Blip’s chippy visit without blocking Chip',()=>{
  const w=createWorld();
  w.set('paintLevel',0);w.update(10);
  assert.equal(w.van.blipAssigned,false);
  assert.equal(w.chip.mode,'chippy-approach');
});

test('visitors wait until the shutter is fully open',()=>{
  const w=createWorld();
  w.van.open=false;
  w.update(10);
  assert.equal(w.state().alienDecisionTarget,null);
  assert.equal(w.chip.mode,'wander');
  w.van.open=true;
  w.update(11);
  assert.equal(w.state().alienDecisionTarget.action,'visit_chippy_van');
  assert.equal(w.chip.mode,'chippy-approach');
});

test('Chip visits from ordinary roaming or following even with an active target',()=>{
  for(const mode of ['wander','follow']){
    const w=createWorld();
    w.chip.mode=mode;
    w.chip.target={x:4,y:0,z:5};
    w.chip.pauseUntil=20;
    w.update(10);
    assert.equal(w.chip.mode,'chippy-approach',mode);
    assert.equal(w.chip.target.x,w.van.chipSpot.x);
  }
});

test('Blip visits as soon as an ordinary task finishes before a competing skate visit',()=>{
  const w=createWorld();
  const ordinary={action:'explore_underpass',reached:false};
  w.set('alienDecisionTarget',ordinary);
  w.set('nextAlienDecisionAt',100);
  w.update(10);
  assert.equal(w.state().alienDecisionTarget,ordinary);
  ordinary.reached=true;
  w.update(11);
  assert.equal(w.state().alienDecisionTarget.action,'visit_chippy_van');
});

test('visitor scheduling runs after movement and before skate decisions',()=>{
  const animate=section('    function animate(){','      if(isSleeping){\n        for(let i=0;i<sleepParticleSprites');
  const arrival=animate.indexOf("alienDecisionTarget.reached=true;");
  const scheduler=animate.lastIndexOf('updateChippyVisitors(time);');
  const skate=animate.indexOf('maybeAssignSkateVisit(time);');
  assert.ok(arrival>=0&&arrival<scheduler&&scheduler<skate);
});

test('Blip leaves completed special actions their existing pause',()=>{
  const w=createWorld();
  const special={action:'inspect_bus_stop',reached:true};
  w.set('alienDecisionTarget',special);
  w.set('nextAlienDecisionAt',100);
  w.update(10);
  assert.equal(w.state().alienDecisionTarget,special);
});

test('Blip visits without opening the menu after reaching the final waypoint',()=>{
  const w=createWorld();
  w.update(10);
  w.arriveBlip(11,1);
  assert.equal(w.calls.menu,0);
  w.state().alienDecisionTarget.waypoints.push({position:w.van.blipSpot});
  w.arriveBlip(12,0);
  assert.equal(w.calls.menu,0);
  w.state().alienDecisionTarget.waypoints.length=0;
  w.arriveBlip(13,0);
  assert.equal(w.calls.menu,0);
  assert.deepEqual([...w.calls.purchases],['chippy']);
  assert.equal(w.state().alienDecisionTarget.reached,true);
  assert.ok(w.state().nextAlienDecisionAt>13);
  w.arriveBlip(14,0);
  w.update(14);
  assert.equal(w.calls.menu,0);
  assert.deepEqual([...w.calls.purchases],['chippy']);
});

test('a late Blip arrival cannot open a closed van',()=>{
  const w=createWorld();
  w.update(10);
  w.van.open=false;
  w.arriveBlip(11,0);
  assert.equal(w.calls.menu,0);
  assert.equal(w.calls.purchases.length,0);
  assert.equal(w.van.blipAssigned,false);
  assert.equal(w.state().nextAlienDecisionAt,13);
});

test('Chip settles facing the hatch and meows periodically after arrival',()=>{
  const w=createWorld();
  w.update(10);
  w.arriveChip(11,1);
  assert.equal(w.chip.mode,'chippy-approach');
  w.arriveChip(12,0);
  assert.equal(w.chip.mode,'chippy-watch');
  assert.equal(w.chip.target,null);
  assert.equal(w.chip.actor.rotation.y,Math.atan2(19.3-2,26-2));
  const first=w.chip.chippyNextMeowAt;
  w.update(first-.01);
  assert.equal(w.calls.vocals.length,0);
  w.update(first);
  assert.equal(w.calls.vocals.length,1);
  assert.equal(w.calls.vocals[0].kind,'beg');
  w.update(first+1);
  assert.equal(w.calls.vocals.length,1);
  w.update(w.chip.chippyNextMeowAt);
  assert.equal(w.calls.vocals.length,2);
});

test('Chip arrival and follow decisions are integrated with companion movement',()=>{
  const movement=section('    function updateCompanions(dt,time,visitorWalking){','    let chipChippyVisitActive=');
  assert.match(movement,/if\(distance<=\.34\)\{[\s\S]*?mode==='chippy-approach'/);
  assert.match(movement,/'chippy-approach','chippy-watch'\]\.includes\(companion\.mode\)/);
});

test('closing cancels only active chippy visits and allows later visits',()=>{
  const w=createWorld();
  w.update(10);
  w.van.open=false;
  w.update(11);
  assert.equal(w.state().alienDecisionTarget,null);
  assert.equal(w.van.blipAssigned,false);
  assert.equal(w.chip.mode,'wander');
  assert.equal(w.chip.target,null);
  assert.equal(w.state().nextAlienDecisionAt,13);
  w.van.open=true;
  w.update(200);
  assert.equal(w.state().alienDecisionTarget.action,'visit_chippy_van');
  assert.equal(w.chip.mode,'chippy-approach');

  const other={action:'needs_rest',reached:false};
  w.set('alienDecisionTarget',other);
  w.chip.mode='food-rush';
  const foodTarget=w.chip.target;
  w.van.open=false;
  w.update(201);
  assert.equal(w.state().alienDecisionTarget,other);
  assert.equal(w.chip.mode,'food-rush');
  assert.equal(w.chip.target,foodTarget);
});

test('Blip does not replace unreached tasks, needs, activities, or an open shop',()=>{
  for(const [key,value] of [
    ['alienDecisionTarget',{action:'inspect_offering',reached:false}],
    ['needsGoal','snack'],['activeNeedsGoal','rest'],['isSleeping',true],
    ['isThinking',true],['pendingFreeWill',true],['activeAlienGraffiti',{}],
    ['skateRide',{}],['gravityLeak',{}],['offering',{}],['shopOpen',true],
    ['busStop',{phase:'approaching'}],['busStop',{phase:'stopped'}]
  ]){
    const w=createWorld();
    w.set(key,value);
    w.update(10);
    assert.notEqual(w.state().alienDecisionTarget?.action,'visit_chippy_van',key);
    if(key==='alienDecisionTarget')assert.equal(w.state().alienDecisionTarget,value);
  }
});

test('Chip preserves special actions and yields an active visit to higher priorities',()=>{
  for(const [key,value] of [
    ['mode','food-rush'],['mode','food-greed'],['mode','shop-watch'],
    ['mode','shop-escort'],['mode','cuddle'],['mode','box-nap'],
    ['shopRun',true],['foodOfferingId','food'],
    ['boxNapState','inside'],['escortUfo',true]
  ]){
    const w=createWorld();
    w.chip[key]=value;
    w.update(10);
    assert.notEqual(w.chip.mode,'chippy-approach',key+': '+value);
    assert.equal(w.chip[key],value);
  }
  for(const [key,value] of [['isSleeping',true],['foodComaPending',true],['weatherMode','snow']]){
    const w=createWorld();
    w.set(key,value);
    w.update(10);
    assert.equal(w.chip.mode,'wander',key);
  }
  const w=createWorld();
  w.update(10);
  w.chip.mode='food-rush';
  w.chip.target={food:true};
  w.update(11);
  assert.equal(w.chip.mode,'food-rush');
  assert.equal(w.chip.target.food,true);
  w.set('isSleeping',true);
  w.van.open=false;
  w.update(12);
  assert.equal(w.chip.mode,'food-rush');

  const sleeper=createWorld();
  sleeper.update(10);
  sleeper.set('isSleeping',true);
  sleeper.update(11);
  assert.equal(sleeper.chip.mode,'wander');
  assert.equal(sleeper.chip.target,null);
});

test('Chip retries promptly after an interrupted or blocked approach',()=>{
  const w=createWorld();
  w.update(10);
  w.chip.mode='wander';
  w.chip.target={x:3,z:4};
  w.update(11);
  assert.equal(w.chip.mode,'wander');
  w.update(18);
  assert.equal(w.chip.mode,'wander');
  w.update(19);
  assert.equal(w.chip.mode,'chippy-approach');
});
