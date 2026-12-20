import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
const followSource=readFileSync(new URL('../src/follow-camera.js',import.meta.url));
const {createFollowCamera}=await import(`data:text/javascript;base64,${followSource.toString('base64')}`);

function section(start,end){
  const first=source.indexOf(start),last=source.indexOf(end,first);
  assert.ok(first>=0&&last>first);
  return source.slice(first,last);
}

function createCameraInput(){
  const listeners={};
  class HTMLElement {matches(){return false}closest(){return this.inControls?this:null}}
  const dialogs={'#blipDialog':{open:false},'#earthFamiliarityModal':{open:false}};
  const document={
    pointerLockElement:null,
    body:{classList:{contains:()=>false}},
    addEventListener:(type,handler)=>{listeners[type]=handler},
    querySelector:selector=>dialogs[selector]||null
  };
  const canvas={
    addEventListener:(type,handler)=>{listeners[`canvas:${type}`]=handler},
    focus(){},
    requestPointerLock(){document.pointerLockElement=this;requests++;return Promise.resolve()}
  };
  document.exitPointerLock=()=>{document.pointerLockElement=null};
  let requests=0;
  const camera=new THREE.PerspectiveCamera();
  camera.position.set(1,2,3);
  const controls={target:new THREE.Vector3(1,2,-7),update(){camera.lookAt(this.target)}};
  controls.update();
  const looks=[];let cycles=0;
  const context={THREE,document,renderer:{domElement:canvas},camera,controls,HTMLElement,console,showToast(){},
    followCamera:{look:(x,y)=>looks.push([x,y])},cycleFollowTarget:()=>cycles++,
    nearestEstateInteraction:()=>null};
  runInNewContext(`
    let cameraMode='orbit',sprayMode=false,walkYaw=0,walkPitch=0,walkJumpRequested=false;
    const orbitLookEuler=new THREE.Euler(0,0,0,'YXZ'),orbitLookDirection=new THREE.Vector3();
    const walkKeys=new Set(),orbitFlyKeys=new Set();
    const walkKeyCodes=new Set(['KeyW','Space']),orbitFlyKeyCodes=new Set(['KeyW','KeyQ','KeyE']);
    const followLookKeys=new Set(),followLookKeyCodes=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown']);
    const followExitKeyCodes=new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE']);
    function setCameraMode(value){cameraMode=value}
    function requestWalkPointerLock(){renderer.domElement.requestPointerLock()}
    ${section('    function exitWalkPointerLock(){','    function setCameraMode(')}
    ${section("    document.addEventListener('keydown',event=>{\n      if(document.querySelector('#blipDialog').open)return;","    document.addEventListener('keyup',event=>")}
    ${section("    document.addEventListener('mousemove',event=>{\n      if(document.pointerLockElement!==renderer.domElement)return;","    function stopWalkLook(")}
    ${section("    renderer.domElement.addEventListener('pointerdown',event=>{\n      if((cameraMode!=='orbit'&&cameraMode!=='follow')||sprayMode||event.button!==0||event.pointerType!=='mouse')return;","    document.addEventListener('pointerlockerror',")}
    globalThis.setMode=value=>{cameraMode=value};
    globalThis.setSpray=value=>{sprayMode=value};
    globalThis.keys=orbitFlyKeys;
    globalThis.followKeys=followLookKeys;
    globalThis.getMode=()=>cameraMode;
  `,context);
  const event=(values={})=>({
    button:0,pointerType:'mouse',code:'',repeat:false,target:new HTMLElement(),
    defaultPrevented:false,stopped:false,
    preventDefault(){this.defaultPrevented=true},
    stopImmediatePropagation(){this.stopped=true},
    ...values
  });
  return {listeners,document,dialogs,canvas,camera,controls,context,event,looks,requests:()=>requests,cycles:()=>cycles};
}

test('orbit canvas requests lock only for an unsprayed left mouse click',()=>{
  const input=createCameraInput(),down=input.listeners['canvas:pointerdown'];
  for(const values of [{button:2},{pointerType:'touch'}])down(input.event(values));
  input.context.setSpray(true);down(input.event());
  input.context.setSpray(false);
  assert.equal(input.requests(),0);
  input.context.setMode('orbit');
  const click=input.event();down(click);
  assert.equal(input.requests(),1);
  assert.equal(input.document.pointerLockElement,input.canvas);
  assert.ok(click.defaultPrevented&&click.stopped);
  down(input.event());
  assert.equal(input.requests(),1);
});

test('follow pointer look and arrow keys orbit while movement exits to flight',()=>{
  const input=createCameraInput();
  input.context.setMode('follow');
  input.listeners['canvas:pointerdown'](input.event());
  input.listeners.mousemove(input.event({movementX:35,movementY:-20}));
  assert.deepEqual(input.looks,[[35,-20]]);
  const arrow=input.event({code:'ArrowLeft'});input.listeners.keydown(arrow);
  assert.equal(arrow.defaultPrevented,true);
  assert.equal(input.context.followKeys.has('ArrowLeft'),true);
  input.listeners.keydown(input.event({code:'KeyW'}));
  assert.equal(input.context.getMode(),'orbit');
  assert.equal(input.context.keys.has('KeyW'),true);
});

test('F cycles follow targets without repeating or intercepting modified shortcuts',()=>{
  const input=createCameraInput();
  const key=input.event({code:'KeyF'});input.listeners.keydown(key);
  assert.equal(input.cycles(),1);assert.equal(key.defaultPrevented,true);
  input.listeners.keydown(input.event({code:'KeyF',repeat:true}));
  input.listeners.keydown(input.event({code:'KeyF',ctrlKey:true}));
  input.dialogs['#earthFamiliarityModal'].open=true;
  input.listeners.keydown(input.event({code:'KeyF'}));
  assert.equal(input.cycles(),1);
});

test('E and F use a nearby shop instead of cycling follow targets',()=>{
  const input=createCameraInput(),used=[];
  input.context.nearestEstateInteraction=()=>'graff-shop';
  input.context.useEstateInteraction=kind=>used.push(kind);
  for(const code of ['KeyE','KeyF']){
    const key=input.event({code});input.listeners.keydown(key);
    assert.equal(key.defaultPrevented,true);
  }
  assert.deepEqual(used,['graff-shop','graff-shop']);
  assert.equal(input.cycles(),0);
});

test('the follow HUD button cycles while other buttons select their modes',()=>{
  let handler;const actions=[];
  const context={document:{querySelector:()=>({addEventListener:(type,fn)=>{handler=fn}})},
    cycleFollowTarget:()=>actions.push('cycle'),setCameraMode:mode=>actions.push(mode)};
  runInNewContext(`let activeMobileDrawer=null;
    ${section("    document.querySelector('#cameraModes').addEventListener('click',event=>{","    document.addEventListener('keydown',event=>{")}`,context);
  const click=mode=>handler({target:{closest:()=>({dataset:{mode}})}});
  click('follow');click('follow');click('walk');
  assert.deepEqual(actions,['cycle','cycle','walk']);
});

function createFollow(){
  const camera=new THREE.PerspectiveCamera();
  camera.position.set(3,3,7);
  const character=new THREE.Group(),controls={target:new THREE.Vector3()};
  let ground=0;
  const follow=createFollowCamera({THREE,camera,controls,findWalkableGround:()=>ground});
  const blip={actor:character,height:1.4,distance:7};
  return {camera,character,controls,follow,blip,setGround:value=>{ground=value}};
}

test('follow starts from the current viewpoint and tracks Blip smoothly',()=>{
  const {camera,character,controls,follow,blip}=createFollow();
  const initial=camera.position.clone();
  follow.start(blip);
  assert.ok(camera.position.distanceTo(initial)<1e-10);
  follow.update(.016);
  assert.ok(camera.position.distanceTo(initial)<.1);
  character.position.x=10;
  follow.update(.1);
  assert.ok(controls.target.x>0&&controls.target.x<10);
  const direction=camera.getWorldDirection(new THREE.Vector3());
  assert.ok(direction.dot(controls.target.clone().sub(camera.position).normalize())>.999999);
});

test('follow orbit changes direction, clamps tilt, and stays above nearby ground',()=>{
  const {camera,controls,follow,blip,setGround}=createFollow();
  follow.start(blip);
  const before=camera.position.clone();
  follow.look(500,100000);
  for(let i=0;i<200;i++)follow.update(.016);
  assert.ok(Math.hypot(camera.position.x-before.x,camera.position.z-before.z)>1);
  let relative=camera.position.clone().sub(controls.target);
  assert.ok(Math.abs(Math.atan2(relative.y,Math.hypot(relative.x,relative.z))-1.35)<.001);
  follow.look(0,-200000);
  for(let i=0;i<200;i++)follow.update(.016);
  relative=camera.position.clone().sub(controls.target);
  assert.ok(Math.abs(Math.atan2(relative.y,Math.hypot(relative.x,relative.z))-.08)<.001);
  const ground=camera.position.y+.1;
  setGround(ground);follow.update(.016);
  assert.ok(camera.position.y>=ground+.2-1e-10);
});

test('switching targets glides pivot and distance while retaining orbit and zoom',()=>{
  const {camera,controls,follow,blip}=createFollow();
  const cat=new THREE.Group();cat.position.set(12,0,-4);
  follow.start(blip);follow.look(260,30);
  for(let i=0;i<200;i++)follow.update(.016);
  const before=camera.position.clone().sub(controls.target);
  assert.ok(Math.abs(before.length()-7)<.001);
  follow.setTarget({actor:cat,height:.55,distance:4.8});
  follow.update(.016);
  assert.ok(controls.target.x>0&&controls.target.x<12);
  assert.ok(controls.target.y>.55&&controls.target.y<1.4);
  for(let i=0;i<200;i++)follow.update(.016);
  const after=camera.position.clone().sub(controls.target);
  assert.ok(Math.abs(controls.target.y-.55)<.001);
  assert.ok(Math.abs(after.length()-4.8)<.001);
  assert.ok(before.clone().normalize().distanceTo(after.clone().normalize())<.001);
  follow.zoom(-500);
  for(let i=0;i<200;i++)follow.update(.016);
  assert.ok(camera.position.distanceTo(controls.target)<4.8);
  follow.zoom(100000);
  for(let i=0;i<200;i++)follow.update(.016);
  assert.ok(Math.abs(camera.position.distanceTo(controls.target)-18)<.001);
  follow.zoom(-100000);
  for(let i=0;i<200;i++)follow.update(.016);
  assert.ok(Math.abs(camera.position.distanceTo(controls.target)-1.5)<.001);
});

test('wheel and touch buttons zoom only the follow camera',()=>{
  const zooms=[],handlers={},buttons=['-1','1'].map(value=>({
    dataset:{followZoom:value},addEventListener:(type,handler)=>{handlers[value]=handler}
  }));
  const context={THREE,window:{innerHeight:800},document:{querySelectorAll:()=>buttons},
    followCamera:{zoom:value=>zooms.push(value)},renderer:{domElement:{
      addEventListener:(type,handler)=>{handlers[type]=handler}
    }}};
  runInNewContext(`let cameraMode='follow';
    ${section("    document.querySelectorAll('[data-follow-zoom]')","    function syncMobileControls(){")}
    globalThis.setMode=value=>{cameraMode=value};`,context);
  let prevented=false;
  handlers.wheel({deltaY:30,deltaMode:1,preventDefault(){prevented=true}});
  handlers['-1']();handlers['1']();
  assert.deepEqual(zooms,[300,-200,200]);assert.equal(prevented,true);
  context.setMode('orbit');
  handlers.wheel({deltaY:30,deltaMode:0,preventDefault(){throw new Error('Free-camera wheel intercepted')}});
  assert.equal(zooms.length,3);
});

test('switching from follow to flight or walking preserves the viewing direction',()=>{
  const {camera,character,controls,follow,blip}=createFollow();
  controls.enableDamping=true;
  let pendingDamping=true;
  controls.update=()=>{
    if(controls.enableDamping&&pendingDamping)camera.position.x+=1;
    if(!controls.enableDamping)pendingDamping=false;
    camera.lookAt(controls.target);
  };
  const classes={add(){},remove(){}};
  const button={textContent:''};
  const document={pointerLockElement:null,body:{classList:classes},querySelectorAll:()=>[],querySelector:()=>button};
  let binxLoaded=false,toast='';
  const binx={name:'Binx',actor:new THREE.Group(),height:.55,distance:4.8,loaded:()=>binxLoaded};
  const chip={name:'Chip',actor:new THREE.Group(),height:.55,distance:4.8,loaded:()=>true};
  const followTargets={blip:{...blip,name:'Blip',loaded:()=>true},binx,chip};
  const context={THREE,camera,controls,document,renderer:{domElement:{focus(){},classList:classes}},
    character,followCamera:follow,navigationReady:true,playerPlacement:{find:()=>({x:3,y:0,z:7})},
    walkLadders:{reset(){}},syncMobileControls(){},matchMedia:()=>({matches:false}),showToast:value=>{toast=value},console,
    followTargets,orbitCameraHint:'orbit',followCameraHint:()=>'follow',cameraHint:{textContent:''}};
  runInNewContext(`
    let cameraMode='orbit',followTarget=null,cameraUserInteracted=false,walkYaw=0,walkPitch=0,walkEyeHeight=1.1,walkRespawnPoint=null;
    let walkJumpRequested=false,walkVerticalVelocity=0,walkBobOffset=0,walkGrounded=false,draggingWalkLook=false,followWalkAttempted=false;
    const orbitLookDirection=new THREE.Vector3(),orbitLookEuler=new THREE.Euler(0,0,0,'YXZ');
    const walkKeys=new Set(),orbitFlyKeys=new Set(),followLookKeys=new Set();
    const walkVelocity=new THREE.Vector3(),orbitFlyVelocity=new THREE.Vector3();
    let sprayMode=false;
    function exitWalkPointerLock(){}
    ${section('    function setCameraMode(mode){','    let activeMobileDrawer=null;')}
    globalThis.setMode=setCameraMode;
    globalThis.setTarget=setFollowTarget;globalThis.cycle=cycleFollowTarget;
  `,context);
  context.cycle();assert.equal(button.textContent,'FOLLOWING: BLIP');
  context.cycle();assert.equal(button.textContent,'FOLLOWING: BLIP');
  assert.equal(toast,'BINX IS STILL LOADING');binxLoaded=true;
  context.cycle();assert.equal(button.textContent,'FOLLOWING: BINX');
  context.cycle();assert.equal(button.textContent,'FOLLOWING: CHIP');
  context.cycle();assert.equal(button.textContent,'FOLLOW TRIO');
  context.setTarget('blip');
  follow.look(250,100);follow.update(.4);
  let direction=camera.getWorldDirection(new THREE.Vector3());
  context.setMode('orbit');
  assert.ok(direction.distanceTo(camera.getWorldDirection(new THREE.Vector3()))<1e-10);
  context.setTarget('blip');
  follow.look(-200,100);follow.update(.4);
  direction=camera.getWorldDirection(new THREE.Vector3());
  context.setMode('walk');
  assert.ok(direction.distanceTo(camera.getWorldDirection(new THREE.Vector3()))<1e-10);
});

test('locked orbit mouse-look turns in place; Tab and Escape release the cursor',()=>{
  const input=createCameraInput(),down=input.listeners['canvas:pointerdown'];
  down(input.event());
  const position=input.camera.position.clone(),before=input.camera.getWorldDirection(new THREE.Vector3());
  input.listeners.mousemove(input.event({movementX:80,movementY:40}));
  const after=input.camera.getWorldDirection(new THREE.Vector3());
  assert.ok(before.distanceTo(after)>.1);
  assert.ok(input.camera.position.distanceTo(position)<1e-10);
  assert.ok(Math.abs(input.camera.position.distanceTo(input.controls.target)-10)<1e-10);
  const tab=input.event({code:'Tab'});input.listeners.keydown(tab);
  assert.equal(input.document.pointerLockElement,null);
  assert.equal(tab.defaultPrevented,true);
  const unlockedTab=input.event({code:'Tab'});input.listeners.keydown(unlockedTab);
  assert.equal(unlockedTab.defaultPrevented,false);
  down(input.event());
  input.listeners.keydown(input.event({code:'Escape'}));
  assert.equal(input.document.pointerLockElement,null);
});

test('controls guide keeps Tab and Space available to focused help controls in Walk mode',()=>{
  const input=createCameraInput();input.context.setMode('walk');
  for(const code of ['Tab','Space']){
    const target=input.event().target;target.inControls=true;
    const event=input.event({code,target});input.listeners.keydown(event);
    assert.equal(event.defaultPrevented,false);
    assert.equal(input.requests(),0);
  }
});
