import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
const ladderSource=readFileSync(new URL('../src/walk-ladders.js',import.meta.url));
const {createWalkLadders}=await import(`data:text/javascript;base64,${ladderSource.toString('base64')}`);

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
