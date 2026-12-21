import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../src/pocket-change.js',import.meta.url));
const currency=await import(`data:text/javascript;base64,${source.toString('base64')}`);
const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
const hudSource=readFileSync(new URL('../src/ui-hud.js',import.meta.url));
const {formatCurrencyDropFeedback}=await import(`data:text/javascript;base64,${hudSource.toString('base64')}`);
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('denomination weights, boundaries, formatting, and spawn intervals are exact',()=>{
  const counts=new Map();
  for(let i=0;i<1000;i++){
    const value=currency.rollCurrency(()=>(i+.5)/1000);
    counts.set(value,(counts.get(value)||0)+1);
  }
  assert.deepEqual([...counts],[[5,350],[10,280],[20,180],[50,100],[100,50],[200,30],[500,10]]);
  for(const [roll,value] of [[0,5],[.35,10],[.63,20],[.81,50],[.91,100],[.96,200],[.99,500]]){
    assert.equal(currency.rollCurrency(()=>roll),value);
  }
  assert.throws(()=>currency.rollCurrency(()=>1),RangeError);
  assert.equal(currency.currencyIntervalMs(()=>0),45000);
  assert.equal(currency.currencyIntervalMs(()=>.999999),75000);
  assert.deepEqual([5,50,100,200,500].map(currency.formatCurrencyPickup),['5p','50p','£1','£2','£5']);
  assert.deepEqual([[5,'coin'],[100,'coin'],[200,'coin'],[500,'note']].map(([value,kind])=>
    formatCurrencyDropFeedback(value,kind)),['5p','£1','£2','£5 Note!']);
  assert.throws(()=>formatCurrencyDropFeedback(500,'coin'),TypeError);
});

test('anchors cover the map and avoid recent, active, occupied, and obstructed spots',()=>{
  const position=(x,z)=>({x,z});
  const anchors=currency.currencyAnchors({shop:position(70,40),chippyVan:{group:{position:position(-120,116)}},
    vending:position(75,42),launderette:position(52,-40),arcade:position(5,5),
    phone:position(54,-42),busStop:position(-15,15),parkBench:position(-63,-48.8)});
  assert.ok(anchors.length>=26);
  assert.equal(new Set(anchors.map(anchor=>anchor.id)).size,anchors.length);
  for(const name of ['phone-box-front','tunnel-middle','bossman-front','vending-front','chippy-front',
    'launderette-door','arcade-cabinet','bus-stop-shelter','estate-pond-bench-under-slat',
    'ufo-approach','roadworks']){
    assert.ok(anchors.some(anchor=>anchor.id===name),name);
  }
  const rare=currency.chooseCurrencySpawn({anchors,state:currency.emptyCurrencyState(),value:500,
    random:()=>0,locate:(x,z)=>({x,y:.08,z})});
  assert.equal(anchors.find(anchor=>anchor.id===rare.anchor).kind,'poi');
  const state={...currency.emptyCurrencyState(),recent:['old1','old2','old3'],
    items:[{id:'p',anchor:'active',value:5,x:40,y:0,z:0}]};
  const choices=['old1','old2','old3','active','underfoot','blocked','clear'].map((id,i)=>({id,x:i*10,z:0}));
  const chosen=currency.chooseCurrencySpawn({anchors:choices,state,avoid:[position(40,0)],
    random:()=>.5,locate:(x,z)=>x>=47&&x<=53?null:{x,y:.08,z}});
  assert.equal(chosen.anchor,'clear');
  assert.ok(Math.hypot(chosen.x-60,chosen.z)<=2.2&&Math.hypot(chosen.x-60,chosen.z)>=.6);
  assert.equal(chosen.y,.08);
  const scattered=currency.chooseCurrencySpawn({anchors:[{id:'spot',x:10,z:20}],state:currency.emptyCurrencyState(),
    random:()=>0,locate:(x,z)=>({x,y:0,z})});
  assert.ok(Math.abs(scattered.x-10.6)<1e-10&&Math.abs(scattered.z-20)<1e-10);
  assert.equal(currency.chooseCurrencySpawn({anchors:[{id:'spot',x:0,z:0}],state:currency.emptyCurrencyState(),
    random:()=>.5,locate:()=>null}),null);
});

test('saved pickup state rejects invalid items, duplicate IDs, anchors, and excess pickups',()=>{
  const item={id:'a',anchor:'one',value:200,x:1,y:.08,z:3};
  const state={...currency.emptyCurrencyState(),nextSpawnAt:50000,items:[item]};
  assert.equal(currency.validCurrencyState(state),true);
  assert.equal(currency.validCurrencyState({...state,items:[item,{...item}]}),false);
  assert.equal(currency.validCurrencyState({...state,items:[item,{...item,id:'b'}]}),false);
  assert.equal(currency.validCurrencyState({...state,items:[{...item,value:1}]}),false);
  assert.equal(currency.validCurrencyState({...state,items:[{...item,kind:'note'}]}),false);
  assert.equal(currency.validCurrencyState({...state,items:[{...item,value:500,kind:'note'}]}),true);
  assert.equal(currency.validCurrencyState({...state,items:[{...item,x:NaN}]}),false);
  assert.equal(currency.validCurrencyState({...state,recent:['a','b','c','d']}),false);
  assert.equal(currency.validCurrencyState({...state,items:Array.from({length:currency.MAX_CURRENCY_PICKUPS+1},
    (_,i)=>({...item,id:`${i}`,anchor:`${i}`}))}),false);
});

test('active drop registry prevents duplicate claims and exposes exact shared drop fields',()=>{
  const registry=currency.createCurrencyDropRegistry(),mesh={position:{x:1,y:.1,z:2}};
  const drop=registry.add({id:'note-1',position:mesh.position,value:500,mesh});
  assert.deepEqual({id:drop.id,position:drop.position,value:drop.value,kind:drop.kind,
    mesh:drop.mesh,claimedBy:drop.claimedBy},{id:'note-1',position:mesh.position,value:500,
    kind:'note',mesh,claimedBy:null});
  assert.equal(registry.claim(drop.id,'Blip'),drop);
  assert.equal(registry.claim(drop.id,'Player'),null);
  assert.equal(registry.release(drop.id,'Player'),false);
  assert.equal(registry.release(drop.id,'Blip'),true);
  assert.equal(registry.remove(drop.id).id,drop.id);
});

function pickupHarness(items){
  const start=html.indexOf('    const offerings=[],offeringQueue=[],currencyDropRegistry=');
  const end=html.indexOf('    const beaconSpots=',start);
  assert.ok(start>=0&&end>start);
  const context={THREE,...currency,formatCurrencyDropFeedback,console,
    document:{createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fillText(){}})})}};
  runInNewContext(`
    const world=new THREE.Group(),character={position:new THREE.Vector3(1000,0,1000)};
    const camera={position:new THREE.Vector3(1000,0,1000)},cameraMode='walk';
    const playerEstateBounds=new THREE.Box3(new THREE.Vector3(-200,-5,-200),new THREE.Vector3(200,5,200));
    const playerPlacement={find:(x,z)=>({x,y:0,z})};
    function findWalkableGround(){return .08}
    let currencyState={version:1,nextSpawnAt:1,recent:[],items:${JSON.stringify(items)}};
    let pocketChangePence=0,worldSync=null,failSave=false,saves=[],requests=[];
    let navigationReady=true,shopStateReadFailed=false,shopCounterReady=false,graffShop=null,halfpipe=null,skateLedge=null,skateArea=null,chippyVan=null;
    let alienDecisionTarget=null,nextAlienDecisionAt=0;
    const targetAnchors={launderetteDoor:{position:new THREE.Vector3()},busStop:{position:new THREE.Vector3()}},
      worldDressing={},clock={elapsedTime:0},thoughtBubble={style:{}};
    function saveShopState(){if(failSave)return false;saves.push(JSON.parse(JSON.stringify({currency:currencyState,pence:pocketChangePence})));return true}
    function renderPocketChange(){} function log(){} function showToast(){} function playEstateTone(){} function observePersonality(){}
    function noteBlipRequestEvent(){} function formatPence(n){return n>=100?'£'+(n/100).toFixed(2):n+'p'}
    function requestSharedShopAction(action,id){requests.push({action,id});return Promise.resolve(false)}
    ${html.slice(start,end)}
    globalThis.api={
      update:updateCoins,collect:index=>collectCoin(coins[index],'Walk'),
      fail:value=>{failSave=value},setSync:value=>{worldSync=value},
      apply:value=>{currencyState=value;reconcileCurrencyPickups()},
      reset:()=>{currencyState=emptyCurrencyState()},
      setSpawnDue:()=>{currencyState={...currencyState,nextSpawnAt:Date.now()}},
      snapshot:()=>({currencyState,pocketChangePence,coins,saves,requests,world,coinMeshes})
    };
  `,context);
  return context.api;
}

test('visuals restore, collection is atomic, and the active cap is respected',()=>{
  const items=[5,10,20,50,100,200].map((value,i)=>({id:`item${i}`,anchor:`spot${i}`,value,x:i*2,y:.08,z:0}));
  const api=pickupHarness(items);
  assert.equal(api.snapshot().world.children.length,6);
  const sevenSided=api.snapshot().coins[2].group.children[0].geometry.parameters.radialSegments;
  assert.equal(sevenSided,7);
  api.update(1,true);
  assert.equal(api.snapshot().coins.length,currency.MAX_CURRENCY_PICKUPS);
  api.fail(true);assert.equal(api.collect(0),false);
  assert.equal(api.snapshot().pocketChangePence,0);assert.equal(api.snapshot().coins.length,currency.MAX_CURRENCY_PICKUPS);
  api.fail(false);assert.equal(api.collect(0),true);
  const after=api.snapshot();
  assert.equal(after.pocketChangePence,5);assert.equal(after.coins.length,currency.MAX_CURRENCY_PICKUPS-1);
  assert.equal(after.saves.at(-1).pence,5);
  assert.equal(after.saves.at(-1).currency.items.length,currency.MAX_CURRENCY_PICKUPS-1);
  assert.equal(after.saves.at(-1).currency.recent.at(-1),'spot0');
  api.update(2,true);
  assert.equal(api.snapshot().coins.length,currency.MAX_CURRENCY_PICKUPS-1);
  api.setSpawnDue();api.update(3,true);
  assert.equal(api.snapshot().coins.length,currency.MAX_CURRENCY_PICKUPS);
  assert.ok(api.snapshot().currencyState.nextSpawnAt>Date.now());
});

test('host scatters four or five initial drops and the registry exposes claimable note metadata',()=>{
  const api=pickupHarness([]);
  api.reset();
  api.update(1,true);
  const snapshot=api.snapshot();
  assert.ok(snapshot.coins.length===4||snapshot.coins.length===5);
  assert.ok(snapshot.coins.every(drop=>drop.mesh===drop.group&&drop.position===drop.group.position&&
    drop.claimedBy===null&&drop.kind===currency.currencyDropKind(drop.value)));
  const poiPrefixes=['bossman','chippy','vending','launderette','arcade','phone-box','bus-stop'];
  assert.ok(snapshot.coins.filter(drop=>drop.value>=100)
    .every(drop=>poiPrefixes.some(prefix=>drop.anchor.startsWith(prefix))));
  const note=snapshot.coins.find(drop=>drop.kind==='note');
  if(note){
    assert.equal(note.mesh.name,'£5 note');
    assert.equal(api.snapshot().currencyState.items.find(item=>item.id===note.id).kind,'note');
  }
});

test('rare note and £2 coin stay grounded and animate, and guests request the pickup ID',async()=>{
  const api=pickupHarness([200,500].map((value,i)=>({id:`item${i}`,anchor:`spot${i}`,value,x:i*2,y:.08,z:0})));
  const {coins}=api.snapshot(),note=coins[1];
  assert.ok(coins[0].glint);assert.ok(note.flutter&&note.glint);
  api.update(1,false);
  assert.equal(note.group.position.y,.08);
  assert.notEqual(note.flutter.rotation.z,0);
  api.setSync({isHost:()=>false,isGuest:()=>true,createEntryId:()=>'request-1'});
  assert.equal(api.collect(1),false);
  await Promise.resolve();
  assert.equal(api.snapshot().requests[0].action.id,'item1');
  assert.equal(api.snapshot().pocketChangePence,0);
  assert.equal(api.snapshot().coins.length,2);
  api.apply({...api.snapshot().currencyState,items:[]});
  assert.equal(api.snapshot().coins.length,0);
  assert.equal(api.snapshot().coinMeshes.length,0);
});

test('coin ray hits take priority over scene interactions, including when spraying',()=>{
  const rayStart=html.indexOf('    function collectCoinAtEvent(event){');
  const rayEnd=html.indexOf('    function updateCoins(',rayStart);
  const inputStart=html.indexOf("    renderer.domElement.addEventListener('pointerdown',event=>{\n      if(event.button!==0||!collectCoinAtEvent(event))return;");
  const inputEnd=html.indexOf('    function applySprayHit(hit){',inputStart);
  assert.ok(rayStart>=0&&rayEnd>rayStart&&inputStart>=0&&inputEnd>inputStart);
  const listeners=[],coin={},mesh={};let hit=true,collected=0,other=0;
  const canvas={addEventListener:(type,fn)=>{if(type==='pointerdown')listeners.push(fn)},
    getBoundingClientRect:()=>({left:0,top:0,width:100,height:100})};
  const context={renderer:{domElement:canvas},cameraMode:'walk',camera:{},coins:[coin],coinMeshes:[mesh],
    coinMeshToCoin:new Map([[mesh,coin]]),coinPointer:{set(){}},
    coinRaycaster:{setFromCamera(){},intersectObjects:()=>hit?[{object:mesh}]:[]},
    collectCoin:()=>{collected++;return false},
    document:{pointerLockElement:null,body:{classList:{contains:()=>false}}},
    sprayMode:false,worldDressing:{},graffShop:{target:{position:{x:0,z:0}}},graffitiHitAt:()=>null,
    shopCounterReady:true,chippyVan:{},openBossmanMenu:()=>other++,openChippyMenu:()=>other++,
    openGraffShopMenu:()=>other++,
    showNextBillboardPoster:()=>other++};
  runInNewContext(`${html.slice(rayStart,rayEnd)} ${html.slice(inputStart,inputEnd)}`,context);
  function click(pointerType='mouse'){
    const event={button:0,pointerType,clientX:50,clientY:50,stopped:false,defaultPrevented:false,
      preventDefault(){this.defaultPrevented=true},stopImmediatePropagation(){this.stopped=true}};
    for(const listener of listeners){listener(event);if(event.stopped)break}
    return event;
  }
  assert.equal(click().stopped,true);assert.equal(collected,1);
  context.sprayMode=true;assert.equal(click().stopped,true);assert.equal(collected,2);
  assert.equal(click('touch').stopped,true);assert.equal(collected,3);
  context.sprayMode=false;hit=false;assert.equal(click().stopped,false);
  assert.equal(collected,3);assert.equal(other,0);
});
