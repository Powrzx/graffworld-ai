import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { GARAGE_GRAFFITI_PANEL_IDS } from './blip-graffiti-studio.js';
import { controlYardRoofDecks,validSculptures } from './poi-interactions.js?v=20261221-2';
import { createStylizedTrees } from './stylized-trees.js';

export const ESTATE_POND_LAYOUT=Object.freeze({
  green:Object.freeze({center:Object.freeze({x:-72,z:-62.2})}),
  pond:Object.freeze({center:Object.freeze({x:-63,z:-62})})
});

function isPointInsidePolygon(x,z,points){
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j];
    if((a.y>z)!==(b.y>z)&&x<(b.x-a.x)*(z-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
}

function distanceToPolygon(x,z,points){
  let distance=Infinity;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length],dx=b.x-a.x,dz=b.y-a.y;
    const t=THREE.MathUtils.clamp(((x-a.x)*dx+(z-a.y)*dz)/(dx*dx+dz*dz),0,1);
    distance=Math.min(distance,Math.hypot(x-a.x-t*dx,z-a.y-t*dz));
  }
  return distance;
}

function polygonIntersectsBounds(points,bounds){
  const inside=(x,z)=>x>=bounds.min.x&&x<=bounds.max.x&&z>=bounds.min.z&&z<=bounds.max.z;
  const corners=[{x:bounds.min.x,y:bounds.min.z},{x:bounds.max.x,y:bounds.min.z},
    {x:bounds.max.x,y:bounds.max.z},{x:bounds.min.x,y:bounds.max.z}];
  if(points.some(point=>inside(point.x,point.y))||
    corners.some(point=>isPointInsidePolygon(point.x,point.y,points)))return true;
  const orientation=(a,b,c)=>{
    const value=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
    return Math.abs(value)<1e-8?0:Math.sign(value);
  };
  const onSegment=(a,b,p)=>p.x>=Math.min(a.x,b.x)-1e-8&&p.x<=Math.max(a.x,b.x)+1e-8&&
    p.y>=Math.min(a.y,b.y)-1e-8&&p.y<=Math.max(a.y,b.y)+1e-8;
  const intersects=(a,b,c,d)=>{
    const abC=orientation(a,b,c),abD=orientation(a,b,d),cdA=orientation(c,d,a),cdB=orientation(c,d,b);
    return abC!==abD&&cdA!==cdB||
      abC===0&&onSegment(a,b,c)||abD===0&&onSegment(a,b,d)||
      cdA===0&&onSegment(c,d,a)||cdB===0&&onSegment(c,d,b);
  };
  for(let index=0;index<points.length;index++){
    const a=points[index],b=points[(index+1)%points.length];
    for(let edge=0;edge<corners.length;edge++){
      if(intersects(a,b,corners[edge],corners[(edge+1)%corners.length]))return true;
    }
  }
  return false;
}

function createEstateGreenShape(){
  const shape=new THREE.Shape();
  shape.moveTo(-103,-76);
  shape.bezierCurveTo(-96,-80,-83,-82,-70,-82);
  shape.bezierCurveTo(-57,-82,-45,-80,-40,-76);
  shape.bezierCurveTo(-37,-69,-38,-60,-39,-53);
  shape.bezierCurveTo(-39,-48,-43,-45,-50,-44);
  shape.bezierCurveTo(-64,-42.4,-81,-42.4,-94,-46);
  shape.bezierCurveTo(-102,-51,-106,-59,-106,-66);
  shape.bezierCurveTo(-106,-71,-105,-74,-103,-76);
  return shape;
}

function createEstatePondShape(){
  const shape=new THREE.Shape();
  shape.moveTo(-64,-71);
  shape.bezierCurveTo(-58,-71,-53,-68,-51,-64);
  shape.bezierCurveTo(-48,-59,-52,-55,-57,-53);
  shape.bezierCurveTo(-63,-50,-71,-54,-75,-59);
  shape.bezierCurveTo(-79,-64,-73,-69,-68,-70.5);
  shape.bezierCurveTo(-66,-71,-65,-71,-64,-71);
  return shape;
}

function buildEstatePond(parent,roadNetwork,groundAt,colliders,comfySpots,curiosityTargets,options){
  if(!roadNetwork)return null;
  const greenShape=createEstateGreenShape(),greenPolygon=greenShape.getPoints(96);
  const pondShape=createEstatePondShape(),pondRaw=pondShape.getPoints(80),pondPolygon=[];
  for(const point of pondRaw){
    const previous=pondPolygon[pondPolygon.length-1];
    if(!previous||Math.hypot(point.x-previous.x,point.y-previous.y)>1e-5)pondPolygon.push(point);
  }
  if(pondPolygon.length>2&&Math.hypot(pondPolygon[0].x-pondPolygon.at(-1).x,
    pondPolygon[0].y-pondPolygon.at(-1).y)<=1e-5)pondPolygon.pop();
  if(pondPolygon.length<3)throw new Error('Estate Pond shoreline has too few unique points');
  if(greenPolygon.some(point=>roadNetwork.distanceToRoad(point.x,point.y)<=4.2)){
    throw new Error('Estate Green turf overlaps the road and curb clearance');
  }
  for(const sites of Object.values(options.neighborhoodBuildings||{})){
    for(const site of Array.isArray(sites)?sites:[sites]){
      if(!site?.bounds?.isBox3)continue;
      if(polygonIntersectsBounds(greenPolygon,site.bounds)){
        throw new Error('Estate Green turf overlaps a building footprint');
      }
    }
  }
  const center=ESTATE_POND_LAYOUT.pond.center;
  const baseY=groundAt(center.x,center.z,.04365);
  if(!Number.isFinite(baseY))throw new Error('Estate Pond ground could not be located');
  const sampleGround=(x,z)=>{
    const height=groundAt(x,z,baseY);
    if(!Number.isFinite(height))throw new Error(`Estate Pond ground could not be located at ${x}, ${z}`);
    return height;
  };
  const group=new THREE.Group();group.name='Estate Green and Duck Pond';
  parent.add(group);
  const turf=new THREE.Mesh(new THREE.ShapeGeometry(greenShape,12),
    new THREE.MeshStandardMaterial({color:'#73845a',roughness:1,metalness:0,side:THREE.DoubleSide}));
  turf.name='Estate Green mossy turf bed';turf.geometry.rotateX(Math.PI/2);
  turf.position.y=baseY+.012;turf.receiveShadow=true;group.add(turf);

  const bladeGeometry=new THREE.BufferGeometry();
  const bladePositions=[],bladeIndices=[];
  for(let blade=0;blade<3;blade++){
    const angle=blade*Math.PI/3,cos=Math.cos(angle),sin=Math.sin(angle),width=.055,height=.28+(blade%2)*.08;
    const start=bladePositions.length/3;
    for(const [x,y,z] of [[-width,0,0],[width,0,0],[0,height,0]]){
      bladePositions.push(x*cos+z*sin,y,-x*sin+z*cos);
    }
    bladeIndices.push(start,start+1,start+2);
  }
  bladeGeometry.setAttribute('position',new THREE.Float32BufferAttribute(bladePositions,3));
  bladeGeometry.setIndex(bladeIndices);bladeGeometry.computeVertexNormals();
  const grassMaterial=new THREE.MeshStandardMaterial({color:'#90a768',roughness:1,side:THREE.DoubleSide});
  const grassInstances=[],grassObject=new THREE.Object3D();
  for(let index=0;index<1100&&grassInstances.length<300;index++){
    const x=-106+((index*37)%679)/10,z=-82+((index*61)%396)/10;
    if(!isPointInsidePolygon(x,z,greenPolygon)||isPointInsidePolygon(x,z,pondPolygon))continue;
    if(distanceToPolygon(x,z,pondPolygon)<1.1)continue;
    grassObject.position.set(x,sampleGround(x,z)+.018,z);
    grassObject.rotation.set(0,index*2.399,0);
    grassObject.scale.setScalar(.65+(index%5)*.11);grassObject.updateMatrix();
    grassInstances.push(grassObject.matrix.clone());
  }
  const grass=new THREE.InstancedMesh(bladeGeometry,grassMaterial,grassInstances.length);
  grass.name='Estate Green procedural grass tufts';
  grassInstances.forEach((matrix,index)=>grass.setMatrixAt(index,matrix));
  grass.instanceMatrix.needsUpdate=true;group.add(grass);

  const bed=new THREE.Mesh(new THREE.ShapeGeometry(pondShape,12),
    new THREE.MeshStandardMaterial({color:'#344a3c',roughness:.92,side:THREE.DoubleSide}));
  bed.name='Estate Pond silt bed';bed.geometry.rotateX(Math.PI/2);bed.position.y=baseY-.12;group.add(bed);
  const waterMaterial=new THREE.MeshStandardMaterial({color:'#286c70',roughness:.28,metalness:.06,
    side:THREE.DoubleSide});
  const waterGeometry=new THREE.ShapeGeometry(pondShape,12);waterGeometry.rotateX(Math.PI/2);
  const water=new THREE.Mesh(waterGeometry,waterMaterial);water.name='Estate Pond still water';
  water.position.y=baseY+.03;group.add(water);

  const rimPoints=pondPolygon.filter((_,index)=>index%2===0);
  const rimGeometry=new THREE.DodecahedronGeometry(.22,0);
  const rimMaterial=new THREE.MeshStandardMaterial({color:'#66765a',roughness:.95,flatShading:true});
  const rim=new THREE.InstancedMesh(rimGeometry,rimMaterial,rimPoints.length);
  rim.name='Estate Pond mossy stone kerb';
  const stone=new THREE.Object3D();
  rimPoints.forEach((point,index)=>{
    const y=sampleGround(point.x,point.y);
    stone.position.set(point.x,y+.035,point.y);
    stone.rotation.set(.15+(index%3)*.08,index*1.7,.1);
    stone.scale.set(.72+(index%4)*.12,.36,.62+(index%3)*.12);
    stone.updateMatrix();rim.setMatrixAt(index,stone.matrix);
  });
  rim.instanceMatrix.needsUpdate=true;group.add(rim);

  const reedGeometry=new THREE.CylinderGeometry(.025,.045,.58,5);
  const reedHeadGeometry=new THREE.ConeGeometry(.055,.34,5);
  const reedMaterial=new THREE.MeshStandardMaterial({color:'#657b45',roughness:.96});
  const reedHeadMaterial=new THREE.MeshStandardMaterial({color:'#9b9357',roughness:.92});
  const reedPositions=pondPolygon.filter((point,index)=>index%3===0&&point.y< -62);
  const reeds=new THREE.InstancedMesh(reedGeometry,reedMaterial,reedPositions.length);
  const reedHeads=new THREE.InstancedMesh(reedHeadGeometry,reedHeadMaterial,reedPositions.length);
  reeds.name='Estate Pond reeds';reedHeads.name='Estate Pond bulrush heads';
  reedPositions.forEach((point,index)=>{
    const y=sampleGround(point.x,point.y),height=.52+(index%4)*.1;
    stone.position.set(point.x,y+height/2,point.y);stone.rotation.set(.03,index*.71,.04);
    stone.scale.set(1,height/.58,1);stone.updateMatrix();reeds.setMatrixAt(index,stone.matrix);
    stone.position.y=y+height+.08;stone.scale.setScalar(1);stone.updateMatrix();reedHeads.setMatrixAt(index,stone.matrix);
  });
  reeds.instanceMatrix.needsUpdate=true;reedHeads.instanceMatrix.needsUpdate=true;
  group.add(reeds,reedHeads);

  const bench=new THREE.Group();bench.name='Estate Pond roadside park bench';
  const wood=new THREE.MeshStandardMaterial({color:'#76533a',roughness:.88});
  const darkWood=new THREE.MeshStandardMaterial({color:'#4c392b',roughness:.92});
  bench.rotation.y=Math.PI;
  const addBenchPart=(geometry,material,x,y,z,rotationY=0)=>{
    const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.rotation.y=rotationY;
    mesh.castShadow=true;mesh.receiveShadow=true;bench.add(mesh);return mesh;
  };
  const benchX=-63,benchZ=-48.8,benchY=sampleGround(benchX,benchZ);
  bench.position.set(benchX,benchY,benchZ);
  for(const x of [-.78,-.26,.26,.78]){
    addBenchPart(new THREE.BoxGeometry(.46,.065,.13),wood,x,.48,0);
    addBenchPart(new THREE.BoxGeometry(.46,.065,.13),wood,x,.91,-.22);
  }
  for(const x of [-.66,.66]){
    addBenchPart(new THREE.BoxGeometry(.09,.46,.11),darkWood,x,.24,0);
    addBenchPart(new THREE.BoxGeometry(.09,.55,.09),darkWood,x,.68,-.22);
    addBenchPart(new THREE.BoxGeometry(.08,.06,.42),darkWood,x,.46,-.1);
  }
  const propColliderMaterial=new THREE.MeshBasicMaterial({transparent:true,opacity:0,colorWrite:false,depthWrite:false});
  const benchCollider=new THREE.Mesh(new THREE.BoxGeometry(1.7,.95,.5),propColliderMaterial);
  benchCollider.position.set(0,.48,-.1);bench.add(benchCollider);
  group.add(bench);colliders.push(benchCollider);

  const treePlacements=[
    {x:-96,z:-76,scale:.91,rotation:.1},
    {x:-87,z:-78,scale:1.08,rotation:.52},
    {x:-77,z:-78,scale:.96,rotation:-.32},
    {x:-67,z:-77,scale:1.12,rotation:.27},
    {x:-45,z:-71,scale:.88,rotation:-.48},
    {x:-44,z:-63,scale:1.03,rotation:.65}
  ];
  for(const tree of treePlacements){
    const clearance=2.5+1.05*tree.scale;
    if(!isPointInsidePolygon(tree.x,tree.z,greenPolygon)||isPointInsidePolygon(tree.x,tree.z,pondPolygon)||
      distanceToPolygon(tree.x,tree.z,pondPolygon)<clearance+.22||
      roadNetwork.distanceToRoad(tree.x,tree.z)<3.15+clearance||
      Math.hypot(tree.x-benchX,tree.z-benchZ)<clearance+1){
      throw new Error('Estate Green tree overlaps a pond or roadside clearance');
    }
    for(const sites of Object.values(options.neighborhoodBuildings||{})){
      for(const site of Array.isArray(sites)?sites:[sites]){
        const box=site?.bounds;
        if(!box?.isBox3)continue;
        const dx=Math.max(box.min.x-tree.x,0,tree.x-box.max.x);
        const dz=Math.max(box.min.z-tree.z,0,tree.z-box.max.z);
        if(Math.hypot(dx,dz)<clearance)throw new Error('Estate Green tree overlaps a building clearance');
      }
    }
  }
  const pineTrees=createStylizedTrees(group,{placements:treePlacements,getGroundHeight:sampleGround});
  pineTrees.trunkMesh.name='Estate Green pine trunks';
  pineTrees.foliageMesh.name='Estate Green pine foliage';
  const trunkColliderGeometry=new THREE.CylinderGeometry(.25,.25,1.55,6).translate(0,.775,0);
  for(const tree of pineTrees.placements){
    const collider=new THREE.Mesh(trunkColliderGeometry,propColliderMaterial);
    collider.name='Estate Green pine trunk collider';
    collider.position.set(tree.x,tree.y,tree.z);collider.rotation.y=tree.rotation;collider.scale.setScalar(tree.scale);
    group.add(collider);colliders.push(collider);
  }

  const signCanvas=document.createElement('canvas');signCanvas.width=320;signCanvas.height=128;
  const signContext=signCanvas.getContext('2d');
  if(!signContext)throw new Error('Estate Pond sign canvas is unavailable');
  signContext.fillStyle='#32443b';signContext.fillRect(0,0,320,128);
  signContext.fillStyle='#e7d8ad';signContext.font='bold 23px monospace';signContext.textAlign='center';
  signContext.fillText('ESTATE POND',160,49);signContext.font='bold 17px monospace';
  signContext.fillText('MIND THE EDGE',160,88);
  const signTexture=new THREE.CanvasTexture(signCanvas);signTexture.colorSpace=THREE.SRGBColorSpace;
  const signGroup=new THREE.Group();signGroup.name='Estate Pond safety sign';
  signGroup.position.set(-78,sampleGround(-78,-62),-62);group.add(signGroup);
  const signPost=new THREE.Mesh(new THREE.CylinderGeometry(.035,.05,1.35,6),darkWood);
  signPost.position.y=.675;signGroup.add(signPost);
  const signBoard=new THREE.Mesh(new THREE.BoxGeometry(1.6,.64,.1),
    new THREE.MeshStandardMaterial({map:signTexture,roughness:.85}));
  signBoard.position.y=1.36;signGroup.add(signBoard);
  const signCollider=new THREE.Mesh(new THREE.BoxGeometry(1.7,1.8,.18),propColliderMaterial);
  signCollider.position.y=.9;signGroup.add(signCollider);colliders.push(signCollider);

  const lantern=new THREE.Group();lantern.name='Estate Pond park lantern';
  lantern.position.set(-50,sampleGround(-50,-56),-56);group.add(lantern);
  const iron=new THREE.MeshStandardMaterial({color:'#39464a',roughness:.7,metalness:.5});
  const lanternGlass=new THREE.MeshStandardMaterial({color:'#ffe0a2',emissive:'#ffbc63',emissiveIntensity:.3});
  const post=new THREE.Mesh(new THREE.CylinderGeometry(.055,.08,2.7,7),iron);post.position.y=1.35;lantern.add(post);
  const lamp=new THREE.Mesh(new THREE.BoxGeometry(.34,.48,.34),lanternGlass);lamp.position.y=2.82;lantern.add(lamp);
  const lanternLight=new THREE.PointLight('#ffd79c',0,10,2);lanternLight.position.y=2.9;lanternLight.castShadow=false;lantern.add(lanternLight);

  const duckGroup=new THREE.Group();duckGroup.name='Estate Pond low-poly ducks';
  const duckBodyGeometry=new THREE.SphereGeometry(1,8,6),duckHeadGeometry=new THREE.SphereGeometry(.22,7,5);
  const duckBodyMaterial=new THREE.MeshStandardMaterial({color:'#c7b581',roughness:.94,flatShading:true});
  const duckHeadMaterial=new THREE.MeshStandardMaterial({color:'#718b55',roughness:.88,flatShading:true});
  const duckBeakMaterial=new THREE.MeshStandardMaterial({color:'#d89b47',roughness:.82,flatShading:true});
  const ducks=[];
  for(const [index,[x,z]] of [[-65,-64],[-60,-61],[-67,-59]].entries()){
    const duck=new THREE.Group();duck.name=`Estate Pond duck ${index+1}`;
    const body=new THREE.Mesh(duckBodyGeometry,duckBodyMaterial);body.scale.set(.45,.24,.3);body.position.y=.09;duck.add(body);
    const neck=new THREE.Mesh(new THREE.CylinderGeometry(.095,.12,.32,7),duckHeadMaterial);
    neck.position.set(.22,.25,-.02);neck.rotation.z=-.24;duck.add(neck);
    const head=new THREE.Mesh(duckHeadGeometry,duckHeadMaterial);head.position.set(.29,.42,-.025);duck.add(head);
    const beak=new THREE.Mesh(new THREE.ConeGeometry(.09,.2,5),duckBeakMaterial);
    beak.rotation.z=-Math.PI/2;beak.position.set(.47,.39,-.025);duck.add(beak);
    const eye=new THREE.Mesh(new THREE.SphereGeometry(.025,5,4),
      new THREE.MeshBasicMaterial({color:'#18201b'}));eye.position.set(.34,.45,.16);duck.add(eye);
    duck.position.set(x,baseY+.075,z);duckGroup.add(duck);
    ducks.push({group:duck,x,z,phase:index*2.1,speed:.11+index*.018});
  }
  group.add(duckGroup);

  const coinMaterial=new THREE.MeshStandardMaterial({color:'#b8c2c2',metalness:.72,roughness:.32});
  const wishCoins=Array.from({length:3},()=>{
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(.08,.08,.018,9),coinMaterial);
    mesh.visible=false;group.add(mesh);return{mesh,age:0};
  });
  let nextCoin=0;
  function triggerWish(){
    const effect=wishCoins[nextCoin++%wishCoins.length];effect.age=0;effect.mesh.visible=true;
    effect.mesh.position.set(center.x,baseY+.7,center.z);effect.mesh.rotation.set(.3,0,.2);
    return true;
  }
  const interactionPosition=new THREE.Vector3(benchX,benchY,benchZ-1.05);
  const zonePosition=new THREE.Vector3(benchX,benchY,benchZ);
  const benchRestPosition=new THREE.Vector3(benchX+1.35,sampleGround(benchX+1.35,benchZ),benchZ);
  const reedsPosition=new THREE.Vector3(-76.8,sampleGround(-76.8,-63),-63);
  const lookAt=new THREE.Vector3(center.x,baseY,center.z);
  const target={id:'estate-pond',label:'Estate Pond',tags:['shade','pigeons','water'],
    position:zonePosition,radius:44,lookAt};
  curiosityTargets.push(target);
  comfySpots.push({id:'estate-pond-bench',label:'Estate Pond park bench',
    anchor:{position:zonePosition},discoveryId:'estate-pond',
    opinion:'A sunny park bench beside floating earth-birds and sky-reflections.'});
  const perimeterPoints=pondPolygon.map(point=>({x:point.x,z:point.y}));
  const actualBounds=new THREE.Box3().setFromObject(turf);
  const layout={
    greenCenter:new THREE.Vector3(ESTATE_POND_LAYOUT.green.center.x,baseY,ESTATE_POND_LAYOUT.green.center.z),
    greenBounds:actualBounds,pondCenter:new THREE.Vector3(center.x,baseY,center.z),
    pondBounds:new THREE.Box3().setFromObject(water)
  };
  const baseTurfColor=new THREE.Color('#73845a'),frostColor=new THREE.Color('#b7cfd0');
  function update(dt,elapsed,timeState){
    pineTrees.update(elapsed);
    const snow=THREE.MathUtils.clamp(timeState.snowBlend??(timeState.weatherMode==='snow'?1:0),0,1);
    const night=THREE.MathUtils.clamp(timeState.nightBlend,0,1);
    const frozen=THREE.MathUtils.smoothstep(snow,.35,.85);
    waterMaterial.color.set('#286c70').lerp(frostColor,frozen*.82);
    waterMaterial.roughness=.28+frozen*.11;waterMaterial.emissive.set('#82724e');
    waterMaterial.emissiveIntensity=night*.12;
    grassMaterial.color.copy(baseTurfColor).lerp(frostColor,frozen*.55);
    lanternLight.intensity=night*1.35;lanternGlass.emissiveIntensity=.3+night*1.2;
    for(const duck of ducks){
      const drift=elapsed*duck.speed+duck.phase;
      duck.group.position.set(duck.x+Math.sin(drift)*.42,baseY+.075+Math.sin(elapsed*1.8+duck.phase)*.018,
        duck.z+Math.cos(drift*.81)*.32);
      duck.group.rotation.y=Math.sin(drift)*.22;
    }
    for(const effect of wishCoins){
      if(!effect.mesh.visible)continue;
      effect.age+=dt;effect.mesh.position.y=baseY+.7-Math.min(1,effect.age/.55)*.69;
      effect.mesh.rotation.z+=dt*4;
      if(effect.age>=.55)effect.mesh.visible=false;
    }
  }
  const waterSurface={name:'Estate Pond water surface',position:lookAt,geometry:waterGeometry};
  return{group,green:turf,grass,water,bed,rim,reeds,pineTrees,ducks:ducks.map(entry=>entry.group),
    bench,benchPosition:zonePosition,benchRestPosition,reedsPosition,interactionPosition,zonePosition,lookAt,target,
    perimeterPoints,contains:(position)=>isPointInsidePolygon(position.x,position.z,greenPolygon),
    groundAt:(x,z)=>groundAt(x,z,baseY),layout,update,triggerWish,waterSurface};
}

export function createBlipSculpture({world,recipe,createCanvas=()=>document.createElement('canvas')}){
  if(!world||!validSculptures([recipe])||typeof createCanvas!=='function'){
    throw new TypeError('Sculpture requires a world and valid recipe');
  }
  const group=new THREE.Group();group.name=`Blip Sculpture · ${recipe.id}`;
  group.position.set(recipe.x,recipe.y,recipe.z);
  const palette={curious:'#70c2b9',cozy:'#d19b71',inspired:'#ad8de0',playful:'#e3ae74',
    overwhelmed:'#819cab',nostalgic:'#b6a8c9'};
  let hash=0;for(const letter of recipe.inspiration)hash=(hash*31+letter.codePointAt(0))>>>0;
  const tint=new THREE.Color(palette[recipe.mood]).lerp(new THREE.Color(hash&0xffffff),.22);
  const salvage=new THREE.MeshStandardMaterial({color:tint,roughness:.72,metalness:.25,flatShading:true});
  const dark=new THREE.MeshStandardMaterial({color:'#303e42',roughness:.85,flatShading:true});
  const glow=new THREE.MeshStandardMaterial({color:tint,emissive:tint,emissiveIntensity:1.2,flatShading:true});
  const add=(geometry,material,x,y,z)=>{
    const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);
    mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  };
  add(new THREE.BoxGeometry(.78,.1,.78),dark,0,.05,0);
  let height=.1;
  for(const part of recipe.parts){
    if(part==='crate'){
      add(new THREE.BoxGeometry(.5,.4,.5),salvage,0,height+.2,0);height+=.4;
    }else if(part==='cone'){
      add(new THREE.ConeGeometry(.24,.5,6),salvage,0,height+.25,0);height+=.5;
    }else if(part==='antenna'){
      add(new THREE.BoxGeometry(.36,.1,.36),dark,0,height+.05,0);
      add(new THREE.CylinderGeometry(.025,.025,.42,6),salvage,0,height+.31,0);
      add(new THREE.OctahedronGeometry(.11,0),glow,0,height+.57,0);height+=.68;
    }else if(part==='plate'){
      add(new THREE.BoxGeometry(.6,.1,.48),salvage,0,height+.05,0);height+=.1;
    }else if(part==='wheel'){
      add(new THREE.TorusGeometry(.22,.07,6,12),dark,0,height+.29,0);height+=.58;
    }
  }
  const canvas=createCanvas();canvas.width=512;canvas.height=192;
  const context=canvas.getContext('2d');if(!context)throw new Error('Sculpture plaque canvas unavailable');
  context.fillStyle='#243338';context.fillRect(0,0,512,192);
  context.fillStyle='#d5f2d9';context.font='bold 27px monospace';
  function writeLines(text,y,maxLines){
    const words=text.split(/\s+/),lines=[];let line='';
    for(const word of words){
      const next=line?`${line} ${word}`:word;
      if(line&&context.measureText(next).width>472){lines.push(line);line=word}else line=next;
    }
    if(line)lines.push(line);
    for(const [index,value] of lines.slice(0,maxLines).entries())context.fillText(value,20,y+index*32,472);
  }
  writeLines(recipe.title,37,2);
  context.font='22px monospace';writeLines(`Inspired by ${recipe.inspiration}`,112,2);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const plaque=new THREE.Mesh(new THREE.PlaneGeometry(.72,.27),
    new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));
  plaque.position.set(0,.25,.405);group.add(plaque);world.add(group);group.updateMatrixWorld(true);
  return {group,plaquePosition:new THREE.Vector3(recipe.x,recipe.y,recipe.z+.405),dispose(){
    world.remove(group);
    const materials=new Set();
    group.traverse(object=>{
      object.geometry?.dispose();
      if(object.material)for(const material of Array.isArray(object.material)?object.material:[object.material])materials.add(material);
    });
    for(const material of materials){material.map?.dispose();material.dispose()}
  }};
}

export function createZineMailbox({world,position,rotation=0}){
  if(!world||!position)throw new TypeError('Zine mailbox requires a position and world');
  const group=new THREE.Group();group.name='Blip Zine Mailbox';group.position.copy(position);group.rotation.y=rotation;
  const metal=new THREE.MeshStandardMaterial({color:'#3c6563',metalness:.6,roughness:.6,flatShading:true});
  const dark=new THREE.MeshStandardMaterial({color:'#1a252b',metalness:.4,roughness:.7});
  const flagMaterial=new THREE.MeshStandardMaterial({color:'#dc5a58',roughness:.8});
  const box=(w,h,d,x,y,z,material)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  };
  box(.12,1,.12,0,.5,0,dark);
  box(.64,.46,.42,0,1.19,0,metal);
  box(.46,.065,.016,0,1.3,.214,dark);
  const flag=new THREE.Group();flag.position.set(.335,1.12,0);
  const arm=new THREE.Mesh(new THREE.BoxGeometry(.045,.38,.04),flagMaterial);
  arm.position.y=.19;flag.add(arm);
  const pennant=new THREE.Mesh(new THREE.BoxGeometry(.18,.13,.04),flagMaterial);
  pennant.position.set(.075,.32,0);flag.add(pennant);group.add(flag);
  const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;
  const context=canvas.getContext('2d');if(!context)throw new Error('Zine cover canvas unavailable');
  context.fillStyle='#eee8c8';context.fillRect(0,0,64,64);
  context.fillStyle='#26363b';context.fillRect(4,4,56,56);
  context.fillStyle='#8db99c';context.fillRect(8,8,48,48);
  context.fillStyle='#26363b';context.font='bold 10px monospace';context.fillText('ORBIT',11,25);context.fillText('ZINE',15,38);
  const texture=new THREE.CanvasTexture(canvas);texture.magFilter=THREE.NearestFilter;texture.minFilter=THREE.NearestFilter;
  texture.colorSpace=THREE.SRGBColorSpace;
  const cover=new THREE.Mesh(new THREE.PlaneGeometry(.25,.2),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));
  cover.position.set(0,1.34,.225);cover.rotation.x=-.24;group.add(cover);
  world.add(group);
  return{group,position:group.position,update(unread){
    flag.rotation.z=unread?0:-Math.PI/2;cover.visible=Boolean(unread);
  }};
}

export function createGarageGraffitiPanels(three,site,surfaces){
  if(!three?.PlaneGeometry||!three?.Mesh||!site?.root?.isObject3D||
    !site.bounds?.isBox3||!surfaces||typeof surfaces!=='object'){
    throw new TypeError('Garage graffiti panels require a discovered garage and canvas surfaces');
  }
  const bounds=site.bounds,size=bounds.getSize(new three.Vector3());
  if(bounds.isEmpty()||size.x<=.5||size.y<=1||size.z<=.5){
    throw new Error('Garage graffiti panels require measured building bounds');
  }
  const center=bounds.getCenter(new three.Vector3()),up=new three.Vector3(0,1,0);
  const rowAxis=size.z>=size.x?new three.Vector3(0,0,1):new three.Vector3(1,0,0);
  const depthAxis=new three.Vector3(rowAxis.z,0,-rowAxis.x);
  const inward=new three.Vector3(-center.x,0,-center.z);
  depthAxis.multiplyScalar(Math.sign(depthAxis.dot(inward))||1);
  const front=depthAxis.clone(),right=up.clone().cross(front).normalize();
  const rowSpan=Math.abs(right.x)*size.x+Math.abs(right.z)*size.z;
  const depthSpan=Math.abs(front.x)*size.x+Math.abs(front.z)*size.z;
  const halfRow=rowSpan/2,halfDepth=depthSpan/2;
  const frontDoorHeight=Math.min(3.1,size.y*.69),doorWidth=rowSpan/4*.82;
  const sideWidth=depthSpan*.62,sideHeight=Math.min(2.15,size.y*.48);
  const backHeight=Math.min(3.1,size.y*.69);
  const basis=new three.Matrix4(),horizontal=new three.Vector3(),normal=new three.Vector3();
  function makePanel(id,point,width,height,panelNormal){
    const surface=surfaces[id];
    if(!surface?.texture)throw new Error(`Garage graffiti canvas is missing: ${id}`);
    horizontal.copy(up).cross(panelNormal).normalize();
    basis.makeBasis(horizontal,up,panelNormal);
    const material=new three.MeshBasicMaterial({
      map:surface.texture,transparent:true,alphaTest:.01,side:three.DoubleSide,
      depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,toneMapped:false
    });
    const mesh=new three.Mesh(new three.PlaneGeometry(width,height),material);
    mesh.name=id;mesh.userData.graffitiPanelId=id;
    mesh.position.copy(point).addScaledVector(panelNormal,.015);
    mesh.quaternion.setFromRotationMatrix(basis);mesh.renderOrder=2;
    return mesh;
  }
  const panels=[];
  for(const [bay,id] of [[1,'garage-door-2'],[2,'garage-door-3'],[3,'garage-door-4']]){
    const along=-halfRow+(bay+.5)*rowSpan/4;
    const point=center.clone().addScaledVector(right,along).addScaledVector(front,halfDepth);
    point.y=bounds.min.y+.3+frontDoorHeight/2;
    panels.push(makePanel(id,point,doorWidth,frontDoorHeight,front));
  }
  const sideY=bounds.min.y+Math.min(size.y*.58,2.55);
  for(const [sign,id] of [[-1,'garage-left-side'],[1,'garage-right-side']]){
    normal.copy(right).multiplyScalar(sign);
    const point=center.clone().addScaledVector(right,sign*halfRow);
    point.y=sideY;
    panels.push(makePanel(id,point,sideWidth,sideHeight,normal));
  }
  const backPoint=center.clone().addScaledVector(front,-halfDepth);
  backPoint.y=bounds.min.y+.3+backHeight/2;
  panels.push(makePanel('garage-back-wall',backPoint,rowSpan*.9,backHeight,front.clone().negate()));
  return panels;
}

function rectanglePoint(bounds,margin,fraction){
  const left=bounds.min.x-margin,right=bounds.max.x+margin;
  const near=bounds.min.z-margin,far=bounds.max.z+margin;
  const width=right-left,depth=far-near,perimeter=2*(width+depth);
  let distance=((fraction%1)+1)%1*perimeter;
  if(distance<width)return {x:left+distance,z:near,angle:0};
  distance-=width;
  if(distance<depth)return {x:right,z:near+distance,angle:-Math.PI/2};
  distance-=depth;
  if(distance<width)return {x:right-distance,z:far,angle:Math.PI};
  distance-=width;
  return {x:left,z:far-distance,angle:Math.PI/2};
}

function ringPoint(bounds,margin,side,fraction){
  const left=bounds.min.x-margin,right=bounds.max.x+margin;
  const near=bounds.min.z-margin,far=bounds.max.z+margin;
  if(side===0)return [THREE.MathUtils.lerp(left,right,fraction),near];
  if(side===1)return [right,THREE.MathUtils.lerp(near,far,fraction)];
  if(side===2)return [THREE.MathUtils.lerp(right,left,fraction),far];
  return [left,THREE.MathUtils.lerp(far,near,fraction)];
}

function buildPerimeterBoundary(group,bounds,groundY,colliders,inset=.5){
  const minX=bounds.min.x+inset,maxX=bounds.max.x-inset,minZ=bounds.min.z+inset,maxZ=bounds.max.z-inset;
  const sides=[
    {x:minX,z:minZ,length:maxX-minX,angle:0,axis:'x'},
    {x:maxX,z:minZ,length:maxZ-minZ,angle:Math.PI/2,axis:'z'},
    {x:maxX,z:maxZ,length:maxX-minX,angle:Math.PI,axis:'x',reverse:true},
    {x:minX,z:maxZ,length:maxZ-minZ,angle:-Math.PI/2,axis:'z',reverse:true}
  ];
  const steel=new THREE.MeshStandardMaterial({color:'#3d4a4b',roughness:.82,metalness:.48,flatShading:true});
  const brick=new THREE.MeshStandardMaterial({color:'#9b6854',roughness:1,flatShading:true});
  const concrete=new THREE.MeshStandardMaterial({color:'#777c76',roughness:1,flatShading:true});
  const hedgeMaterial=new THREE.MeshStandardMaterial({color:'#52765b',roughness:1,flatShading:true});
  const dummy=new THREE.Object3D(),color=new THREE.Color();
  function instances(name,geometry,material,entries){
    if(!entries.length)return null;
    const mesh=new THREE.InstancedMesh(geometry,material,entries.length);
    mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;
    entries.forEach((entry,index)=>{
      dummy.position.set(entry.x,entry.y,entry.z);dummy.rotation.set(0,entry.angle||0,0);
      dummy.scale.set(entry.sx,entry.sy,entry.sz);dummy.updateMatrix();
      mesh.setMatrixAt(index,dummy.matrix);
      if(entry.color)mesh.setColorAt(index,color.set(entry.color));
    });
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    group.add(mesh);return mesh;
  }
  const panels=[],rails=[],pickets=[],pillars=[],hedges=[],pillarKeys=new Set();
  for(const side of sides){
    const panelCount=Math.ceil(side.length/2.2),panelLength=side.length/panelCount;
    for(let i=0;i<panelCount;i++){
      const distance=(i+.5)*panelLength,along=side.reverse?side.length-distance:distance;
      const x=side.axis==='x'?side.x+(side.reverse?-along:along):side.x;
      const z=side.axis==='z'?side.z+(side.reverse?-along:along):side.z;
      const angle=side.angle;
      panels.push({x,y:groundY+.38,z,angle,sx:panelLength+.035,sy:.76,sz:.52,
        color:['#986b5a','#a47763','#8b6355','#aa7c69'][i%4]});
      for(const railY of [1.02,2.58]){
        rails.push({x,y:groundY+railY,z,angle,sx:panelLength+.035,sy:.13,sz:.15});
      }
      const barsPerPanel=Math.max(1,Math.round(panelLength/.82));
      for(let bar=0;bar<=barsPerPanel;bar++){
        const offset=(bar/barsPerPanel-.5)*panelLength;
        const bx=side.axis==='x'?x+Math.cos(angle)*offset:x+Math.cos(angle)*offset;
        const bz=side.axis==='z'?z+Math.sin(angle)*offset:z+Math.sin(angle)*offset;
        pickets.push({x:bx,y:groundY+1.79,z:bz,angle,sx:.105,sy:1.42,sz:.105});
      }
    }
    const pillarSteps=Math.ceil(side.length/10);
    for(let i=0;i<=pillarSteps;i++){
      const along=side.length*i/pillarSteps;
      const x=side.axis==='x'?side.x+(side.reverse?-along:along):side.x;
      const z=side.axis==='z'?side.z+(side.reverse?-along:along):side.z;
      const key=`${x.toFixed(3)},${z.toFixed(3)}`;
      if(pillarKeys.has(key))continue;
      pillarKeys.add(key);
      pillars.push({x,y:groundY+1.38,z,sx:.9,sy:2.76,sz:.9,color:i%2?'#777a74':'#82817a'});
    }
    const hedgeCount=Math.floor(side.length/6);
    for(let i=1;i<hedgeCount;i++){
      const along=side.length*i/hedgeCount+(i%2?.28:-.28);
      const x=side.axis==='x'?side.x+(side.reverse?-along:along):side.x;
      const z=side.axis==='z'?side.z+(side.reverse?-along:along):side.z;
      hedges.push({x,y:groundY+.34,z,sx:.65+(i%3)*.1,sy:.54+(i%2)*.12,sz:.58});
    }
    const collider=new THREE.Mesh(new THREE.BoxGeometry(
      side.axis==='x'?side.length+.4:.7,3.05,side.axis==='z'?side.length+.4:.7
    ),new THREE.MeshBasicMaterial({transparent:true,opacity:0,colorWrite:false,depthWrite:false}));
    collider.name=`Estate perimeter collider ${side.axis}-${side.reverse?'far':'near'}`;
    collider.position.set((side.axis==='x'?(minX+maxX)/2:side.x),groundY+1.3,
      (side.axis==='z'?(minZ+maxZ)/2:side.z));
    group.add(collider);colliders.push(collider);
  }
  instances('Estate brick perimeter',new THREE.BoxGeometry(1,1,1),brick,panels);
  instances('Estate steel rails',new THREE.BoxGeometry(1,1,1),steel,rails);
  instances('Estate palisade bars',new THREE.BoxGeometry(1,1,1),steel,pickets);
  instances('Estate brick pillars',new THREE.BoxGeometry(1,1,1),concrete,pillars);
  instances('Estate perimeter greenery',new THREE.IcosahedronGeometry(1,1),hedgeMaterial,hedges);
}

function buildHorizonSkyline(group,bounds,groundY){
  let seed=8127;
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
  const positions=[],colors=[],segments=16,steps=segments*4;
  const foundationY=Math.min(-12,groundY-12);
  const tiers=[
    {margin:0,height:foundationY-groundY,color:'#323a49'},
    {margin:0,height:0,color:'#394047'},
    {margin:34,height:0,color:'#394047'},
    {margin:48,height:7,color:'#454d50'},
    {margin:68,height:16,color:'#4b4c5c'},
    {margin:88,height:10,color:'#3b4053'},
    {margin:108,height:19,color:'#323a49'},
    {margin:108,height:foundationY-groundY,color:'#323a49'}
  ];
  const tierColors=tiers.map(tier=>new THREE.Color(tier.color));
  function vertex(row,index){
    const wrapped=index%steps,side=Math.floor(wrapped/segments),fraction=(wrapped%segments)/segments;
    const [x,z]=ringPoint(bounds,tiers[row].margin,side,fraction);
    const wave=1+.22*Math.sin(wrapped*Math.PI*2/steps*5)+.12*Math.cos(wrapped*Math.PI*2/steps*9);
    const height=tiers[row].height;
    return [x,groundY+(height>0?height*wave:height),z];
  }
  function addVertex(point,color){
    positions.push(...point);colors.push(color.r,color.g,color.b);
  }
  for(let row=0;row<tiers.length;row++){
    const next=(row+1)%tiers.length;
    for(let i=0;i<steps;i++){
      const a=vertex(row,i),b=vertex(row,i+1),c=vertex(next,i),d=vertex(next,i+1);
      for(const [point,color] of [[a,tierColors[row]],[c,tierColors[next]],[b,tierColors[row]],
        [b,tierColors[row]],[c,tierColors[next]],[d,tierColors[next]]])addVertex(point,color);
    }
  }
  const hillGeometry=new THREE.BufferGeometry();
  hillGeometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  hillGeometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  hillGeometry.computeVertexNormals();
  const hills=new THREE.Mesh(hillGeometry,new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:1,flatShading:true,side:THREE.DoubleSide
  }));
  hills.name='Horizon hills';group.add(hills);

  const count=18,bodyGeometry=new THREE.BoxGeometry(1,1,1);
  const bodyMaterial=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:1,flatShading:true});
  const towers=new THREE.InstancedMesh(bodyGeometry,bodyMaterial,count);towers.name='Horizon towers';
  const tanks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.8,1,1,6),bodyMaterial,count);tanks.name='Horizon tanks';
  const aerials=new THREE.InstancedMesh(new THREE.CylinderGeometry(.08,.14,1,5),bodyMaterial,count);aerials.name='Horizon aerials';
  const beaconMaterial=new THREE.MeshStandardMaterial({color:'#2a090d',emissive:'#ff3b32',emissiveIntensity:.05});
  const beacons=new THREE.InstancedMesh(new THREE.SphereGeometry(.35,5,4),beaconMaterial,count);beacons.name='Horizon beacons';
  const warmMaterial=new THREE.MeshStandardMaterial({color:'#17120f',emissive:'#ffaf58',emissiveIntensity:.08,side:THREE.DoubleSide});
  const coolMaterial=new THREE.MeshStandardMaterial({color:'#0d151c',emissive:'#83c8ff',emissiveIntensity:.08,side:THREE.DoubleSide});
  const warm=[],cool=[],towerColors=['#313543','#3d404a','#47434d','#354147'];
  const towerRoot=new THREE.Object3D(),part=new THREE.Object3D(),matrix=new THREE.Matrix4(),color=new THREE.Color();
  function partMatrix(x,y,z,sx,sy,sz,rotation=0){
    part.position.set(x,y,z);part.rotation.set(0,rotation,0);part.scale.set(sx,sy,sz);part.updateMatrix();
    return matrix.multiplyMatrices(towerRoot.matrix,part.matrix);
  }
  for(let i=0;i<count;i++){
    const point=rectanglePoint(bounds,24,(i+.25+random()*.5)/count);
    const width=7+random()*5,depth=7+random()*4,height=13+random()*19;
    towerRoot.position.set(point.x,groundY,point.z);
    towerRoot.rotation.set(0,point.angle+(random()-.5)*.35,0);towerRoot.updateMatrix();
    const foundationDepth=groundY-foundationY;
    towers.setMatrixAt(i,partMatrix(0,(height-foundationDepth)/2,0,width,height+foundationDepth,depth));
    towers.setColorAt(i,color.set(towerColors[i%towerColors.length]));
    tanks.setMatrixAt(i,partMatrix(-width*.22,height+.7,0,1.1,1.4,1.1));
    tanks.setColorAt(i,color.set('#343943'));
    const aerialHeight=2.2+random()*3;
    aerials.setMatrixAt(i,partMatrix(width*.24,height+aerialHeight/2,depth*.2,1,aerialHeight,1));
    aerials.setColorAt(i,color.set('#363942'));
    beacons.setMatrixAt(i,partMatrix(width*.24,height+aerialHeight,depth*.2,1,1,1));
    const floors=Math.floor((height-3)/2.5);
    for(let face=0;face<4;face++){
      const span=face%2?depth:width,columns=Math.max(2,Math.floor((span-1)/2));
      for(let floor=0;floor<floors;floor++){
        for(let column=0;column<columns;column++){
          if(random()>.54)continue;
          const across=(column-(columns-1)/2)*1.8,y=2+floor*2.5;
          const x=face%2?(face===1?width/2+.03:-width/2-.03):across;
          const z=face%2?across:(face===0?depth/2+.03:-depth/2-.03);
          const transform=partMatrix(x,y,z,.55,.72,1,face%2?Math.PI/2:0).clone();
          (random()<.72?warm:cool).push(transform);
        }
      }
    }
  }
  function addWindows(name,transforms,material){
    const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),material,transforms.length);
    mesh.name=name;transforms.forEach((transform,index)=>mesh.setMatrixAt(index,transform));
    mesh.instanceMatrix.needsUpdate=true;group.add(mesh);
  }
  addWindows('Warm horizon windows',warm,warmMaterial);
  addWindows('Cool horizon windows',cool,coolMaterial);
  for(const mesh of [towers,tanks,aerials,beacons]){mesh.instanceMatrix.needsUpdate=true;group.add(mesh)}

  const streetMaterial=new THREE.MeshStandardMaterial({color:'#24180c',emissive:'#ffb34e',emissiveIntensity:.08});
  const pole=new THREE.CylinderGeometry(.075,.1,2.4,6).toNonIndexed();
  pole.translate(0,1.2,0);
  const arm=new THREE.CylinderGeometry(.065,.075,Math.hypot(.35,.65),6).toNonIndexed();
  arm.rotateX(Math.atan2(.65,.35));arm.translate(0,2.575,.325);
  const head=new THREE.BoxGeometry(.32,.15,.5).toNonIndexed();
  head.translate(0,2.7,.75);
  const postGeometry=mergeGeometries([pole,arm,head]);
  pole.dispose();arm.dispose();head.dispose();
  const posts=new THREE.InstancedMesh(postGeometry,new THREE.MeshStandardMaterial({color:'#343a40',roughness:1}),96);
  posts.name='Horizon lampposts';
  const streetlights=new THREE.InstancedMesh(new THREE.SphereGeometry(.14,5,4),streetMaterial,posts.count);
  streetlights.name='Horizon streetlights';
  for(let i=0;i<streetlights.count;i++){
    const point=rectanglePoint(bounds,12,i/streetlights.count);
    towerRoot.position.set(point.x,groundY,point.z);towerRoot.rotation.set(0,point.angle,0);towerRoot.updateMatrix();
    posts.setMatrixAt(i,towerRoot.matrix);
    streetlights.setMatrixAt(i,partMatrix(0,2.55,.75,1,1,1));
  }
  posts.instanceMatrix.needsUpdate=true;streetlights.instanceMatrix.needsUpdate=true;group.add(posts,streetlights);
  return {warmMaterial,coolMaterial,beaconMaterial,streetMaterial};
}

function buildRoadNetwork(group,groundSurfaces){
  if(!Array.isArray(groundSurfaces)||!groundSurfaces.length||
    groundSurfaces.some(surface=>!surface?.isMesh||!surface.geometry?.attributes.position)){
    throw new TypeError('Road network requires the estate ground meshes');
  }
  const recesses=[
    {minX:52.9,maxX:55.1,minZ:-43.04,maxZ:-41.7},
    {minX:73.2,maxX:76.86,minZ:40.95,maxZ:43.25}
  ];
  const paths=[
    [[-110,45],[-110,-27],[-106,-34],[-98,-37.5],[58,-37.5],[66,-34],[69,-26],
      [69,48],[65,55],[57,59],[-98,59],[-106,55],[-110,45]],
    [[69,31.2],[-75,31.2],[-80,30.8],[-85,29.4],[-90,27.2],
      [-95,24.6],[-100,22.2],[-105,20.6],[-110,20]],
    [[-110,45],[-110,96],[-130,96]],
    [[-110,75],[-120,75]],
    [[-110,96],[-110,109.5],[-129,109.5]]
  ];
  const segments=[];
  for(const path of paths)for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],[endX,endZ]=path[i],dx=endX-x,dz=endZ-z;
    const length=Math.hypot(dx,dz);
    segments.push({x,z,dx,dz,length,ux:dx/length,uz:dz/length});
  }
  function distanceToRoad(x,z){
    let best=Infinity;
    for(const segment of segments){
      const t=THREE.MathUtils.clamp(((x-segment.x)*segment.dx+(z-segment.z)*segment.dz)/
        (segment.length*segment.length),0,1);
      best=Math.min(best,Math.hypot(x-segment.x-t*segment.dx,z-segment.z-t*segment.dz));
    }
    return best;
  }
  function heightOffset(x,z){
    const distance=distanceToRoad(x,z);
    if(distance>4.2)return recesses.some(area=>x>=area.minX&&x<=area.maxX&&z>=area.minZ&&z<=area.maxZ)? .08 : null;
    return .02+.06*THREE.MathUtils.clamp((distance-2.8)/.35,0,1);
  }
  const junctions=[[69,31.2],[-110,20],[-110,45],[-110,75],[-110,96]];
  const markings=[];
  function marking(x,z,ux,uz,length,width){
    markings.push({x,z,ux,uz,length,width});
  }
  let segmentIndex=0;
  for(const path of paths){
    let traveled=0,nextMark=4;
    for(let i=1;i<path.length;i++){
      const segment=segments[segmentIndex++];
      while(nextMark<=traveled+segment.length){
        const along=nextMark-traveled;
        const x=segment.x+segment.ux*along,z=segment.z+segment.uz*along;
        if(!junctions.some(([jx,jz])=>Math.hypot(x-jx,z-jz)<7)){
          marking(x,z,segment.ux,segment.uz,3,.16);
        }
        nextMark+=8;
      }
      traveled+=segment.length;
    }
  }
  marking(62,31.2,0,1,4.2,.18);
  for(const z of [18.8,19.6,20.4,21.2])marking(-104,z,0,1,.48,.18);
  marking(-117,75,0,1,4.2,.18);
  marking(-117,96,0,1,4.2,.18);
  const markingCells=new Map();
  for(const line of markings){
    const radius=Math.hypot(line.length,line.width)/2+1;
    for(let x=Math.floor(line.x-radius);x<=Math.floor(line.x+radius);x++){
      for(let z=Math.floor(line.z-radius);z<=Math.floor(line.z+radius);z++){
        const key=`${x},${z}`;
        if(!markingCells.has(key))markingCells.set(key,[]);
        markingCells.get(key).push(line);
      }
    }
  }
  function clip(polygon,value,limit,below){
    if(!polygon.length)return polygon;
    const result=[];
    let previous=polygon[polygon.length-1],previousValue=value(previous);
    let previousInside=below?previousValue<=limit:previousValue>=limit;
    for(const current of polygon){
      const currentValue=value(current),inside=below?currentValue<=limit:currentValue>=limit;
      if(inside!==previousInside){
        const t=(limit-previousValue)/(currentValue-previousValue);
        result.push({x:THREE.MathUtils.lerp(previous.x,current.x,t),
          y:THREE.MathUtils.lerp(previous.y,current.y,t),z:THREE.MathUtils.lerp(previous.z,current.z,t),
          d:THREE.MathUtils.lerp(previous.d??0,current.d??0,t)});
      }
      if(inside)result.push(current);
      previous=current;previousValue=currentValue;previousInside=inside;
    }
    return result;
  }
  function addPolygon(output,polygon,offset){
    for(let i=1;i+1<polygon.length;i++)for(const vertex of [polygon[0],polygon[i],polygon[i+1]]){
      output.push(vertex.x,vertex.y+offset(vertex),vertex.z);
    }
  }
  // Clip each terrain triangle into small cells so the paving follows the original surface exactly.
  const surfaces=new Set(groundSurfaces),roadGroup=new THREE.Group();
  roadGroup.name='Road and pavement network';group.add(roadGroup);
  const cellCache=new Map();
  function nearRoad(x,z){
    const key=`${x},${z}`;
    if(!cellCache.has(key))cellCache.set(key,distanceToRoad(x+.5,z+.5)<=4.2+Math.SQRT1_2);
    return cellCache.get(key);
  }
  for(const [surfaceIndex,surface] of groundSurfaces.entries()){
    surface.updateWorldMatrix(true,false);
    const geometry=surface.geometry,attribute=geometry.attributes.position,index=geometry.index;
    const parts=[[],[],[]],paint=[],a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
    const normal=new THREE.Vector3(),edge=new THREE.Vector3();
    const count=index?index.count:attribute.count;
    const vertex=(target,i)=>target.fromBufferAttribute(attribute,index?index.getX(i):i).applyMatrix4(surface.matrixWorld);
    for(let i=0;i<count;i+=3){
      vertex(a,i);vertex(b,i+1);vertex(c,i+2);
      normal.subVectors(b,a).cross(edge.subVectors(c,a)).normalize();
      if(normal.y<.65)continue;
      const minX=Math.floor(Math.min(a.x,b.x,c.x)),maxX=Math.floor(Math.max(a.x,b.x,c.x));
      const minZ=Math.floor(Math.min(a.z,b.z,c.z)),maxZ=Math.floor(Math.max(a.z,b.z,c.z));
      for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++){
        if(!nearRoad(x,z))continue;
        let polygon=[{x:a.x,y:a.y,z:a.z},{x:b.x,y:b.y,z:b.z},{x:c.x,y:c.y,z:c.z}];
        polygon=clip(polygon,p=>p.x,x,false);polygon=clip(polygon,p=>p.x,x+1,true);
        polygon=clip(polygon,p=>p.z,z,false);polygon=clip(polygon,p=>p.z,z+1,true);
        if(polygon.length<3)continue;
        for(const point of polygon)point.d=distanceToRoad(point.x,point.z);
        const asphalt=clip(polygon,p=>p.d,2.8,true);
        const curb=clip(clip(polygon,p=>p.d,2.8,false),p=>p.d,3.15,true);
        const pavement=clip(clip(polygon,p=>p.d,3.15,false),p=>p.d,4.2,true);
        addPolygon(parts[0],asphalt,()=>.02);
        addPolygon(parts[1],curb,p=>.02+.06*THREE.MathUtils.clamp((p.d-2.8)/.35,0,1));
        addPolygon(parts[2],pavement,()=>.08);
        for(const line of markingCells.get(`${x},${z}`)||[]){
          const along=p=>(p.x-line.x)*line.ux+(p.z-line.z)*line.uz;
          const across=p=>-(p.x-line.x)*line.uz+(p.z-line.z)*line.ux;
          let mark=clip(asphalt,along,-line.length/2,false);
          mark=clip(mark,along,line.length/2,true);
          mark=clip(mark,across,-line.width/2,false);
          mark=clip(mark,across,line.width/2,true);
          addPolygon(paint,mark,()=>.025);
        }
      }
    }
    // Grass and the underlying ground can meet at the same height.
    const materials=['#34383b','#777d79','#858884'].map(color=>new THREE.MeshStandardMaterial({
      color,roughness:1,side:THREE.DoubleSide,polygonOffset:true,
      polygonOffsetFactor:surfaceIndex===0?1:-1,polygonOffsetUnits:surfaceIndex===0?1:-1
    }));
    const roadGeometry=new THREE.BufferGeometry(),positions=parts.flat();
    let start=0;
    for(const [partIndex,part] of parts.entries()){
      roadGeometry.addGroup(start,part.length/3,partIndex);start+=part.length/3;
    }
    roadGeometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    roadGeometry.computeVertexNormals();
    const road=new THREE.Mesh(roadGeometry,materials);
    road.name=`Road surfaces ${surfaceIndex}`;road.receiveShadow=true;roadGroup.add(road);
    const paintGeometry=new THREE.BufferGeometry();
    paintGeometry.setAttribute('position',new THREE.Float32BufferAttribute(paint,3));
    paintGeometry.computeVertexNormals();
    const paintMesh=new THREE.Mesh(paintGeometry,new THREE.MeshStandardMaterial({
      color:'#c7c9bd',roughness:1,side:THREE.DoubleSide,polygonOffset:true,
      polygonOffsetFactor:surfaceIndex===0?-1:-2,polygonOffsetUnits:surfaceIndex===0?-1:-2
    }));
    paintMesh.name=`Road markings ${surfaceIndex}`;roadGroup.add(paintMesh);
  }
  const groundRay=new THREE.Raycaster(),groundOrigin=new THREE.Vector3(),down=new THREE.Vector3(0,-1,0);
  function groundAt(x,z){
    groundOrigin.set(x,50,z);groundRay.set(groundOrigin,down);
    const hit=groundRay.intersectObjects(groundSurfaces,false)[0];
    if(!hit)throw new Error(`No estate ground at ${x}, ${z}`);
    return hit.point.y;
  }
  const recessMaterial=new THREE.MeshStandardMaterial({color:'#858884',roughness:1,side:THREE.DoubleSide});
  for(const area of recesses){
    const positions=[];
    for(const [x,z] of [[area.minX,area.minZ],[area.minX,area.maxZ],[area.maxX,area.minZ],
      [area.maxX,area.minZ],[area.minX,area.maxZ],[area.maxX,area.maxZ]]){
      positions.push(x,groundAt(x,z)+.08,z);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.computeVertexNormals();
    const recess=new THREE.Mesh(geometry,recessMaterial);
    recess.name='Pavement recess';recess.receiveShadow=true;roadGroup.add(recess);
  }
  const pavementNodes=[
    {id:'pavement-bus',label:'Bus stop pavement',x:35,z:27.5},
    {id:'pavement-green',label:'Green pavement',x:-35,z:34.9},
    {id:'pavement-green-west',label:'West green pavement',x:-75,z:34.9},
    {id:'pavement-shop',label:'Shop pavement',x:72.7,z:45},
    {id:'pavement-flats',label:'Flats pavement',x:48,z:-41.2},
    {id:'pavement-billboard',label:'Billboard pavement',x:-118,z:78.7},
    {id:'pavement-skatepark',label:'Skatepark pavement',x:-127,z:99.7},
    {id:'pavement-chippy',label:'Chippy pavement',x:-120,z:113.2}
  ];
  return {group:roadGroup,paths,pavementNodes,distanceToRoad,heightOffset,groundAt,
    groundHeight:(x,z,hit)=>surfaces.has(hit.object)?heightOffset(x,z):null};
}

function addBoxBatch(parent,name,material,boxes,geometry){
  const mesh=new THREE.InstancedMesh(geometry,material,boxes.length),part=new THREE.Object3D();
  mesh.name=name;
  boxes.forEach(([x,y,z,w,h,d],index)=>{
    part.position.set(x,y,z);part.scale.set(w,h,d);part.updateMatrix();mesh.setMatrixAt(index,part.matrix);
  });
  mesh.instanceMatrix.needsUpdate=true;parent.add(mesh);
  return mesh;
}

function buildPhoneBox(group,groundY,colliders,curiosityTargets,boxGeometry){
  const booth=new THREE.Group();booth.name='Retro phone box';
  booth.position.set(54,groundY,-42.37);group.add(booth);
  const red=new THREE.MeshStandardMaterial({color:'#8d2826',roughness:.82,metalness:.18});
  const dark=new THREE.MeshStandardMaterial({color:'#242d30',roughness:.85});
  const glass=new THREE.MeshStandardMaterial({color:'#9ab9bb',roughness:.24,metalness:.1,
    transparent:true,opacity:.27,depthWrite:false,side:THREE.DoubleSide});
  const sign=new THREE.MeshStandardMaterial({color:'#eee3bd',emissive:'#ffe4a8',emissiveIntensity:.2});
  const tube=new THREE.MeshStandardMaterial({color:'#d2eff3',emissive:'#bbeeff',emissiveIntensity:.2});
  const frame=[[0,.06,0,1.08,.12,1.08],[0,2.38,0,1.12,.14,1.12]];
  for(const x of [-.49,.49])for(const z of [-.49,.49])frame.push([x,1.2,z,.1,2.3,.1]);
  for(const y of [.48,1.28,1.95]){
    for(const z of [-.49,.49])frame.push([0,y,z,.9,.07,.07]);
    for(const x of [-.49,.49])frame.push([x,y,0,.07,.07,.9]);
  }
  addBoxBatch(booth,'Phone box frame',red,frame,boxGeometry);
  addBoxBatch(booth,'Phone box glass',glass,[
    [0,1.2,-.48,.88,1.55,.025],[-.48,1.2,0,.025,1.55,.88],
    [.48,1.2,0,.025,1.55,.88],[0,1.2,.48,.88,1.55,.025]
  ],boxGeometry);
  addBoxBatch(booth,'Phone box interior',dark,[
    [0,1.19,-.4,.48,.65,.12],[-.16,1.25,-.31,.09,.38,.09],
    [-.16,1.42,-.27,.18,.08,.12],[-.16,1.08,-.27,.18,.08,.12],
    [.08,1.22,-.32,.19,.15,.035],[.39,.31,.49,.09,.2,.025]
  ],boxGeometry);
  addBoxBatch(booth,'Phone box sign',sign,[[0,2.18,.5,.84,.21,.03]],boxGeometry);
  const letters=['110101110100100','101101111101101','111101101101111','101111111111101','111100110100111'];
  const lettering=[];
  letters.forEach((letter,index)=>[...letter].forEach((pixel,cell)=>{
    if(pixel==='1')lettering.push([-.32+index*.16+(cell%3)*.035,2.24-Math.floor(cell/3)*.03,.52,.025,.025,.01]);
  }));
  addBoxBatch(booth,'Phone sign lettering',dark,lettering,boxGeometry);
  addBoxBatch(booth,'Phone box fluorescent tube',tube,[[0,2.27,0,.62,.045,.06]],boxGeometry);
  const light=new THREE.PointLight('#c8e8f3',0,4,2);light.position.set(0,2.1,.15);booth.add(light);
  const collider=new THREE.Mesh(new THREE.BoxGeometry(1.08,2.45,1.08),
    new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide}));
  collider.name='Phone box collider';collider.position.y=1.225;booth.add(collider);colliders.push(collider);
  curiosityTargets.push({id:'phone-box',label:'Retro phone box',tags:['signal'],
    position:new THREE.Vector3(54,groundY,-40.5),lookAt:new THREE.Vector3(54,groundY+1.25,-42.37),radius:2});
  return {booth,sign,tube,light};
}

function buildVendingMachine(group,groundY,colliders,curiosityTargets,boxGeometry,position){
  const machine=new THREE.Group();machine.name='Cold-drinks vending machine';
  machine.position.set(position.x,groundY,position.z);machine.rotation.y=-Math.PI/2;group.add(machine);
  const body=new THREE.MeshStandardMaterial({color:'#275275',roughness:.7,metalness:.25});
  const dark=new THREE.MeshStandardMaterial({color:'#101a28',roughness:.75});
  const display=new THREE.MeshStandardMaterial({color:'#93dcea',emissive:'#51dff2',emissiveIntensity:.2});
  const trim=new THREE.MeshStandardMaterial({color:'#e4a0f4',emissive:'#e866ff',emissiveIntensity:.2});
  addBoxBatch(machine,'Vending cabinet',body,[[0,.96,0,1.02,1.92,.88]],boxGeometry);
  addBoxBatch(machine,'Vending display',display,[[-.1,1.23,.445,.69,1.08,.02]],boxGeometry);
  addBoxBatch(machine,'Vending neon trim',trim,[
    [-.47,1.23,.46,.035,1.15,.025],[.27,1.23,.46,.035,1.15,.025],
    [-.1,1.81,.46,.78,.035,.025],[-.1,.65,.46,.78,.035,.025],
    [.38,1.25,.46,.08,.17,.025]
  ],boxGeometry);
  addBoxBatch(machine,'Vending controls and chute',dark,[
    [0,.28,.46,.7,.22,.025],[.38,.98,.46,.08,.18,.025]
  ],boxGeometry);
  const canColors=['#fc7b65','#f4c970','#65a9e3','#ad8bea'],cans=[];
  for(let row=0;row<3;row++)for(let column=0;column<4;column++){
    cans.push([-.34+column*.16,.86+row*.34,.464,.095,.2,.035]);
  }
  const canMaterial=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.48,metalness:.25});
  const cansMesh=addBoxBatch(machine,'Vending drink rows',canMaterial,cans,boxGeometry);
  cans.forEach((_,index)=>cansMesh.setColorAt(index,new THREE.Color(canColors[index%canColors.length])));
  cansMesh.instanceColor.needsUpdate=true;
  const light=new THREE.PointLight('#80eaff',0,4,2);light.position.set(0,1.25,.6);machine.add(light);
  const collider=new THREE.Mesh(new THREE.BoxGeometry(1.02,1.92,.88),
    new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide}));
  collider.name='Vending machine collider';collider.position.y=.96;machine.add(collider);colliders.push(collider);
  const can=new THREE.Group();can.name='Dispensed cosmic fizz';
  const canBody=new THREE.Mesh(new THREE.CylinderGeometry(.11,.11,.32,10),
    new THREE.MeshStandardMaterial({color:'#78d9e8',emissive:'#38c9ff',emissiveIntensity:.65,metalness:.35,roughness:.3}));
  const canTop=new THREE.Mesh(new THREE.CylinderGeometry(.11,.1,.035,10),
    new THREE.MeshStandardMaterial({color:'#f5d77f',metalness:.6,roughness:.25}));
  canTop.position.y=.177;can.add(canBody,canTop);can.visible=false;machine.add(can);
  const approach=new THREE.Vector3(position.x-1.6,groundY,position.z);
  curiosityTargets.push({id:'vending-machine',label:'Cold-drinks vending machine',tags:['food','signal'],
    position:approach,lookAt:new THREE.Vector3(position.x,groundY+1.2,position.z),radius:2});
  return {display,trim,light,group:machine,can,approach};
}

function buildArcadeCabinet(group,site,groundAt,colliders,boxGeometry,{decorative=false,leftOffset=1.8}={}){
  if(!site?.root||!site.bounds)return null;
  const bounds=site.bounds,size=bounds.getSize(new THREE.Vector3());
  if(size.x<=.5||size.y<=1||size.z<=.5)return null;
  const center=bounds.getCenter(new THREE.Vector3());
  const front=new THREE.Vector3(-center.x,0,-center.z);
  if(front.lengthSq()<.01)front.set(0,0,1);
  front.normalize();
  const facadeLeft=new THREE.Vector3(-front.z,0,front.x);
  const halfDepth=Math.abs(front.x)*size.x/2+Math.abs(front.z)*size.z/2;
  const yaw=Math.atan2(front.x,front.z);
  const raycaster=new THREE.Raycaster(),origin=center.clone()
    .addScaledVector(front,halfDepth+2).addScaledVector(facadeLeft,leftOffset);
  origin.y=bounds.min.y+.76;
  raycaster.set(origin,front.clone().negate());
  const hits=raycaster.intersectObject(site.root,true);
  let facadeHit=null;
  const normalMatrix=new THREE.Matrix3(),normal=new THREE.Vector3();
  for(const hit of hits){
    if(!hit.face)continue;
    normalMatrix.getNormalMatrix(hit.object.matrixWorld);
    normal.copy(hit.face.normal).applyMatrix3(normalMatrix).normalize();
    if(normal.dot(front)>.45){facadeHit=hit;break}
  }
  const position=facadeHit
    ?facadeHit.point.clone().addScaledVector(front,.33)
    :center.clone().addScaledVector(front,halfDepth+.33).addScaledVector(facadeLeft,leftOffset);
  const floorY=groundAt(position.x,position.z,bounds.min.y);
  if(!Number.isFinite(floorY))return null;

  const cabinet=new THREE.Group();cabinet.name=decorative
    ?'Decorative retro arcade cabinet':'Outdoor retro arcade cabinet';
  cabinet.position.set(position.x,floorY,position.z);cabinet.rotation.y=yaw;group.add(cabinet);
  const shell=new THREE.MeshStandardMaterial({color:'#252439',roughness:.72,metalness:.22,flatShading:true});
  const edge=new THREE.MeshStandardMaterial({color:'#746493',roughness:.55,metalness:.3,flatShading:true});
  const dark=new THREE.MeshStandardMaterial({color:'#111421',roughness:.38,metalness:.25});
  const body=new THREE.Mesh(boxGeometry,shell);
  body.name='Arcade cabinet body';body.scale.set(.68,1.52,.62);body.position.y=.76;
  body.castShadow=true;body.receiveShadow=true;cabinet.add(body);
  const marquee=new THREE.Mesh(boxGeometry,edge);
  marquee.name='Arcade cabinet marquee';marquee.scale.set(.59,.2,.05);marquee.position.set(0,1.42,.325);
  cabinet.add(marquee);
  const canvas=document.createElement('canvas');canvas.width=96;canvas.height=96;
  const context=canvas.getContext('2d');
  if(!context)throw new Error('Arcade cabinet screen canvas is unavailable');
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.magFilter=THREE.NearestFilter;texture.minFilter=THREE.NearestFilter;texture.generateMipmaps=false;
  const screenMaterial=new THREE.MeshStandardMaterial({map:texture,emissive:'#ffffff',
    emissiveMap:texture,emissiveIntensity:.2,roughness:.3,metalness:.08});
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(.48,.49),screenMaterial);
  screen.name='Animated pixel arcade screen';screen.position.set(0,1.03,.319);cabinet.add(screen);
  const screenLight=new THREE.PointLight(decorative?'#c38cff':'#62f3dc',0,2.2,2);
  screenLight.name=decorative?'Decorative arcade screen ambient light':'Arcade screen ambient light';
  screenLight.position.set(0,1.03,.5);screenLight.castShadow=false;cabinet.add(screenLight);
  const controls=new THREE.Mesh(boxGeometry,dark);
  controls.name='Arcade cabinet controls';controls.scale.set(.49,.08,.2);controls.position.set(0,.68,.26);
  controls.rotation.x=-.14;cabinet.add(controls);
  const buttons=new THREE.Mesh(boxGeometry,new THREE.MeshStandardMaterial({
    color:'#ff6bd6',emissive:'#a92685',emissiveIntensity:.2
  }));
  buttons.name='Arcade cabinet buttons';buttons.scale.set(.11,.055,.07);
  buttons.position.set(.13,.74,.36);buttons.rotation.x=-.14;cabinet.add(buttons);
  const topSurface=new THREE.Mesh(new THREE.BoxGeometry(.74,.055,.66),
    new THREE.MeshStandardMaterial({color:'#514868',roughness:.62,metalness:.2}));
  topSurface.name=decorative?'Decorative arcade cabinet top walkable surface':'Arcade cabinet top walkable surface';
  topSurface.position.set(0,1.55,0);topSurface.receiveShadow=true;cabinet.add(topSurface);
  const collider=new THREE.Mesh(new THREE.BoxGeometry(.68,1.52,.62),
    new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide}));
  collider.name=decorative?'Decorative arcade cabinet solid collider':'Arcade cabinet solid collider';
  collider.position.y=.76;cabinet.add(collider);colliders.push(collider);
  const topAnchor=new THREE.Object3D();
  topAnchor.name=decorative?'Decorative arcade cabinet top comfy spot':'Arcade cabinet top comfy spot';
  topAnchor.position.set(0,1.59,0);cabinet.add(topAnchor);
  const approach=decorative?null:new THREE.Vector3(position.x+front.x*.85,floorY,position.z+front.z*.85);
  let frame=0,lastDrawAt=-Infinity,playFlashUntil=0;
  function triggerPlay(time,duration=1.2){
    if(decorative||!Number.isFinite(time)||time<0||!Number.isFinite(duration)||duration<=0){
      throw new TypeError('Arcade play flash requires an interactive cabinet and valid timing');
    }
    playFlashUntil=Math.max(playFlashUntil,time+duration);
  }
  function update(time,nightBlend){
    const blend=Math.max(0,Math.min(1,nightBlend));
    const pulse=.9+.1*(.5+.5*Math.sin(time*2.7+(decorative?1.1:0)));
    const playFlash=!decorative&&time<playFlashUntil;
    const flashPulse=playFlash ? Math.max(0,Math.sin(time*22)) : 0;
    screenLight.intensity=blend*(decorative?.16:.2)*pulse+flashPulse*.2;
    screenMaterial.emissiveIntensity=.2+blend*.75+flashPulse*.6;
    if(time-lastDrawAt<.14)return;
    lastDrawAt=time;frame++;
    context.fillStyle=nightBlend>.18?'#100e28':'#151729';context.fillRect(0,0,96,96);
    for(let i=0;i<18;i++){
      const x=(i*37+frame*3)%96,y=(i*53+Math.floor(frame/2))%96;
      context.fillStyle=i%3===0?'#62f3dc':'#c388ff';context.fillRect(x,y,2,2);
    }
    if(decorative){
      const orbitX=18+(frame*2)%60;
      context.fillStyle='#61f2df';context.fillRect(orbitX,40,22,4);
      context.fillRect(orbitX+4,36,14,4);context.fillRect(orbitX+8,32,6,4);
      context.fillStyle='#f5df8b';context.fillRect(orbitX+10,20,4,12);
      context.fillRect(orbitX+6,24,12,4);
      context.fillStyle='#c38cff';context.fillRect(10,76,76,3);
      context.fillRect(16,68,4,8);context.fillRect(36,68,4,8);
      context.fillRect(56,68,4,8);context.fillRect(76,68,4,8);
    }else{
      const ufoX=16+(frame*3)%66;
      context.fillStyle='#ff72d3';context.fillRect(ufoX,34,18,4);
      context.fillRect(ufoX+4,30,10,4);context.fillStyle='#69f2de';
      context.fillRect(ufoX+2,38,3,3);context.fillRect(ufoX+8,38,3,3);
      context.fillRect(ufoX+14,38,3,3);
      context.fillStyle='#f8e98d';context.fillRect(10,76,76,3);
    }
    if(playFlash&&flashPulse>.35){
      context.fillStyle='#fff5bd';
      for(const [x,y] of [[43,27],[51,27],[35,35],[59,35],[43,43],[51,43],[35,51],[59,51]]){
        context.fillRect(x,y,4,4);
      }
    }
    texture.needsUpdate=true;
  }
  return {group:cabinet,screen,screenMaterial,screenLight,texture,canvas,context,topSurface,topAnchor,
    approach,groundY:floorY,position:cabinet.position,interactive:!decorative,triggerPlay,update};
}

function buildAlarmHatchback(group,groundY,colliders,boxGeometry){
  const car=new THREE.Group();car.name='Sensitive parked hatchback';car.position.set(47.2,groundY,-41.2);group.add(car);
  const body=new THREE.MeshStandardMaterial({color:'#475a69',roughness:.54,metalness:.34,flatShading:true});
  const trim=new THREE.MeshStandardMaterial({color:'#202a31',roughness:.6,metalness:.38});
  const glass=new THREE.MeshStandardMaterial({color:'#5a9ca9',roughness:.24,metalness:.2,transparent:true,opacity:.8});
  const amber=new THREE.MeshStandardMaterial({color:'#ffbb55',emissive:'#ff8b18',emissiveIntensity:.05});
  addBoxBatch(car,'Hatchback lower body',body,[[0,.48,0,3.05,.65,1.42]],boxGeometry);
  addBoxBatch(car,'Hatchback bonnet and boot',body,[[-.99,.75,0,.92,.16,1.38],[1.13,.72,0,.7,.2,1.34]],boxGeometry);
  addBoxBatch(car,'Hatchback cabin',body,[[.02,1.02,0,1.48,.65,1.12]],boxGeometry);
  addBoxBatch(car,'Hatchback windows',glass,[
    [-.3,1.05,-.575,.66,.42,.025],[-.3,1.05,.575,.66,.42,.025],
    [.43,1.05,-.575,.55,.42,.025],[.43,1.05,.575,.55,.42,.025]
  ],boxGeometry);
  addBoxBatch(car,'Hatchback bumpers',trim,[[-1.53,.39,0,.12,.19,1.48],[1.53,.39,0,.12,.19,1.48]],boxGeometry);
  const wheelGeometry=new THREE.CylinderGeometry(.34,.34,.17,10);
  const wheelMaterial=new THREE.MeshStandardMaterial({color:'#202326',roughness:.92});
  for(const x of [-.98,.98])for(const z of [-.72,.72]){
    const wheel=new THREE.Mesh(wheelGeometry,wheelMaterial);wheel.rotation.z=Math.PI/2;
    wheel.position.set(x,.34,z);car.add(wheel);
  }
  const hazards=[];
  for(const x of [-1.4,1.4])for(const z of [-.48,.48]){
    const light=new THREE.Mesh(new THREE.BoxGeometry(.12,.1,.08),amber.clone());
    light.position.set(x,.64,z);car.add(light);hazards.push(light);
  }
  const collider=new THREE.Mesh(new THREE.BoxGeometry(3.2,1.3,1.55),
    new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide}));
  collider.name='Sensitive hatchback collider';collider.position.set(0,.66,0);car.add(collider);colliders.push(collider);
  return {group:car,hazards,position:car.position,roofY:groundY+1.34,
    bounds:{minX:car.position.x-1.65,maxX:car.position.x+1.65,minZ:car.position.z-.8,maxZ:car.position.z+.8,
      centerX:car.position.x,centerZ:car.position.z}};
}

function buildAmbientMicroLife(group,road,colliders,curiosityTargets,streetlampHeads){
  const surface=(x,z)=>road.groundAt(x,z)+(road.heightOffset(x,z)??0);
  const invisible=new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide});

  const barrierGround=Math.max(...[[9.25,-32.46],[9.25,-31.94],[11.15,-32.46],[11.15,-31.94]]
    .map(([x,z])=>surface(x,z)));
  const barrier=new THREE.Group();barrier.name='Roadworks barrier';barrier.position.set(10.2,barrierGround,-32.2);
  group.add(barrier);
  const box=new THREE.BoxGeometry(1,1,1);
  const red=new THREE.MeshStandardMaterial({color:'#b63832',roughness:.85});
  const white=new THREE.MeshStandardMaterial({color:'#e4ddc9',roughness:.9});
  const steel=new THREE.MeshStandardMaterial({color:'#50585b',roughness:.8,metalness:.3});
  const amber=new THREE.MeshStandardMaterial({color:'#ffc66d',emissive:'#ff9d22',emissiveIntensity:.2});
  addBoxBatch(barrier,'Barrier supports',steel,[[-.85,.38,0,.09,.76,.09],[.85,.38,0,.09,.76,.09],
    [-.85,.04,0,.38,.08,.52],[.85,.04,0,.38,.08,.52]],box);
  addBoxBatch(barrier,'Barrier white',white,[[0,.61,0,2,.25,.1]],box);
  const stripes=[];
  for(let i=0;i<5;i++)stripes.push([-.8+i*.4,.61,.056,.2,.24,.015]);
  addBoxBatch(barrier,'Barrier red stripes',red,stripes,box);
  addBoxBatch(barrier,'Barrier hazard light',amber,[[.85,.88,0,.21,.2,.17]],box);
  const barrierCollider=new THREE.Mesh(new THREE.BoxGeometry(2,.8,.2),invisible);
  barrierCollider.position.y=.4;barrierCollider.name='Barrier collider';barrier.add(barrierCollider);colliders.push(barrierCollider);
  const newCones=[],coneGeometryParts=[
    new THREE.BoxGeometry(.46,.055,.46).translate(0,.0275,0),
    new THREE.CylinderGeometry(.045,.2,.48,8).translate(0,.29,0),
    new THREE.CylinderGeometry(.115,.155,.12,8).translate(0,.31,0)
  ];
  for(const [index,geometry] of coneGeometryParts.entries()){
    const color=new THREE.Color(index===2?'#eee6d4':'#e87531'),count=geometry.attributes.position.count,colors=[];
    for(let i=0;i<count;i++)colors.push(color.r,color.g,color.b);
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  }
  const coneGeometry=mergeGeometries(coneGeometryParts);
  coneGeometryParts.forEach(geometry=>geometry.dispose());
  const coneMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9,flatShading:true});
  for(let i=0;i<5;i++){
    const x=8.6+i*.8,z=-30.9+(i%2)*.35;
    const cone=new THREE.Mesh(coneGeometry,coneMaterial);
    cone.name='Roadworks traffic cone';cone.position.set(x,surface(x,z),z);group.add(cone);newCones.push(cone);
  }
  curiosityTargets.push({id:'roadworks-cones',label:'Roadworks cones',tags:['signal'],
    position:new THREE.Vector3(13,surface(13,-30),-30),lookAt:new THREE.Vector3(10.2,surface(10.2,-32.2)+.5,-32.2),radius:2});

  const horizon=group.getObjectByName('Horizon streetlights'),matrix=new THREE.Matrix4();
  const heads=streetlampHeads.map(point=>point.clone());
  for(const index of [8,40]){
    horizon.getMatrixAt(index,matrix);heads.push(new THREE.Vector3().setFromMatrixPosition(matrix));
  }
  const mothMaterial=new THREE.MeshBasicMaterial({color:'#e6ddb5',transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide});
  const moths=new THREE.InstancedMesh(new THREE.PlaneGeometry(.14,.08),mothMaterial,heads.length*4);
  moths.name='Night moths';moths.visible=false;group.add(moths);
  const litterMaterial=new THREE.MeshStandardMaterial({color:'#ffffff',vertexColors:false,roughness:1,side:THREE.DoubleSide});
  const litter=new THREE.InstancedMesh(new THREE.PlaneGeometry(.18,.12),litterMaterial,20);
  litter.name='Drifting litter';group.add(litter);
  const anchors=[[0,21],[14,-31],[32,31],[48,-41],[71,43]];
  const litterData=Array.from({length:20},(_,i)=>{
    const [x,z]=anchors[i%anchors.length],radius=.55+(i%4)*.22;
    const height=Math.max(...[[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius]]
      .map(([dx,dz])=>surface(x+dx,z+dz)));
    litter.setColorAt(i,new THREE.Color(['#b9a77d','#d5d0bc','#7c8a58','#c1ab84'][i%4]));
    return {x,z,height,radius,phase:i*2.4};
  });
  litter.instanceColor.needsUpdate=true;
  const dummy=new THREE.Object3D();
  function update(elapsed,glow){
    amber.emissiveIntensity=.2+(.55+glow*.8)*(.5+.5*Math.sin(elapsed*5));
    moths.visible=glow>.03;mothMaterial.opacity=Math.min(.85,glow);
    if(moths.visible){
      for(let i=0;i<moths.count;i++){
        const head=heads[Math.floor(i/4)],phase=elapsed*(1.8+i%3*.2)+i*2.3;
        dummy.position.set(head.x+Math.cos(phase)*(.3+(i%4)*.08),
          head.y+.12+Math.sin(phase*1.7)*.18,head.z+Math.sin(phase)*(.3+(i%4)*.08));
        dummy.rotation.set(0,phase,Math.sin(elapsed*18+i)*.45);dummy.scale.set(1,1,1);dummy.updateMatrix();
        moths.setMatrixAt(i,dummy.matrix);
      }
      moths.instanceMatrix.needsUpdate=true;
    }
    litterData.forEach((item,i)=>{
      const phase=elapsed*(.25+i%3*.06)+item.phase;
      dummy.position.set(item.x+Math.cos(phase)*item.radius,item.height+.035+.1*(.5+.5*Math.sin(phase*2)),
        item.z+Math.sin(phase)*item.radius);
      dummy.rotation.set(-Math.PI/2+.18*Math.sin(phase),0,phase);dummy.scale.set(1,1,1);dummy.updateMatrix();
      litter.setMatrixAt(i,dummy.matrix);
    });
    litter.instanceMatrix.needsUpdate=true;
  }
  return {newCones,update};
}

function createConePool(group,bounds,groundAt,unregisterCollision,unregisterGround,solidCollision){
  const kickableCones=[],byObject=new Map(),previousActors=new Map();
  const box=new THREE.Box3(),size=new THREE.Vector3(),center=new THREE.Vector3();
  const axis=new THREE.Vector3(),worldRotation=new THREE.Quaternion();
  function registerCone(object){
    if(byObject.has(object))return byObject.get(object);
    if(!object?.isObject3D||!object.parent)throw new TypeError('A cone must be attached to the scene');
    object.updateWorldMatrix(true,true);box.setFromObject(object);
    if(box.isEmpty())throw new Error(`Cone has no geometry: ${object.name}`);
    box.getCenter(center);box.getSize(size);object.getWorldQuaternion(worldRotation);
    const homeRotation=new THREE.Euler().setFromQuaternion(worldRotation);
    const pivot=new THREE.Group();pivot.name='Kickable cone pivot';
    group.add(pivot);pivot.position.copy(group.worldToLocal(new THREE.Vector3(center.x,box.min.y,center.z)));
    pivot.updateWorldMatrix(true,false);
    unregisterCollision(object);unregisterGround(object);
    pivot.attach(object);pivot.updateWorldMatrix(true,true);
    const entry={object,pivot,homePosition:pivot.position.clone(),homeRotation,
      radius:Math.max(.12,Math.min(1,Math.max(size.x,size.z)/2)),
      fallen:Math.abs(new THREE.Vector3(0,1,0).applyQuaternion(worldRotation).y)<.5,
      velocity:new THREE.Vector3(),axis:new THREE.Vector3(0,0,1),tilt:0,active:false,resetting:false,nextKickAt:0};
    if(!groundCone(entry))throw new Error(`No walkable ground beneath cone: ${object.name}`);
    entry.homePosition.copy(pivot.position);kickableCones.push(entry);byObject.set(object,entry);return entry;
  }
  function registerConesIn(root){
    const matches=[];
    root.traverse(object=>{
      if(!/cone/i.test(object.name)||byObject.has(object))return;
      for(let parent=object.parent;parent&&parent!==root.parent;parent=parent.parent){
        if(/cone/i.test(parent.name))return;
      }
      let hasGeometry=false;
      object.traverse(child=>{if(child.isMesh&&child.geometry)hasGeometry=true});
      if(hasGeometry)matches.push(object);
    });
    return matches.map(registerCone);
  }
  function unregisterCone(object){
    const entry=byObject.get(object);if(!entry)return false;
    group.parent.attach(object);entry.pivot.removeFromParent();
    kickableCones.splice(kickableCones.indexOf(entry),1);byObject.delete(object);return true;
  }
  function groundCone(entry){
    entry.pivot.updateWorldMatrix(true,true);box.setFromObject(entry.pivot);
    const points=[[entry.pivot.position.x,entry.pivot.position.z],[box.min.x,box.min.z],[box.min.x,box.max.z],
      [box.max.x,box.min.z],[box.max.x,box.max.z]];
    let floor=null;
    for(const [x,z] of points){
      const height=groundAt(x,z,entry.pivot.position.y);
      if(height!==null)floor=floor===null?height:Math.max(floor,height);
    }
    if(floor===null)return false;
    entry.pivot.position.y+=floor-box.min.y;entry.pivot.updateWorldMatrix(true,true);
    return true;
  }
  function update(dt,elapsed,actors){
    const motion=[];
    for(const [name,radius] of [['player',.45],['blip',.42],['binx',.24],['chip',.24]]){
      const position=actors?.[name];
      if(!position){previousActors.delete(name);continue}
      const previous=previousActors.get(name);
      if(previous&&dt>0){
        const dx=position.x-previous.x,dz=position.z-previous.z,distance=Math.hypot(dx,dz);
        if(distance>.001&&distance<3){
          motion.push({position,previous:previous.clone(),dx,dz,distance,speed:Math.min(distance/dt,8),radius});
        }
      }
      if(previous)previous.copy(position);else previousActors.set(name,position.clone());
    }
    for(const cone of kickableCones){
      if(!cone.resetting&&(cone.pivot.position.x<bounds.min.x+cone.radius||
        cone.pivot.position.x>bounds.max.x-cone.radius||cone.pivot.position.z<bounds.min.z+cone.radius||
        cone.pivot.position.z>bounds.max.z-cone.radius)){
        cone.pivot.position.x=THREE.MathUtils.clamp(cone.pivot.position.x,bounds.min.x+cone.radius,bounds.max.x-cone.radius);
        cone.pivot.position.z=THREE.MathUtils.clamp(cone.pivot.position.z,bounds.min.z+cone.radius,bounds.max.z-cone.radius);
        cone.velocity.set(0,0,0);cone.resetting=true;cone.active=true;
      }
      if(!cone.resetting&&elapsed>=cone.nextKickAt){
        for(const actor of motion){
          if(Math.abs(actor.position.y-cone.pivot.position.y)>1.1)continue;
          const x=cone.pivot.position.x-actor.previous.x,z=cone.pivot.position.z-actor.previous.z;
          const along=THREE.MathUtils.clamp((x*actor.dx+z*actor.dz)/(actor.distance*actor.distance),0,1);
          let awayX=x-actor.dx*along,awayZ=z-actor.dz*along;
          const separation=Math.hypot(awayX,awayZ);
          if(separation>cone.radius+actor.radius)continue;
          if(separation<.001){awayX=actor.dx/actor.distance;awayZ=actor.dz/actor.distance}
          else{awayX/=separation;awayZ/=separation}
          const impulse=Math.min(4,.3+actor.speed*.65);
          cone.velocity.set(awayX*impulse,0,awayZ*impulse);
          cone.axis.set(awayZ,0,-awayX);cone.active=true;cone.nextKickAt=elapsed+.3;break;
        }
      }
      if(!cone.active)continue;
      if(cone.resetting){
        cone.pivot.position.lerp(cone.homePosition,1-Math.exp(-2*dt));
        cone.tilt=THREE.MathUtils.damp(cone.tilt,0,4,dt);
        if(Math.hypot(cone.pivot.position.x-cone.homePosition.x,cone.pivot.position.z-cone.homePosition.z)<.02&&cone.tilt<.02){
          cone.pivot.position.copy(cone.homePosition);cone.pivot.quaternion.identity();
          cone.velocity.set(0,0,0);cone.tilt=0;cone.active=false;cone.resetting=false;
          cone.pivot.updateWorldMatrix(true,true);continue;
        }
      }else{
        let x=cone.pivot.position.x+cone.velocity.x*dt,z=cone.pivot.position.z+cone.velocity.z*dt;
        if(x<bounds.min.x+cone.radius||x>bounds.max.x-cone.radius||
          z<bounds.min.z+cone.radius||z>bounds.max.z-cone.radius){
          x=THREE.MathUtils.clamp(x,bounds.min.x+cone.radius,bounds.max.x-cone.radius);
          z=THREE.MathUtils.clamp(z,bounds.min.z+cone.radius,bounds.max.z-cone.radius);
          cone.resetting=true;cone.velocity.set(0,0,0);
        }else if(solidCollision&&solidCollision(cone.pivot.position.x,cone.pivot.position.z,
          x-cone.pivot.position.x,z-cone.pivot.position.z,cone.pivot.position.y,cone.radius)){
          x=cone.pivot.position.x;z=cone.pivot.position.z;cone.velocity.multiplyScalar(-.2);
        }
        x=THREE.MathUtils.clamp(x,bounds.min.x+cone.radius,bounds.max.x-cone.radius);
        z=THREE.MathUtils.clamp(z,bounds.min.z+cone.radius,bounds.max.z-cone.radius);
        cone.pivot.position.x=x;cone.pivot.position.z=z;
        cone.velocity.multiplyScalar(Math.exp(-2.2*dt));
        cone.tilt=THREE.MathUtils.damp(cone.tilt,cone.fallen?0:Math.PI/2,7,dt);
      }
      cone.pivot.quaternion.setFromAxisAngle(cone.axis,cone.tilt);
      if(!groundCone(cone)){cone.resetting=true;cone.velocity.set(0,0,0)}
      if(!cone.resetting&&cone.velocity.lengthSq()<.0004&&(cone.fallen||Math.PI/2-cone.tilt<.01)){
        cone.velocity.set(0,0,0);cone.active=false;
      }
    }
  }
  return {kickableCones,registerCone,registerConesIn,unregisterCone,update};
}

function createNeighborhoodLighting(group,buildings){
  const lights=[],glowingMaterials=[];
  function addPointLight(parent,name,color,dayIntensity,nightIntensity,distance,position){
    const light=new THREE.PointLight(color,dayIntensity,distance,2);
    light.name=name;light.position.copy(position);light.castShadow=false;parent.add(light);
    lights.push({light,dayIntensity,nightIntensity});
  }
  function addEmissiveBox(parent,name,width,height,depth,position,color,nightIntensity){
    const material=new THREE.MeshStandardMaterial({
      color,emissive:color,emissiveIntensity:.025,roughness:.45,metalness:.08
    });
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),material);
    mesh.name=name;mesh.position.copy(position);mesh.castShadow=false;mesh.receiveShadow=false;parent.add(mesh);
    glowingMaterials.push({material,dayIntensity:.025,nightIntensity,
      dayColor:new THREE.Color(color),nightColor:new THREE.Color(color)});
    return mesh;
  }
  const raycaster=new THREE.Raycaster(),origin=new THREE.Vector3(),direction=new THREE.Vector3();
  const tangent=new THREE.Vector3(),front=new THREE.Vector3(),center=new THREE.Vector3();
  const surfaceNormal=new THREE.Vector3(),normalMatrix=new THREE.Matrix3(),hits=[];
  function findFacadeSurface(site,centerPosition,frontDirection,halfDepth,width,height,minY,heightRatio){
    tangent.set(frontDirection.z,0,-frontDirection.x).normalize();
    direction.copy(frontDirection).negate();
    let best=null,bestScore=Infinity;
    for(const offsetRatio of [0,-.12,.12,-.24,.24]){
      for(const ratio of [heightRatio,heightRatio-.08,heightRatio+.08]){
        origin.copy(centerPosition).addScaledVector(frontDirection,halfDepth+2)
          .addScaledVector(tangent,width*offsetRatio);
        origin.y=minY+height*ratio;
        raycaster.set(origin,direction);raycaster.near=0;raycaster.far=halfDepth*2+5;
        hits.length=0;raycaster.intersectObject(site.root,true,hits);
        for(const hit of hits){
          if(!hit.face)continue;
          normalMatrix.getNormalMatrix(hit.object.matrixWorld);
          surfaceNormal.copy(hit.face.normal).applyMatrix3(normalMatrix).normalize();
          if(Math.abs(surfaceNormal.y)>.55||surfaceNormal.dot(frontDirection)<.45)continue;
          const score=Math.abs(ratio-heightRatio)+Math.abs(offsetRatio)*.15+hit.distance*.0001;
          if(score<bestScore){
            bestScore=score;
            best={point:hit.point.clone(),normal:surfaceNormal.clone()};
          }
          break;
        }
      }
    }
    return best;
  }
  function findNamedLantern(site,target){
    const fixtures=new Map(),lanternName=/lantern|wall[\s_-]*(?:lamp|light)|lamp[\s_-]*wall/i;
    site.root.traverse(object=>{
      if(!object.isMesh||!object.geometry)return;
      let fixture=null;
      for(let parent=object;parent&&parent!==site.root;parent=parent.parent){
        if(lanternName.test(parent.name||'')){fixture=parent;break}
      }
      if(!fixture)return;
      if(!fixtures.has(fixture))fixtures.set(fixture,{root:fixture,meshes:[]});
      fixtures.get(fixture).meshes.push(object);
    });
    const matches=Array.from(fixtures.values()).map(fixture=>{
      const bounds=new THREE.Box3().setFromObject(fixture.root);
      return bounds.isEmpty()?null:{...fixture,position:bounds.getCenter(new THREE.Vector3())};
    }).filter(Boolean);
    matches.sort((a,b)=>a.position.distanceToSquared(target)-b.position.distanceToSquared(target));
    return matches[0]||null;
  }
  function addLanternPaneGlow(mesh){
    const materials=Array.isArray(mesh.material)?mesh.material.slice():[mesh.material];
    let changed=false;
    const next=materials.map(material=>{
      if(!material?.emissive)return material;
      const name=String(material.name||'').toLowerCase();
      if(!/glass|pane/.test(name)&&!material.transparent&&!(material.opacity<.98))return material;
      const glowing=material.clone(),dayColor=material.emissive.clone();
      glowing.emissive.set('#ffcf87');glowing.emissiveIntensity=0;
      glowingMaterials.push({material:glowing,dayIntensity:0,nightIntensity:.65,
        dayColor,nightColor:new THREE.Color('#ffcf87')});
      changed=true;
      return glowing;
    });
    if(changed)mesh.material=Array.isArray(mesh.material)?next:next[0];
  }
  function addArcadeShadeGlow(site){
    const fixturePattern=/gooseneck|lamp|shade|hood/i,innerPattern=/underside|inner|inside/i;
    site.root.traverse(mesh=>{
      if(!mesh.isMesh||!mesh.material)return;
      const fixtureNames=[];
      for(let parent=mesh;parent&&parent!==site.root;parent=parent.parent){
        fixtureNames.push(parent.name||'');
      }
      const fixtureName=fixtureNames.join(' ');
      const materials=Array.isArray(mesh.material)?mesh.material.slice():[mesh.material];
      let changed=false;
      const next=materials.map(material=>{
        const materialName=material?.name||'';
        const combinedName=`${fixtureName} ${materialName}`;
        if(!material?.emissive||!fixturePattern.test(combinedName)||!innerPattern.test(combinedName)){
          return material;
        }
        const glowing=material.clone(),dayColor=material.emissive.clone();
        glowing.emissive.set('#ffcf87');glowing.emissiveIntensity=0;
        glowingMaterials.push({material:glowing,dayIntensity:0,nightIntensity:.65,
          dayColor,nightColor:new THREE.Color('#ffcf87')});
        changed=true;
        return glowing;
      });
      if(changed)mesh.material=Array.isArray(mesh.material)?next:next[0];
    });
  }
  function findAwningUnderside(site,centerPosition,frontDirection,halfDepth,width,height,minY){
    const up=new THREE.Vector3(0,1,0);
    let best=null,bestScore=Infinity;
    for(const depthOffset of [-.35,-.2,-.05,.1]){
      for(const offsetRatio of [0,-.2,.2]){
        origin.copy(centerPosition).addScaledVector(frontDirection,halfDepth+depthOffset)
          .addScaledVector(tangent.set(frontDirection.z,0,-frontDirection.x).normalize(),width*offsetRatio);
        origin.y=minY+.08;
        raycaster.set(origin,up);raycaster.near=0;raycaster.far=height;
        hits.length=0;raycaster.intersectObject(site.root,true,hits);
        for(const hit of hits){
          const ratio=(hit.point.y-minY)/height;
          if(ratio<.48||ratio>.82)continue;
          const score=Math.abs(ratio-.68)+Math.abs(depthOffset)*.04+Math.abs(offsetRatio)*.02;
          if(score<bestScore){bestScore=score;best=hit.point.clone()}
        }
      }
    }
    return best;
  }
  function buildArcade(site){
    if(!site?.bounds||!site.root)return;
    const bounds=site.bounds,size=bounds.getSize(new THREE.Vector3());
    if(size.x<=.5||size.y<=1||size.z<=.5)return;
    bounds.getCenter(center);
    front.set(-center.x,0,-center.z);
    if(front.lengthSq()<.01)front.set(0,0,1);
    front.normalize();
    const yaw=Math.atan2(front.x,front.z);
    const halfDepth=Math.abs(front.x)*size.x/2+Math.abs(front.z)*size.z/2;
    const projectedWidth=Math.abs(front.z)*size.x+Math.abs(front.x)*size.z;
    site.root.updateWorldMatrix(true,true);
    addArcadeShadeGlow(site);
    const rig=new THREE.Group();rig.name='Arcade night lighting';
    rig.position.set(center.x,bounds.min.y,center.z);rig.rotation.y=yaw;group.add(rig);
    rig.updateWorldMatrix(true,true);
    const interiorPosition=new THREE.Vector3(0,size.y*.57,-halfDepth*.12);
    addPointLight(rig,'Arcade interior neon light','#9b5cff',.08,.9,9,interiorPosition);
    // The arcade is a merged mesh, so these normalized bounds positions target its measured shade centers.
    const measuredLampBoundsFractions=[
      {side:'left',x:.03921055},
      {side:'right',x:.9528975}
    ];
    for(const {side,x} of measuredLampBoundsFractions){
      const lampWorld=new THREE.Vector3(
        bounds.min.x+size.x*x,
        bounds.min.y+size.y*.45764074-.12,
        bounds.min.z+size.z*.14058812
      );
      addPointLight(rig,`Arcade ${side} gooseneck shade lamp point light`,'#ffd28e',0,1.1,6,
        rig.worldToLocal(lampWorld));
    }
    const signSurface=findFacadeSurface(site,center,front,halfDepth,projectedWidth,size.y,
      bounds.min.y,.75);
    if(signSurface){
      const localPoint=rig.worldToLocal(signSurface.point.clone().addScaledVector(signSurface.normal,.025));
      const normalYaw=Math.atan2(signSurface.normal.x,signSurface.normal.z)-yaw;
      const signRig=new THREE.Group();signRig.name='Arcade roof neon sign lighting';
      signRig.position.copy(localPoint);signRig.rotation.y=normalYaw;rig.add(signRig);
      const signWidth=Math.min(projectedWidth*.586,6.5),signHeight=Math.min(size.y*.14,.72);
      const bar=Math.max(.025,Math.min(.045,signHeight*.09)),halfWidth=signWidth/2,halfHeight=signHeight/2;
      addEmissiveBox(signRig,'Arcade roof neon sign cyan rail',signWidth,bar,bar,
        new THREE.Vector3(0,halfHeight,0),'#3bf0ff',.85);
      addEmissiveBox(signRig,'Arcade roof neon sign magenta rail',signWidth,bar,bar,
        new THREE.Vector3(0,-halfHeight,0),'#ff3bd4',.85);
      for(const side of [-1,1]){
        addEmissiveBox(signRig,'Arcade roof neon sign side rail',bar,signHeight,bar,
          new THREE.Vector3(side*halfWidth,0,0),side<0?'#ff3bd4':'#3bf0ff',.95);
      }
    }
    const awningHit=findAwningUnderside(site,center,front,halfDepth,projectedWidth,size.y,bounds.min.y);
    if(awningHit){
      const awningRig=new THREE.Group();awningRig.name='Arcade awning underside lighting';
      awningRig.position.copy(awningHit).add(new THREE.Vector3(0,-.018,0));
      awningRig.rotation.y=yaw;group.add(awningRig);
      const stripWidth=Math.min(projectedWidth*.58,5.5);
      addEmissiveBox(awningRig,'Arcade awning underside LED bar',stripWidth,.024,.045,
        new THREE.Vector3(),'#ff3bd4',.7);
    }else{
      const awningSurface=findFacadeSurface(site,center,front,halfDepth,projectedWidth,size.y,
        bounds.min.y,.66);
      if(awningSurface){
        const awningRig=new THREE.Group();awningRig.name='Arcade awning underside lighting';
        awningRig.position.copy(awningSurface.point).addScaledVector(awningSurface.normal,.025);
        awningRig.rotation.y=yaw;group.add(awningRig);
        addEmissiveBox(awningRig,'Arcade awning underside LED bar',Math.min(projectedWidth*.58,5.5),.024,.045,
          new THREE.Vector3(),'#ff3bd4',.7);
      }
    }
    const awningAmbientWorld=center.clone().addScaledVector(front,halfDepth+.12);
    awningAmbientWorld.y=bounds.min.y+size.y*.64;
    const awningAmbientPosition=rig.worldToLocal(awningAmbientWorld);
    addPointLight(rig,'Arcade awning ambient light','#38e8ff',0,.5,8,awningAmbientPosition);
  }
  function buildLaunderette(site){
    if(!site?.bounds||!site.root)return;
    const bounds=site.bounds,size=bounds.getSize(new THREE.Vector3());
    if(size.x<=.5||size.y<=1||size.z<=.5)return;
    bounds.getCenter(center);
    site.root.updateWorldMatrix(true,true);
    // The GLB merges the lantern into its building mesh; use the measured bulb center and +Z wall normal.
    const bulbPosition=new THREE.Vector3(
      bounds.min.x+size.x*.6247,
      bounds.min.y+size.y*.5441,
      bounds.min.z+size.z*.8836+.18
    );
    const lantern=findNamedLantern(site,bulbPosition);
    if(lantern)bulbPosition.copy(lantern.position);
    if(lantern)for(const mesh of lantern.meshes)addLanternPaneGlow(mesh);
    const rig=new THREE.Group();rig.name='Launderette lantern lighting';
    rig.position.copy(center);group.add(rig);
    rig.updateWorldMatrix(true,true);
    const lightPosition=rig.worldToLocal(bulbPosition);
    addPointLight(rig,'Launderette wall lantern point light','#ffd28e',0,1,5.5,lightPosition);
  }
  buildLaunderette(buildings?.launderette?.[0]);
  buildArcade(buildings?.arcade?.[0]);
  return blend=>{
    for(const state of lights){
      state.light.intensity=THREE.MathUtils.lerp(state.dayIntensity,state.nightIntensity,blend);
    }
    for(const state of glowingMaterials){
      state.material.emissive.copy(state.dayColor).lerp(state.nightColor,blend);
      state.material.emissiveIntensity=THREE.MathUtils.lerp(state.dayIntensity,state.nightIntensity,blend);
      if(state.dayOpacity!==undefined){
        state.material.opacity=THREE.MathUtils.lerp(state.dayOpacity,state.nightOpacity,blend);
      }
    }
  };
}

function buildLaunderetteWashWindow(parent,site){
  if(!site?.bounds)return null;
  const bounds=site.bounds,size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
  if(size.x<=.5||size.y<=1||size.z<=.5)return null;
  const front=new THREE.Vector3(-center.x,0,-center.z);
  if(front.lengthSq()<.01)front.set(0,0,1);
  front.normalize();
  const halfDepth=Math.abs(front.x)*size.x/2+Math.abs(front.z)*size.z/2;
  const panel=new THREE.Group();panel.name='Launderette washing-machine window';
  panel.position.copy(center).addScaledVector(front,halfDepth-.035);
  panel.position.y=bounds.min.y+size.y*.46;
  panel.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),front);
  parent.add(panel);
  const ringMaterial=new THREE.MeshStandardMaterial({
    color:'#513b31',emissive:'#ffb95e',emissiveIntensity:.015,roughness:.36,metalness:.18
  });
  const drumMaterial=new THREE.MeshStandardMaterial({
    color:'#352c38',emissive:'#ffc77a',emissiveIntensity:.01,roughness:.42,metalness:.25
  });
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.37,.055,10,40),ringMaterial);
  ring.name='Launderette washer warm window ring';panel.add(ring);
  const drum=new THREE.Group();drum.name='Launderette washer spinning drum';panel.add(drum);
  const disc=new THREE.Mesh(new THREE.CircleGeometry(.29,32),drumMaterial);
  disc.position.z=-.018;drum.add(disc);
  for(let index=0;index<4;index++){
    const spoke=new THREE.Mesh(new THREE.BoxGeometry(.035,.46,.025),drumMaterial);
    spoke.rotation.z=index*Math.PI/4;spoke.position.z=.008;drum.add(spoke);
  }
  const hub=new THREE.Mesh(new THREE.SphereGeometry(.055,12,8),ringMaterial);
  hub.scale.set(1,1,.28);hub.position.z=.025;drum.add(hub);
  return{
    group:panel,
    update(time,active){
      const pulse=active ? .52+.38*(.5+.5*Math.sin(time*5.2)) : .015;
      ringMaterial.emissiveIntensity=pulse;
      drumMaterial.emissiveIntensity=active ? .18+.14*(.5+.5*Math.sin(time*4.1)) : .01;
      if(active)drum.rotation.z=time*1.65;
    }
  };
}

function getBuildingSoundSources(buildings){
  const sources=[];
  function add(id,kind,site,offsetX=0,offsetZ=0){
    if(!site?.bounds)return;
    const bounds=site.bounds,size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
    const front=new THREE.Vector3(-center.x,0,-center.z);
    if(front.lengthSq()<.01)front.set(0,0,1);
    front.normalize();
    const tangent=new THREE.Vector3(front.z,0,-front.x);
    const halfDepth=Math.abs(front.x)*size.x/2+Math.abs(front.z)*size.z/2;
    const position=center.clone().addScaledVector(front,halfDepth+.45)
      .addScaledVector(tangent,offsetX).addScaledVector(front,offsetZ);
    position.y=bounds.min.y+.3;
    sources.push({id,kind,position,...(id==='shedplot'?{nightOnly:true}:{})});
  }
  add('substation','substation',buildings?.['substation-yard']?.[0]);
  add('substation2','substation',buildings?.['control-yard']?.[0]);
  add('launderette','launderette',buildings?.launderette?.[0],-.9,0);
  add('arcade','arcade',buildings?.arcade?.[0]);
  add('shedplot','shedplot',buildings?.['community-garden']?.[0]);
  return sources;
}

function buildRooftopTelescope(parent,site){
  const roof=controlYardRoofDecks(site)?.upper;
  if(!roof?.center||!Number.isFinite(roof.y))return null;
  const position=roof.center.clone();position.y=roof.y;
  const buildingCenter=site.bounds.getCenter(new THREE.Vector3());
  const front=new THREE.Vector3(-buildingCenter.x,0,-buildingCenter.z);
  if(front.lengthSq()<.01)front.set(0,0,1);
  front.normalize();
  const telescope=new THREE.Group();
  telescope.name='Scavenged rooftop telescope';
  telescope.position.copy(position);
  telescope.rotation.y=Math.atan2(front.x,front.z);
  const brass=new THREE.MeshStandardMaterial({color:'#a97842',roughness:.48,metalness:.78});
  const darkBrass=new THREE.MeshStandardMaterial({color:'#4c493f',roughness:.72,metalness:.58});
  const lens=new THREE.MeshStandardMaterial({color:'#81d5e0',emissive:'#286e91',
    emissiveIntensity:.3,roughness:.2,metalness:.3});
  const up=new THREE.Vector3(0,1,0);
  function rod(start,end,radius,material){
    const direction=end.clone().sub(start),length=direction.length();
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,length,7),material);
    mesh.position.copy(start).add(end).multiplyScalar(.5);
    mesh.quaternion.setFromUnitVectors(up,direction.normalize());
    mesh.castShadow=true;mesh.receiveShadow=true;telescope.add(mesh);
    return mesh;
  }
  const tripodTop=new THREE.Vector3(0,1.08,0);
  for(const foot of [
    new THREE.Vector3(-.43,.04,-.3),new THREE.Vector3(.43,.04,-.3),
    new THREE.Vector3(0,.04,.48)
  ])rod(foot,tripodTop,.035,darkBrass);
  const mount=new THREE.Mesh(new THREE.SphereGeometry(.12,8,6),brass);
  mount.position.copy(tripodTop);mount.castShadow=true;telescope.add(mount);
  const rear=new THREE.Vector3(0,1.2,-.18),frontEnd=new THREE.Vector3(0,1.58,.48);
  rod(rear,frontEnd,.13,brass);
  const tubeDirection=frontEnd.clone().sub(rear).normalize();
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.17,.025,8,24),darkBrass);
  ring.position.copy(frontEnd);ring.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),tubeDirection);
  telescope.add(ring);
  const glass=new THREE.Mesh(new THREE.CircleGeometry(.145,24),lens);
  glass.position.copy(frontEnd).addScaledVector(tubeDirection,.012);
  glass.quaternion.copy(ring.quaternion);telescope.add(glass);
  parent.add(telescope);
  const approach=position.clone().addScaledVector(front,.72);
  return{group:telescope,position,approach};
}

function buildCosmicGarden(parent,site,getGroundHeight,colliders){
  if(!site?.bounds||!site.root)return null;
  const bounds=site.bounds,size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
  if(size.x<=.5||size.y<=1||size.z<=.5)return null;
  const front=new THREE.Vector3(-center.x,0,-center.z);
  if(front.lengthSq()<.01)front.set(0,0,1);
  front.normalize();
  const right=new THREE.Vector3(front.z,0,-front.x);
  const halfWidth=Math.abs(right.x)*size.x/2+Math.abs(right.z)*size.z/2;
  const halfDepth=Math.abs(front.x)*size.x/2+Math.abs(front.z)*size.z/2;
  const yaw=Math.atan2(front.x,front.z),bedWidth=Math.min(1.16,halfWidth*.29);
  const spacing=Math.min(1.38,(halfWidth-bedWidth*.5)/1.5);
  const bedLine=center.clone().addScaledVector(front,halfDepth+1.55);
  const bedMaterial=new THREE.MeshStandardMaterial({color:'#73503a',roughness:.94,flatShading:true});
  const soilMaterial=new THREE.MeshStandardMaterial({color:'#332c28',roughness:1});
  const leafMaterial=new THREE.MeshStandardMaterial({
    color:'#79dfb5',emissive:'#28634f',emissiveIntensity:.16,roughness:.68,flatShading:true
  });
  const budMaterial=new THREE.MeshStandardMaterial({
    color:'#b6a1ff',emissive:'#7664bd',emissiveIntensity:.24,roughness:.5,flatShading:true
  });
  const bloomMaterial=new THREE.MeshStandardMaterial({
    color:'#b9ffe8',emissive:'#71ffd2',emissiveIntensity:.7,roughness:.38,flatShading:true
  });
  const group=new THREE.Group();group.name='Cosmic sprouts and rainwater butt';
  const colliderMaterial=new THREE.MeshBasicMaterial({transparent:true,opacity:0,colorWrite:false,depthWrite:false});
  const slotPoints=[],slotRoots=[],stageRoots=[];
  function groundAt(x,z){
    const height=getGroundHeight?.(x,z,center.y);
    if(height!==undefined&&height!==null){
      if(!Number.isFinite(height))throw new TypeError('Cosmic garden ground height must be finite or null');
      return height;
    }
    return bounds.min.y;
  }
  for(let index=0;index<4;index++){
    const offset=(index-1.5)*spacing,x=bedLine.x+right.x*offset,z=bedLine.z+right.z*offset,
      groundY=groundAt(x,z),bed=new THREE.Group();
    bed.name=`Cosmic garden raised planter ${index+1}`;bed.rotation.y=yaw;bed.position.set(x,groundY,z);
    const body=new THREE.Mesh(new THREE.BoxGeometry(bedWidth,.42,.82),bedMaterial);
    body.position.y=.23;body.castShadow=true;body.receiveShadow=true;bed.add(body);
    const soil=new THREE.Mesh(new THREE.BoxGeometry(bedWidth-.12,.07,.68),soilMaterial);
    soil.position.y=.46;soil.receiveShadow=true;bed.add(soil);
    const sprout=new THREE.Group();sprout.name=`Cosmic sprout ${index+1}`;
    sprout.position.set(0,.5,0);bed.add(sprout);
    const stageOne=new THREE.Group();stageOne.name='Cosmic sprout seedling';
    const stem=new THREE.Mesh(new THREE.CylinderGeometry(.025,.045,.18,5),leafMaterial);
    stem.position.y=.09;stageOne.add(stem);
    for(const side of [-1,1]){
      const leaf=new THREE.Mesh(new THREE.IcosahedronGeometry(.075,0),leafMaterial);
      leaf.scale.set(1,.55,.72);leaf.position.set(side*.065,.12,0);leaf.rotation.z=side*.45;stageOne.add(leaf);
    }
    sprout.add(stageOne);
    const stageTwo=new THREE.Group();stageTwo.name='Glowing cosmic bud';
    const budStem=new THREE.Mesh(new THREE.CylinderGeometry(.028,.045,.25,5),leafMaterial);
    budStem.position.y=.125;stageTwo.add(budStem);
    const bud=new THREE.Mesh(new THREE.IcosahedronGeometry(.13,1),budMaterial);
    bud.position.y=.3;stageTwo.add(bud);sprout.add(stageTwo);
    const stageThree=new THREE.Group();stageThree.name='Blooming cosmic flora';
    const bloomStem=new THREE.Mesh(new THREE.CylinderGeometry(.03,.05,.32,5),leafMaterial);
    bloomStem.position.y=.16;stageThree.add(bloomStem);
    const flower=new THREE.Group();flower.position.y=.4;stageThree.add(flower);
    for(let petal=0;petal<6;petal++){
      const angle=petal*Math.PI/3,petalMesh=new THREE.Mesh(new THREE.IcosahedronGeometry(.105,1),bloomMaterial);
      petalMesh.position.set(Math.cos(angle)*.1,Math.sin(angle)*.025,Math.sin(angle)*.1);
      petalMesh.scale.set(.72,1,.72);flower.add(petalMesh);
    }
    const centerBud=new THREE.Mesh(new THREE.IcosahedronGeometry(.07,1),budMaterial);
    flower.add(centerBud);
    const glow=new THREE.PointLight('#87ffd8',0,2.4,2);glow.name='Cosmic sprout bloom glow';
    glow.position.y=.48;stageThree.add(glow);sprout.add(stageThree);
    stageOne.visible=false;stageTwo.visible=false;stageThree.visible=false;
    const collider=new THREE.Mesh(new THREE.BoxGeometry(bedWidth,.55,.88),colliderMaterial);
    collider.position.set(x,groundY+.27,z);collider.rotation.y=yaw;
    collider.name=`Cosmic garden planter collider ${index+1}`;group.add(collider);colliders.push(collider);
    group.add(bed);
    const target=new THREE.Vector3(x+front.x*.95,groundY,z+front.z*.95);
    slotPoints.push(target);slotRoots.push({bed,sprout,flower,glow});
    stageRoots.push([stageOne,stageTwo,stageThree]);
  }
  const buttPosition=center.clone().addScaledVector(front,halfDepth+.62)
    .addScaledVector(right,halfWidth+1.05);
  const buttGround=groundAt(buttPosition.x,buttPosition.z);
  buttPosition.y=buttGround;
  const butt=new THREE.Group();butt.name='Community garden rainwater butt';
  butt.position.copy(buttPosition);butt.rotation.y=yaw;group.add(butt);
  const barrelMaterial=new THREE.MeshStandardMaterial({
    color:'#426d63',roughness:.72,metalness:.08,flatShading:true
  });
  const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.38,.42,1.08,10),barrelMaterial);
  barrel.position.y=.54;barrel.castShadow=true;barrel.receiveShadow=true;butt.add(barrel);
  const lid=new THREE.Mesh(new THREE.CylinderGeometry(.4,.4,.08,10),
    new THREE.MeshStandardMaterial({color:'#293e39',roughness:.62,flatShading:true}));
  lid.position.y=1.1;butt.add(lid);
  const tap=new THREE.Mesh(new THREE.BoxGeometry(.2,.08,.2),
    new THREE.MeshStandardMaterial({color:'#a9b5a6',metalness:.6,roughness:.4}));
  tap.position.set(0,.67,.4);butt.add(tap);
  const buttCollider=new THREE.Mesh(new THREE.BoxGeometry(.9,1.3,.9),colliderMaterial);
  buttCollider.position.set(buttPosition.x,buttGround+.65,buttPosition.z);
  buttCollider.name='Community garden rainwater butt collider';group.add(buttCollider);colliders.push(buttCollider);
  const waterTarget=new THREE.Vector3(buttPosition.x+front.x*.9,buttGround,buttPosition.z+front.z*.9);
  parent.add(group);
  function update(time,nightBlend,state){
    if(!Number.isFinite(time)||!Number.isFinite(nightBlend)||!state?.slots||state.slots.length!==slotRoots.length){
      throw new TypeError('Cosmic garden visual state is invalid');
    }
    budMaterial.emissiveIntensity=.08+nightBlend*.22;
    bloomMaterial.emissiveIntensity=.08+nightBlend*.62;
    for(let index=0;index<slotRoots.length;index++){
      const stage=state.slots[index].stage,roots=stageRoots[index],slot=slotRoots[index];
      roots.forEach((root,rootIndex)=>{root.visible=stage===rootIndex+1});
      if(stage===2)slot.sprout.position.y=.5+Math.sin(time*2.5+index)*.025;
      if(stage===3){
        const pulse=.82+.18*Math.sin(time*2.1+index);
        slot.glow.intensity=nightBlend*.38*pulse;
        slot.flower.rotation.y=time*.22+index;
        slot.flower.scale.setScalar(pulse);
      }else slot.glow.intensity=0;
    }
  }
  return{group,targets:slotPoints,waterTarget,position:buttPosition,update};
}

export function createWorldDressing(scene,options={}){
  if(!scene?.isObject3D)throw new TypeError('scene must be a Three.js Object3D');
  const bounds=options.bounds??new THREE.Box3(new THREE.Vector3(-147,0,-121),new THREE.Vector3(147,0,121));
  if(!bounds?.min||!bounds?.max||
    ![bounds.min.x,bounds.min.y,bounds.min.z,bounds.max.x,bounds.max.y,bounds.max.z].every(Number.isFinite)||
    bounds.min.x>=bounds.max.x||bounds.min.z>=bounds.max.z){
    throw new RangeError('bounds must have finite, non-empty horizontal extents');
  }
  const group=new THREE.Group();group.name='World dressing';
  const colliders=[],comfySpots=[],curiosityTargets=[];
  buildPerimeterBoundary(group,bounds,bounds.max.y,colliders);
  const materials=buildHorizonSkyline(group,bounds,bounds.max.y);
  const roadNetwork=options.groundSurfaces?buildRoadNetwork(group,options.groundSurfaces):null;
  const updateNeighborhoodLighting=createNeighborhoodLighting(group,options.neighborhoodBuildings);
  const launderetteWash=buildLaunderetteWashWindow(group,options.neighborhoodBuildings?.launderette?.[0]);
  const cosmicGarden=buildCosmicGarden(group,options.neighborhoodBuildings?.['community-garden']?.[0],
    options.getGroundHeight,colliders);
  const cosmicTelescope=buildRooftopTelescope(group,options.neighborhoodBuildings?.['control-yard']?.[0]);
  const buildingSoundSources=getBuildingSoundSources(options.neighborhoodBuildings);
  let phone=null,vending=null,arcadeCabinet=null,decorativeArcadeCabinet=null,alarmCar=null,ambient=null;
  if(roadNetwork){
    const boxGeometry=new THREE.BoxGeometry(1,1,1);
    phone=buildPhoneBox(group,roadNetwork.groundAt(54,-42.37)+.08,colliders,curiosityTargets,boxGeometry);
    const shopApproach=options.vendingAnchor;
    const vendingPosition=shopApproach
      ?{x:shopApproach.x+1.1,z:shopApproach.z+5.5}
      :{x:76.15,z:42.1};
    vending=buildVendingMachine(group,roadNetwork.groundAt(vendingPosition.x,vendingPosition.z)+.08,
      colliders,curiosityTargets,boxGeometry,vendingPosition);
    const arcadeGroundAt=(x,z,referenceY)=>
      options.getGroundHeight?.(x,z,referenceY)??roadNetwork.groundAt(x,z);
    const arcadeSite=options.neighborhoodBuildings?.arcade?.[0];
    arcadeCabinet=buildArcadeCabinet(group,arcadeSite,
      arcadeGroundAt,colliders,boxGeometry);
    decorativeArcadeCabinet=buildArcadeCabinet(group,arcadeSite,
      arcadeGroundAt,colliders,boxGeometry,{decorative:true,leftOffset:3.8});
    alarmCar=buildAlarmHatchback(group,roadNetwork.groundAt(47.2,-41.2)+.08,colliders,boxGeometry);
    ambient=buildAmbientMicroLife(group,roadNetwork,colliders,curiosityTargets,options.streetlampHeads??[]);
  }
  scene.add(group);group.updateMatrixWorld(true);
  for(const cabinet of [arcadeCabinet,decorativeArcadeCabinet]){
    if(cabinet?.topSurface)options.registerGroundModel?.(cabinet.topSurface);
  }
  const groundAt=(x,z,referenceY)=>{
    if(x<bounds.min.x||x>bounds.max.x||z<bounds.min.z||z>bounds.max.z)return null;
    if(options.getGroundHeight){
      const height=options.getGroundHeight(x,z,referenceY);
      if(height!==null&&!Number.isFinite(height))throw new TypeError('Cone ground height must be finite or null');
      return height;
    }
    return roadNetwork?roadNetwork.groundAt(x,z)+(roadNetwork.heightOffset(x,z)??0):null;
  };
  const estatePond=buildEstatePond(group,roadNetwork,groundAt,colliders,comfySpots,curiosityTargets,options);
  group.updateMatrixWorld(true);
  const conePool=createConePool(group,bounds,groundAt,options.unregisterCollisionModel??(()=>{}),
    options.unregisterGroundModel??(()=>{}),options.solidCollision);
  if(ambient)for(const cone of ambient.newCones)conePool.registerCone(cone);
  let glow=0,buildingGlow=0;
  function update(dt,elapsed,timeState,actors){
    if(!Number.isFinite(dt)||dt<0||!Number.isFinite(elapsed)||!Number.isFinite(timeState?.nightBlend)){
      throw new TypeError('update requires non-negative dt, elapsed time, and nightBlend');
    }
    glow=THREE.MathUtils.damp(glow,THREE.MathUtils.clamp(timeState.nightBlend,0,1),3,dt);
    const buildingLightBlend=timeState.buildingLightBlend??timeState.nightBlend;
    if(!Number.isFinite(buildingLightBlend))throw new TypeError('Building light blend must be finite');
    buildingGlow=THREE.MathUtils.damp(buildingGlow,THREE.MathUtils.clamp(buildingLightBlend,0,1),3,dt);
    estatePond?.update(dt,elapsed,timeState);
    materials.warmMaterial.emissiveIntensity=.08+glow*1.35;
    materials.coolMaterial.emissiveIntensity=.07+glow*1.15;
    materials.streetMaterial.emissiveIntensity=.06+glow*1.6;
    materials.beaconMaterial.emissiveIntensity=.04+glow*(.35+.85*(.5+.5*Math.sin(elapsed*1.8)));
    updateNeighborhoodLighting(buildingGlow);
    launderetteWash?.update(elapsed,actors?.launderetteWashActive===true);
    if(cosmicGarden&&actors?.cosmicGardenState)cosmicGarden.update(elapsed,glow,actors.cosmicGardenState);
    if(phone&&vending){
      const flicker=1-.18*Math.pow(Math.max(0,Math.sin(elapsed*1.17)),32)*
        (.5+.5*Math.sin(elapsed*27));
      phone.sign.emissiveIntensity=.2+glow*.85;
      const phoneRinging=actors?.phoneRinging===true;
      phone.tube.emissiveIntensity=phoneRinging?.7+.5*Math.abs(Math.sin(elapsed*8)):.2+glow*1.3*flicker;
      phone.light.color.set(phoneRinging?'#c9a2ff':actors?.deepSignalFlash?'#8deaff':'#c8e8f3');
      phone.light.intensity=phoneRinging?2.8:actors?.deepSignalFlash?3:glow*2*flicker;
      vending.display.emissiveIntensity=.25+glow*1.15;
      vending.trim.emissiveIntensity=.25+glow*1.4;
      vending.light.intensity=glow*1.8;
      vending.can.visible=actors?.vendingCanActive===true;
      if(vending.can.visible){
        vending.can.position.set(-.05,.2,.62);
        vending.can.rotation.z=elapsed*1.6;
      }
    }
    arcadeCabinet?.update(elapsed,buildingGlow);
    decorativeArcadeCabinet?.update(elapsed,buildingGlow);
    if(alarmCar){
      const alarming=actors?.alarming===true;
      alarmCar.hazards.forEach((light,index)=>{light.material.emissiveIntensity=
        alarming&&Math.sin(elapsed*18+index*Math.PI/2)>0?.9:.05});
      if(!alarming&&actors?.alarmUntil===0)alarmCar.hazards.forEach(light=>{light.material.emissiveIntensity=.05});
    }
    if(ambient)ambient.update(elapsed,glow);
    conePool.update(dt,elapsed,actors);
  }
  return {group,colliders,comfySpots,curiosityTargets,roadNetwork,estatePond,arcadeCabinet,decorativeArcadeCabinet,
    launderetteWash,cosmicGarden,cosmicTelescope,buildingSoundSources,
    phoneBox:phone?.booth||null,
    phoneLight:phone?.light||null,vendingMachine:vending?.group||null,vendingCan:vending?.can||null,
    vendingApproach:vending?.approach||null,alarmCar,update,
    kickableCones:conePool.kickableCones,registerCone:conePool.registerCone,
    registerConesIn:conePool.registerConesIn,unregisterCone:conePool.unregisterCone};
}
