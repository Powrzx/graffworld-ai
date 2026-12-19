import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const start=source.indexOf('    function skateDismountAt(');
const end=source.indexOf('    window.getWorldState=',start);
assert.ok(start>=0&&end>start,'skate ride functions exist');

test('skate streetlamp turns on with the night blend and scene brightness',()=>{
  const first=source.indexOf('    function updateSkateAreaLighting(){');
  const last=source.indexOf('    let busStop=',first);
  assert.ok(first>=0&&last>first);
  const context={};
  runInNewContext(`
    let skateArea={spotlight:{},fillLight:{},glow:{}},nightBlend=0,brightness=1;
    function sceneBrightness(){return brightness}
    ${source.slice(first,last)}
    globalThis.lighting=(night,level)=>{
      nightBlend=night;brightness=level;updateSkateAreaLighting();
      return [skateArea.spotlight.intensity,skateArea.fillLight.intensity,skateArea.glow.emissiveIntensity];
    };
  `,context);
  assert.deepEqual(Array.from(context.lighting(0,1)),[0,0,0]);
  assert.deepEqual(Array.from(context.lighting(.4,1)),[30,3.2,.8]);
  assert.deepEqual(Array.from(context.lighting(1,.5)),[37.5,4,2]);
});

function createRide(){
  const context={};
  runInNewContext(`
    class Vector3 {
      constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z}
      set(x,y,z){this.x=x;this.y=y;this.z=z;return this}
      clone(){return new Vector3(this.x,this.y,this.z)}
      copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this}
      lerpVectors(a,b,t){this.x=a.x+(b.x-a.x)*t;this.y=a.y+(b.y-a.y)*t;this.z=a.z+(b.z-a.z)*t;return this}
    }
    const THREE={Vector3,MathUtils:{
      clamp:(n,min,max)=>Math.max(min,Math.min(max,n)),
      lerp:(a,b,t)=>a+(b-a)*t,
      smoothstep:(n,min,max)=>{const t=Math.max(0,Math.min(1,(n-min)/(max-min)));return t*t*(3-2*t)}
    }};
    const skateLedge={board:{position:new Vector3(),rotation:{x:0,y:0}},deckHeight:.242,lane:{minZ:-10,maxZ:10},
      wheels:[{rotateY(){}},{rotateY(){}},{rotateY(){}},{rotateY(){}}]};
    const halfpipe={center:new Vector3(0,0,8),approach:new Vector3(2.65,0,8),groundY:0,
      curveStart:.85,curveRadius:1.195,lipHeight:.005};
    const skateArea={funboxCenter:new Vector3(3,0,9),railCenter:new Vector3(6,0,9),funbox:{},rail:{},
      sparks:{visible:false,position:new Vector3(),children:[{position:new Vector3()}]}};
    const character={position:new Vector3(),rotation:{y:0}},characterHeight=1.15;
    const characterMotion={rotation:{x:0}},companions=[];
    const needs={energy:90,wonder:90,joy:50},thoughtBubble={style:{}};
    let skateRide=null,gravityLeak=null,nextAlienDecisionAt=0,alienDecisionTarget=null;
    let blocked=false,landing=true;
    const logs=[];
    function findWalkableGround(){return 0}
    function isOpenGroundSpot(){return landing}
    function hasSolidCollision(x,z,dx,dz){return blocked&&dz!==0}
    function playAlienAnimation(){}
    function changeNeed(key,value){needs[key]+=value}
    function renderNeeds(){}
    function saveNeeds(){}
    function log(message){logs.push(message)}
    function showToast(){}
    ${source.slice(start,end)}
    globalThis.ride={
      route:findSkateRoute,surface:halfpipeSurface,start:startSkateRide,step:updateSkateRide,
      block:(value=true)=>{blocked=value},landing:value=>{landing=value},
      state:()=>({ride:skateRide,position:character.position,board:skateLedge.board.position,
        pitch:skateLedge.board.rotation.x,blipPitch:characterMotion.rotation.x,
        sparks:skateArea.sparks.visible,joy:needs.joy,logs})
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

test('halfpipe ride follows both curved transitions and returns to a safe landing',()=>{
  const ride=createRide(),phases=new Set(),pitches=[];
  assert.equal(ride.start(0,'halfpipe'),true);
  for(let i=0;i<800&&ride.state().ride;i++){
    ride.step(.05,i*.05);
    const state=ride.state();
    if(state.ride)phases.add(state.ride.phase);
    if(state.ride?.phase==='ramp')pitches.push([state.pitch,state.blipPitch,state.board.y]);
  }
  const state=ride.state();
  for(const phase of ['transfer','ramp-in','ramp','ramp-out','dismount'])assert.ok(phases.has(phase),phase);
  assert.ok(pitches.some(([pitch,,height])=>pitch>.2&&height>.2));
  assert.ok(pitches.some(([pitch,,height])=>pitch<-.2&&height>.2));
  assert.ok(pitches.every(([pitch,blipPitch])=>pitch===blipPitch));
  assert.equal(state.ride,null);
  assert.equal(state.position.y,0);
  assert.equal(state.joy,60);
  assert.match(state.logs[0],/halfpipe/);
});

test('halfpipe floor stays level and joins both ramps smoothly',()=>{
  const ride=createRide();
  for(const offset of [-.85,-.4,0,.4,.85]){
    const {height,pitch}=ride.surface(8+offset);
    assert.ok(Math.abs(height)<1e-12);
    assert.ok(Math.abs(pitch)<1e-12);
  }
  for(const side of [-1,1]){
    const seam=ride.surface(8+side*(.85+.001));
    const transition=ride.surface(8+side*(.85+.1));
    const curveHeight=1.2-Math.sqrt(1.195**2-.1**2);
    assert.ok(seam.height>0&&seam.height<.00001);
    assert.ok(Math.abs(seam.pitch)<.005);
    assert.ok(Math.abs(transition.height-curveHeight)<1e-12);
    assert.ok(Math.sign(transition.pitch)===-side);
  }
});

test('an obstructed transfer ends safely without a halfpipe reward',()=>{
  const ride=createRide();
  assert.equal(ride.start(0,'halfpipe'),true);
  for(let i=0;i<=19;i++)ride.step(.05,i*.05);
  ride.block();
  for(let i=20;i<100&&ride.state().ride;i++)ride.step(.05,i*.05);
  assert.equal(ride.state().ride,null);
  assert.equal(ride.state().joy,50);
  assert.equal(ride.state().logs.length,0);
});

test('funbox ride climbs the bank, ollies, and lands',()=>{
  const ride=createRide(),heights=[],pitches=[];
  assert.equal(ride.start(0,'funbox'),true);
  for(let i=0;i<800&&ride.state().ride;i++){
    ride.step(.05,i*.05);
    if(ride.state().ride?.phase==='trick'){
      heights.push(ride.state().board.y);pitches.push(ride.state().pitch);
    }
  }
  assert.ok(Math.max(...heights)>.8);
  assert.ok(pitches.some(pitch=>pitch>.1)&&pitches.some(pitch=>pitch<-.1));
  assert.equal(ride.state().ride,null);
  assert.equal(ride.state().position.y,0);
  assert.equal(ride.state().joy,60);
  assert.match(ride.state().logs[0],/ollie/);
});

test('rail grind shows sparks and pauses safely for a new obstacle',()=>{
  const ride=createRide();
  assert.equal(ride.start(0,'rail'),true);
  let time=0,sawSparks=false,paused=false;
  for(let i=0;i<800&&ride.state().ride;i++){
    time=i*.05;
    ride.step(.05,time);
    const state=ride.state();
    if(state.sparks&&!paused){
      sawSparks=true;paused=true;
      const z=state.board.z,elapsed=state.ride.elapsed;
      ride.block();ride.step(.05,time+.05);
      assert.equal(ride.state().board.z,z);
      assert.equal(ride.state().ride.elapsed,elapsed);
      assert.equal(ride.state().sparks,false);
      ride.block(false);
    }
  }
  assert.ok(sawSparks);
  assert.equal(ride.state().ride,null);
  assert.equal(ride.state().sparks,false);
  assert.equal(ride.state().position.y,0);
  assert.equal(ride.state().joy,60);
  assert.match(ride.state().logs[0],/flatbar/);
});

test('crate lookout lifts Binx to the top and returns to the ground',()=>{
  const first=source.indexOf('    function updateBinxLedgeVisit(');
  const last=source.indexOf('    let companionRaycastFrame=',first);
  assert.ok(first>=0&&last>first);
  const context={};
  runInNewContext(`
    class Vector3 {
      constructor(x,y,z){this.x=x;this.y=y;this.z=z}
      copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this}
      lerpVectors(a,b,t){this.x=a.x+(b.x-a.x)*t;this.y=a.y+(b.y-a.y)*t;this.z=a.z+(b.z-a.z)*t;return this}
    }
    const THREE={MathUtils:{
      clamp:(n,min,max)=>Math.max(min,Math.min(max,n)),
      smoothstep:(n,min,max)=>{const t=Math.max(0,Math.min(1,(n-min)/(max-min)));return t*t*(3-2*t)}
    }};
    const companion={actor:{position:new Vector3(1.1,0,0)},model:{},mode:'ledge-watch',
      ledgeVisit:{phase:'up',kind:'crate',started:0,start:new Vector3(1.1,0,0),lookout:new Vector3(0,.56,0)}};
    const catTargetHeight=.42;
    function isOpenGroundSpot(){return true}
    function setCompanionBubble(){}
    function updateCompanionPose(){}
    function normalizeCharacter(){}
    function setCompanionTarget(c,target,mode){c.mode=mode}
    ${source.slice(first,last)}
    globalThis.perch={step:time=>updateBinxLedgeVisit(companion,.05,time),companion};
  `,context);
  const {perch}=context;
  perch.step(.9);
  assert.equal(perch.companion.ledgeVisit.phase,'watch');
  assert.ok(Math.abs(perch.companion.actor.position.y-.56)<1e-12);
  perch.step(8.9);
  assert.equal(perch.companion.ledgeVisit.phase,'down');
  perch.step(9.81);
  assert.equal(perch.companion.ledgeVisit,null);
  assert.ok(Math.abs(perch.companion.actor.position.y)<1e-12);
  assert.equal(perch.companion.mode,'wander');
});
