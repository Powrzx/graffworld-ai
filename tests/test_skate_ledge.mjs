import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const start=source.indexOf('    function skateDismountAt(');
const end=source.indexOf('    window.getWorldState=',start);
assert.ok(start>=0&&end>start,'skate ride functions exist');

function createRide(){
  const context={};
  runInNewContext(`
    class Vector3 {
      constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z}
      clone(){return new Vector3(this.x,this.y,this.z)}
      copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this}
      lerpVectors(a,b,t){this.x=a.x+(b.x-a.x)*t;this.y=a.y+(b.y-a.y)*t;this.z=a.z+(b.z-a.z)*t;return this}
    }
    const THREE={Vector3,MathUtils:{
      clamp:(n,min,max)=>Math.max(min,Math.min(max,n)),
      smoothstep:(n,min,max)=>{const t=Math.max(0,Math.min(1,(n-min)/(max-min)));return t*t*(3-2*t)}
    }};
    const skateLedge={board:{position:new Vector3(),rotation:{y:0}},deckHeight:.242,lane:{minZ:-10,maxZ:10},
      wheels:[{rotateY(){}},{rotateY(){}},{rotateY(){}},{rotateY(){}}]};
    const character={position:new Vector3(),rotation:{y:0}},characterHeight=1.15;
    const needs={energy:90,wonder:90,joy:50},thoughtBubble={style:{}};
    let skateRide=null,gravityLeak=null,nextAlienDecisionAt=0,alienDecisionTarget=null;
    let blocked=false,landing=true;
    const logs=[];
    function findWalkableGround(){return 0}
    function isOpenGroundSpot(){return landing}
    function hasSolidCollision(x,z,dx,dz){return blocked&&dx===0&&dz!==0}
    function playAlienAnimation(){}
    function changeNeed(key,value){needs[key]+=value}
    function renderNeeds(){}
    function saveNeeds(){}
    function log(message){logs.push(message)}
    function showToast(){}
    ${source.slice(start,end)}
    globalThis.ride={
      route:findSkateRoute,start:startSkateRide,step:updateSkateRide,
      block:()=>{blocked=true},landing:value=>{landing=value},
      state:()=>({ride:skateRide,position:character.position,board:skateLedge.board.position,joy:needs.joy,logs})
    };
  `,context);
  return context.ride;
}

test('a clear lane completes the ride and rewards Blip',()=>{
  const ride=createRide();
  assert.ok(ride.route());
  assert.equal(ride.start(0),true);
  for(let i=0;i<200&&ride.state().ride;i++)ride.step(.05,i*.05);
  const state=ride.state();
  assert.equal(state.ride,null);
  assert.equal(state.joy,60);
  assert.equal(state.logs.length,1);
  assert.equal(state.position.y,0);
  assert.ok(Math.abs(state.board.z)>=3);
});

test('a newly blocked route stops and dismounts without a false reward',()=>{
  const ride=createRide();
  assert.equal(ride.start(0),true);
  for(let i=0;i<=19;i++)ride.step(.05,i*.05);
  ride.block();
  for(let i=20;i<100&&ride.state().ride;i++)ride.step(.05,i*.05);
  const state=ride.state();
  assert.equal(state.ride,null);
  assert.equal(state.joy,50);
  assert.equal(state.logs.length,0);
  assert.equal(state.position.y,0);
  assert.ok(Math.abs(state.board.z)<1);
});

test('no safe landing keeps Blip on the board until space is clear',()=>{
  const ride=createRide();
  assert.equal(ride.start(0),true);
  for(let i=0;i<=19;i++)ride.step(.05,i*.05);
  ride.block();ride.landing(false);
  ride.step(.05,1);ride.step(.05,5);
  assert.equal(ride.state().ride.phase,'dismount');
  assert.equal(ride.state().position.y,.242);
  ride.landing(true);
  for(let i=101;i<130&&ride.state().ride;i++)ride.step(.05,i*.05);
  assert.equal(ride.state().ride,null);
  assert.equal(ride.state().position.y,0);
});
