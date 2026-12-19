import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);

function section(start,end){
  const first=source.indexOf(start),last=source.indexOf(end,first);
  assert.ok(first>=0&&last>first);
  return source.slice(first,last);
}

function createCameraInput(){
  const listeners={};
  class HTMLElement {matches(){return false}closest(){return this.inControls?this:null}}
  const document={
    pointerLockElement:null,
    addEventListener:(type,handler)=>{listeners[type]=handler},
    querySelector:()=>({open:false})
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
  const context={THREE,document,renderer:{domElement:canvas},camera,controls,HTMLElement,console,showToast(){}};
  runInNewContext(`
    let cameraMode='orbit',sprayMode=false,walkYaw=0,walkPitch=0,walkJumpRequested=false;
    const orbitLookEuler=new THREE.Euler(0,0,0,'YXZ'),orbitLookDirection=new THREE.Vector3();
    const walkKeys=new Set(),orbitFlyKeys=new Set();
    const walkKeyCodes=new Set(['KeyW','Space']),orbitFlyKeyCodes=new Set(['KeyW','KeyQ','KeyE']);
    function requestWalkPointerLock(){renderer.domElement.requestPointerLock()}
    ${section('    function exitWalkPointerLock(){','    function setCameraMode(')}
    ${section("    document.addEventListener('keydown',event=>{\n      if(document.querySelector('#blipDialog').open)return;","    document.addEventListener('keyup',event=>")}
    ${section("    document.addEventListener('mousemove',event=>{\n      if(document.pointerLockElement!==renderer.domElement)return;","    function stopWalkLook(")}
    ${section("    renderer.domElement.addEventListener('pointerdown',event=>{\n      if(cameraMode!=='orbit'||sprayMode||event.button!==0||event.pointerType!=='mouse')return;","    document.addEventListener('pointerlockerror',")}
    globalThis.setMode=value=>{cameraMode=value};
    globalThis.setSpray=value=>{sprayMode=value};
    globalThis.keys=orbitFlyKeys;
  `,context);
  const event=(values={})=>({
    button:0,pointerType:'mouse',code:'',repeat:false,target:new HTMLElement(),
    defaultPrevented:false,stopped:false,
    preventDefault(){this.defaultPrevented=true},
    stopImmediatePropagation(){this.stopped=true},
    ...values
  });
  return {listeners,document,canvas,camera,controls,context,event,requests:()=>requests};
}

test('orbit canvas requests lock only for an unsprayed left mouse click',()=>{
  const input=createCameraInput(),down=input.listeners['canvas:pointerdown'];
  for(const values of [{button:2},{pointerType:'touch'}])down(input.event(values));
  input.context.setSpray(true);down(input.event());
  input.context.setSpray(false);input.context.setMode('follow');down(input.event());
  assert.equal(input.requests(),0);
  input.context.setMode('orbit');
  const click=input.event();down(click);
  assert.equal(input.requests(),1);
  assert.equal(input.document.pointerLockElement,input.canvas);
  assert.ok(click.defaultPrevented&&click.stopped);
  down(input.event());
  assert.equal(input.requests(),1);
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
