import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
const poiSource=readFileSync(new URL('../src/poi-interactions.js',import.meta.url));
const poiUrl=`data:text/javascript;base64,${poiSource.toString('base64')}`;
const {discoverNeighborhoodBuildings,controlYardRoofDecks}=await import(poiUrl);
const ladderSource=readFileSync(new URL('../src/walk-ladders.js',import.meta.url),'utf8')
  .replace(/'\.\/poi-interactions\.js(?:\?[^']*)?'/,`'${poiUrl}'`);
const ladderUrl=`data:text/javascript;base64,${Buffer.from(ladderSource).toString('base64')}`;
const {createWalkLadders}=await import(ladderUrl);
const charactersSource=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {createCharacterCollision}=await import(
  `data:text/javascript;base64,${charactersSource.toString('base64')}`);

test('installation adds only the billboard ladder and its gantry collision',()=>{
  const world=new THREE.Group(),model=new THREE.Group(),billboard=new THREE.Group();
  billboard.name='billboard';billboard.rotation.x=Math.PI/2;billboard.scale.setScalar(17);
  model.add(billboard);world.add(model);
  const solids=[],ground=[];
  const system=createWalkLadders({THREE,world,findSceneObject:(root,name)=>root.getObjectByName(name),
    findWalkableGround:()=>0,registerCollisionModel:object=>solids.push(object),
    registerGroundModel:object=>ground.push(object),onRung(){}});
  system.install(model);
  assert.deepEqual(system.walkableLadders.map(ladder=>ladder.name),['Billboard']);
  assert.equal(world.children.length,2);
  assert.equal(solids.length,1);
  assert.equal(solids[0].name,'Billboard ladder landing and edge stops');
  assert.equal(ground.length,1);
  assert.equal(ground[0].parent,solids[0]);
});

test('Control Yard has separate climbable ground and upper-tier ladders',()=>{
  const world=new THREE.Group(),model=new THREE.Group(),billboard=new THREE.Group();
  billboard.name='billboard';billboard.rotation.x=Math.PI/2;billboard.scale.setScalar(17);
  model.add(billboard);world.add(model);
  const solids=[],ground=[];
  const system=createWalkLadders({THREE,world,findSceneObject:(root,name)=>root.getObjectByName(name),
    findWalkableGround:()=>0,registerCollisionModel:object=>solids.push(object),
    registerGroundModel:object=>ground.push(object),onRung(){}});
  const glb=readFileSync(new URL('../assets/models/graffworld_neighborhood.glb',import.meta.url));
  const jsonLength=glb.readUInt32LE(12),gltf=JSON.parse(glb.subarray(20,20+jsonLength));
  const binaryOffset=28+jsonLength;
  const rootNode=gltf.nodes.find(node=>node.name==='substation2.001');
  const meshNode=gltf.nodes[rootNode.children[0]],primitive=gltf.meshes[meshNode.mesh].primitives[0];
  function attribute(index){
    const accessor=gltf.accessors[index],view=gltf.bufferViews[accessor.bufferView];
    const size=accessor.type==='VEC3'?3:1;
    const Type=accessor.componentType===5126?Float32Array:Uint16Array;
    const start=binaryOffset+(view.byteOffset||0)+(accessor.byteOffset||0);
    const bytes=glb.subarray(start,start+accessor.count*size*Type.BYTES_PER_ELEMENT);
    return new THREE.BufferAttribute(new Type(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)),size);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',attribute(primitive.attributes.POSITION));
  geometry.setIndex(attribute(primitive.indices));
  const siteRoot=new THREE.Group(),siteMesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  function transform(object,node){
    if(node.translation)object.position.fromArray(node.translation);
    if(node.rotation)object.quaternion.fromArray(node.rotation);
    if(node.scale)object.scale.fromArray(node.scale);
  }
  transform(siteRoot,rootNode);transform(siteMesh,meshNode);
  siteRoot.name=rootNode.name;siteRoot.add(siteMesh);
  const environment=new THREE.Group(),exportScale=.8353553414344788;
  environment.scale.setScalar(1/exportScale);
  environment.position.set(1.8405389785766602,.34496140480041504,-.8429827690124512).multiplyScalar(-1/exportScale);
  environment.add(siteRoot);world.add(environment);world.updateMatrixWorld(true);
  const buildings=discoverNeighborhoodBuildings(THREE,environment);
  const site=buildings['control-yard'][0],decks=controlYardRoofDecks(site);
  system.install(model,buildings);
  const lower=system.walkableLadders.find(entry=>entry.name==='Control Yard Ground to Lower Roof');
  const upper=system.walkableLadders.find(entry=>entry.name==='Control Yard Lower to Upper Roof');
  assert.ok(lower&&upper);
  assert.equal(lower.baseY,0);
  assert.equal(lower.topY,decks.lower.y);
  assert.equal(upper.baseY,decks.lower.y);
  assert.equal(upper.topY,decks.upper.y);
  assert.equal(ground.includes(siteRoot),true);
  const lowerMesh=solids.find(object=>object.name==='Substation2 ground-to-lower-roof steel ladder');
  const upperMesh=solids.find(object=>object.name==='Substation2 lower-to-upper rooftop steel ladder');
  assert.ok(lowerMesh&&upperMesh);
  for(const [ladder,mesh] of [[lower,lowerMesh],[upper,upperMesh]]){
    assert.ok(Math.hypot(ladder.axis.x-mesh.position.x,ladder.axis.z-mesh.position.z)<1e-8);
  }
  const raycaster=new THREE.Raycaster();
  function hitFromOutside(ladder,height,sideOffset=0){
    const side=new THREE.Vector3(-ladder.outward.z,0,ladder.outward.x);
    const origin=ladder.axis.clone().addScaledVector(ladder.outward,2).addScaledVector(side,sideOffset);
    origin.y=height;
    raycaster.set(origin,ladder.outward.clone().negate());
    const hit=raycaster.intersectObject(siteRoot,true)[0];
    assert.ok(hit);
    return hit;
  }
  const lowerWall=hitFromOutside(lower,site.bounds.min.y+2.5);
  assert.ok(Math.abs(lower.axis.clone().sub(lowerWall.point).dot(lower.outward)-.18)<1e-5);
  for(const offset of [-.395,0,.395]){
    const plinth=hitFromOutside(lower,.3,offset);
    const clearance=lower.axis.clone().sub(plinth.point).dot(lower.outward);
    assert.ok(clearance>.045,`plinth clearance at ${offset}: ${clearance}`);
  }
  const upperWall=hitFromOutside(upper,upper.baseY+(upper.topY-upper.baseY)*.45,-.6);
  assert.ok(Math.abs(upper.axis.clone().sub(upperWall.point).dot(upper.outward)-.14)<1e-5);
  const existingRung=hitFromOutside(upper,6.5);
  assert.ok(existingRung.point.clone().sub(upperWall.point).dot(upper.outward)>.2);
  function climb(ladder,feetY){
    const position=ladder.axis.clone().addScaledVector(ladder.outward,.5);
    position.y=feetY+1.1;
    const step=options=>system.update({position,feetY:position.y-1.1,eyeHeight:1.1,forward:1,
      facingX:-ladder.outward.x,facingZ:-ladder.outward.z,grounded:true,jump:false,dt:.05,...options});
    assert.equal(step().kind,'climb');
    let result;
    for(let index=0;index<180;index++){
      result=step({grounded:false});
      if(result?.kind==='land')break;
    }
    assert.equal(result.kind,'land');
    assert.ok(Math.abs(position.y-ladder.topY-1.1)<1e-9);
    assert.ok(Math.hypot(position.x-ladder.top.x,position.z-ladder.top.z)<1e-9);
    return position;
  }
  function onDeck(position,deck){
    raycaster.set(new THREE.Vector3(position.x,deck.y+.1,position.z),new THREE.Vector3(0,-1,0));
    const hit=raycaster.intersectObject(siteRoot,true)[0];
    return hit&&Math.abs(hit.point.y-deck.y)<.05;
  }
  const lowerLanding=climb(lower,0);
  assert.ok(onDeck(lowerLanding,decks.lower));
  for(let index=0;index<20;index++)system.update({position:lowerLanding,feetY:lowerLanding.y-1.1,
    eyeHeight:1.1,forward:0,facingX:0,facingZ:0,grounded:true,jump:false,dt:.05});
  const upperLanding=climb(upper,lower.topY);
  assert.ok(onDeck(upperLanding,decks.upper));
});

function setup(){
  let ticks=0;
  const system=createWalkLadders({THREE,world:new THREE.Group(),onRung:()=>ticks++});
  const ladder={name:'test',axis:new THREE.Vector3(0,0,0),baseY:0,topY:3,
    top:new THREE.Vector3(0,0,-1),outward:new THREE.Vector3(0,0,1)};
  system.walkableLadders.push(ladder);
  const position=new THREE.Vector3(0,1.1,.5);
  function step(options={}){
    return system.update({position,feetY:position.y-1.1,eyeHeight:1.1,forward:1,
      facingX:0,facingZ:-1,grounded:true,jump:false,dt:.05,...options});
  }
  return {system,position,ladder,step,ticks:()=>ticks};
}

test('climbing aligns smoothly, pauses and lands on the upper deck',()=>{
  const s=setup();
  assert.equal(s.step().kind,'climb');
  assert.ok(s.position.z>0&&s.position.z<.5);
  const height=s.position.y;
  for(let i=0;i<4;i++)s.step({forward:0,grounded:false});
  assert.equal(s.position.y,height);
  let result;
  for(let i=0;i<100;i++){
    result=s.step({grounded:false});
    if(result?.kind==='land')break;
  }
  assert.equal(result.kind,'land');
  assert.ok(Math.abs(s.position.y-4.1)<1e-9);
  assert.equal(s.position.z,-1);
  assert.ok(s.ticks()>0);
});

test('forward at the top descends and lands at the base',()=>{
  const s=setup();s.position.set(0,4.1,-1);
  let result;
  for(let i=0;i<100;i++){
    result=s.step({facingZ:1,grounded:i===0});
    if(result?.kind==='land')break;
  }
  assert.equal(result.kind,'land');
  assert.ok(Math.abs(s.position.y-1.1)<1e-9);
  assert.equal(s.position.z,0);
});

test('jump detaches immediately and requires a fresh forward input',()=>{
  const s=setup();
  s.step();
  for(let i=0;i<10;i++)s.step({grounded:false});
  const height=s.position.y,result=s.step({jump:true,grounded:false});
  assert.equal(result.kind,'jump');
  assert.equal(result.outward,s.ladder.outward);
  assert.equal(s.position.y,height);
  s.position.set(0,1.1,.5);
  for(let i=0;i<25;i++)assert.equal(s.step(),null);
  s.step({forward:0});
  assert.equal(s.step().kind,'climb');
});

test('backward input reverses the climb without gravity',()=>{
  const s=setup();s.step();
  for(let i=0;i<10;i++)s.step({grounded:false});
  const height=s.position.y;
  s.step({forward:-.5,grounded:false});
  assert.ok(s.position.y<height&&s.position.y>1.1);
});

test('climbing starts only near an endpoint while facing the ladder',()=>{
  const s=setup();
  assert.equal(s.step({facingZ:1}),null);
  s.position.z=2;
  assert.equal(s.step(),null);
  s.position.set(0,3,-1);
  assert.equal(s.step({facingZ:1}),null);
});

test('pond perimeter registers a solid shoreline that blocks actors from entering water',()=>{
  const world=new THREE.Group(),collision=createCharacterCollision(THREE,object=>{
    object.traverse(mesh=>{if(mesh.isMesh&&mesh.material)mesh.material.side=THREE.DoubleSide});
  },()=>0);
  const system=createWalkLadders({THREE,world,findSceneObject:()=>null,findWalkableGround:()=>0,
    registerCollisionModel:collision.registerCollisionModel,registerGroundModel(){},onRung(){}});
  const points=[{x:-1,z:-1},{x:1,z:-1},{x:1,z:1},{x:-1,z:1}];
  const boundary=system.registerPondPerimeter(points,()=>0);
  assert.equal(boundary.name,'Estate Pond shoreline collision boundary');
  assert.equal(collision.collisionMeshes.includes(boundary),true);
  assert.equal(boundary.geometry.index.count,points.length*6);
  assert.equal(collision.hasSolidCollision(.65,0,.5,0,0,1.7,.3),true);
  assert.equal(collision.hasSolidCollision(0,0,.2,0,0,1.7,.3),false);
});
