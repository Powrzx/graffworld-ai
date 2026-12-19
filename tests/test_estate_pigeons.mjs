import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
const source=readFileSync(new URL('../src/estate-pigeons.js',import.meta.url));
const {createEstatePigeons}=await import(`data:text/javascript;base64,${source.toString('base64')}`);

function setup(overrides={}){
  const world=new THREE.Group(),sounds=[],observations=[],finished=[];
  const homes=[0,30].map(x=>({
    name:String(x),center:new THREE.Vector3(x,0,0),
    perches:[new THREE.Vector3(x,3,0),new THREE.Vector3(x,3,1),new THREE.Vector3(x,3,2)],
    roosts:[new THREE.Vector3(x,5,0),new THREE.Vector3(x,5,1),new THREE.Vector3(x,5,2)]
  }));
  const flock=createEstatePigeons({THREE,world,homes,findWalkableGround:()=>0,isOpenGroundSpot:()=>true,
    onFlutter:position=>sounds.push(position.clone()),onBlipObservation:position=>observations.push(position.clone()),
    random:()=>0,...overrides});
  const options={night:false,player:null,blip:null,football:null,cats:[],canStalk:false,blipAvailable:false,
    chooseCatTarget:(cat,position)=>position.clone(),
    startStalk:(cat,target)=>{cat.mode='pigeon-stalk';cat.target=target},
    finishStalk:(cat,position,watch)=>{finished.push(watch);cat.mode=watch?'pigeon-watch':'wander';cat.target=null}};
  return {flock,world,sounds,observations,finished,options,step:(time,dt=0)=>flock.update(dt,time,options)};
}

test('places five birds in two groups and reports invalid ground without partial placement',()=>{
  const s=setup();s.flock.initialize();
  assert.equal(s.world.children.length,5);
  assert.equal(s.flock.birds.filter(b=>b.group.position.x<15).length,3);
  assert.equal(new Set(s.flock.birds.slice(0,3).map(b=>b.roost.z)).size,3);
  const failed=setup({findWalkableGround:()=>null});
  assert.throws(()=>failed.flock.initialize(),/No clear ground/);
  assert.equal(failed.world.children.length,0);
});

test('birds fly to separate night roosts and return to the ground during the day',()=>{
  const s=setup();s.flock.initialize();s.options.night=true;
  for(let i=0;i<240;i++)s.step(i*.05,.05);
  for(const bird of s.flock.birds){
    assert.equal(bird.state,'roost');
    assert.ok(bird.group.position.distanceTo(bird.roost)<.001);
  }
  s.options.night=false;
  for(let i=240;i<480;i++)s.step(i*.05,.05);
  assert.ok(s.flock.birds.every(bird=>bird.state==='ground'&&Math.abs(bird.group.position.y)<.001));
});

test('player, Blip and football each scatter nearby birds',()=>{
  for(const threat of ['player','blip','football']){
    const s=setup();s.flock.initialize();const bird=s.flock.birds[0];
    s.options[threat]=bird.group.position.clone();
    s.step(1,.05);
    assert.equal(bird.state,'flight',threat);
    assert.ok(s.sounds.length>0);
  }
});

test('a loud nearby event scatters the flock toward safe perches',()=>{
  const s=setup();s.flock.initialize();
  const bird=s.flock.birds[0],position=bird.group.position.clone();
  assert.equal(s.flock.scatterNear(position,1,.5),1);
  assert.equal(bird.state,'flight');
  assert.equal(s.sounds.length,1);
});

test('a player approaching a night roost startles a bird to another perch',()=>{
  const s=setup();s.flock.initialize();s.options.night=true;
  for(let i=0;i<240;i++)s.step(i*.05,.05);
  const bird=s.flock.birds[0];
  s.options.player=bird.group.position.clone().add(new THREE.Vector3(0,1.5,0));
  s.step(12,.05);
  assert.equal(bird.state,'flight');
  assert.equal(bird.flight.kind,'roost');
  assert.ok(bird.flight.destination.distanceTo(bird.flight.start)>1);
});

test('a stalking cat sends the bird to a perch and watches it',()=>{
  const s=setup();s.flock.initialize();const bird=s.flock.birds[0];
  const cat={loaded:true,mode:'wander',target:null,actor:{position:bird.group.position.clone().add(new THREE.Vector3(4,0,0))}};
  s.options.cats=[cat];s.options.canStalk=true;s.step(22);
  assert.equal(cat.mode,'pigeon-stalk');assert.equal(bird.stalkedBy,cat);
  cat.actor.position.copy(bird.group.position).add(new THREE.Vector3(.9,0,0));s.step(23);
  assert.equal(bird.state,'flight');assert.equal(bird.flight.kind,'perch');
  assert.deepEqual(s.finished,[true]);assert.equal(cat.mode,'pigeon-watch');
});

test('a coordinated chippy scene can invite Binx to stalk without bypassing the normal checks',()=>{
  const s=setup();s.flock.initialize();const bird=s.flock.birds[0];
  const cat={loaded:true,mode:'wander',target:null,actor:{position:bird.group.position.clone().add(new THREE.Vector3(4,0,0))}};
  s.options.cats=[cat];s.options.canStalk=false;s.options.coordinatedCat=cat;s.step(5);
  assert.equal(cat.mode,'wander');
  s.options.canStalk=true;s.step(6);
  assert.equal(cat.mode,'pigeon-stalk');
});

test('stalking releases its bird when higher-priority activity interrupts it',()=>{
  for(const interruption of ['mode','disabled']){
    const s=setup();s.flock.initialize();const bird=s.flock.birds[0];
    const cat={loaded:true,mode:'wander',target:null,actor:{position:bird.group.position.clone().add(new THREE.Vector3(4,0,0))}};
    s.options.cats=[cat];s.options.canStalk=true;s.step(22);
    if(interruption==='mode')cat.mode='food-rush';else s.options.canStalk=false;
    s.step(23);
    assert.equal(bird.stalkedBy,null);
    assert.equal(cat.mode,interruption==='mode'?'food-rush':'wander');
  }
});

test('Blip observes nearby birds only when available, with a cooldown',()=>{
  const s=setup();s.flock.initialize();const bird=s.flock.birds[0];
  s.options.blip=bird.group.position.clone().add(new THREE.Vector3(2,0,0));
  s.step(30);assert.equal(s.observations.length,0);
  s.options.blipAvailable=true;s.step(31);assert.equal(s.observations.length,1);
  s.step(60);assert.equal(s.observations.length,1);
  s.step(121);assert.equal(s.observations.length,2);
});

test('a pigeon observation is logged and saved once in Earth Research',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('    function observePigeons('),end=html.indexOf('    function initializeEstatePigeons(',start);
  assert.ok(start>=0&&end>start);
  const calls={diary:[],saves:0,renders:0,files:0};
  const context={calls,Date,earthResearch:[],pigeonCuriosityUntil:0,
    pigeonCuriosityTarget:{copy(position){this.position=position}},thoughtBubble:{style:{}},
    log:text=>calls.diary.push(text),saveEarthResearch:()=>calls.saves++,
    renderEarthResearch:()=>calls.renders++,postFileSave:()=>{calls.files++}};
  runInNewContext(`${html.slice(start,end)}\nobservePigeons({x:1,y:0,z:2},10);observePigeons({x:1,y:0,z:2},120);`,context);
  assert.equal(context.earthResearch.length,1);
  assert.equal(context.earthResearch[0].source,'pigeon-observation');
  assert.match(calls.diary[0],/grey pavement birds/i);
  assert.equal(calls.diary.length,2);
  assert.deepEqual({saves:calls.saves,renders:calls.renders,files:calls.files},{saves:1,renders:1,files:1});
});
