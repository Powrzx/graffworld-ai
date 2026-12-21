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
const graffitiSource=readFileSync(new URL('../src/blip-graffiti-studio.js',import.meta.url));
const graffitiUrl=`data:text/javascript;base64,${graffitiSource.toString('base64')}`;
const poiSource=readFileSync(new URL('../src/poi-interactions.js',import.meta.url));
const poiUrl=`data:text/javascript;base64,${poiSource.toString('base64')}`;
const treesSource=readFileSync(new URL('../src/stylized-trees.js',import.meta.url),'utf8')
  .replace("from 'three'",`from '${threeUrl}'`)
  .replace("from '../vendor/BufferGeometryUtils.js'",`from '${utilsUrl}'`);
const treesUrl=`data:text/javascript;base64,${Buffer.from(treesSource).toString('base64')}`;
const source=readFileSync(new URL('../src/world-dressing.js',import.meta.url),'utf8')
  .replace("from 'three'",`from '${threeUrl}'`)
  .replace("from '../vendor/BufferGeometryUtils.js'",`from '${utilsUrl}'`)
  .replace("from './blip-graffiti-studio.js'",`from '${graffitiUrl}'`)
  .replace(/from '\.\/poi-interactions\.js(?:\?[^']*)?'/,`from '${poiUrl}'`)
  .replace("from './stylized-trees.js'",`from '${treesUrl}'`);
const {createWorldDressing,createGarageGraffitiPanels,createZineMailbox,createBlipSculpture}=await import(
  `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const {createStylizedTrees}=await import(treesUrl);
const {createCharacterCollision,registerWorldDressingInteractions}=await import(
  `data:text/javascript;base64,${readFileSync(new URL('../src/characters-ai.js',import.meta.url)).toString('base64')}`);
const poiModule=await import(poiUrl);
const {createWorldZoneRegistry,createCosmicGardenState,plantCosmicSeed,advanceCosmicGarden,
  controlYardRoofDecks,createSculptureRecipe}=poiModule;

const bounds=new THREE.Box3(new THREE.Vector3(-146.6,-.15,-119.9),new THREE.Vector3(146.6,.05,119.9));
const outside=(box)=>box.max.x<bounds.min.x||box.min.x>bounds.max.x||
  box.max.z<bounds.min.z||box.min.z>bounds.max.z;

test('sculpture parts stack on the supplied ground and plaque retains the inspiration',()=>{
  const world=new THREE.Group(),text=[];
  const context={fillRect(){},fillText(value){text.push(value)},measureText:value=>({width:value.length*12})};
  const createCanvas=()=>({getContext:()=>context});
  const recipe=createSculptureRecipe({id:'sculpture-one',concept:'Moon',mood:'curious',
    inspiration:'Lunar orbit',parts:['crate','cone','antenna','plate','wheel'],
    position:{x:4,y:2,z:6},at:100});
  const sculpture=createBlipSculpture({world,recipe,createCanvas});
  assert.equal(sculpture.group.parent,world);
  assert.ok(Math.abs(new THREE.Box3().setFromObject(sculpture.group).min.y-2)<1e-6);
  assert.equal(sculpture.group.children.filter(child=>child.isMesh).length,9);
  assert.ok(text.some(line=>line.includes('Moon')));
  assert.ok(text.some(line=>line.includes('Lunar orbit')));
  assert.ok(Math.abs(sculpture.plaquePosition.z-6.405)<1e-8);
  const other=createBlipSculpture({world,recipe:{...recipe,id:'sculpture-two',mood:'cozy',
    inspiration:'Ocean tides'},createCanvas});
  assert.notEqual(sculpture.group.children[1].material.color.getHex(),other.group.children[1].material.color.getHex());
  other.dispose();
  sculpture.dispose();assert.equal(sculpture.group.parent,null);
});

test('zine mailbox is grounded and raises its flag and cover only for unread issues',()=>{
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({
    fillRect(){},fillText(){},beginPath(){},arc(){},stroke(){},measureText:()=>({width:0})
  })})};
  try{
    const world=new THREE.Group(),position=new THREE.Vector3(4,2,6);
    const mailbox=createZineMailbox({world,position});
    const box=new THREE.Box3().setFromObject(mailbox.group);
    assert.ok(Math.abs(box.min.y-position.y)<1e-6);
    assert.equal(mailbox.group.parent,world);
    const cover=mailbox.group.children.at(-1),flag=mailbox.group.children.at(-2);
    mailbox.update(true);assert.equal(cover.visible,true);assert.equal(flag.rotation.z,0);
    mailbox.update(false);assert.equal(cover.visible,false);assert.equal(flag.rotation.z,-Math.PI/2);
  }finally{globalThis.document=previous}
});

test('garage graffiti panels are independent, flush planes and leave the open bay uncovered',()=>{
  const root=new THREE.Mesh(new THREE.BoxGeometry(8,4,20),new THREE.MeshBasicMaterial());
  root.position.set(140,2,-75);root.updateWorldMatrix(true,false);
  const site={root,bounds:new THREE.Box3().setFromObject(root)};
  const ids=['garage-door-2','garage-door-3','garage-door-4','garage-left-side','garage-right-side','garage-back-wall'];
  const surfaces=Object.fromEntries(ids.map(id=>[id,{texture:new THREE.Texture()}]));
  const panels=createGarageGraffitiPanels(THREE,site,surfaces);
  assert.deepEqual(panels.map(panel=>panel.name),ids);
  assert.equal(new Set(panels.map(panel=>panel.geometry)).size,6);
  for(const panel of panels){
    assert.equal(panel.material.transparent,true);
    assert.equal(panel.material.alphaTest,.01);
    assert.equal(panel.material.side,THREE.DoubleSide);
    assert.equal(panel.material.map,surfaces[panel.name].texture);
    assert.equal(panel.userData.graffitiPanelId,panel.name);
  }
  const front=panels.filter(panel=>panel.name.startsWith('garage-door-'));
  assert.deepEqual(front.map(panel=>Number(panel.position.z.toFixed(2))),[-77.5,-72.5,-67.5]);
  assert.ok(front.every(panel=>Math.abs(panel.position.x-(site.bounds.min.x-.015))<1e-6));
  assert.ok(panels.every(panel=>panel.parent===null));
});

test('horizon and perimeter use bounded draw calls while registering four solid boundaries',()=>{
  const scene=new THREE.Scene(),dressing=createWorldDressing(scene,{bounds});
  assert.equal(dressing.group.parent,scene);
  assert.equal(dressing.colliders.length,4);
  assert.deepEqual(dressing.comfySpots,[]);
  assert.deepEqual(dressing.curiosityTargets,[]);
  assert.notEqual(dressing.colliders,dressing.comfySpots);
  assert.equal(dressing.group.getObjectByName('Horizon towers').count,18);
  const meshes=[];dressing.group.traverse(object=>{if(object.isMesh)meshes.push(object)});
  assert.ok(meshes.length<=18);
  for(const name of ['Estate brick perimeter','Estate steel rails','Estate palisade bars',
    'Estate brick pillars','Estate perimeter greenery']){
    assert.ok(dressing.group.getObjectByName(name)?.isInstancedMesh,name);
  }
  assert.ok(dressing.group.getObjectByName('Estate brick pillars').count>=70);
  assert.ok(dressing.group.getObjectByName('Estate palisade bars').count>900);
  assert.ok(dressing.group.getObjectByName('Warm horizon windows').count>0);
  assert.ok(dressing.group.getObjectByName('Cool horizon windows').count>0);
});

test('control-yard dressing places a scavenged telescope on its highest roof',()=>{
  const scene=new THREE.Scene(),roofCenter=new THREE.Vector3(-112,7,-87);
  const site={bounds:new THREE.Box3(new THREE.Vector3(-118,0,-96),new THREE.Vector3(-104,8,-83)),
    roofSurfaces:[
      {y:3,center:new THREE.Vector3(-108,3,-92),bounds:{minX:-110,maxX:-106,minZ:-94,maxZ:-90}},
      {y:7,center:roofCenter,bounds:{minX:-115,maxX:-110,minZ:-90,maxZ:-84}}
    ]};
  const dressing=createWorldDressing(scene,{bounds,neighborhoodBuildings:{'control-yard':[site]}});
  const telescope=dressing.cosmicTelescope;
  assert.ok(telescope);
  assert.equal(telescope.group.name,'Scavenged rooftop telescope');
  assert.equal(telescope.group.parent,dressing.group);
  assert.equal(telescope.position.y,7);
  assert.ok(telescope.approach.distanceTo(telescope.position)<=1.6);
  let meshCount=0;telescope.group.traverse(object=>{if(object.isMesh)meshCount++});
  assert.ok(meshCount>=7);
});

test('Control Yard roof discovery identifies the adjacent lower and telescope decks',()=>{
  const lower={y:4.6,center:new THREE.Vector3(2,4.6,0),bounds:{minX:0,maxX:4,minZ:-2,maxZ:2}};
  const upper={y:7,center:new THREE.Vector3(-2,7,0),bounds:{minX:-4,maxX:0,minZ:-2,maxZ:2}};
  const decks=controlYardRoofDecks({roofSurfaces:[
    {y:3,center:new THREE.Vector3(4,3,-4),bounds:{minX:2,maxX:6,minZ:-6,maxZ:-2}},
    upper,lower
  ]});
  assert.equal(decks.lower,lower);
  assert.equal(decks.upper,upper);
  assert.equal(controlYardRoofDecks({roofSurfaces:[lower]}),null);
  assert.throws(()=>controlYardRoofDecks({roofSurfaces:[{y:4.6}]}),/bounds and elevations/);
});

test('one grounded pixel arcade cabinet has solid collision and a registered cat perch',()=>{
  const previousDocument=globalThis.document;
  const screenDraws=[];
  globalThis.document={createElement:()=>{
    const draws=[],context={fillRect(...rect){draws.push(rect)},
      fillText(){},beginPath(){},arc(){},stroke(){},
      set fillStyle(value){this._fillStyle=value},get fillStyle(){return this._fillStyle}};
    screenDraws.push(draws);return{getContext:()=>context};
  }};
  try{
    const scene=new THREE.Scene(),ground=new THREE.Mesh(new THREE.PlaneGeometry(294,240),
      new THREE.MeshBasicMaterial());
    ground.rotation.x=-Math.PI/2;ground.position.y=.044;scene.add(ground);
    const building=new THREE.Mesh(new THREE.BoxGeometry(8,4,5),new THREE.MeshBasicMaterial());
    building.position.set(8,2,88);scene.add(building);scene.updateMatrixWorld(true);
    const registeredGround=[];
    const dressing=createWorldDressing(scene,{bounds,groundSurfaces:[ground],
      neighborhoodBuildings:{arcade:[{root:building,bounds:new THREE.Box3().setFromObject(building)}]},
      getGroundHeight:()=>.044,registerGroundModel:mesh=>registeredGround.push(mesh)});
    dressing.group.updateMatrixWorld(true);
    const cabinet=dressing.arcadeCabinet;
    assert.ok(cabinet);
    const decorative=dressing.decorativeArcadeCabinet;
    assert.ok(decorative);
    assert.ok(cabinet.screenLight.isPointLight);
    assert.ok(decorative.screenLight.isPointLight);
    assert.equal(cabinet.screenLight.color.getHex(),0x62f3dc);
    assert.equal(decorative.screenLight.color.getHex(),0xc38cff);
    assert.equal(cabinet.screenLight.castShadow,false);
    assert.equal(decorative.screenLight.castShadow,false);
    assert.equal(decorative.interactive,false);
    assert.equal(decorative.approach,null);
    assert.ok(decorative.topSurface);
    assert.ok(decorative.topAnchor);
    assert.equal(cabinet.group.name,'Outdoor retro arcade cabinet');
    assert.equal(decorative.group.name,'Decorative retro arcade cabinet');
    assert.equal(cabinet.groundY,.044);
    const front=new THREE.Vector3(-8,0,-88).normalize();
    const facadeLeft=new THREE.Vector3(-front.z,0,front.x);
    const buildingCenter=new THREE.Vector3(8,2,88);
    const fromBuilding=cabinet.group.position.clone().sub(buildingCenter);
    const rayOrigin=buildingCenter.clone().addScaledVector(front,
      Math.abs(front.x)*4+Math.abs(front.z)*2.5+2).addScaledVector(facadeLeft,1.8);
    rayOrigin.y=.76;
    const facadeRay=new THREE.Raycaster(rayOrigin,front.clone().negate());
    const facadeHit=facadeRay.intersectObject(building,true)[0];
    assert.ok(facadeHit);
    assert.ok(Math.abs(fromBuilding.dot(front)-(facadeHit.point.clone().sub(buildingCenter).dot(front)+.33))<1e-6);
    assert.ok(Math.abs(fromBuilding.dot(facadeLeft)-1.8)<1e-6);
    const collider=cabinet.group.getObjectByName('Arcade cabinet solid collider');
    collider.updateWorldMatrix(true,false);
    const bodyCorners=[];
    for(const x of [-.34,.34])for(const z of [-.31,.31]){
      bodyCorners.push(new THREE.Vector3(x,0,z).applyMatrix4(collider.matrixWorld));
    }
    const wallDistance=facadeHit.point.clone().sub(new THREE.Vector3(8,0,88)).dot(front);
    const bodyBackDistance=Math.min(...bodyCorners.map(corner=>
      corner.sub(new THREE.Vector3(8,0,88)).dot(front)))-wallDistance;
    assert.ok(bodyBackDistance>=.019&&bodyBackDistance<.021);
    assert.ok(decorative.position.clone().sub(cabinet.position).dot(facadeLeft)>0);
    assert.ok(Math.abs(decorative.position.clone().sub(cabinet.position).dot(facadeLeft)-2)<1e-6);
    assert.equal(dressing.colliders.filter(mesh=>mesh.name==='Arcade cabinet solid collider').length,1);
    assert.equal(dressing.colliders.filter(mesh=>mesh.name==='Decorative arcade cabinet solid collider').length,1);
    assert.equal(registeredGround[0],cabinet.topSurface);
    assert.equal(registeredGround[1],decorative.topSurface);
    assert.ok(dressing.colliders.includes(decorative.group.getObjectByName('Decorative arcade cabinet solid collider')));
    assert.equal(cabinet.texture.colorSpace,THREE.SRGBColorSpace);
    assert.equal(registeredGround[0],cabinet.topSurface);
    assert.ok(dressing.colliders.some(mesh=>mesh.name==='Arcade cabinet solid collider'));
    assert.equal(cabinet.group.getObjectByName('Animated pixel arcade screen'),cabinet.screen);
    let spheres=0;cabinet.group.traverse(object=>{if(object.geometry?.type==='SphereGeometry')spheres++});
    assert.equal(spheres,0);
    dressing.update(10,0,{nightBlend:0,buildingLightBlend:0});
    assert.equal(cabinet.screenLight.intensity,0);
    assert.equal(decorative.screenLight.intensity,0);
    dressing.update(.2,1,{nightBlend:1,buildingLightBlend:1});
    assert.ok(cabinet.screenMaterial.emissiveIntensity>.2);
    assert.ok(decorative.screenMaterial.emissiveIntensity>.2);
    assert.ok(cabinet.screenLight.intensity>0&&cabinet.screenLight.intensity<.2);
    assert.ok(decorative.screenLight.intensity>0&&decorative.screenLight.intensity<.16);
    assert.ok(screenDraws.length>=2);
    assert.notDeepEqual(screenDraws[0],screenDraws[1]);
    cabinet.triggerPlay(1);
    dressing.update(.2,1.2,{nightBlend:0,buildingLightBlend:0});
    assert.ok(cabinet.screenMaterial.emissiveIntensity>.2);
    assert.ok(screenDraws[0].some(([x,y,width,height])=>x===43&&y===27&&width===4&&height===4));
  }finally{globalThis.document=previousDocument}
});

test('the perimeter seals all four ground edges and the hard clamp keeps actors inside',()=>{
  const scene=new THREE.Scene(),dressing=createWorldDressing(scene,{bounds});
  const collision=createCharacterCollision(THREE,()=>{},()=>0);
  collision.setPlayableBounds(bounds,.5);
  registerWorldDressingInteractions(dressing,collision.registerCollisionModel,createWorldZoneRegistry(THREE));
  assert.equal(collision.collisionMeshes.length,4);
  const edges=[
    {x:bounds.min.x+1,z:0,dx:-.4,dz:0},
    {x:bounds.max.x-1,z:0,dx:.4,dz:0},
    {x:0,z:bounds.min.z+1,dx:0,dz:-.4},
    {x:0,z:bounds.max.z-1,dx:0,dz:.4}
  ];
  for(const edge of edges){
    assert.equal(collision.hasSolidCollision(edge.x,edge.z,edge.dx,edge.dz,bounds.max.y,1.7,.45),true,
      `unblocked boundary edge ${JSON.stringify(edge)}`);
    const resolved=collision.moveWithSolidCollisions({x:edge.x,z:edge.z},edge.dx,edge.dz,
      bounds.max.y,1.7,.45);
    assert.ok(resolved.x>=bounds.min.x+.95&&resolved.x<=bounds.max.x-.95);
    assert.ok(resolved.z>=bounds.min.z+.95&&resolved.z<=bounds.max.z-.95);
  }
  const outside={x:bounds.min.x-100,z:bounds.max.z+100};
  assert.equal(collision.clampPlayablePosition(outside,.45),true);
  assert.equal(outside.x,bounds.min.x+.95);
  assert.equal(outside.z,bounds.max.z-.95);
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

function makeRoadFixture(){
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(294,240),new THREE.MeshBasicMaterial());
  ground.rotation.x=-Math.PI/2;ground.position.y=.044;ground.updateMatrixWorld(true);
  const dressing=withCanvasDocument(()=>createWorldDressing(new THREE.Scene(),{bounds,groundSurfaces:[ground]}));
  dressing.group.updateMatrixWorld(true);
  return {ground,dressing,road:dressing.roadNetwork};
}

function withCanvasDocument(callback){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({
    fillRect(){},fillText(){},beginPath(){},arc(){},stroke(){},measureText:()=>({width:0})
  })})};
  try{return callback()}
  finally{
    if(previous)Object.defineProperty(globalThis,'document',previous);
    else delete globalThis.document;
  }
}

test('fixed stylized tree placements sample ground and reject missing ground or overlaps',()=>{
  const scene=new THREE.Scene();
  const placements=[{x:2,z:3,scale:.9,rotation:.2},{x:8,z:3,scale:1.1,rotation:-.3}];
  const trees=createStylizedTrees(scene,{placements,getGroundHeight:(x,z)=>x+z});
  const matrix=new THREE.Matrix4();
  trees.trunkMesh.getMatrixAt(0,matrix);
  assert.deepEqual(new THREE.Vector3().setFromMatrixPosition(matrix).toArray(),[2,5,3]);
  assert.equal(trees.foliageMesh.count,2);
  assert.throws(()=>createStylizedTrees(new THREE.Scene(),{placements,getGroundHeight:()=>null}),/ground height/);
  assert.throws(()=>createStylizedTrees(new THREE.Scene(),{placements:[placements[0],placements[0]]}),/too close/);
});

test('Estate Green has visible still water through weather changes and wishes',()=>{
  const {dressing}=makeRoadFixture(),pond=dressing.estatePond;
  assert.ok(pond);
  assert.deepEqual([pond.layout.greenCenter.x,pond.layout.greenCenter.z],[-72,-62.2]);
  assert.deepEqual([pond.layout.pondCenter.x,pond.layout.pondCenter.z],[-63,-62]);
  assert.ok(pond.layout.greenBounds.min.x<pond.layout.greenCenter.x);
  assert.ok(pond.layout.greenBounds.max.x>pond.layout.greenCenter.x);
  assert.ok(pond.layout.greenBounds.min.z<-70&&pond.layout.greenBounds.max.z>-50);
  assert.ok(pond.layout.pondBounds.min.x<pond.layout.pondCenter.x);
  assert.ok(pond.layout.pondBounds.max.x>pond.layout.pondCenter.x);
  assert.ok(pond.layout.pondBounds.min.z<-65&&pond.layout.pondBounds.max.z>-57);
  assert.equal(pond.contains({x:-63,z:-62}),true);
  assert.equal(pond.contains({x:-90,z:-62}),true);
  assert.equal(pond.contains({x:-20,z:-62}),false);
  assert.equal(pond.water.name,'Estate Pond still water');
  assert.equal(pond.water.material.opacity,1);
  assert.equal(pond.water.material.transparent,false);
  assert.ok(pond.layout.pondBounds.min.y>pond.layout.greenBounds.max.y);
  assert.equal(pond.water.material.normalMap,null);
  assert.equal(pond.water.material.bumpMap,null);
  assert.equal(pond.ducks.length,3);
  assert.equal(pond.bench.name,'Estate Pond roadside park bench');
  assert.ok(Math.abs(pond.bench.rotation.y-Math.PI)<1e-8);
  const positions=Array.from(pond.water.geometry.attributes.position.array);
  const clearColor=pond.water.material.color.getHex();
  dressing.update(.1,1,{nightBlend:1,weatherMode:'rain',rainBlend:1});
  assert.deepEqual(Array.from(pond.water.geometry.attributes.position.array),positions);
  assert.ok(pond.water.material.emissiveIntensity>0);
  assert.equal(pond.triggerWish(),true);
  dressing.update(.1,2,{nightBlend:0,weatherMode:'snow',snowBlend:1});
  assert.ok(pond.water.material.roughness>.3);
  assert.notEqual(pond.water.material.color.getHex(),clearColor);
  dressing.update(1,3,{nightBlend:0,weatherMode:'snow',snowBlend:1});
  assert.deepEqual(Array.from(pond.water.geometry.attributes.position.array),positions);
  assert.equal(pond.group.children.some(child=>child.geometry?.type==='RingGeometry'),false);
});

test('Estate Green pines clear the real buildings, pond, reeds, bench and curb and block actors',()=>{
  const {dressing,road}=makeRoadFixture(),pond=dressing.estatePond;
  const trees=pond.pineTrees.placements,colliders=dressing.colliders.filter(c=>
    c.name==='Estate Green pine trunk collider');
  assert.equal(trees.length,6);
  assert.equal(pond.pineTrees.trunkMesh.count,trees.length);
  assert.equal(pond.pineTrees.foliageMesh.count,trees.length);
  assert.equal(colliders.length,trees.length);
  assert.equal(trees.filter(tree=>tree.z<=-76).length,4);
  assert.equal(trees.filter(tree=>tree.x>=-45&&tree.z> -76).length,2);
  const glb=readFileSync(new URL('../assets/models/graffworld_neighborhood.glb',import.meta.url));
  const gltf=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12))),buildingBounds=[];
  const exportScale=.8353553414344788;
  const root=new THREE.Matrix4().compose(
    new THREE.Vector3(-1.8405389785766602,-.34496140480041504,.8429827690124512).multiplyScalar(1/exportScale),
    new THREE.Quaternion(),new THREE.Vector3().setScalar(1/exportScale));
  function collect(index,parent,building=null){
    const node=gltf.nodes[index];
    const local=node.matrix?new THREE.Matrix4().fromArray(node.matrix):new THREE.Matrix4().compose(
      new THREE.Vector3().fromArray(node.translation||[0,0,0]),
      new THREE.Quaternion().fromArray(node.rotation||[0,0,0,1]),
      new THREE.Vector3().fromArray(node.scale||[1,1,1]));
    const world=parent.clone().multiply(local);
    const current=building||(/^(shedplot|substation2?|launderette|garages|arcade)(\.|$)/i.test(node.name||'')
      ?new THREE.Box3():null);
    if(current&&node.mesh!==undefined)for(const primitive of gltf.meshes[node.mesh].primitives){
      const position=gltf.accessors[primitive.attributes.POSITION];
      if(position?.min&&position?.max)current.union(new THREE.Box3(
        new THREE.Vector3().fromArray(position.min),new THREE.Vector3().fromArray(position.max)).applyMatrix4(world));
    }
    for(const child of node.children||[])collect(child,world,current);
    if(current&&current!==building&&!current.isEmpty())buildingBounds.push(current);
  }
  for(const node of gltf.scenes[gltf.scene||0].nodes)collect(node,root);
  assert.ok(buildingBounds.length>=3);
  const distanceToBox=(x,z,box)=>Math.hypot(
    Math.max(box.min.x-x,0,x-box.max.x),Math.max(box.min.z-z,0,z-box.max.z));
  const benchBox=new THREE.Box3().setFromObject(pond.bench),reedMatrix=new THREE.Matrix4();
  const collision=createCharacterCollision(THREE,()=>{},()=>0);
  registerWorldDressingInteractions(dressing,collision.registerCollisionModel,createWorldZoneRegistry(THREE));
  for(const tree of trees){
    const canopy=1.05*tree.scale;
    assert.ok(tree.scale>=.85&&tree.scale<=1.15);
    assert.ok(pond.contains(tree));
    assert.ok(road.distanceToRoad(tree.x,tree.z)-3.15-canopy>=2.5);
    assert.ok(distanceToBox(tree.x,tree.z,benchBox)-canopy>=2.5);
    for(const box of buildingBounds)assert.ok(distanceToBox(tree.x,tree.z,box)-canopy>=2.5);
    for(const point of pond.perimeterPoints){
      assert.ok(Math.hypot(tree.x-point.x,tree.z-point.z)-canopy-.22>=2.5);
    }
    for(let i=0;i<pond.reeds.count;i++){
      pond.reeds.getMatrixAt(i,reedMatrix);
      const position=new THREE.Vector3().setFromMatrixPosition(reedMatrix);
      assert.ok(Math.hypot(tree.x-position.x,tree.z-position.z)-canopy-.055>=2.5);
    }
    for(const [height,radius] of [[1.7,.45],[1.4,.36],[.42,.24]]){
      const start=new THREE.Vector3(tree.x-1,tree.y,tree.z);
      const moved=collision.moveWithSolidCollisions(start,1,0,tree.y,height,radius);
      assert.ok(moved.x<tree.x-.3,`actor clipped tree at ${tree.x},${tree.z}`);
    }
  }
});

test('street props are grounded, avoid the main pavement, and register usable collision and curiosity zones',()=>{
  const {ground,dressing,road}=makeRoadFixture();
  const collision=createCharacterCollision(THREE,()=>{},()=>0);
  collision.registerGroundModel(ground);collision.registerGroundHeightProvider(road.groundHeight);
  const zones=createWorldZoneRegistry(THREE);
  registerWorldDressingInteractions(dressing,collision.registerCollisionModel,zones);
  const zoneIds=new Set(zones.all().map(zone=>zone.id));
  for(const id of ['phone-box','vending-machine','roadworks-cones'])assert.ok(zoneIds.has(id),id);
  const colliderMeshCount=dressing.colliders.reduce((total,collider)=>{
    let count=0;collider.traverse(object=>{if(object.isMesh)count++});return total+count;
  },0);
  assert.equal(collision.collisionMeshes.length,colliderMeshCount);
  for(const [index,target] of dressing.curiosityTargets.slice(0,2).entries()){
    const collider=dressing.colliders.find(mesh=>mesh.name.toLowerCase().includes(
      target.id==='phone-box'?'phone':'vending'));
    assert.ok(collider);
    const box=new THREE.Box3().setFromObject(collider);
    assert.ok(Math.abs(box.min.y-(.044+.08))<1e-5);
    assert.ok(road.distanceToRoad(box.getCenter(new THREE.Vector3()).x,box.getCenter(new THREE.Vector3()).z)>4.2);
    const groundY=collision.findWalkableGround(target.position.x,target.position.z,2);
    assert.notEqual(groundY,null);
    for(const [dx,dz] of [[.2,0],[-.2,0],[0,.2],[0,-.2]]){
      assert.equal(collision.hasSolidCollision(target.position.x,target.position.z,dx,dz,groundY,1.15,.45),false);
    }
    const center=box.getCenter(new THREE.Vector3());
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const halfWidth=dx?box.max.x-center.x:box.max.z-center.z;
      const start=center.clone().add(new THREE.Vector3(-dx*(halfWidth+.3),0,-dz*(halfWidth+.3)));
      for(const [height,radius] of [[1.7,.45],[1.15,.45],[.42,.24]]){
        assert.ok(collision.hasSolidCollision(start.x,start.z,dx*.2,dz*.2,groundY,height,radius));
      }
    }
    assert.equal(zones.all().find(zone=>zone.id===target.id).position(),target.position);
    assert.ok(target.lookAt.distanceTo(target.position)>1);
  }
  for(const [x,z] of [[54,-42.37],[76.15,42.1],[74.35,42.1]]){
    assert.equal(road.heightOffset(x,z),.08);
    assert.ok(Math.abs(collision.findWalkableGround(x,z,2)-.124)<1e-5);
  }
});

test('phone and vending lights soften by day, brighten by night, and the tube flickers',()=>{
  const {dressing}=makeRoadFixture();
  const tube=dressing.group.getObjectByName('Phone box fluorescent tube').material;
  const display=dressing.group.getObjectByName('Vending display').material;
  const phoneLight=dressing.group.getObjectByName('Retro phone box').children.find(child=>child.isPointLight);
  const vendingLight=dressing.group.getObjectByName('Cold-drinks vending machine').children.find(child=>child.isPointLight);
  dressing.update(10,0,{nightBlend:0});
  const day=[tube.emissiveIntensity,display.emissiveIntensity,phoneLight.intensity,vendingLight.intensity];
  dressing.update(10,0,{nightBlend:1});
  const night=[tube.emissiveIntensity,display.emissiveIntensity,phoneLight.intensity,vendingLight.intensity];
  night.forEach((value,index)=>assert.ok(value>day[index]));
  dressing.update(0,Math.PI/(2*1.17),{nightBlend:1});
  assert.ok(tube.emissiveIntensity<night[0]);
  assert.ok(phoneLight.intensity<night[2]);
});

test('Graff Shop and vending interaction zones are separated along the facade',t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
  t.after(()=>previous?Object.defineProperty(globalThis,'document',previous):delete globalThis.document);
  globalThis.document={createElement:()=>({getContext:()=>({
    fillRect(){},fillText(){},beginPath(){},arc(){},stroke(){},measureText:()=>({width:0})
  })})};
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(294,240),new THREE.MeshBasicMaterial());
  ground.rotation.x=-Math.PI/2;ground.position.y=.044;ground.updateMatrixWorld(true);
  const world=new THREE.Scene(),model=new THREE.Group(),shop=new THREE.Mesh(
    new THREE.BoxGeometry(8,6,9.8),new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  shop.name='graffshop';shop.position.set(80,3,100);model.add(shop);world.add(ground,model);world.updateMatrixWorld(true);
  const graff=poiModule.createGraffShop({THREE,model,world,renderer:{capabilities:{getMaxAnisotropy:()=>1}},
    groundSurfaces:[ground]});
  const dressing=createWorldDressing(world,{
    bounds,groundSurfaces:[ground],vendingAnchor:graff.target.position
  });
  const machine=dressing.vendingMachine;
  assert.ok(machine);
  assert.ok(machine.position.z>graff.box.min.z&&machine.position.z<graff.box.max.z);
  assert.ok(machine.position.x<graff.box.min.x);
  assert.ok(Math.hypot(dressing.vendingApproach.x-graff.interactionPosition.x,
    dressing.vendingApproach.z-graff.interactionPosition.z)>2+3.2);
});

test('existing model and skatepark cones join the same pool without static collisions',()=>{
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(294,240),new THREE.MeshBasicMaterial());
  ground.rotation.x=-Math.PI/2;ground.position.y=.044;
  const scene=new THREE.Scene();scene.add(ground);
  const collision=createCharacterCollision(THREE,()=>{},()=>0);
  collision.registerGroundModel(ground);
  const dressing=withCanvasDocument(()=>createWorldDressing(scene,{bounds,groundSurfaces:[ground],
    unregisterCollisionModel:collision.unregisterCollisionModel,unregisterGroundModel:collision.unregisterGroundModel}));
  const model=new THREE.Group(),parent=new THREE.Group(),existing=new THREE.Group();
  model.position.set(20,.044,12);parent.rotation.y=.4;parent.scale.setScalar(1.2);
  existing.name='Traffic cone';existing.position.set(2,0,1);
  const body=new THREE.Mesh(new THREE.BoxGeometry(.4,.6,.4),new THREE.MeshBasicMaterial());
  body.position.y=.3;body.name='Cone body';existing.add(body);parent.add(existing);model.add(parent);scene.add(model);
  model.updateMatrixWorld(true);
  const before=new THREE.Box3().setFromObject(existing);
  collision.registerCollisionModel(model);collision.registerGroundModel(model);
  const [entry]=dressing.registerConesIn(model);
  assert.equal(dressing.kickableCones.length,6);
  assert.equal(dressing.registerConesIn(model).length,0);
  assert.equal(dressing.registerCone(existing),entry);
  assert.equal(collision.collisionMeshes.includes(body),false);
  assert.equal(collision.staticWalkableMeshes.includes(body),false);
  const after=new THREE.Box3().setFromObject(existing);
  assert.ok(after.min.distanceTo(before.min)<1e-6&&after.max.distanceTo(before.max)<1e-6);
  assert.ok(entry.homePosition.distanceTo(entry.pivot.position)<1e-8);
  assert.equal(dressing.unregisterCone(existing),true);
  assert.equal(dressing.kickableCones.length,5);
  assert.equal(dressing.unregisterCone(existing),false);
  assert.equal(existing.parent,scene);
});

test('consuming a cone-shaped food offering removes it from the physics pool',()=>{
  const {dressing}=makeRoadFixture(),world=dressing.group.parent;
  const prop=new THREE.Mesh(new THREE.BoxGeometry(.4,.6,.4),new THREE.MeshBasicMaterial());
  prop.position.set(20,.4,20);world.add(prop);dressing.registerCone(prop);
  const offering={id:'food-cone',group:prop,eating:true,eatStartedAt:0,eatUntil:1,originalScale:prop.scale.clone()};
  const offerings=[offering],offeringQueue=[offering];
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('    function updateEatingTreatPiles(time){');
  const end=html.indexOf('    function leaveOffering()',start);
  assert.ok(start>=0&&end>start);
  const context={THREE,worldDressing:dressing,world,offerings,offeringQueue,
    collisionMeshSet:new WeakSet(),collisionMeshes:[],companions:[]};
  runInNewContext(`${html.slice(start,end)}\nupdateEatingTreatPiles(2);`,context);
  assert.equal(dressing.kickableCones.length,5);
  assert.equal(prop.parent,null);
  assert.equal(offerings.length,0);
  assert.equal(offeringQueue.length,0);
});

test('all four moving actors kick cones, which topple, remain grounded and settle',()=>{
  for(const name of ['player','blip','binx','chip']){
    const {dressing}=makeRoadFixture(),cone=dressing.kickableCones[0];
    const home=cone.homePosition.clone(),actor=new THREE.Vector3(home.x-.9,home.y,home.z);
    dressing.update(.1,0,{nightBlend:0},{[name]:actor});
    dressing.update(.1,.1,{nightBlend:0},{[name]:actor});
    assert.equal(cone.active,false,`${name} kicked while stationary`);
    actor.x=home.x-.35;
    dressing.update(.1,.2,{nightBlend:0},{[name]:actor});
    assert.ok(cone.velocity.length()>0,`${name} did not kick`);
    for(let i=1;i<=100;i++)dressing.update(.05,.2+i*.05,{nightBlend:0},{[name]:actor});
    const box=new THREE.Box3().setFromObject(cone.pivot);
    assert.ok(Math.abs(box.min.y-.044)<1e-4,`${name} cone not grounded`);
    assert.ok(cone.tilt>1.5,`${name} cone did not topple`);
    assert.equal(cone.active,false,`${name} cone did not settle`);
    assert.ok(cone.pivot.position.distanceTo(home)>.1);
  }
});

test('roadworks cones have visible white bands and stronger kicks at higher speed',()=>{
  const velocities=[];
  for(const end of [-.6,-.4]){
    const {dressing}=makeRoadFixture(),cone=dressing.kickableCones[0];
    const home=cone.homePosition.clone(),ray=new THREE.Raycaster(
      new THREE.Vector3(home.x+2,home.y+.31,home.z),new THREE.Vector3(-1,0,0));
    const hit=ray.intersectObject(cone.object)[0];
    assert.ok(hit);
    assert.ok(hit.object.geometry.attributes.color.getY(hit.face.a)>.7);
    const actor=new THREE.Vector3(home.x-.8,home.y,home.z);
    dressing.update(.1,0,{nightBlend:0},{player:actor});
    actor.x=home.x+end;dressing.update(.1,.1,{nightBlend:0},{player:actor});
    velocities.push(cone.velocity.length());
  }
  assert.ok(velocities[1]>velocities[0]);
});

test('cones reset gently from map boundaries and ignore airborne actors',()=>{
  const {dressing}=makeRoadFixture(),cone=dressing.kickableCones[0],home=cone.homePosition.clone();
  const actor=new THREE.Vector3(home.x-.9,home.y+3,home.z);
  dressing.update(.1,0,{nightBlend:0},{player:actor});
  actor.x=home.x-.3;dressing.update(.1,.1,{nightBlend:0},{player:actor});
  assert.equal(cone.active,false);
  cone.pivot.position.x=bounds.max.x+2;
  dressing.update(.1,.2,{nightBlend:0});
  assert.equal(cone.resetting,true);
  assert.ok(cone.pivot.position.x<=bounds.max.x-cone.radius);
  assert.ok(cone.pivot.position.distanceTo(home)>1);
  for(let i=1;i<=100;i++)dressing.update(.1,.2+i*.1,{nightBlend:0});
  assert.equal(cone.resetting,false);
  assert.ok(cone.pivot.position.distanceTo(home)<1e-6);
});

test('new and reset cones remain grounded across a sloping footprint',()=>{
  const scene=new THREE.Scene();
  const dressing=createWorldDressing(scene,{bounds,getGroundHeight:x=>x*.1});
  const cone=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial());
  cone.position.set(10,1.5,0);scene.add(cone);
  const entry=dressing.registerCone(cone);
  const assertGrounded=()=>{
    const box=new THREE.Box3().setFromObject(cone);
    assert.ok(Math.abs(box.min.y-box.max.x*.1)<1e-6);
  };
  assertGrounded();
  entry.pivot.position.x=bounds.max.x+2;
  for(let i=0;i<120;i++)dressing.update(.1,i*.1,{nightBlend:0});
  assert.equal(entry.resetting,false);
  assertGrounded();
});

test('moths respond to night while instanced litter and the barrier animate',()=>{
  const {dressing}=makeRoadFixture(),group=dressing.group;
  const moths=group.getObjectByName('Night moths'),litter=group.getObjectByName('Drifting litter');
  const hazard=group.getObjectByName('Barrier hazard light').material;
  assert.equal(litter.count,20);assert.ok(moths.count>0);
  dressing.update(10,0,{nightBlend:0});
  assert.equal(moths.visible,false);
  const before=new THREE.Matrix4();litter.getMatrixAt(0,before);
  const initialHazard=hazard.emissiveIntensity;
  dressing.update(10,1,{nightBlend:1});
  const after=new THREE.Matrix4();litter.getMatrixAt(0,after);
  assert.equal(moths.visible,true);
  assert.notDeepEqual(before.elements,after.elements);
  assert.notEqual(hazard.emissiveIntensity,initialHazard);
  dressing.update(10,2,{nightBlend:0});
  assert.equal(moths.visible,false);
  assert.equal(group.getObjectByName('Tipped shopping trolley'),undefined);
  assert.equal(group.getObjectByName('Trolley collider'),undefined);
});

test('road paths connect the loop, bus route and all pavement destinations',()=>{
  const {road}=makeRoadFixture();
  for(const path of road.paths){
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[endX,endZ]=path[i];
      for(let t=0;t<=1;t+=.05){
        assert.ok(road.distanceToRoad(x+(endX-x)*t,z+(endZ-z)*t)<.001);
      }
    }
  }
  for(const [x,z] of [[69,31.2],[-110,20],[-110,45],[-110,75],[-110,96]]){
    const touching=road.paths.filter(path=>path.slice(1).some(([bx,bz],i)=>{
      const [ax,az]=path[i],dx=bx-ax,dz=bz-az;
      const t=THREE.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);
      return Math.hypot(x-ax-t*dx,z-az-t*dz)<.001;
    }));
    assert.ok(touching.length>=2);
  }
  for(const node of road.pavementNodes){
    assert.ok(road.distanceToRoad(node.x,node.z)>3.15,node.id);
    assert.ok(road.distanceToRoad(node.x,node.z)<4.2,node.id);
  }
  for(let x=8;x<=60;x++)assert.ok(road.distanceToRoad(x,31)<.21);
  assert.ok(road.distanceToRoad(30,26.8)>=4.2);
  assert.ok(road.distanceToRoad(76.89,45)>4.2);
  assert.ok(road.distanceToRoad(-120.9,113.8)>4.2);
  assert.ok(road.distanceToRoad(-137,73)>4.2);
  const footprints=[
    [28.2,31.8,25.05,26.95], [76.89,82.54,41.16,49.04],
    [36,65,-55.5,-43.1], [-122.25,-117.75,114.95,117.05],
    [-145.73,-128.33,65.82,79.68], [-144,-140.8,111.2,116.3]
  ];
  for(const [minX,maxX,minZ,maxZ] of footprints){
    for(let x=minX;x<=maxX;x+=.5)for(let z=minZ;z<=maxZ;z+=.5){
      assert.ok(road.distanceToRoad(x,z)>4.2,`POI overlap at ${x},${z}`);
    }
  }
});

test('the green connector replaces the hairpin and clears the whole tree area',()=>{
  const {road}=makeRoadFixture();
  for(const x of [0,-20,-35,-50,-65,-75]){
    assert.ok(road.distanceToRoad(x,31.2)<.001,`missing connector at ${x}`);
  }
  assert.equal(road.heightOffset(0,24),null);
  assert.ok(road.distanceToRoad(-47,0)>20+4.2+1.21);
  assert.ok(road.pavementNodes.some(node=>node.id==='pavement-green'));
  assert.ok(road.pavementNodes.some(node=>node.id==='pavement-green-west'));
});

test('both western junctions have continuous asphalt and the connector has dashed give-way paint',()=>{
  const {road}=makeRoadFixture();
  const raycaster=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
  const asphalt=road.group.getObjectByName('Road surfaces 0');
  for(const [junctionX,junctionZ] of [[-110,20],[-110,45]]){
    for(let dx=-4.5;dx<=4.5;dx+=.5)for(let dz=-4.5;dz<=4.5;dz+=.5){
      const x=junctionX+dx,z=junctionZ+dz,distance=road.distanceToRoad(x,z);
      if(distance>4.05)continue;
      raycaster.ray.origin.set(x,2,z);
      const hit=raycaster.intersectObject(asphalt)[0];
      assert.ok(hit,`junction gap at ${x},${z}`);
      if(distance<2.6)assert.equal(hit.face.materialIndex,0);
      assert.ok(Math.abs(hit.point.y-(.044+road.heightOffset(x,z)))<.035);
    }
  }
  const paint=road.group.getObjectByName('Road markings 0');
  for(const z of [18.8,19.6,20.4,21.2]){
    raycaster.ray.origin.set(-104,2,z);
    const hit=raycaster.intersectObject(paint)[0];
    assert.ok(hit,`missing give-way dash at ${z}`);
    assert.ok(Math.abs(hit.point.y-(.044+.025))<1e-5);
  }
  raycaster.ray.origin.set(-104,2,19.2);
  assert.equal(raycaster.intersectObject(paint).length,0);
});

test('road surfaces and markings follow ground with walkable raised curbs',()=>{
  const {ground,road}=makeRoadFixture();
  const collision=createCharacterCollision(THREE,()=>{},()=>0);
  collision.registerGroundModel(ground);
  collision.registerGroundHeightProvider(road.groundHeight);
  const raycaster=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
  for(const [x,z,offset] of [[35,31.2,.02],[35,28.225,.05],[35,27.5,.08]]){
    raycaster.ray.origin.set(x,2,z);
    const hits=raycaster.intersectObject(road.group,true);
    assert.ok(hits.length,`${x},${z}`);
    assert.ok(Math.abs(hits[0].point.y-(.044+offset))<.007);
    assert.ok(Math.abs(collision.findWalkableGround(x,z,1)-(.044+offset))<1e-6);
  }
  assert.equal(road.heightOffset(35,25),null);
  assert.ok(Math.abs(collision.findWalkableGround(35,25,1)-.044)<1e-6);
  assert.ok(road.group.getObjectByName('Road markings 0').geometry.attributes.position.count>0);
  const platform=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.MeshBasicMaterial());
  platform.rotation.x=-Math.PI/2;platform.position.set(35,1,31.2);
  collision.registerGroundModel(platform);
  assert.ok(Math.abs(collision.findWalkableGround(35,31.2,3)-1)<1e-6);
});

test('road geometry follows sloping terrain instead of cutting through it',()=>{
  const geometry=new THREE.PlaneGeometry(294,240);
  geometry.rotateX(-Math.PI/2);
  const positions=geometry.attributes.position;
  for(let i=0;i<positions.count;i++){
    positions.setY(i,.2+.001*positions.getX(i)+.002*positions.getZ(i));
  }
  geometry.computeVertexNormals();
  const ground=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial());
  ground.updateMatrixWorld(true);
  const {roadNetwork:road}=withCanvasDocument(()=>
    createWorldDressing(new THREE.Scene(),{bounds,groundSurfaces:[ground]}));
  road.group.updateMatrixWorld(true);
  const raycaster=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
  for(const [x,z] of [[35,31.2],[35,27.5],[69,10],[-100,59],[-120,113.2]]){
    raycaster.ray.origin.set(x,5,z);
    const hit=raycaster.intersectObject(road.group,true)[0];
    assert.ok(hit,`${x},${z}`);
    assert.ok(Math.abs(hit.point.y-(.2+.001*x+.002*z+road.heightOffset(x,z)))<.007);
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

test('named launderette lantern glass uses warm night-only emissive without mutating its source material',()=>{
  const root=new THREE.Group(),wall=new THREE.Mesh(new THREE.BoxGeometry(6,5,4),new THREE.MeshStandardMaterial());
  wall.position.y=2.5;root.add(wall);
  const lantern=new THREE.Group();lantern.name='Wall Lantern';root.add(lantern);
  const sourceMaterial=new THREE.MeshStandardMaterial({name:'Glass pane',transparent:true,opacity:.8,
    emissive:'#202020',emissiveIntensity:.2});
  const pane=new THREE.Mesh(new THREE.BoxGeometry(.1,.2,.08),sourceMaterial);
  pane.position.set(-1.44,3.1,-2);lantern.add(pane);
  root.position.set(0,0,30);root.updateMatrixWorld(true);
  const site={root,bounds:new THREE.Box3().setFromObject(root)};
  const dressing=createWorldDressing(new THREE.Scene(),{bounds,neighborhoodBuildings:{launderette:[site]}});
  const paneMaterial=pane.material;
  assert.notEqual(paneMaterial,sourceMaterial);
  assert.equal(sourceMaterial.emissive.getHex(),0x202020);
  dressing.update(10,0,{nightBlend:0,buildingLightBlend:0});
  assert.equal(paneMaterial.emissiveIntensity,0);
  dressing.update(10,0,{nightBlend:1,buildingLightBlend:1});
  assert.ok(Math.abs(paneMaterial.emissiveIntensity-.65)<1e-9);
  assert.equal(paneMaterial.emissive.getHex(),0xffcf87);
});

test('launderette drum glows during a wash and building sound sources cover the new blocks',()=>{
  function site(name,x,z){
    const root=new THREE.Group();root.position.set(x,0,z);
    const shell=new THREE.Mesh(new THREE.BoxGeometry(6,5,4),new THREE.MeshStandardMaterial());
    shell.position.y=2.5;root.add(shell);root.updateMatrixWorld(true);
    return{root,bounds:new THREE.Box3().setFromObject(root)};
  }
  const neighborhoodBuildings={
    launderette:[site('launderette',22,4)],
    'substation-yard':[site('substation',-18,8)],
    'control-yard':[site('substation2',-28,8)],
    arcade:[site('arcade',0,24)],
    'community-garden':[site('shedplot',32,-10)]
  };
  const dressing=createWorldDressing(new THREE.Scene(),{bounds,neighborhoodBuildings});
  assert.ok(dressing.launderetteWash);
  const drum=dressing.launderetteWash.group.getObjectByName('Launderette washer warm window ring');
  assert.ok(drum);
  const dark=drum.material.emissiveIntensity;
  dressing.update(.1,1,{nightBlend:0},{launderetteWashActive:true});
  assert.ok(drum.material.emissiveIntensity>dark);
  dressing.update(.1,1,{nightBlend:0},{launderetteWashActive:false});
  assert.equal(drum.material.emissiveIntensity,.015);
  assert.deepEqual(dressing.buildingSoundSources.map(source=>source.id),
    ['substation','substation2','launderette','arcade','shedplot']);
  assert.ok(dressing.buildingSoundSources.every(source=>
    [source.position.x,source.position.y,source.position.z].every(Number.isFinite)));
});

test('community garden dressing creates four close planting beds and stage-aware cosmic sprouts',()=>{
  const root=new THREE.Group();root.position.set(32,0,-10);
  const shell=new THREE.Mesh(new THREE.BoxGeometry(6,5,4),new THREE.MeshStandardMaterial());
  shell.position.y=2.5;root.add(shell);root.updateMatrixWorld(true);
  const site={root,bounds:new THREE.Box3().setFromObject(root)};
  const dressing=createWorldDressing(new THREE.Scene(),{bounds,
    neighborhoodBuildings:{'community-garden':[site]}});
  const garden=dressing.cosmicGarden;
  assert.ok(garden);
  assert.equal(garden.targets.length,4);
  assert.ok(garden.group.getObjectByName('Community garden rainwater butt'));
  assert.equal(dressing.colliders.filter(collider=>/Cosmic garden planter collider/.test(collider.name)).length,4);
  let state=createCosmicGardenState(0);
  dressing.update(.1,2,{nightBlend:1},{cosmicGardenState:state});
  assert.equal(garden.group.getObjectByName('Cosmic sprout 1').getObjectByName('Cosmic sprout seedling').visible,false);
  state=plantCosmicSeed(state,0,0).state;
  state=advanceCosmicGarden(state,120000,'rain').state;
  dressing.update(.1,4,{nightBlend:1},{cosmicGardenState:state});
  const bloom=garden.group.getObjectByName('Cosmic sprout 1').getObjectByName('Blooming cosmic flora');
  assert.equal(bloom.visible,true);
  assert.ok(bloom.getObjectByName('Cosmic sprout bloom glow').intensity>0);
});

test('launderette lantern and arcade lights fade at night with flush facade placement',()=>{
  function building(name,x,z){
    const root=new THREE.Group();root.name=name;root.position.set(x,0,z);
    const shell=new THREE.Mesh(new THREE.BoxGeometry(6,5,4),new THREE.MeshStandardMaterial());
    shell.position.y=2.5;root.add(shell);root.updateMatrixWorld(true);
    if(name==='arcade'){
      for(const [side,xOffset] of [['left',-2.2],['right',2.2]]){
        const innerShadeMaterial=new THREE.MeshStandardMaterial({name:'Inner hood underside'});
        const shade=new THREE.Mesh(new THREE.BoxGeometry(.4,.1,.4),[
          new THREE.MeshStandardMaterial({name:'Painted metal exterior'}),
          innerShadeMaterial
        ]);
        shade.userData.originalInnerMaterial=innerShadeMaterial;
        shade.name=`Gooseneck shade lamp ${side}`;
        shade.position.set(xOffset,3.5,-2.15);root.add(shade);
      }
      root.updateMatrixWorld(true);
    }
    return {name,root,bounds:new THREE.Box3().setFromObject(root)};
  }
  const neighborhoodBuildings={
    launderette:[building('launderette',22,4)],
    arcade:[building('arcade',0,24)]
  };
  const dressing=createWorldDressing(new THREE.Scene(),{bounds,neighborhoodBuildings});
  const lights=[];
  const rig=dressing.group.getObjectByName('Arcade night lighting');
  assert.ok(rig);
  rig.traverse(object=>{if(object.isPointLight)lights.push(object)});
  assert.equal(lights.length,4);
  let lightingSpheres=0;
  rig.traverse(object=>{if(object.geometry?.type==='SphereGeometry')lightingSpheres++});
  assert.equal(lightingSpheres,0);
  assert.ok(lights.every(light=>!light.castShadow));
  const shadeMesh=neighborhoodBuildings.arcade[0].root.getObjectByName('Gooseneck shade lamp left');
  const rightShadeMesh=neighborhoodBuildings.arcade[0].root.getObjectByName('Gooseneck shade lamp right');
  const originalInnerShadeMaterial=shadeMesh.userData.originalInnerMaterial;
  const originalInnerShadeIntensity=originalInnerShadeMaterial.emissiveIntensity;
  assert.notEqual(shadeMesh.material[1],originalInnerShadeMaterial);
  assert.equal(shadeMesh.material[0].name,'Painted metal exterior');
  assert.equal(shadeMesh.material[1].emissive.getHex(),0xffcf87);
  const arcadeAmbient=lights.find(light=>light.name==='Arcade awning ambient light');
  assert.ok(arcadeAmbient);
  const shadeLamps=lights.filter(light=>/gooseneck shade lamp/.test(light.name));
  assert.equal(shadeLamps.length,2);
  const arcadeBounds=neighborhoodBuildings.arcade[0].bounds;
  const arcadeSize=arcadeBounds.getSize(new THREE.Vector3());
  dressing.group.updateMatrixWorld(true);
  for(const light of shadeLamps){
    assert.equal(light.color.getHex(),0xffd28e);
    assert.equal(light.distance,6);
    assert.equal(light.decay,2);
    assert.equal(light.castShadow,false);
    const position=light.getWorldPosition(new THREE.Vector3());
    assert.ok(Math.abs(position.x)>0);
    assert.ok(Math.abs(position.y-(arcadeBounds.min.y+arcadeSize.y*.45764074-.12))<1e-9);
  }
  const lampPositions=shadeLamps.map(light=>light.getWorldPosition(new THREE.Vector3()));
  const expectedLeftLamp=new THREE.Vector3(
    arcadeBounds.min.x+arcadeSize.x*.03921055,
    arcadeBounds.min.y+arcadeSize.y*.45764074-.12,
    arcadeBounds.min.z+arcadeSize.z*.14058812
  );
  const expectedRightLamp=new THREE.Vector3(
    arcadeBounds.min.x+arcadeSize.x*.9528975,
    arcadeBounds.min.y+arcadeSize.y*.45764074-.12,
    arcadeBounds.min.z+arcadeSize.z*.14058812
  );
  assert.ok(lampPositions.some(position=>position.distanceTo(expectedLeftLamp)<1e-9));
  assert.ok(lampPositions.some(position=>position.distanceTo(expectedRightLamp)<1e-9));
  dressing.group.updateMatrixWorld(true);
  const arcadeAmbientPosition=arcadeAmbient.getWorldPosition(new THREE.Vector3());
  assert.ok(arcadeAmbientPosition.y>arcadeBounds.min.y+arcadeBounds.getSize(new THREE.Vector3()).y*.6);
  assert.equal(dressing.group.getObjectByName('Arcade awning pavement spill light'),undefined);
  const laundryRig=dressing.group.getObjectByName('Launderette lantern lighting');
  assert.ok(laundryRig);
  const laundryLights=[];
  laundryRig.traverse(object=>{if(object.isPointLight)laundryLights.push(object)});
  assert.equal(laundryLights.length,1);
  const lanternLight=laundryLights[0];
  assert.equal(lanternLight.name,'Launderette wall lantern point light');
  assert.equal(lanternLight.color.getHex(),0xffd28e);
  assert.equal(lanternLight.distance,5.5);
  assert.equal(lanternLight.decay,2);
  assert.equal(lanternLight.castShadow,false);
  const lanternGeometry=[];
  laundryRig.traverse(object=>{if(object.isMesh)lanternGeometry.push(object)});
  assert.equal(lanternGeometry.length,0);
  dressing.group.updateMatrixWorld(true);
  const lightPosition=lanternLight.getWorldPosition(new THREE.Vector3());
  const laundryBounds=neighborhoodBuildings.launderette[0].bounds;
  const laundrySize=laundryBounds.getSize(new THREE.Vector3());
  const expectedBulbPosition=new THREE.Vector3(
    laundryBounds.min.x+laundrySize.x*.6247,
    laundryBounds.min.y+laundrySize.y*.5441,
    laundryBounds.min.z+laundrySize.z*.8836+.18
  );
  assert.ok(lightPosition.distanceTo(expectedBulbPosition)<1e-6);
  assert.equal(dressing.group.getObjectByName('Launderette flush ceiling fluorescent strip'),undefined);
  dressing.update(10,0,{nightBlend:0,buildingLightBlend:0});
  const day=lights.map(light=>light.intensity);
  assert.equal(lanternLight.intensity,0);
  assert.equal(shadeMesh.material[1].emissiveIntensity,0);
  const sign=dressing.group.getObjectByName('Arcade roof neon sign cyan rail');
  const signSide=dressing.group.getObjectByName('Arcade roof neon sign side rail');
  assert.ok(sign);
  assert.ok(signSide);
  assert.ok(sign.geometry.parameters.width>=arcadeSize.x*.58);
  assert.ok(signSide.geometry.parameters.height>=arcadeSize.y*.13);
  const dayEmissive=sign.material.emissiveIntensity;
  dressing.update(.05,0,{nightBlend:.42,buildingLightBlend:.5});
  const transition=lights.map(light=>light.intensity);
  const lanternTransition=lanternLight.intensity;
  assert.ok(lanternTransition>0&&lanternTransition<1);
  assert.ok(sign.material.emissiveIntensity>dayEmissive);
  dressing.update(10,0,{nightBlend:1,buildingLightBlend:1});
  const night=lights.map(light=>light.intensity);
  assert.ok(Math.abs(lanternLight.intensity-1)<1e-9);
  assert.ok(Math.abs(arcadeAmbient.intensity-.5)<1e-9);
  for(const light of shadeLamps)assert.ok(Math.abs(light.intensity-1.1)<1e-9);
  assert.ok(Math.abs(shadeMesh.material[1].emissiveIntensity-.65)<1e-9);
  assert.equal(originalInnerShadeMaterial.emissiveIntensity,originalInnerShadeIntensity);
  for(let i=0;i<lights.length;i++)assert.ok(day[i]<transition[i]&&transition[i]<night[i]);
  const awning=dressing.group.getObjectByName('Arcade awning underside LED bar');
  assert.ok(awning);
  const wallRay=new THREE.Raycaster(),front=new THREE.Vector3(0,0,-1);
  for(const surface of [sign,awning]){
    const position=surface.getWorldPosition(new THREE.Vector3());
    wallRay.set(position.clone().addScaledVector(front,1),front.clone().negate());
    const hit=wallRay.intersectObject(neighborhoodBuildings.arcade[0].root,true)[0];
    assert.ok(hit,`${surface.name} is not against the arcade facade`);
    assert.ok(hit.point.distanceTo(position)<.04,`${surface.name} is not flush`);
    assert.ok(!surface.geometry.type.includes('Sphere'));
  }
});

test('sky and camera provide room for the horizon from the playable boundary',()=>{
  const environment=readFileSync(new URL('../src/world-environment.js',import.meta.url),'utf8');
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const radius=Number(environment.match(/const skyRadius=(\d+)/)?.[1]);
  const far=Number(html.match(/new THREE\.PerspectiveCamera\(44,innerWidth\/innerHeight,\.1,(\d+)\)/)?.[1]);
  const maxDistance=Math.hypot(bounds.max.x-bounds.min.x+108,bounds.max.z-bounds.min.z+108,40);
  assert.ok(radius>maxDistance);
  assert.ok(far>radius);
  assert.match(html,/worldDressing\?\.update\(dt,time,skyState,\{/);
});
