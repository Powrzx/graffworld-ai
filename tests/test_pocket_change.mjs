import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../src/pocket-change.js',import.meta.url));
const currency=await import(`data:text/javascript;base64,${source.toString('base64')}`);
const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('denomination weights, boundaries, formatting, and spawn intervals are exact',()=>{
  const counts=new Map();
  for(let i=0;i<1000;i++){
    const value=currency.rollCurrency(()=>(i+.5)/1000);
    counts.set(value,(counts.get(value)||0)+1);
  }
  assert.deepEqual([...counts],[[5,400],[10,280],[20,170],[50,90],[100,40],[200,15],[500,5]]);
  for(const [roll,value] of [[0,5],[.4,10],[.68,20],[.85,50],[.94,100],[.98,200],[.995,500]]){
    assert.equal(currency.rollCurrency(()=>roll),value);
  }
  assert.throws(()=>currency.rollCurrency(()=>1),RangeError);
  assert.equal(currency.currencyIntervalMs(()=>0),50000);
  assert.equal(currency.currencyIntervalMs(()=>.999999),79999);
  assert.deepEqual([5,50,100,200,500].map(currency.formatCurrencyPickup),['5p','50p','£1','£2','£5']);
});

test('anchors cover the map and avoid recent, active, occupied, and obstructed spots',()=>{
  const position=(x,z)=>({x,z});
  const anchors=currency.currencyAnchors({graffShop:{target:{position:position(10,10)}},
    shop:position(70,40),chippyVan:{group:{position:position(-120,116)}},
    halfpipe:{center:position(-110,90)},skateLedge:{ledge:{position:position(-100,90)}},
    skateArea:{railCenter:position(-90,90)}});
  assert.ok(anchors.length>=30);
  assert.equal(new Set(anchors.map(anchor=>anchor.id)).size,anchors.length);
  for(const name of ['graff-front','flats-steps','phone-box','tunnel-middle','halfpipe-back',
    'skate-ledge','flatbar-end','bossman-front','vending','chippy-front','ufo-approach','roadworks','bus-shelter']){
    assert.ok(anchors.some(anchor=>anchor.id===name),name);
  }
  const state={...currency.emptyCurrencyState(),recent:['old1','old2','old3'],
    items:[{id:'p',anchor:'active',value:5,x:40,y:0,z:0}]};
  const choices=['old1','old2','old3','active','underfoot','blocked','clear'].map((id,i)=>({id,x:i*10,z:0}));
  const chosen=currency.chooseCurrencySpawn({anchors:choices,state,avoid:[position(40,0)],
    random:()=>.5,locate:(x,z)=>x===50?null:{x,y:.08,z}});
  assert.deepEqual(chosen,{anchor:'clear',x:60,y:.08,z:0});
  const scattered=currency.chooseCurrencySpawn({anchors:[{id:'spot',x:10,z:20}],state:currency.emptyCurrencyState(),
    random:()=>0,locate:(x,z)=>({x,y:0,z})});
  assert.ok(Math.abs(scattered.x-8.8)<1e-10&&Math.abs(scattered.z-18.8)<1e-10);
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
  assert.equal(currency.validCurrencyState({...state,items:[{...item,x:NaN}]}),false);
  assert.equal(currency.validCurrencyState({...state,recent:['a','b','c','d']}),false);
  assert.equal(currency.validCurrencyState({...state,items:Array.from({length:currency.MAX_CURRENCY_PICKUPS+1},
    (_,i)=>({...item,id:`${i}`,anchor:`${i}`}))}),false);
});

function pickupHarness(items){
  const start=html.indexOf('    const offerings=[],offeringQueue=[],coins=[]');
  const end=html.indexOf('    const beaconSpots=',start);
  assert.ok(start>=0&&end>start);
  const context={THREE,...currency,console};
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
    const targetAnchors={},clock={elapsedTime:0},thoughtBubble={style:{}};
    function saveShopState(){if(failSave)return false;saves.push(JSON.parse(JSON.stringify({currency:currencyState,pence:pocketChangePence})));return true}
    function renderPocketChange(){} function log(){} function showToast(){} function observePersonality(){}
    function noteBlipRequestEvent(){} function formatPence(n){return n>=100?'£'+(n/100).toFixed(2):n+'p'}
    function requestSharedShopAction(action,id){requests.push({action,id});return Promise.resolve(false)}
    ${html.slice(start,end)}
    globalThis.api={
      update:updateCoins,collect:index=>collectCoin(coins[index],'Walk'),
      fail:value=>{failSave=value},setSync:value=>{worldSync=value},
      apply:value=>{currencyState=value;reconcileCurrencyPickups()},
      snapshot:()=>({currencyState,pocketChangePence,coins,saves,requests,world,coinMeshes})
    };
  `,context);
  return context.api;
}

test('visuals restore, collection is atomic, and the active cap is respected',()=>{
  const items=[5,10,20,50,100,200].map((value,i)=>({id:`item${i}`,anchor:`spot${i}`,value,x:i*2,y:.08,z:0}));
  const api=pickupHarness(items);
  assert.equal(api.snapshot().world.children.length,currency.MAX_CURRENCY_PICKUPS);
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
  assert.equal(api.snapshot().coins.length,currency.MAX_CURRENCY_PICKUPS);
  assert.ok(api.snapshot().currencyState.nextSpawnAt>Date.now());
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
