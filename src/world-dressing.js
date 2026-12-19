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

function buildCenterOvalHangout(group,oval,colliders,comfySpots,curiosityTargets){
  const {bounds,getGroundHeight,isClear}=oval;
  if(!bounds?.isBox3||bounds.isEmpty()||typeof getGroundHeight!=='function'||typeof isClear!=='function'){
    throw new TypeError('The oval needs bounds, ground sampling and clearance checks');
  }
  const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
  const rx=size.x/2,rz=size.z/2,reserved=[];
  if(rx<10||rz<10)throw new RangeError('The oval is too small for the hangout');
  const hangout=new THREE.Group();hangout.name='Center oval hangout';group.add(hangout);
  const material=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:1,flatShading:true,...extra});
  const materials={
    timber:material('#765942'),iron:material('#39464a',{metalness:.55}),
    hull:material('#87999b',{metalness:.7,roughness:.5}),cargo:material('#416965',{metalness:.35}),
    trim:material('#83d9bf',{emissive:'#4df7c8',emissiveIntensity:.7}),
    paper:material('#c5b99b'),paperBlue:material('#829d9b'),grass:material('#596d43')
  };
  const shapes=new Map(),unitBox=new THREE.BoxGeometry(1,1,1),dummy=new THREE.Object3D();
  const colliderMaterial=new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide});
  function box(kind,parent,x,y,z,w,h,d,rotation=0){
    dummy.position.set(x,y,z);dummy.rotation.set(0,0,rotation);dummy.scale.set(w,h,d);dummy.updateMatrix();
    const matrix=new THREE.Matrix4().multiplyMatrices(parent.matrix,dummy.matrix);
    if(!shapes.has(kind))shapes.set(kind,[]);
    shapes.get(kind).push(matrix);
  }
  function root(x,y,z,angle=0){
    const node=new THREE.Object3D();node.position.set(x,y,z);node.rotation.y=angle;node.updateMatrix();return node;
  }
  function collider(parent,x,y,z,w,h,d){
    const mesh=new THREE.Mesh(unitBox,colliderMaterial);
    mesh.name='Oval solid collider';mesh.position.set(x,y,z);mesh.scale.set(w,h,d);
    mesh.updateMatrix();mesh.applyMatrix4(parent.matrix);
    hangout.add(mesh);colliders.push(mesh);
  }
  function point(parent,x,y,z){
    return new THREE.Vector3(x,y,z).applyMatrix4(parent.matrix);
  }
  function valid(x,z,radius,clear=true){
    if(((x-center.x)/rx)**2+((z-center.z)/rz)**2>.91**2)return null;
    if(reserved.some(p=>Math.hypot(p.x-x,p.z-z)<p.radius+radius))return null;
    const y=getGroundHeight(x,z);
    if(!Number.isFinite(y))return null;
    for(const [dx,dz] of [[0,0],[radius,0],[-radius,0],[0,radius],[0,-radius]]){
      const sample=getGroundHeight(x+dx,z+dz);
      if(!Number.isFinite(sample)||Math.abs(sample-y)>.18||(clear&&!isClear(x+dx,z+dz,sample)))return null;
    }
    return y;
  }
  function place(x,z,radius){
    for(let ring=0;ring<=8;ring++){
      const count=ring?12:1;
      for(let i=0;i<count;i++){
        const angle=i*Math.PI*2/count,px=x+Math.cos(angle)*ring,pz=z+Math.sin(angle)*ring;
        const y=valid(px,pz,radius);
        if(y!==null){reserved.push({x:px,z:pz,radius});return {x:px,y,z:pz}}
      }
    }
    throw new Error('No clear ground for an oval hangout prop');
  }
  const crash=place(center.x+rx*.56,center.z-rz*.1,3.8);
  const crashRoot=root(crash.x,crash.y,crash.z);
  for(const [x,z,angle] of [[-.8,-.4,.28],[.8,-.8,-.35],[-1.2,1.1,-.2],[1,1.1,.38]]){
    const p=root(crash.x+x,crash.y-.2,crash.z+z,angle);
    box('hull',p,0,.18,0,1.1,.2,.7,.2);
  }
  for(const [x,z] of [[-.45,-.35],[.7,.45]]){
    const p=root(crash.x+x,crash.y-.2,crash.z+z,.18);
    box('cargo',p,0,.42,0,.86,.84,.86);
    box('trim',p,0,.78,0,.89,.06,.89);
    box('trim',p,0,.45,.435,.62,.06,.025);
    collider(p,0,.42,0,.9,.84,.9);
  }
  const cargoApproach=point(crashRoot,0,0,2.4);
  cargoApproach.y=getGroundHeight(cargoApproach.x,cargoApproach.z);
  if(!Number.isFinite(cargoApproach.y)||!isClear(cargoApproach.x,cargoApproach.z,cargoApproach.y)){
    throw new Error('No clear approach to the oval cargo');
  }
  curiosityTargets.push({id:'oval-cargo',label:'UFO Cargo Crates',tags:['signal'],
    position:cargoApproach,lookAt:point(crashRoot,0,.55,0),radius:3});

  const bench=place(crash.x-6,crash.z+3,1.8);
  const benchRoot=root(bench.x,bench.y-.2,bench.z,Math.atan2(crash.x-bench.x,crash.z-bench.z));
  for(const x of [-.76,.76]){
    box('iron',benchRoot,x,.24,0,.12,.48,.54);
    box('iron',benchRoot,x,.75,-.24,.1,1.35,.1);
  }
  for(const z of [-.18,0,.18])box('timber',benchRoot,0,.52,z,2,.09,.16);
  for(const y of [.8,1.06,1.3])box('timber',benchRoot,0,y,-.25,2,.16,.09);
  collider(benchRoot,0,.55,0,2,.95,.6);
  const seat=point(benchRoot,0,.57,0),approach=point(benchRoot,0,0,1.35);
  approach.y=getGroundHeight(approach.x,approach.z);
  if(!Number.isFinite(approach.y)||!isClear(approach.x,approach.z,approach.y))throw new Error('No clear approach to the oval bench');
  comfySpots.push({id:'oval-bench',label:'Weathered Park Bench',position:seat,approach,occupant:null});

  const board=place(center.x+rx*.76,center.z+rz*.15,1.8);
  const boardRoot=root(board.x,board.y-.2,board.z,Math.atan2(crash.x-board.x,crash.z-board.z));
  for(const x of [-.82,.82])box('timber',boardRoot,x,1,0,.14,2,.14);
  box('timber',boardRoot,0,1.35,0,1.9,1.05,.14);
  for(const [x,y,kind] of [[-.53,1.45,'paper'],[0,1.38,'paperBlue'],[.53,1.47,'paper']]){
    box(kind,boardRoot,x,y,.08,.42,.57,.02,.04*x);
    box('iron',boardRoot,x,y+.24,.095,.04,.04,.02);
  }
  collider(boardRoot,0,1,0,1.9,2,.25);
  const boardApproach=point(boardRoot,0,.08,1.6);
  boardApproach.y=getGroundHeight(boardApproach.x,boardApproach.z);
  if(!Number.isFinite(boardApproach.y)||!isClear(boardApproach.x,boardApproach.z,boardApproach.y)){
    throw new Error('No clear approach to the oval noticeboard');
  }
  curiosityTargets.push({id:'oval-noticeboard',label:'Estate Noticeboard',tags:['shade'],
    position:boardApproach,lookAt:point(boardRoot,0,1.35,0),radius:3});

  const weedPoints=[[crash.x,crash.z],[bench.x,bench.z],[board.x,board.z]];
  let fences=0;
  for(let i=0;i<12;i++){
    const angle=(i+.5)*Math.PI*2/12;
    const x=center.x+Math.cos(angle)*rx*.8,z=center.z+Math.sin(angle)*rz*.8;
    const y=valid(x,z,1.8);
    if(y===null)continue;
    reserved.push({x,z,radius:1.8});
    const tangent=Math.atan2(-rz*Math.cos(angle),-rx*Math.sin(angle));
    const fence=root(x,y-.2,z,tangent);
    for(const px of [-1.25,1.25])box('timber',fence,px,.32,0,.14,.64,.14);
    box('timber',fence,0,.48,0,2.6,.12,.12);
    collider(fence,0,.34,0,2.7,.68,.18);
    weedPoints.push([x,z]);fences++;
  }
  if(fences<4)throw new Error('Not enough clear ground for oval fencing');
  const weedGeometry=mergeGeometries([
    new THREE.PlaneGeometry(.18,.48).translate(0,.24,0),
    new THREE.PlaneGeometry(.18,.48).rotateY(Math.PI/2).translate(0,.24,0)
  ]);
  const weeds=new THREE.InstancedMesh(weedGeometry,materials.grass,weedPoints.length*3);
  materials.grass.side=THREE.DoubleSide;
  let weedCount=0;
  for(const [x,z] of weedPoints)for(const [dx,dz] of [[.7,.5],[-.65,.4],[.4,-.7]]){
    const y=getGroundHeight(x+dx,z+dz);
    if(!Number.isFinite(y))continue;
    dummy.position.set(x+dx,y-.02,z+dz);dummy.rotation.set(0,dx*2,0);dummy.scale.set(1,1,1);dummy.updateMatrix();
    weeds.setMatrixAt(weedCount++,dummy.matrix);
  }
  weeds.count=weedCount;weeds.instanceMatrix.needsUpdate=true;weeds.name='Oval weeds';hangout.add(weeds);
  for(const [kind,matrices] of shapes){
    const mesh=new THREE.InstancedMesh(unitBox,materials[kind],matrices.length);
    mesh.name=`Oval ${kind}`;matrices.forEach((matrix,index)=>mesh.setMatrixAt(index,matrix));
    mesh.instanceMatrix.needsUpdate=true;hangout.add(mesh);
  }

  const skidPositions=[];
  const skidWidths=[.25,.42,.55,.49,.7,.62,.78,.67,.9];
  const skidEdge=(index,side)=>[crash.x+Math.sin(index*1.6)*.12+side*skidWidths[index],crash.z-6+index*.8];
  for(let i=0;i<8;i++){
    const left=skidEdge(i,-1),right=skidEdge(i,1),nextLeft=skidEdge(i+1,-1),nextRight=skidEdge(i+1,1);
    for(const [x,pz] of [left,right,nextLeft,right,nextRight,nextLeft]){
      const y=getGroundHeight(x,pz);
      if(!Number.isFinite(y))throw new Error('Skid trail extends beyond the oval');
      skidPositions.push(x,y+.012,pz);
    }
  }
  const skidGeometry=new THREE.BufferGeometry();
  skidGeometry.setAttribute('position',new THREE.Float32BufferAttribute(skidPositions,3));
  skidGeometry.computeVertexNormals();
  const skid=new THREE.Mesh(skidGeometry,material('#403b32',{side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1}));
  skid.name='Oval crash skid';hangout.add(skid);
  hangout.updateMatrixWorld(true);
  return materials.trim;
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
  const ovalTrim=options.oval?buildCenterOvalHangout(group,options.oval,colliders,comfySpots,curiosityTargets):null;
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
    if(ovalTrim)ovalTrim.emissiveIntensity=.55+.15*Math.sin(elapsed*1.4);
  }
  return {group,colliders,comfySpots,curiosityTargets,update};
}
