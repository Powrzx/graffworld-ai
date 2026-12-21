import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const moduleSource=readFileSync(new URL('../src/mobile-walk-controls.js',import.meta.url));
const {createMobileWalkControls}=await import(`data:text/javascript;base64,${moduleSource.toString('base64')}`);
const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);

class Target {
  constructor(rect={left:0,top:0,width:110,height:110}){
    this.handlers={};this.rect=rect;this.style={};this.offsetWidth=42;
    this.classList={add(){},remove(){}};
  }
  addEventListener(type,handler){(this.handlers[type]??=[]).push(handler)}
  getBoundingClientRect(){return this.rect}
  dispatch(type,touches=[]){
    const event={changedTouches:touches,defaultPrevented:false,preventDefault(){this.defaultPrevented=true}};
    for(const handler of this.handlers[type]||[])handler(event);
    return event;
  }
}
const touch=(identifier,clientX,clientY)=>({identifier,clientX,clientY});
function setup(onLook=()=>{}){
  const previousWindow=globalThis.window;
  const windowTarget=new Target();globalThis.window=windowTarget;
  const canvas=new Target({left:0,top:0,width:400,height:800});
  const joystick=new Target(),nub=new Target(),jump=new Target(),action=new Target();
  const looks=[];let jumps=0,starts=0,ends=0;
  const controls=createMobileWalkControls({canvas,joystick,nub,jump,action,
    onLook:(x,y)=>{looks.push([x,y]);onLook(x,y)},onJump:()=>jumps++,
    onActionStart:()=>starts++,onActionEnd:()=>ends++});
  globalThis.window=previousWindow;
  return {windowTarget,canvas,joystick,nub,jump,action,controls,looks,
    counts:()=>({jumps,starts,ends})};
}

test('right-side touch routes look to the follow camera instead of walk rotation',()=>{
  const start=source.indexOf('    function handleMobileLook(dx,dy){');
  const end=source.indexOf('    const mobileControls=createMobileWalkControls(',start);
  assert.ok(start>=0&&end>start);
  const looks=[],camera={rotation:{set(){throw new Error('Walk rotation changed while following')}}};
  const context={THREE,camera,followCamera:{look:(x,y)=>looks.push([x,y])}};
  runInNewContext(`let cameraMode='follow',walkYaw=0,walkPitch=0;
    ${source.slice(start,end)} globalThis.look=handleMobileLook;`,context);
  const s=setup(context.look);s.controls.setEnabled(true);
  s.canvas.dispatch('touchstart',[touch(2,300,200)]);
  s.windowTarget.dispatch('touchmove',[touch(2,320,190)]);
  assert.deepEqual(looks,[[20,-10]]);
});

test('follow thumbstick requests Walk once until released if placement fails',()=>{
  const start=source.indexOf('    function updateFollowMovement(){');
  const end=source.indexOf('    const mobileVisibilityObserver=',start);
  assert.ok(start>=0&&end>start);
  const mobileControls={movement:{x:.5,y:0}},modes=[];
  const context={mobileControls,setCameraMode:mode=>modes.push(mode)};
  runInNewContext(`let followWalkAttempted=false;
    ${source.slice(start,end)} globalThis.update=updateFollowMovement;`,context);
  context.update();context.update();
  assert.deepEqual(modes,['walk']);
  mobileControls.movement.x=0;context.update();
  mobileControls.movement.x=1;context.update();
  assert.deepEqual(modes,['walk','walk']);
});

test('opening familiarity releases pointer lock and stops held camera controls',()=>{
  const start=source.indexOf('    createFamiliarityModal({onOpen:()=>{');
  const end=source.indexOf('    function setMobileDrawer(',start);
  assert.ok(start>=0&&end>start);
  let releases=0,resets=0;
  const context={createFamiliarityModal:options=>options.onOpen(),exitWalkPointerLock:()=>releases++,
    walkKeys:new Set(['KeyW']),orbitFlyKeys:new Set(['KeyA']),followLookKeys:new Set(['ArrowUp']),
    walkVelocity:new THREE.Vector3(1,2,3),orbitFlyVelocity:new THREE.Vector3(2,3,4),
    mobileControls:{reset:()=>resets++},createInteractionPrompt:()=>({}),
    createPondInteractionPrompt:()=>({}),
    createCosmicTelescopeViewfinder:()=>({}),createSculpturePlaque:()=>({})};
  runInNewContext(`let walkJumpRequested=true;${source.slice(start,end)}
    globalThis.jumpPending=()=>walkJumpRequested;`,context);
  assert.equal(releases,1);assert.equal(resets,1);
  assert.equal(context.walkKeys.size+context.orbitFlyKeys.size+context.followLookKeys.size,0);
  assert.equal(context.walkVelocity.lengthSq()+context.orbitFlyVelocity.lengthSq(),0);
  assert.equal(context.jumpPending(),false);
});

test('joystick and look track separate touches and release independently',()=>{
  const s=setup();s.controls.setEnabled(true);
  s.joystick.dispatch('touchstart',[touch(1,55,55)]);
  s.canvas.dispatch('touchstart',[touch(2,300,200)]);
  s.windowTarget.dispatch('touchmove',[touch(1,89,55),touch(2,320,190)]);
  assert.equal(s.controls.movement.x,1);
  assert.ok(Math.abs(s.controls.movement.y)<1e-10);
  assert.deepEqual(s.looks,[[20,-10]]);
  s.windowTarget.dispatch('touchend',[touch(2,320,190)]);
  assert.equal(s.controls.movement.x,1);
  s.windowTarget.dispatch('touchcancel',[touch(1,89,55)]);
  assert.equal(s.controls.movement.x,0);
  assert.equal(s.nub.style.transform,'translate(0px,0px)');
});

test('controls clamp analog input and clear held actions when disabled',()=>{
  const s=setup();s.controls.setEnabled(true);
  s.joystick.dispatch('touchstart',[touch(1,55,-200)]);
  assert.equal(s.controls.movement.y,1);
  s.action.dispatch('touchstart',[touch(3,350,700)]);
  s.jump.dispatch('touchstart',[touch(4,280,700)]);
  s.controls.setEnabled(false);
  s.windowTarget.dispatch('touchend',[touch(3,350,700)]);
  assert.equal(s.controls.movement.y,0);
  assert.deepEqual(s.counts(),{jumps:1,starts:1,ends:1});
  s.canvas.dispatch('touchstart',[touch(5,300,200)]);
  s.windowTarget.dispatch('touchmove',[touch(5,330,200)]);
  assert.deepEqual(s.looks,[]);
});

test('mobile spray paints only nearby hits and finishes its saved stroke',()=>{
  const first=source.indexOf('    function endMobileSpray(){');
  const last=source.indexOf("    renderer.domElement.addEventListener('pointerdown',event=>{\n      if(event.button!==0||!collectCoinAtEvent(event))return;",first);
  assert.ok(first>=0&&last>first);
  const hits=[{side:'east',distance:4.5},{side:'east',distance:4.51},null],painted=[];
  let time=0,finished=0;
  const context={performance:{now:()=>time},camera:{updateMatrixWorld(){}},
    renderer:{domElement:{getBoundingClientRect:()=>({left:0,top:0,width:400,height:800})}},
    graffitiHitAt:()=>hits.shift(),applySprayHit:hit=>painted.push(hit),finishSprayStroke:()=>finished++};
  runInNewContext(`let mobileSpraying=true,nextMobileSprayAt=0,sprayMode=true;
    ${source.slice(first,last)}
    globalThis.update=updateMobileSpray;globalThis.end=endMobileSpray;`,context);
  context.update();time=80;context.update();time=160;context.update();context.end();
  assert.equal(painted[0].distance,4.5);
  assert.equal(painted[1],null);
  assert.equal(painted[2],null);
  assert.equal(finished,1);
});

test('nearby use ignores the boombox itself but not an intervening wall',()=>{
  const first=source.indexOf('    function useNearbyMobileInteraction(){');
  const last=source.indexOf('    function endMobileSpray(){',first);
  assert.ok(first>=0&&last>first);
  const box={},wall={};let hits=[{object:box,distance:1}],used=0,toast='';
  const context={camera:{position:new THREE.Vector3(0,1.1,0)},shopCounterReady:false,chippyVan:null,graffShop:null,
    arcadeInteractionRadius:1.8,launderetteInteractionRadius:1.6,zineMailbox:null,
    targetAnchors:{launderetteDoor:{position:new THREE.Vector3(100,0,100)}},
    boombox:{position:new THREE.Vector3(1,0,0)},boomboxCollisionMeshes:[box],collisionMeshes:[],
    mobileInteractionPosition:new THREE.Vector3(),mobileInteractionDirection:new THREE.Vector3(),
    mobileInteractionRaycaster:{set(){},intersectObjects:()=>hits},
    toggleBoomboxAudio:()=>used++,showToast:message=>{toast=message},worldDressing:{},
    nearestEstateInteraction:()=>null,isSleeping:false,cameraMode:'walk',sculptureInstances:[]};
  runInNewContext(`${source.slice(first,last)} globalThis.use=useNearbyMobileInteraction;`,context);
  context.use();assert.equal(used,1);
  hits=[{object:wall,distance:.1},{object:box,distance:1}];
  context.use();assert.equal(used,1);
  assert.equal(toast,'NO NEARBY INTERACTION');
});

test('Graff Shop prompt and use require the front of the doorway within two units',()=>{
  const first=source.indexOf('    function nearestEstateInteraction(){');
  const last=source.indexOf('    function playZineRustle(){',first);
  const promptStart=source.indexOf('    function updateEstatePrompt(){');
  const promptEnd=source.indexOf('    function endMobileSpray(){',promptStart);
  assert.ok(first>=0&&last>first&&promptStart>=0&&promptEnd>promptStart);
  let opened=0,label=null,action=null;
  const context={THREE,worldDressing:{launderetteWash:null},zineMailbox:null,shopCounterReady:false,chippyVan:null,
    graffShop:{interactionPosition:new THREE.Vector3(5,0,0)},
    camera:{position:new THREE.Vector3(3,1.1,0)},targetAnchors:{launderetteDoor:{position:new THREE.Vector3(50,0,50)}},
    arcadeInteractionRadius:1.8,launderetteInteractionRadius:1.6,walkEyeHeight:1.1,
    isSleeping:false,cameraMode:'walk',sculptureInstances:[],soundOn:false,audioContext:null,
    pondUsePrompt:{hide(){},show(){}},
    openGraffShopMenu:()=>opened++,estateUsePrompt:{
      show:(text,handler)=>{label=text;action=handler},hide:()=>{label=null;action=null}
    }};
  runInNewContext(`${source.slice(first,last)} ${source.slice(promptStart,promptEnd)}
    globalThis.nearest=nearestEstateInteraction;globalThis.update=updateEstatePrompt;globalThis.use=useEstateInteraction;`,context);
  assert.equal(context.nearest(),'graff-shop');context.update();
  assert.equal(label,'OPEN GRAFF SHOP · [E / F]');action();assert.equal(opened,1);
  context.camera.position.x=2.9999;assert.equal(context.nearest(),null);context.use('graff-shop');assert.equal(opened,1);
  context.camera.position.x=5.01;assert.equal(context.nearest(),null);
  context.camera.position.set(5,1.1,2.0001);assert.equal(context.nearest(),null);
  context.camera.position.set(4,1.1,0);context.cameraMode='follow';assert.equal(context.nearest(),'graff-shop');
  context.cameraMode='orbit';assert.equal(context.nearest(),null);
});

test('shop prompts use the nearest front-facing hatch or counter within two units',()=>{
  const first=source.indexOf('    function nearestEstateInteraction(){');
  const last=source.indexOf('    function playZineRustle(){',first);
  const promptStart=source.indexOf('    function updateEstatePrompt(){');
  const promptEnd=source.indexOf('    function endMobileSpray(){',promptStart);
  const chippyStart=source.indexOf('    function openChippyMenu(){');
  const chippyEnd=source.indexOf('    function closeChippyMenu(){',chippyStart);
  assert.ok(first>=0&&last>first&&promptStart>=0&&promptEnd>promptStart&&chippyStart>=0&&chippyEnd>chippyStart);
  const hatch=new THREE.Object3D();hatch.position.set(10,1.76,0);hatch.updateMatrixWorld(true);
  let prompt=null,handler=null,bossmanOpened=0,chippyOpened=0,toast='';
  const context={THREE,worldDressing:{launderetteWash:null},zineMailbox:null,shopCounterReady:true,graffShop:null,
    shopCounterApproachOffset:1.6,chippyVan:{hatch,open:false},
    targetAnchors:{shop:{position:new THREE.Vector3(1.4,0,0)},launderetteDoor:{position:new THREE.Vector3(50,0,50)}},
    arcadeInteractionRadius:1.8,launderetteInteractionRadius:1.6,walkEyeHeight:1.1,
    camera:{position:new THREE.Vector3(1,1.1,0)},isSleeping:false,cameraMode:'walk',sculptureInstances:[],
    soundOn:false,audioContext:null,openBossmanMenu:()=>bossmanOpened++,
    pondUsePrompt:{hide(){},show(){}},
    showToast:value=>{toast=value},closeBossmanMenu(){},closeGraffShopMenu(){},renderChippyMenu(){},
    document:{querySelector:()=>({classList:{add(){chippyOpened++}},setAttribute(){}})},
    exitWalkPointerLock(){},
    estateUsePrompt:{show:(label,action)=>{prompt=label;handler=action},hide:()=>{prompt=null;handler=null}}};
  runInNewContext(`${source.slice(chippyStart,chippyEnd)} ${source.slice(first,last)}
    ${source.slice(promptStart,promptEnd)} globalThis.nearest=nearestEstateInteraction;
    globalThis.update=updateEstatePrompt;globalThis.use=useEstateInteraction;`,context);
  assert.equal(context.nearest(),'bossman');
  context.update();assert.equal(prompt,"OPEN BOSSMAN'S COUNTER · [E / F]");handler();
  assert.equal(bossmanOpened,1);
  context.camera.position.x=.9999;assert.equal(context.nearest(),null);
  context.camera.position.x=3.01;assert.equal(context.nearest(),null);
  context.camera.position.set(10,1.1,-2);assert.equal(context.nearest(),'chippy');
  context.update();assert.equal(prompt,'CHIPPY SHUTTERED · OPENS 5:30 PM');handler();
  assert.equal(chippyOpened,0);assert.equal(toast,prompt);
  context.chippyVan.open=true;context.update();assert.equal(prompt,'OPEN LATE-NIGHT CHIPPY · [E / F]');
  handler();assert.equal(chippyOpened,1);
  context.camera.position.z=-2.0001;assert.equal(context.nearest(),null);
  context.camera.position.z=.01;assert.equal(context.nearest(),null);
  context.camera.position.z=-1;
  context.worldDressing.vendingApproach=new THREE.Vector3(10,0,-.75);
  assert.equal(context.nearest(),'vending');
  context.worldDressing.vendingApproach.x=20;assert.equal(context.nearest(),'chippy');
  context.cameraMode='orbit';assert.equal(context.nearest(),null);
  context.cameraMode='follow';assert.equal(context.nearest(),'chippy');
  context.isSleeping=true;assert.equal(context.nearest(),null);
});

test('mobile use prioritizes the selected shop even with spray enabled',()=>{
  const first=source.indexOf('    const mobileControls=createMobileWalkControls({');
  const last=source.indexOf("    document.querySelectorAll('[data-follow-zoom]')",first);
  assert.ok(first>=0&&last>first);
  let options,interaction='bossman',sprayed=0,nearby=0;const used=[];
  const context={renderer:{domElement:{}},document:{querySelector:()=>({})},
    createMobileWalkControls:value=>{options=value;return{}},handleMobileLook(){},
    nearestEstateInteraction:()=>interaction,useEstateInteraction:value=>used.push(value),
    useNearbyMobileInteraction:()=>nearby++,updateMobileSpray:()=>sprayed++,endMobileSpray(){}};
  runInNewContext(`let sprayMode=true,mobileSpraying=false,nextMobileSprayAt=0,walkJumpRequested=false;
    ${source.slice(first,last)} globalThis.setSpray=value=>{sprayMode=value};`,context);
  options.onActionStart();interaction='chippy';options.onActionStart();
  interaction='graff-shop';options.onActionStart();
  assert.deepEqual(used,['bossman','chippy','graff-shop']);assert.equal(sprayed,0);
  interaction=null;options.onActionStart();assert.equal(sprayed,1);
  context.setSpray(false);options.onActionStart();assert.equal(nearby,1);
});

test('launderette interaction only activates within 1.6 units of its storefront',()=>{
  const first=source.indexOf('    function nearestEstateInteraction(){');
  const last=source.indexOf('    function useEstateInteraction(kind){',first);
  assert.ok(first>=0&&last>first);
  const context={worldDressing:{launderetteWash:{},phoneBox:null,vendingApproach:null,arcadeCabinet:null},
    shopCounterReady:false,chippyVan:null,graffShop:null,
    targetAnchors:{launderetteDoor:{position:new THREE.Vector3(1.6,0,0)}},
    arcadeInteractionRadius:1.8,launderetteInteractionRadius:1.6,zineMailbox:null,
    camera:{position:new THREE.Vector3(0,1.1,0)},
    isSleeping:false,cameraMode:'walk',sculptureInstances:[]};
  runInNewContext(`${source.slice(first,last)} globalThis.nearest=nearestEstateInteraction;`,context);
  assert.equal(context.nearest(),'launderette');
  context.targetAnchors.launderetteDoor.position.x=1.6001;
  assert.equal(context.nearest(),null);
});

test('cosmic garden planter prompts require close-up proximity',()=>{
  const first=source.indexOf('    function nearestEstateInteraction(){');
  const last=source.indexOf('    function useEstateInteraction(kind){',first);
  const context={worldDressing:{launderetteWash:null,phoneBox:null,vendingApproach:null,arcadeCabinet:null,
      cosmicGarden:{waterTarget:new THREE.Vector3(20,0,20),targets:[new THREE.Vector3(1.6,0,0)]}},
    shopCounterReady:false,chippyVan:null,graffShop:null,
    targetAnchors:{launderetteDoor:{position:new THREE.Vector3(30,0,30)}},
    arcadeInteractionRadius:1.8,launderetteInteractionRadius:1.6,zineMailbox:null,
    camera:{position:new THREE.Vector3(0,1.1,0)},isSleeping:false,cameraMode:'walk',sculptureInstances:[]};
  runInNewContext(`${source.slice(first,last)} globalThis.nearest=nearestEstateInteraction;`,context);
  assert.equal(context.nearest(),'garden-slot-0');
  context.worldDressing.cosmicGarden.targets[0].x=1.6001;
  assert.equal(context.nearest(),null);
});

test('sculpture plaques require 1.6-unit close-up proximity and lose to a nearer interaction',()=>{
  const first=source.indexOf('    function nearestEstateInteraction(){');
  const last=source.indexOf('    function useEstateInteraction(kind){',first);
  const target=new THREE.Vector3(1.6,0,0);
  const context={worldDressing:{launderetteWash:null},zineMailbox:null,
    shopCounterReady:false,chippyVan:null,graffShop:null,
    targetAnchors:{launderetteDoor:{position:new THREE.Vector3(30,0,30)}},
    arcadeInteractionRadius:1.8,launderetteInteractionRadius:1.6,walkEyeHeight:1.1,
    camera:{position:new THREE.Vector3(0,1.1,0)},isSleeping:false,cameraMode:'walk',
    sculptureInstances:[{recipe:{id:'sculpture-test'},plaquePosition:target}]};
  runInNewContext(`${source.slice(first,last)} globalThis.nearest=nearestEstateInteraction;`,context);
  assert.equal(context.nearest(),'sculpture:sculpture-test');
  target.x=1.6001;assert.equal(context.nearest(),null);
  target.x=1;context.worldDressing.vendingApproach=new THREE.Vector3(.5,0,0);
  assert.equal(context.nearest(),'vending');
});

test('mobile use activates a nearby sculpture plaque',()=>{
  const first=source.indexOf('    function useNearbyMobileInteraction(){');
  const last=source.indexOf('    function nearestEstateInteraction(){',first);
  let used=null;
  const context={camera:{position:new THREE.Vector3(0,1.1,0)},shopCounterReady:false,chippyVan:null,graffShop:null,
    arcadeInteractionRadius:1.8,launderetteInteractionRadius:1.6,zineMailbox:null,
    targetAnchors:{launderetteDoor:{position:new THREE.Vector3(30,0,30)}},
    boombox:{position:new THREE.Vector3(20,0,20)},boomboxCollisionMeshes:[],collisionMeshes:[],
    mobileInteractionPosition:new THREE.Vector3(),worldDressing:{},
    sculptureInstances:[{recipe:{id:'sculpture-test'},plaquePosition:new THREE.Vector3(1.6,0,0)}],
    nearestEstateInteraction:()=>'sculpture:sculpture-test',useEstateInteraction:value=>{used=value},
    toggleBoomboxAudio(){},showToast(){}};
  runInNewContext(`${source.slice(first,last)} globalThis.use=useNearbyMobileInteraction;`,context);
  context.use();assert.equal(used,'sculpture:sculpture-test');
  used=null;context.sculptureInstances[0].plaquePosition.x=1.6001;
  context.use();assert.equal(used,null);
});

test('analog walking uses the existing collision and ground checks',()=>{
  const first=source.indexOf('    function updateWalkCamera(dt){');
  const last=source.indexOf('    const {rain,rainSplashes',first);
  assert.ok(first>=0&&last>first);
  const rotationCalls=[],camera={position:new THREE.Vector3(0,1.1,0),rotation:{set(...args){rotationCalls.push(args)}}};
  let collisions=0,groundChecks=0;
  const context={THREE,camera,walkKeys:new Set(),mobileControls:{movement:{x:.5,y:.5}},
    walkForward:new THREE.Vector3(),walkRight:new THREE.Vector3(),walkMove:new THREE.Vector3(),
    walkVelocity:new THREE.Vector3(),clock:{elapsedTime:10},shopZoomUntil:0,gravityLeak:false,
    collisionRadius:.45,playerEstateBounds:null,walkRespawnPoint:null,walkRespawn:null,
    walkRespawnTarget:new THREE.Vector3(),clampPlayablePosition:()=>false,
    document:{body:{classList:{contains:()=>false}}},ladderInput:{},walkLadders:{update:()=>null},
    batterySaverEnabled:false,
    findWalkableGround:()=>{groundChecks++;return 0},
    moveWithSolidCollisions:(position,dx,dz)=>{collisions++;return {x:position.x,z:position.z+dz}}};
  runInNewContext(`let walkYaw=0,walkPitch=0,walkEyeHeight=1.1,walkBobOffset=0,
    walkGrounded=true,walkVerticalVelocity=0,walkJumpRequested=false,walkBobPhase=0,
    walkHeadSway=0,walkStepDistance=0,walkJumpPendingLanding=false,photoModeActive=false;
    ${source.slice(first,last)} globalThis.update=updateWalkCamera;`,context);
  context.update(.1);
  assert.equal(collisions,1);
  assert.ok(groundChecks>=2);
  assert.equal(camera.position.x,0);
  assert.ok(camera.position.z<0);
  assert.ok(camera.position.y>1.1&&camera.position.y<1.15);
  assert.notEqual(rotationCalls.at(-1)[2],0);
});

test('walking and running are slightly faster while analog and shop boosts remain proportional',()=>{
  const first=source.indexOf('    function updateWalkCamera(dt){');
  const last=source.indexOf('    const {rain,rainSplashes',first);
  function speed(keys,movement,shopZoomUntil=0){
    const camera={position:new THREE.Vector3(0,1.1,0),rotation:{set(){}}};
    const context={THREE,camera,walkKeys:new Set(keys),mobileControls:{movement},
      walkForward:new THREE.Vector3(),walkRight:new THREE.Vector3(),walkMove:new THREE.Vector3(),
      walkVelocity:new THREE.Vector3(),clock:{elapsedTime:10},shopZoomUntil,gravityLeak:false,
      collisionRadius:.45,playerEstateBounds:null,walkRespawnPoint:null,walkRespawn:null,
      walkRespawnTarget:new THREE.Vector3(),clampPlayablePosition:()=>false,
      document:{body:{classList:{contains:()=>false}}},ladderInput:{},walkLadders:{update:()=>null},
      batterySaverEnabled:true,footstepAudio:{playStep(){},playLanding(){}},
      getWalkFootstepSurface:()=> 'concrete',findWalkableGround:()=>0,
      moveWithSolidCollisions:(position,dx,dz)=>({x:position.x+dx,z:position.z+dz})};
    runInNewContext(`let walkYaw=0,walkPitch=0,walkEyeHeight=1.1,walkBobOffset=0,
      walkGrounded=true,walkVerticalVelocity=0,walkJumpRequested=false,walkBobPhase=0,
      walkHeadSway=0,walkStepDistance=0,walkJumpPendingLanding=false,photoModeActive=false;
      ${source.slice(first,last)} globalThis.update=updateWalkCamera;`,context);
    for(let i=0;i<20;i++)context.update(.1);
    return context.walkVelocity.length();
  }
  const walking=speed(['KeyW'],{x:0,y:0});
  const running=speed(['KeyW','ShiftRight'],{x:0,y:0});
  assert.ok(walking>=3.15&&walking<=3.45);
  assert.ok(running>=5.67&&running<=6.21);
  assert.ok(Math.abs(speed([],{x:0,y:.5})-walking*.5)<.001);
  assert.ok(Math.abs(speed(['KeyW'],{x:0,y:0},11)-8.2)<.001);
});

test('Battery Saver and Photo Mode keep walk camera bob off',()=>{
  const first=source.indexOf('    function updateWalkCamera(dt){');
  const last=source.indexOf('    const {rain,rainSplashes',first);
  for(const settings of [{batterySaverEnabled:true,photoModeActive:false},
    {batterySaverEnabled:false,photoModeActive:true}]){
    const rotationCalls=[],camera={position:new THREE.Vector3(0,1.1,0),
      rotation:{set(...args){rotationCalls.push(args)}}};
    const context={THREE,camera,walkKeys:new Set(),mobileControls:{movement:{x:0,y:1}},
      walkForward:new THREE.Vector3(),walkRight:new THREE.Vector3(),walkMove:new THREE.Vector3(),
      walkVelocity:new THREE.Vector3(),clock:{elapsedTime:10},shopZoomUntil:0,gravityLeak:false,
      collisionRadius:.45,playerEstateBounds:null,walkRespawnPoint:null,walkRespawn:null,
      walkRespawnTarget:new THREE.Vector3(),clampPlayablePosition:()=>false,
      document:{body:{classList:{contains:()=>false}}},ladderInput:{},walkLadders:{update:()=>null},
      batterySaverEnabled:settings.batterySaverEnabled,
      findWalkableGround:()=>0,moveWithSolidCollisions:(position,dx,dz)=>({x:position.x,z:position.z+dz})};
    runInNewContext(`let walkYaw=0,walkPitch=0,walkEyeHeight=1.1,walkBobOffset=0,
      walkGrounded=true,walkVerticalVelocity=0,walkJumpRequested=false,walkBobPhase=0,
      walkHeadSway=0,walkStepDistance=0,walkJumpPendingLanding=false,
      photoModeActive=${settings.photoModeActive};
      ${source.slice(first,last)} globalThis.update=updateWalkCamera;`,context);
    context.update(.1);
    assert.ok(camera.position.y<1.15);
    assert.ok(Math.abs(camera.position.y-1.1)<1e-10);
    if(settings.photoModeActive)assert.equal(rotationCalls.length,0);
    else assert.equal(rotationCalls.at(-1)[2],0);
  }
});

test('grounded strides sound while airborne movement stays silent until a jump landing',()=>{
  const first=source.indexOf('    function updateWalkCamera(dt){');
  const last=source.indexOf('    const {rain,rainSplashes',first);
  const steps=[],landings=[],camera={position:new THREE.Vector3(0,1.1,0),rotation:{set(){}}};
  const context={THREE,camera,walkKeys:new Set(),mobileControls:{movement:{x:0,y:1}},
    walkForward:new THREE.Vector3(),walkRight:new THREE.Vector3(),walkMove:new THREE.Vector3(),
    walkVelocity:new THREE.Vector3(),clock:{elapsedTime:10},shopZoomUntil:0,gravityLeak:false,
    collisionRadius:.45,playerEstateBounds:null,walkRespawnPoint:null,walkRespawn:null,
    walkRespawnTarget:new THREE.Vector3(),clampPlayablePosition:()=>false,
    document:{body:{classList:{contains:()=>false}}},ladderInput:{},walkLadders:{update:()=>null},
    batterySaverEnabled:false,footstepAudio:{playStep:(...args)=>steps.push(args),playLanding:(...args)=>landings.push(args)},
    getWalkFootstepSurface:()=> 'concrete',findWalkableGround:()=>0,
    moveWithSolidCollisions:(position,dx,dz)=>({x:position.x,z:position.z+dz})};
  runInNewContext(`let walkYaw=0,walkPitch=0,walkEyeHeight=1.1,walkBobOffset=0,
    walkGrounded=true,walkVerticalVelocity=0,walkJumpRequested=false,walkBobPhase=0,
    walkHeadSway=0,walkStepDistance=0,walkJumpPendingLanding=false,photoModeActive=false;
    ${source.slice(first,last)} globalThis.update=updateWalkCamera;
    globalThis.jump=()=>{walkJumpRequested=true};globalThis.grounded=()=>walkGrounded;`,context);
  for(let i=0;i<24;i++)context.update(.1);
  assert.ok(steps.length>=2);
  const stepsBeforeJump=steps.length;
  context.jump();context.update(.1);
  for(let i=0;i<20&&!context.grounded();i++)context.update(.1);
  assert.equal(landings.length,1);
  assert.equal(steps.length,stepsBeforeJump);
});

test('walk-mode ground failsafe smoothly returns a fallen player to the central spawn',()=>{
  const first=source.indexOf('    function updateWalkCamera(dt){');
  const last=source.indexOf('    const {rain,rainSplashes',first);
  const camera={position:new THREE.Vector3(35,-20,-42),rotation:{set(){}}};
  const context={THREE,camera,walkKeys:new Set(),mobileControls:{movement:{x:0,y:0}},
    walkForward:new THREE.Vector3(),walkRight:new THREE.Vector3(),walkMove:new THREE.Vector3(),
    walkVelocity:new THREE.Vector3(2,0,3),clock:{elapsedTime:10},shopZoomUntil:0,gravityLeak:false,
    collisionRadius:.45,playerEstateBounds:null,walkRespawnPoint:{x:0,y:0,z:21},
    walkRespawn:null,walkRespawnTarget:new THREE.Vector3(),clampPlayablePosition:()=>false,
    document:{body:{classList:{contains:()=>false}}},ladderInput:{},walkLadders:{update:()=>null},
    batterySaverEnabled:false};
  runInNewContext(`let walkYaw=0,walkPitch=0,walkEyeHeight=1.1,walkBobOffset=0,
    walkGrounded=false,walkVerticalVelocity=-10,walkJumpRequested=false,walkBobPhase=0,
    walkHeadSway=0,walkStepDistance=0,walkJumpPendingLanding=false,photoModeActive=false;
    ${source.slice(first,last)} globalThis.update=updateWalkCamera;
    globalThis.respawnState=()=>({active:!!walkRespawn,target:walkRespawnTarget.toArray()});`,context);
  context.update(.016);
  assert.ok(context.respawnState().active);
  assert.equal(context.respawnState().target[1],1.1);
  assert.deepEqual(Array.from(context.walkVelocity.toArray()),[0,0,0]);
  context.update(.16);assert.ok(camera.position.y>-20&&camera.position.y<1.1);
  context.update(.16);
  assert.equal(context.respawnState().active,false);
  assert.ok(Math.abs(camera.position.x)<1e-10&&Math.abs(camera.position.y-1.1)<1e-10&&
    Math.abs(camera.position.z-21)<1e-10);
});
