import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const load=async path=>import(`data:text/javascript;base64,${readFileSync(new URL(path,import.meta.url)).toString('base64')}`);
const THREE=await load('../vendor/three.module.js');
const {createNoveltyEngine,createCharacterCollision}=await load('../src/characters-ai.js');
const {createWorldZoneRegistry,createGraffShop,resolveBlipMemoryZoneId,discoverNeighborhoodBuildings}=
  await load('../src/poi-interactions.js');
const {createLocationSubtitle}=await load('../src/ui-hud.js');

test('all six building families discover walkable roofs',()=>{
  const model=new THREE.Group();
  function add(name,x,z,width=4,height=3,depth=4){
    const root=new THREE.Group();root.name=name;root.position.set(x,0,z);
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),new THREE.MeshBasicMaterial());
    mesh.name=`${name} shell`;mesh.position.y=height/2;root.add(mesh);
    model.add(root);return root;
  }
  add('shedplot',-30,-80);
  add('substation',-105,-80);
  const control=new THREE.Group();control.name='substation2.001';model.add(control);
  const controlMesh=new THREE.Mesh(new THREE.BoxGeometry(5,5,5),new THREE.MeshBasicMaterial());
  controlMesh.name='substation2';controlMesh.position.set(110,2.5,-80);control.add(controlMesh);
  add('launderette.001',88,0);
  add('garages',-50,92);
  const arcade=new THREE.Group();arcade.name='arcade.001';model.add(arcade);
  const arcadeMesh=new THREE.Mesh(new THREE.BoxGeometry(6,4,5),new THREE.MeshBasicMaterial());
  arcadeMesh.name='arcade';arcadeMesh.position.set(0,2,92);arcade.add(arcadeMesh);
  model.updateMatrixWorld(true);
  const buildings=discoverNeighborhoodBuildings(THREE,model);
  for(const key of ['community-garden','substation-yard','control-yard','launderette','garages','arcade']){
    const site=buildings[key][0];
    assert.ok(site,`${key} not found`);
    assert.ok(site.roofSurfaces.some(surface=>surface.y>site.bounds.min.y+1.8),`${key} has no roof`);
  }
  assert.equal(buildings['community-garden'].length,1);
});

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
  const taggedShop=new THREE.Group();
  taggedShop.userData.worldZone={id:'shop',label:'Shop detail',tags:['food'],visualTraits:['brick'],radius:3};
  parent.add(taggedShop);
  registry.discover(world);
  const added=new THREE.Group();added.position.set(2,0,0);
  added.userData.worldZone={id:'garden',label:'Garden',tags:['shade'],visualTraits:['glass'],radius:4};parent.add(added);
  registry.discover(world);registry.discover(world);
  assert.deepEqual(registry.all().map(zone=>zone.id),['shop','garden']);
  assert.equal(registry.nearest(new THREE.Vector3(22,0,4)).id,'garden');
  assert.equal(registry.nearest(new THREE.Vector3(22,8,4)),null);
  assert.equal(registry.all()[0].object,taggedShop);
  assert.deepEqual(registry.all()[0].visualTraits,['brick']);
  assert.deepEqual(registry.all()[1].tags,['shade']);
  assert.deepEqual(registry.all()[1].visualTraits,['glass']);
  assert.throws(()=>registry.register({id:'bad',label:'Bad',tags:[],position:()=>null,radius:0}),/Invalid world zone/);
});

test('all new neighborhood zones render their requested HUD subtitles',()=>{
  const expected=[
    ['community-garden','COMMUNITY GARDEN'],['substation-yard','SUBSTATION YARD'],
    ['control-yard','CONTROL YARD'],['launderette','LAUNDERETTE'],
    ['garages','LOCK-UP GARAGES'],['arcade','RETRO ARCADE']
  ];
  for(const [index,[id,label]] of expected.entries()){
    const zones=createWorldZoneRegistry(THREE),position=new THREE.Vector3();
    zones.register({id,label,tags:[],position:()=>position,radius:12});
    const element={textContent:''};
    const subtitle=createLocationSubtitle({element,worldZones:zones,
      tunnelBounds:new THREE.Box3(),moundBounds:new THREE.Box3()});
    subtitle.update({time:index,mode:'walk',cameraPosition:new THREE.Vector3(0,1.1,0),
      focusPosition:new THREE.Vector3(0,1.1,0),eyeHeight:1.1});
    assert.equal(element.textContent,`${label} · DUSK`);
  }
});

test('spatial learning maps shop, chippy, bus and uncovered path positions to canonical zones',()=>{
  const registry=createWorldZoneRegistry(THREE);
  registry.register({id:'graff-shop',label:'Graff Shop',tags:[],position:()=>new THREE.Vector3(5,0,0),radius:3});
  registry.register({id:'shop',label:"Bossman's Shop",tags:[],position:()=>new THREE.Vector3(20,0,0),radius:4});
  registry.register({id:'chippy',label:'Late-Night Chippy',tags:[],position:()=>new THREE.Vector3(40,0,0),radius:4});
  registry.register({id:'bus',label:'Bus Stop',tags:[],position:()=>new THREE.Vector3(60,0,0),radius:4});
  registry.register({id:'observatory',label:'New Observatory',tags:[],position:()=>new THREE.Vector3(80,0,0),radius:4});
  assert.equal(resolveBlipMemoryZoneId(registry,new THREE.Vector3(5,0,0)),'graff-shop');
  assert.equal(resolveBlipMemoryZoneId(registry,new THREE.Vector3(20,0,0)),'bossman');
  assert.equal(resolveBlipMemoryZoneId(registry,new THREE.Vector3(40,0,0)),'chippy');
  assert.equal(resolveBlipMemoryZoneId(registry,new THREE.Vector3(60,0,0)),'bus-stop');
  assert.equal(resolveBlipMemoryZoneId(registry,new THREE.Vector3(80,0,0)),'observatory');
  assert.equal(resolveBlipMemoryZoneId(registry,new THREE.Vector3(100,0,0)),'cut-through');
});

test('Graff Shop is grounded, textured, solid on every side, and lights up at night',t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document'),texts=[];
  t.after(()=>previous?Object.defineProperty(globalThis,'document',previous):delete globalThis.document);
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText:text=>texts.push(text)})})};
  const world=new THREE.Group(),model=new THREE.Group(),ground=new THREE.Mesh(
    new THREE.PlaneGeometry(100,100),new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  ground.rotation.x=-Math.PI/2;ground.position.y=.2;world.add(ground,model);
  model.scale.setScalar(2);
  const texture=new THREE.Texture(),shop=new THREE.Mesh(new THREE.BoxGeometry(4,3,6),
    new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));
  shop.name='GrAfFsHoP';shop.position.set(5,.5,4);model.add(shop);world.updateMatrixWorld(true);
  const result=createGraffShop({THREE,model,world,renderer:{capabilities:{getMaxAnisotropy:()=>8}},groundSurfaces:[ground]});
  assert.ok(Math.abs(result.box.min.y-.2)<1e-6);
  assert.equal(texture.colorSpace,THREE.SRGBColorSpace);assert.equal(texture.anisotropy,8);
  assert.deepEqual(texts,['GRAFF SHOP']);assert.equal(result.target.label,'Graff Shop');
  assert.ok(result.target.position.x<result.box.min.x);
  assert.equal(result.interactionPosition.x,result.box.min.x);
  assert.equal(result.interactionPosition.z,result.target.position.z);
  const collision=createCharacterCollision(THREE,()=>{},()=>0);
  collision.registerCollisionModel(result.collider);
  const center=result.box.getCenter(new THREE.Vector3());
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const edge=dx?(result.box.max.x-result.box.min.x)/2:(result.box.max.z-result.box.min.z)/2;
    for(const [height,radius] of [[1.7,.45],[1.15,.45],[.42,.24]]){
      assert.equal(collision.hasSolidCollision(center.x-dx*(edge+.2),center.z-dz*(edge+.2),
        dx*.2,dz*.2,.2,height,radius),true);
    }
  }
  result.update(0,1);const day=result.sign.material.emissiveIntensity;
  assert.equal(result.light.intensity,0);
  result.update(1,1);assert.ok(result.sign.material.emissiveIntensity>day);
  assert.ok(result.light.intensity>0);
});

test('Blip chooses a registered curiosity approach and looks at the prop',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('    function pickWanderDestination(){');
  const end=html.indexOf('    const alienStuckAnchor=',start);
  assert.ok(start>=0&&end>start);
  for(const [id,label] of [['vending-machine','Cold-drinks vending machine'],['graff-shop','Graff Shop']]){
    const zones=createWorldZoneRegistry(THREE);
    const target={id,label,tags:['signal'],position:new THREE.Vector3(10,.12,0),
      lookAt:new THREE.Vector3(12,1.3,0),radius:2};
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
  }
});

test('both cats can choose the Graff Shop zone as a roam destination',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('    function chooseCompanionRoamTarget(');
  const end=html.indexOf('    function isFoodOffering(',start);
  assert.ok(start>=0&&end>start);
  const point=new THREE.Vector3(10,.12,0);
  const zone={id:'graff-shop',label:'Graff Shop',tags:['taggable'],position:()=>point};
  for(const name of ['Binx','Chip']){
    const companion={name,actor:{position:new THREE.Vector3()},height:.42,blockedSpots:[]};
    const context={companion,worldZones:{all:()=>[zone]},novelty:{score:()=>1},
      companionGroundTarget:(_cat,x,z,y)=>new THREE.Vector3(x,y,z),isRecentRoamSpot:()=>false,
      hasSolidCollision:()=>false,chooseNovelCandidate:candidates=>candidates[1]};
    runInNewContext(`${html.slice(start,end)}\nglobalThis.result=chooseCompanionRoamTarget(companion,1);`,context);
    assert.deepEqual(context.result.toArray(),point.toArray());
    assert.equal(companion.roamMode,'wander');
  }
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
    ownsBlipBrain:()=>false,
    character:{position:new THREE.Vector3(),rotation:{y:0}},alienDecisionTarget:null,
    skateRide:options.skating?{kind:'funbox'}:null,
    isSleeping:!!options.sleeping,isThinking:false,foodComaPending:false,weatherMode:options.snow?'snow':'clear',
    weatherSnowIntensity:options.snow?1:0,
    gravityLeak:null,activeNeedsGoal:null,activeAlienGraffiti:null,offeringQueue:[],
    getNeedsGoal:()=>null,getCompanion:name=>cats.find(cat=>cat.name===name),
    companionGroundTarget:(cat,x,z,y)=>new THREE.Vector3(x,y,z),hasSolidCollision:()=>false,
    setCompanionTarget:(cat,target,mode)=>{cat.target=target;cat.mode=mode},
    log:message=>logs.push(message),document:{querySelector:()=>({})},
    resolveBlipMemoryZoneId:()=> 'cut-through',recordBrainZoneVisit:()=>{},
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
