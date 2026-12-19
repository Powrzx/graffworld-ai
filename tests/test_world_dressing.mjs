import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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

function makeRoadFixture(){
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(294,240),new THREE.MeshBasicMaterial());
  ground.rotation.x=-Math.PI/2;ground.position.y=.044;ground.updateMatrixWorld(true);
  const dressing=createWorldDressing(new THREE.Scene(),{bounds,groundSurfaces:[ground]});
  dressing.group.updateMatrixWorld(true);
  return {ground,dressing,road:dressing.roadNetwork};
}

test('street props are grounded, avoid the main pavement, and register usable collision and curiosity zones',()=>{
  const {ground,dressing,road}=makeRoadFixture();
  const collision=createCharacterCollision(THREE,()=>{},()=>0);
  collision.registerGroundModel(ground);collision.registerGroundHeightProvider(road.groundHeight);
  const zones=createWorldZoneRegistry(THREE);
  registerWorldDressingInteractions(dressing,collision.registerCollisionModel,zones);
  assert.deepEqual(zones.all().map(zone=>zone.id),['phone-box','vending-machine']);
  assert.equal(collision.collisionMeshes.length,2);
  for(const [index,target] of dressing.curiosityTargets.entries()){
    const collider=dressing.colliders[index],box=new THREE.Box3().setFromObject(collider);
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
    assert.equal(zones.all()[index].position(),target.position);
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
  const {roadNetwork:road}=createWorldDressing(new THREE.Scene(),{bounds,groundSurfaces:[ground]});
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
