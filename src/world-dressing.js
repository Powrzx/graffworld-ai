import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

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
  const materials=buildHorizonSkyline(group,bounds,bounds.max.y);
  scene.add(group);
  let glow=0;
  function update(dt,elapsed,timeState){
    if(!Number.isFinite(dt)||dt<0||!Number.isFinite(elapsed)||!Number.isFinite(timeState?.nightBlend)){
      throw new TypeError('update requires non-negative dt, elapsed time, and nightBlend');
    }
    glow=THREE.MathUtils.damp(glow,THREE.MathUtils.clamp(timeState.nightBlend,0,1),3,dt);
    materials.warmMaterial.emissiveIntensity=.08+glow*1.35;
    materials.coolMaterial.emissiveIntensity=.07+glow*1.15;
    materials.streetMaterial.emissiveIntensity=.06+glow*1.6;
    materials.beaconMaterial.emissiveIntensity=.04+glow*(.35+.85*(.5+.5*Math.sin(elapsed*1.8)));
  }
  return {group,colliders,comfySpots,curiosityTargets,update};
}
