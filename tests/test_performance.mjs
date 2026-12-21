import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
const collisionSource=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {createCharacterCollision}=await import(`data:text/javascript;base64,${collisionSource.toString('base64')}`);

function section(start,end){
  const first=source.indexOf(start),last=source.indexOf(end,first);
  assert.ok(first>=0&&last>first);
  return source.slice(first,last);
}

test('ground textures retain Blender UV channels and receive anisotropic filtering',()=>{
  const context={THREE};
  runInNewContext(`
    const renderer={capabilities:{getMaxAnisotropy:()=>8}};
    ${section('    function configureGroundTextures(', '    function loadGlbInto(')}
    globalThis.configure=configureGroundTextures;
  `,context);
  const map=new THREE.Texture(),normalMap=new THREE.Texture(),roughnessMap=new THREE.Texture();
  map.channel=1;normalMap.channel=1;roughnessMap.channel=1;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('uv1',new THREE.Float32BufferAttribute([0,0],2));
  const material=new THREE.MeshStandardMaterial({map,normalMap,roughnessMap});
  const ground=new THREE.Mesh(geometry,material);
  context.configure([ground]);
  assert.equal(ground.material.map,map);
  assert.equal(map.channel,1);
  assert.equal(map.colorSpace,THREE.SRGBColorSpace);
  assert.equal(normalMap.colorSpace,THREE.NoColorSpace);
  assert.equal(roughnessMap.colorSpace,THREE.NoColorSpace);
  for(const texture of [map,normalMap,roughnessMap])assert.equal(texture.anisotropy,8);
  normalMap.channel=0;
  assert.throws(()=>context.configure([ground]),/texture coordinates are missing/);
  normalMap.channel=1;
  geometry.deleteAttribute('uv1');
  assert.throws(()=>context.configure([ground]),/texture coordinates are missing/);
});

test('alien graffiti uploads only when new strokes are drawn',()=>{
  const context={THREE};
  runInNewContext(`
    let uploads=0,draws=0;
    const texture={set needsUpdate(value){if(value)uploads++}};
    const paint={save(){},translate(){},scale(){},restore(){}};
    const mask={...paint};
    const graffitiSurfaces={east:{context:paint,texture,glowContext:mask,
      canvas:{width:2048,height:512},glowCanvas:{width:512,height:128},glowTexture:{}}};
    const graffitiWidth=2048,graffitiHeight=512,blipSpraySupply={level:100,tier:'starter'};
    function consumeSprayStroke(supply){supply.level-=.5;return true}
    function saveShopState(){} function renderGraffShopSupply(){} function playEstateTone(){}
    const activeAlienGraffiti={side:'east',elapsed:0,duration:2,nextStroke:0,artConcept:{glowAccent:false},
      strokes:[{tip:{x:400,y:200}},{tip:{x:600,y:300}}],
      center:{x:0,y:0},width:1024,height:512,arm:{quaternion:new THREE.Quaternion()},armBase:new THREE.Quaternion()};
    const alienSprayCanGroup={position:new THREE.Vector3()},characterMotion={rotation:{}};
    const mistPositions=new Float32Array(72),mistGeometry={attributes:{position:{}}};
    function drawBlipStroke(ctx){if(ctx===paint)draws++}
    ${section('    const alienSprayArmRotation=', '    const thoughtBubble=')}
    globalThis.step=dt=>{updateAlienGraffiti(dt,0);return {uploads,draws,arm:activeAlienGraffiti.arm.quaternion.toArray()}};
  `,context);
  const first=context.step(.1);
  assert.equal(first.uploads,1);
  assert.equal(first.draws,1);
  const idle=context.step(.1);
  assert.equal(idle.uploads,1);
  assert.deepEqual(Array.from(idle.arm),Array.from(first.arm));
  const next=context.step(.8);
  assert.equal(next.uploads,2);
  assert.equal(next.draws,2);
});

test('repeated companion speech extends visibility without redrawing',()=>{
  const context={};
  runInNewContext(`
    let uploads=0,draws=0;
    const felineBubbleEmotes=new Set(['💤','🐟','🐾','❓','❗','❤️','🎵']);
    function playCompanionVocal(){}
    const paint={clearRect(){draws++},fillRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},fillText(){}};
    const bubble={context:paint,canvas:{width:256,height:96},sprite:{visible:false},
      texture:{set needsUpdate(value){if(value)uploads++}},renderedText:null};
    ${section('    function setCompanionBubble(', '    function measureModelWorldBounds(')}
    globalThis.say=(text,time)=>{setCompanionBubble({bubble},text,time,2);return {uploads,draws,until:bubble.until,visible:bubble.sprite.visible}};
  `,context);
  assert.equal(context.say('Mrrp!',1).uploads,1);
  const repeated=context.say('Mrrp!',3);
  assert.equal(repeated.uploads,1);
  assert.equal(repeated.draws,1);
  assert.equal(repeated.until,5);
  assert.equal(repeated.visible,true);
  assert.equal(context.say('?',4).uploads,2);
});

test('cached companion wall normals survive subsequent wall raycasts',()=>{
  const context={THREE,createCharacterCollision};
  runInNewContext(`
    function setDoubleSided(){}
    function pathHeight(){return 0}
    const {registerCollisionModel,radialWallCollision}=createCharacterCollision(THREE,setDoubleSided,pathHeight);
    ${section('    function steerCompanion(', '    const companionSkyAxis=')}
    const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
    const wallX=new THREE.Mesh(new THREE.BoxGeometry(.1,2,2),material);
    wallX.position.set(.2,1,0);registerCollisionModel(wallX);
    const wallZ=new THREE.Mesh(new THREE.BoxGeometry(2,2,.1),material);
    wallZ.position.set(0,1,10.5);registerCollisionModel(wallZ);
    const companion={actor:{position:new THREE.Vector3()},direction:new THREE.Vector3(),
      steered:new THREE.Vector3(),smoothed:new THREE.Vector3(),cachedWallNormal:new THREE.Vector3(),cachedWall:null};
    globalThis.check=()=>{
      steerCompanion(companion,1,0,0,.1,true);
      const before=companion.cachedWall.normal.clone();
      const other=radialWallCollision(0,10,0,.6).normal.clone();
      return {before:before.toArray(),after:companion.cachedWall.normal.toArray(),other:other.toArray()};
    };
  `,context);
  const {before,after,other}=context.check();
  assert.deepEqual(Array.from(after),Array.from(before));
  assert.notDeepEqual(Array.from(other),Array.from(before));
});

test('pocket change avoids redundant writes but initializes rebuilt menu items',()=>{
  const context={};
  runInNewContext(`
    let pocketChangePence=20,writes=0;
    function label(){let value='';return {get textContent(){return value},set textContent(v){value=v;writes++}}}
    function button(id){let value=false;return {dataset:{item:id},get disabled(){return value},set disabled(v){value=v;writes++}}}
    const labels={'#pocketChange':label(),'#shopMenuChange':label(),'#chippyMenuChange':label()};
    let shop=[button('snack')],chippy=[];
    const bossmanMenuItems=[{id:'snack',price:30}],chippyMenuItems=[];
    function renderGraffShopSupply(){}
    const document={querySelector:s=>labels[s],querySelectorAll:s=>s.startsWith('#shopItems')?shop:chippy};
    ${section('    function formatPence(', '    let shopZoomUntil=')}
    globalThis.render=()=>{renderPocketChange();return writes};
    globalThis.rebuild=()=>{shop=[button('snack')];renderPocketChange();return shop[0].disabled};
    globalThis.setCash=value=>{pocketChangePence=value};
  `,context);
  const first=context.render();
  assert.equal(context.render(),first);
  assert.equal(context.rebuild(),true);
  context.setCash(30);
  assert.ok(context.render()>first);
});
