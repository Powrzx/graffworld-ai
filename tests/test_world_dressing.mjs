import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
const threeUrl=`data:text/javascript;base64,${threeSource.toString('base64')}`;
const THREE=await import(threeUrl);
const utilsSource=readFileSync(new URL('../vendor/BufferGeometryUtils.js',import.meta.url),'utf8')
  .replace("from 'three'",`from '${threeUrl}'`);
const utilsUrl=`data:text/javascript;base64,${Buffer.from(utilsSource).toString('base64')}`;
const source=readFileSync(new URL('../src/world-dressing.js',import.meta.url),'utf8')
  .replace("from 'three'",`from '${threeUrl}'`)
  .replace("from '../vendor/BufferGeometryUtils.js'",`from '${utilsUrl}'`);
const {createWorldDressing}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const {createCharacterCollision,registerWorldDressingInteractions}=await import(
  `data:text/javascript;base64,${readFileSync(new URL('../src/characters-ai.js',import.meta.url)).toString('base64')}`);
const {createWorldZoneRegistry}=await import(
  `data:text/javascript;base64,${readFileSync(new URL('../src/poi-interactions.js',import.meta.url)).toString('base64')}`);

const bounds=new THREE.Box3(new THREE.Vector3(-146.6,-.15,-119.9),new THREE.Vector3(146.6,.05,119.9));
const outside=(box)=>box.max.x<bounds.min.x||box.min.x>bounds.max.x||
  box.max.z<bounds.min.z||box.min.z>bounds.max.z;

test('horizon uses bounded draw calls and leaves extension collections empty',()=>{
  const scene=new THREE.Scene(),dressing=createWorldDressing(scene,{bounds});
  assert.equal(dressing.group.parent,scene);
  assert.deepEqual(dressing.colliders,[]);
  assert.deepEqual(dressing.comfySpots,[]);
  assert.deepEqual(dressing.curiosityTargets,[]);
  assert.notEqual(dressing.colliders,dressing.comfySpots);
  assert.equal(dressing.group.getObjectByName('Horizon towers').count,18);
  const meshes=[];dressing.group.traverse(object=>{if(object.isMesh)meshes.push(object)});
  assert.ok(meshes.length<=9);
  assert.ok(dressing.group.getObjectByName('Warm horizon windows').count>0);
  assert.ok(dressing.group.getObjectByName('Cool horizon windows').count>0);
});

test('hills and all tower geometry stay outside the playable ground',()=>{
  const {group}=createWorldDressing(new THREE.Scene(),{bounds});
  const hills=group.getObjectByName('Horizon hills').geometry.getAttribute('position');
  for(let i=0;i<hills.count;i+=3){
    const xs=[0,1,2].map(n=>hills.getX(i+n)),zs=[0,1,2].map(n=>hills.getZ(i+n));
    assert.ok(Math.max(...xs)<=bounds.min.x+.00001||Math.min(...xs)>=bounds.max.x-.00001||
      Math.max(...zs)<=bounds.min.z+.00001||Math.min(...zs)>=bounds.max.z-.00001);
  }
  const transform=new THREE.Matrix4();
  for(const name of ['Horizon towers','Horizon tanks','Horizon aerials','Horizon beacons',
    'Warm horizon windows','Cool horizon windows','Horizon lampposts','Horizon streetlights']){
    const mesh=group.getObjectByName(name);
    mesh.geometry.computeBoundingBox();
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,transform);
      assert.ok(outside(mesh.geometry.boundingBox.clone().applyMatrix4(transform)),`${name} ${i}`);
    }
  }
});

test('the ring closes its seams and covers all four sides',()=>{
  const hills=createWorldDressing(new THREE.Scene(),{bounds}).group.getObjectByName('Horizon hills');
  const position=hills.geometry.getAttribute('position'),edges=new Map();
  const key=index=>[position.getX(index),position.getY(index),position.getZ(index)].join(',');
  for(let i=0;i<position.count;i+=3){
    for(const [a,b] of [[i,i+1],[i+1,i+2],[i+2,i]]){
      const edge=[key(a),key(b)].sort().join('|');edges.set(edge,(edges.get(edge)||0)+1);
    }
  }
  const openEdges=[...edges.values()].filter(count=>count===1);
  assert.equal(openEdges.length,0);
  assert.ok([...edges.values()].every(count=>count===2));
  hills.geometry.computeBoundingBox();
  assert.ok(hills.geometry.boundingBox.min.y<-10);
  hills.updateMatrixWorld(true);
  for(const height of [-9,bounds.max.y+1.5]){
    for(let i=0;i<128;i++){
      const angle=i*Math.PI*2/128;
      const ray=new THREE.Raycaster(new THREE.Vector3(0,height,0),new THREE.Vector3(Math.cos(angle),0,Math.sin(angle)));
      assert.ok(ray.intersectObject(hills).length,`gap at ${angle} radians and height ${height}`);
    }
  }
});

test('every streetlight has a grounded post and an attached lamp head',()=>{
  const {group}=createWorldDressing(new THREE.Scene(),{bounds});
  const hills=group.getObjectByName('Horizon hills');
  const posts=group.getObjectByName('Horizon lampposts');
  const bulbs=group.getObjectByName('Horizon streetlights');
  assert.equal(posts.count,bulbs.count);
  group.updateMatrixWorld(true);
  const matrix=new THREE.Matrix4(),up=new THREE.Vector3(0,1,0),down=up.clone().negate();
  for(let i=0;i<posts.count;i++){
    posts.getMatrixAt(i,matrix);
    const base=new THREE.Vector3().applyMatrix4(matrix);
    const ground=new THREE.Raycaster(base.clone().addScaledVector(up,.1),down,0,.2).intersectObject(hills);
    assert.ok(ground.length,`post ${i} is not grounded`);
    bulbs.getMatrixAt(i,matrix);
    const bulb=new THREE.Vector3().applyMatrix4(matrix);
    const head=new THREE.Raycaster(bulb,up,0,.3).intersectObject(posts);
    assert.ok(head.some(hit=>hit.instanceId===i),`bulb ${i} is not attached to its lamp head`);
  }
});

test('tower foundations reach below the terrain even with elevated ground',()=>{
  const elevated=bounds.clone().translate(new THREE.Vector3(0,20,0));
  for(const groundBounds of [bounds,elevated]){
    const towers=createWorldDressing(new THREE.Scene(),{bounds:groundBounds}).group.getObjectByName('Horizon towers');
    towers.geometry.computeBoundingBox();
    const matrix=new THREE.Matrix4();
    for(let i=0;i<towers.count;i++){
      towers.getMatrixAt(i,matrix);
      assert.ok(towers.geometry.boundingBox.clone().applyMatrix4(matrix).min.y<=-10,`tower ${i}`);
    }
  }
});

test('oval props are grounded, collidable, and available to character navigation',()=>{
  const ovalBounds=new THREE.Box3(new THREE.Vector3(-101.6,.1,-35.1),new THREE.Vector3(66.1,.3,51.5));
  const center=ovalBounds.getCenter(new THREE.Vector3()),size=ovalBounds.getSize(new THREE.Vector3());
  const getGroundHeight=(x,z)=>((x-center.x)/(size.x/2))**2+((z-center.z)/(size.z/2))**2<=1?.2:null;
  const dressing=createWorldDressing(new THREE.Scene(),{bounds,oval:{
    bounds:ovalBounds,getGroundHeight,isClear:()=>true
  }});
  assert.ok(dressing.colliders.length>=7);
  assert.equal(dressing.comfySpots.length,1);
  assert.equal(dressing.curiosityTargets.length,2);
  const collision=createCharacterCollision(THREE,()=>{},()=>.2);
  const zones=createWorldZoneRegistry(THREE);
  registerWorldDressingInteractions(dressing,collision.registerCollisionModel,zones);
  assert.equal(collision.collisionMeshes.length,dressing.colliders.length);
  assert.deepEqual(zones.all().map(zone=>zone.id),['oval-cargo','oval-noticeboard']);
  const box=new THREE.Box3();
  for(const collider of dressing.colliders){
    box.setFromObject(collider);
    assert.ok(box.min.y<=.2&&box.max.y>.2);
    const start=collider.localToWorld(new THREE.Vector3(.55,0,0));
    const center=collider.getWorldPosition(new THREE.Vector3());
    const direction=center.clone().sub(start).setY(0).normalize().multiplyScalar(.6);
    assert.ok(collision.hasSolidCollision(start.x,start.z,direction.x,direction.z,.2,1.15,.45));
    assert.ok(collision.hasSolidCollision(start.x,start.z,direction.x,direction.z,.2,.42,.24));
  }
  const spot=dressing.comfySpots[0];
  assert.equal(getGroundHeight(spot.approach.x,spot.approach.z),spot.approach.y);
  assert.ok(spot.position.y>spot.approach.y);
  for(const target of dressing.curiosityTargets){
    assert.equal(getGroundHeight(target.position.x,target.position.z),target.position.y);
    assert.ok(target.lookAt.distanceTo(target.position)>1);
  }
  const skid=dressing.group.getObjectByName('Oval crash skid').geometry.getAttribute('position');
  for(let i=0;i<skid.count;i++){
    assert.ok(Math.abs(skid.getY(i)-getGroundHeight(skid.getX(i),skid.getZ(i))-.012)<1e-5);
  }
  const trim=dressing.group.getObjectByName('Oval trim').material;
  dressing.update(1,0,{nightBlend:0});const initial=trim.emissiveIntensity;
  dressing.update(1,1,{nightBlend:0});assert.notEqual(trim.emissiveIntensity,initial);
});

test('both companions reserve the bench, hop up and release it after rest or interruption',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const extract=(start,end)=>{
    const from=html.indexOf(`    function ${start}`),to=html.indexOf(`    function ${end}`,from);
    assert.ok(from>=0&&to>from);return html.slice(from,to);
  };
  const spot={position:new THREE.Vector3(2,.6,0),approach:new THREE.Vector3(1,0,0),occupant:null};
  const context={THREE,worldDressing:{comfySpots:[spot]},collisionMeshes:[{}],
    companionGroundTarget:(_cat,x,z,y)=>new THREE.Vector3(x,y,z),hasSolidCollision:()=>false,
    isOpenGroundSpot:()=>true,updateCompanionPose:()=>{},normalizeCharacter:()=>{},setCompanionBubble:()=>{},
    catTargetHeight:.42,cardboardBox:null};
  runInNewContext(`${extract('setCompanionTarget','chooseBinxPlayTarget')}
    ${extract('chooseCompanionRoamTarget','isFoodOffering')}
    ${extract('updateCompanionLedgeVisit','updateCompanions')}`,context);
  for(const name of ['Binx','Chip']){
    const actor={position:new THREE.Vector3(),rotation:{y:0}};
    const cat={name,actor,height:.42,nextHangoutVisitAt:0,stuckAnchor:new THREE.Vector3(),model:{},mode:'wander'};
    const target=context.chooseCompanionRoamTarget(cat,1);
    assert.equal(spot.occupant,name);
    context.setCompanionTarget(cat,target,cat.roamMode);
    cat.ledgeVisit={phase:'up',started:1,start:target.clone().add(new THREE.Vector3(.2,0,0)),
      kind:'oval-bench',lookout:spot.position.clone(),exit:target.clone()};
    cat.mode='ledge-watch';
    context.updateCompanionLedgeVisit(cat,.1,2);
    assert.ok(actor.position.distanceTo(spot.position)<1e-8);
    context.updateCompanionLedgeVisit(cat,.1,10.1);
    context.updateCompanionLedgeVisit(cat,.1,11.2);
    assert.equal(spot.occupant,null);
    assert.ok(actor.position.distanceTo(target)<1e-8);
    cat.nextHangoutVisitAt=0;
    context.chooseCompanionRoamTarget(cat,12);
    context.setCompanionTarget(cat,null,'wander');
    assert.equal(spot.occupant,null);
  }
});

test('Blip can select both oval curiosity zones and look toward their props',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('    function pickWanderDestination()');
  const end=html.indexOf('    const alienStuckAnchor=',start);
  assert.ok(start>=0&&end>start);
  const targets=['oval-cargo','oval-noticeboard'].map((id,i)=>({
    id,label:id,tags:['signal'],radius:3,position:new THREE.Vector3(10+i*4,.2,0),
    lookAt:new THREE.Vector3(10+i*4,1,2)
  }));
  const zones=createWorldZoneRegistry(THREE);
  registerWorldDressingInteractions({colliders:[],curiosityTargets:targets},()=>{},zones);
  for(const target of targets){
    const context={THREE,worldDressing:{curiosityTargets:targets},worldZones:zones,
      pickWanderCandidate:()=>null,isRecentRoamSpot:()=>false,alienRecentSpots:[],alienBlockedSpots:[],
      findWalkableGround:()=>.2,isOpenGroundSpot:()=>true,character:{position:new THREE.Vector3()},
      hillAccessWaypoints:()=>[],underpassAccessWaypoints:()=>[],hasSolidCollision:()=>false,characterHeight:1.15,
      novelty:{score:()=>1},chooseNovelCandidate:candidates=>candidates.find(candidate=>candidate.target.zoneId===target.id)};
    runInNewContext(html.slice(start,end),context);
    const result=context.pickWanderDestination();
    assert.equal(result.zoneId,target.id);
    assert.equal(result.lookAt,target.lookAt);
  }
});

test('distant lights smoothly brighten at night and fade in daylight',()=>{
  const dressing=createWorldDressing(new THREE.Scene(),{bounds}),group=dressing.group;
  const lights=['Warm horizon windows','Cool horizon windows','Horizon streetlights','Horizon beacons']
    .map(name=>group.getObjectByName(name).material);
  dressing.update(10,0,{nightBlend:0});
  const day=lights.map(material=>material.emissiveIntensity);
  dressing.update(.05,0,{nightBlend:1});
  const transition=lights.map(material=>material.emissiveIntensity);
  dressing.update(10,0,{nightBlend:1});
  const night=lights.map(material=>material.emissiveIntensity);
  for(let i=0;i<lights.length;i++)assert.ok(day[i]<transition[i]&&transition[i]<night[i]);
  dressing.update(10,0,{nightBlend:0});
  for(let i=0;i<lights.length;i++)assert.ok(Math.abs(lights[i].emissiveIntensity-day[i])<1e-10);
  assert.throws(()=>dressing.update(.1,0,{}),TypeError);
});

test('sky and camera provide room for the horizon from the playable boundary',()=>{
  const environment=readFileSync(new URL('../src/world-environment.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const radius=Number(environment.match(/const skyRadius=(\d+)/)?.[1]);
  const far=Number(html.match(/new THREE\.PerspectiveCamera\(44,innerWidth\/innerHeight,\.1,(\d+)\)/)?.[1]);
  const maxDistance=Math.hypot(bounds.max.x-bounds.min.x+108,bounds.max.z-bounds.min.z+108,40);
  assert.ok(radius>maxDistance);
  assert.ok(far>radius);
  assert.match(html,/worldDressing\?\.update\(dt,time,skyState\)/);
});
