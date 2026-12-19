import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const load=async path=>import(`data:text/javascript;base64,${readFileSync(new URL(path,import.meta.url)).toString('base64')}`);
const THREE=await load('../vendor/three.module.js');
const {createNoveltyEngine}=await load('../src/characters-ai.js');
const {createWorldZoneRegistry}=await load('../src/poi-interactions.js');

test('each character retains only their latest five actions and four visits',()=>{
  const engine=createNoveltyEngine();
  for(const name of ['Blip','Binx','Chip']){
    for(let i=0;i<7;i++)engine.recordAction(name,`${name}-action-${i}`);
    for(let i=0;i<6;i++)engine.recordVisit(name,`${name}-zone-${i}`);
    assert.deepEqual(engine.getMemory(name),{
      actions:[2,3,4,5,6].map(i=>`${name}-action-${i}`),
      zones:[2,3,4,5].map(i=>`${name}-zone-${i}`)
    });
  }
  engine.recordAction('Binx','different');
  assert.equal(engine.getMemory('Blip').actions.at(-1),'Blip-action-6');
});

test('repeated actions and locations are strongly penalized independently per character',()=>{
  const engine=createNoveltyEngine();
  const fresh=engine.score('Binx','watch','shop');
  engine.recordAction('Binx','watch');engine.recordVisit('Binx','shop');
  assert.ok(engine.score('Binx','watch','shop')<fresh*.05);
  assert.equal(engine.score('Chip','watch','shop'),fresh);
  for(let i=0;i<5;i++)engine.recordAction('Binx',`other-${i}`);
  for(let i=0;i<4;i++)engine.recordVisit('Binx',`other-${i}`);
  assert.equal(engine.score('Binx','watch','shop'),fresh);
});

test('vibes rotate after ten minutes and change relevant zone priorities',()=>{
  const engine=createNoveltyEngine();
  assert.equal(engine.vibe.id,'skater');
  assert.ok(engine.score('Blip','wander','park',['skate'])>engine.score('Blip','wander','shop',['food']));
  assert.equal(engine.update(599),null);
  assert.equal(engine.update(600).id,'art');
  assert.equal(engine.update(1200).id,'birds');
  assert.ok(engine.score('Chip','wander','park',['pigeons'])>engine.score('Chip','wander','shop',['food']));
  assert.equal(engine.update(1800).id,'snacks');
  assert.equal(engine.update(2400).id,'signal');
  assert.equal(engine.update(3000).id,'skater');
});

test('registered and subsequently added metadata zones are discovered at world positions',()=>{
  const registry=createWorldZoneRegistry(THREE),world=new THREE.Group(),parent=new THREE.Group();
  registry.register({id:'shop',label:'Shop',tags:['food'],position:()=>new THREE.Vector3(5,0,0),radius:3});
  world.add(parent);parent.position.set(20,0,4);
  registry.discover(world);
  const added=new THREE.Group();added.position.set(2,0,0);
  added.userData.worldZone={id:'garden',label:'Garden',tags:['shade'],radius:4};parent.add(added);
  registry.discover(world);registry.discover(world);
  assert.deepEqual(registry.all().map(zone=>zone.id),['shop','garden']);
  assert.equal(registry.nearest(new THREE.Vector3(22,0,4)).id,'garden');
  assert.equal(registry.nearest(new THREE.Vector3(22,8,4)),null);
  assert.deepEqual(registry.all()[1].tags,['shade']);
  assert.throws(()=>registry.register({id:'bad',label:'Bad',tags:[],position:()=>null,radius:0}),/Invalid world zone/);
});

test('Blip chooses a registered curiosity approach and looks at the prop',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('    function pickWanderDestination(){');
  const end=html.indexOf('    const alienStuckAnchor=',start);
  assert.ok(start>=0&&end>start);
  const zones=createWorldZoneRegistry(THREE);
  const target={id:'vending-machine',label:'Cold-drinks vending machine',tags:['food','signal'],
    position:new THREE.Vector3(10,.12,0),lookAt:new THREE.Vector3(12,1.3,0),radius:2};
  zones.register({...target,position:()=>target.position});
  const context={THREE,worldDressing:{curiosityTargets:[target]},worldZones:zones,
    pickWanderCandidate:()=>null,isRecentRoamSpot:()=>false,alienBlockedSpots:[],
    findWalkableGround:()=>.12,isOpenGroundSpot:()=>true,character:{position:new THREE.Vector3()},
    hillAccessWaypoints:()=>[],underpassAccessWaypoints:()=>[],hasSolidCollision:()=>false,characterHeight:1.15,
    novelty:{score:()=>1},chooseNovelCandidate:candidates=>candidates[0]};
  runInNewContext(`${html.slice(start,end)}\nglobalThis.result=pickWanderDestination();`,context);
  assert.equal(context.result.zoneId,target.id);
  assert.equal(context.result.lookAt,target.lookAt);
  assert.equal(context.result.position.x,target.position.x);
});

function scene(zoneId,options={}){
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('    const noveltyActors='),end=html.indexOf('    const clock=new THREE.Clock()',start);
  assert.ok(start>=0&&end>start);
  const cats=['Binx','Chip'].map((name,index)=>({
    name,loaded:true,mode:'wander',target:null,height:.42,
    actor:{position:new THREE.Vector3(index+4,0,0)}
  }));
  const zone={id:zoneId,label:zoneId,tags:['shade']};
  const logs=[],context={THREE,novelty:createNoveltyEngine(),companions:cats,
    worldZones:{nearest:()=>zone,discover(){}},world:{},
    character:{position:new THREE.Vector3(),rotation:{y:0}},alienDecisionTarget:null,
    skateRide:options.skating?{kind:'funbox'}:null,
    isSleeping:!!options.sleeping,isThinking:false,foodComaPending:false,weatherMode:options.snow?'snow':'clear',
    gravityLeak:null,activeNeedsGoal:null,activeAlienGraffiti:null,offeringQueue:[],
    getNeedsGoal:()=>null,getCompanion:name=>cats.find(cat=>cat.name===name),
    companionGroundTarget:(cat,x,z,y)=>new THREE.Vector3(x,y,z),hasSolidCollision:()=>false,
    setCompanionTarget:(cat,target,mode)=>{cat.target=target;cat.mode=mode},
    log:message=>logs.push(message),document:{querySelector:()=>({})},
    chippyVan:{open:!!options.chippyOpen},
    skateArea:options.skating?{crateApproach:new THREE.Vector3(2,0,1)}:null,
    targetAnchors:{graffitiEast:{position:new THREE.Vector3(1,0,1)}},
    showToast:()=>assert.fail('unexpected zone error')};
  runInNewContext(`${html.slice(start,end)}\nupdateZoneNovelty(1,false);updateZoneNovelty(2,false);`,context);
  return {cats,logs};
}

test('shade gathering is coordinated, non-repeating, and yields to sleep and snow',()=>{
  const result=scene('trees');
  assert.deepEqual(result.cats.map(cat=>cat.mode),['zone-gather','zone-gather']);
  assert.equal(result.logs.length,1);
  assert.match(result.logs[0],/Binx and Chip are coming over/);
  for(const options of [{sleeping:true},{snow:true}]){
    const blocked=scene('trees',options);
    assert.ok(blocked.cats.every(cat=>cat.mode==='wander'));
    assert.equal(blocked.logs.length,0);
  }
});

test('chippy scenes wait for opening and leave Chip free to use the hatch behavior',()=>{
  const closed=scene('chippy');
  assert.ok(closed.cats.every(cat=>cat.target===null));
  const open=scene('chippy',{chippyOpen:true});
  assert.ok(open.cats[0].target);
  assert.equal(open.cats[1].target,null);
});

test('underpass, shop and billboard scenes use their distinct companion behaviors',()=>{
  assert.deepEqual(scene('underpass').cats.map(cat=>cat.mode),['wall-watch','zone-gather']);
  assert.deepEqual(scene('shop').cats.map(cat=>cat.mode),['zone-gather','shop-watch']);
  assert.deepEqual(scene('billboard').cats.map(cat=>cat.mode),['billboard-watch','zone-gather']);
});

test('Binx heads to the skate crates during a nearby ride',()=>{
  const result=scene('skatepark',{skating:true});
  assert.equal(result.cats[0].mode,'crate-approach');
  assert.match(result.logs[0],/crates to watch/);
});
