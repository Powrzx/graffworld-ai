import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
const source=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {createPlayerPlacement}=await import(`data:text/javascript;base64,${source.toString('base64')}`);

function setup(){
  const scene=new THREE.Scene(),ground=new THREE.Mesh(new THREE.BoxGeometry(20,.2,20),
    new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  ground.position.y=-.1;scene.add(ground);
  const surfaces=[ground],collisions=[ground],viewObstacles=[];
  const bounds=new THREE.Box3(new THREE.Vector3(-9,0,-9),new THREE.Vector3(9,0,9));
  const allowed=new Set([ground]);
  function box(x,y,z,w,h,d){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),ground.material);
    mesh.position.set(x,y,z);scene.add(mesh);scene.updateMatrixWorld(true);
    surfaces.push(mesh);collisions.push(mesh);return mesh;
  }
  scene.updateMatrixWorld(true);
  const placement=createPlayerPlacement({THREE,staticWalkableMeshes:surfaces,collisionMeshes:collisions,
    getBounds:()=>bounds,isWalkableSurface:object=>allowed.has(object),
    getViewObstacles:()=>viewObstacles,
    isClear:(x,z)=>Math.hypot(x-4,z-4)>.6});
  return {placement,box,allowed,collisions,viewObstacles};
}

test('drops vertically onto ground from above and clamps to estate boundaries',()=>{
  const {placement}=setup();
  const direct=placement.find(2,3,80),clamped=placement.find(100,2,80);
  assert.equal(direct.x,2);assert.equal(direct.z,3);assert.ok(Math.abs(direct.y)<1e-7);
  assert.equal(clamped.x,9);assert.equal(clamped.z,2);assert.ok(Math.abs(clamped.y)<1e-7);
});

test('nudges away from roofs and other blocked positions',()=>{
  const {placement,box}=setup();
  box(0,1,0,2,2,2);
  const roof=placement.find(0,0,10,3);
  assert.ok(roof&&Math.hypot(roof.x,roof.z)>1);
  assert.ok(Math.abs(roof.y)<1e-7);
  const tree=placement.find(4,4,10,3);
  assert.ok(tree&&Math.hypot(tree.x-4,tree.z-4)>.6);
});

test('startup views turn away from nearby walls and tree obstacles',()=>{
  const {placement,box,collisions,viewObstacles}=setup(),position={x:0,y:0,z:0};
  assert.equal(placement.findClearView(position,1.1,0),0);
  const wall=box(0,1.5,-2,5,3,.2);
  const yaw=placement.findClearView(position,1.1,0);
  assert.notEqual(yaw,null);assert.notEqual(yaw,0);
  const raycaster=new THREE.Raycaster(new THREE.Vector3(0,1.1,0),
    new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw)),0,6);
  assert.equal(raycaster.intersectObject(wall,false).length,0);
  const tree=box(0,1.5,2,2,3,.2);
  collisions.splice(collisions.indexOf(tree),1);viewObstacles.push(tree);
  const awayFromTree=placement.findClearView(position,1.1,Math.PI);
  assert.notEqual(awayFromTree,null);assert.notEqual(awayFromTree,Math.PI);
});

test('a viewpoint enclosed by walls is not selected',()=>{
  const {placement,box}=setup();
  box(0,1.5,-2,5,3,.2);box(0,1.5,2,5,3,.2);
  box(-2,1.5,0,.2,3,5);box(2,1.5,0,.2,3,5);
  assert.equal(placement.findClearView({x:0,y:0,z:0},1.1,0),null);
});

test('switching to walk preserves horizontal facing and does not teleport on failure',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('    function setCameraMode(mode){');
  const end=html.indexOf('    let activeMobileDrawer=',start);
  assert.ok(start>=0&&end>start);
  const camera=new THREE.PerspectiveCamera();
  camera.position.set(2,25,3);camera.rotation.set(.3,1.2,0,'YXZ');
  let clear=true,toast='';
  const context={THREE,camera,cameraMode:'orbit',cameraUserInteracted:false,walkYaw:0,walkPitch:0,
    walkEyeHeight:1.1,walkGrounded:false,walkJumpRequested:false,walkVerticalVelocity:0,walkBobOffset:0,walkRespawnPoint:null,
    draggingWalkLook:false,navigationReady:true,orbitLookDirection:new THREE.Vector3(),
    orbitLookEuler:new THREE.Euler(0,0,0,'YXZ'),playerPlacement:{find:(x,z,y)=>clear?{x,y:2,z}:null},
    exitWalkPointerLock(){},walkLadders:{reset(){}},walkKeys:new Set(),orbitFlyKeys:new Set(),followLookKeys:new Set(),
    followTarget:null,followWalkAttempted:false,
    walkVelocity:new THREE.Vector3(),orbitFlyVelocity:new THREE.Vector3(),
    document:{querySelectorAll:()=>[],querySelector:()=>({textContent:''}),body:{classList:{add(){},remove(){}}}},
    renderer:{domElement:{focus(){},classList:{remove(){}}}},controls:{},sprayMode:false,
    cameraHint:{},syncMobileControls(){},matchMedia:()=>({matches:false}),console,
    showToast:message=>{toast=message}};
  runInNewContext(`${html.slice(start,end)} globalThis.setMode=setCameraMode;`,context);
  context.setMode('walk');
  assert.equal(context.cameraMode,'walk');assert.deepEqual(camera.position.toArray(),[2,3.1,3]);
  assert.ok(Math.abs(context.walkYaw-1.2)<1e-10);
  context.cameraMode='orbit';camera.position.set(7,25,8);clear=false;
  const before=camera.position.clone();
  const originalError=console.error;
  try{console.error=()=>{};context.setMode('walk')}
  finally{console.error=originalError}
  assert.equal(context.cameraMode,'orbit');assert.deepEqual(camera.position,before);
  assert.equal(toast,'NO SAFE WALKABLE GROUND NEARBY');
});

test('rejects overhead obstructions and locations without ground',()=>{
  const {placement,box}=setup();
  box(0,1.3,0,2,.2,2);
  assert.equal(placement.find(0,0,.8,0),null);
  assert.equal(placement.find(0,0,-1,0),null);
});

test('startup selects a different valid spot and does not override an interacted camera',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('    function initializePlayerSpawn(){');
  const end=html.indexOf('    function setCameraMode(mode){',start);
  assert.ok(start>=0&&end>start);
  const values=new Map([['underpassPlayerSpawn','south']]);
  const camera={position:new THREE.Vector3(0,34,58)};
  const controls={target:new THREE.Vector3(0,.6,-6),update(){}};
  const context={THREE,camera,controls,initialCameraPosition:camera.position.clone(),
    initialCameraTarget:controls.target.clone(),cameraUserInteracted:false,cameraMode:'orbit',
    walkEyeHeight:1.1,skateArea:null,shopCounterReady:false,targetAnchors:{shop:{}},
    treeShadeAnchor:null,chippyVan:null,sessionStorage:{getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)},
    playerPlacement:{find:(x,z)=>({x,y:0,z}),findClearView:()=>Math.PI/2},console,showToast(){}};
  runInNewContext(`${html.slice(start,end)} globalThis.initialize=initializePlayerSpawn;`,context);
  context.initialize();
  assert.notEqual(values.get('underpassPlayerSpawn'),'south');
  assert.equal(camera.position.y,1.1);
  assert.ok(controls.target.x<camera.position.x);
  const position=camera.position.clone();
  context.cameraUserInteracted=true;context.initialize();
  assert.deepEqual(camera.position,position);
  context.cameraUserInteracted=false;
  camera.position.copy(context.initialCameraPosition);controls.target.copy(context.initialCameraTarget);
  context.sessionStorage={getItem(){throw new Error('unavailable')},setItem(){throw new Error('unavailable')}};
  context.console={warn(){}};
  context.initialize();
  assert.equal(camera.position.y,1.1);
  camera.position.copy(context.initialCameraPosition);controls.target.copy(context.initialCameraTarget);
  context.playerPlacement.findClearView=point=>point.z===-21?0:null;
  context.initialize();
  assert.equal(camera.position.z,-21);
});
