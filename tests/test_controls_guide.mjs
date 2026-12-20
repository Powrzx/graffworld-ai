import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../src/ui-hud.js',import.meta.url));
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const {createControlsGuide,createLocationSubtitle,createFamiliarityModal}=await import(`data:text/javascript;base64,${source.toString('base64')}`);

function locationSetup(){
  const zones=[
    ['shop',40,0,9],['skatepark',70,0,12],['chippy',100,0,9],
    ['billboard',130,0,10],['ufo',160,0,8],['trees',168,0,12],['bus',200,0,7],
    ['graff-shop',230,0,9]
  ].map(([id,x,z,radius])=>({id,radius,position:()=>({x,y:0,z})}));
  const bounds=(min,max)=>({min,max,isEmpty:()=>false});
  const tunnel=bounds({x:-3.24,z:-18},{x:3.24,y:4.36,z:18});
  const mound=bounds({x:-10.8,z:-18},{x:10.8,y:5.36,z:18});
  const landmarks=[
    {id:'skatepark',radius:8,position:()=>({x:85,z:0})},
    {id:'shop',radius:6,position:()=>({x:80,z:0})},
    {id:'billboard',radius:12,position:()=>({x:138,z:0})}
  ];
  let text='',writes=0,time=0;
  const element={get textContent(){return text},set textContent(value){text=value;writes++}};
  const subtitle=createLocationSubtitle({element,worldZones:{all:()=>zones},
    tunnelBounds:tunnel,moundBounds:mound,landmarks});
  function move(x,z,y=1.1,mode='walk',focusPosition={x:999,y:1.1,z:999}){
    time+=.3;subtitle.update({time,mode,cameraPosition:{x,y,z},focusPosition,eyeHeight:1.1});
  }
  return{subtitle,move,element,writes:()=>writes};
}

test('location subtitle identifies zone anchors, entrances, landmarks and the fallback',()=>{
  const s=locationSetup();
  for(const [x,z,y,label] of [
    [0,0,1.1,'THE UNDERPASS'],[0,19,1.1,'THE UNDERPASS'],
    [0,0,6.46,'THE MOUND'],[8,0,3.1,'THE MOUND'],
    [40,0,1.1,"BOSSMAN'S 24/7"],[70,0,1.1,'DIY SKATEPARK'],
    [85,0,1.1,'DIY SKATEPARK'],[100,0,1.1,'LATE-NIGHT CHIPPY'],
    [138,0,12,'THE BILLBOARD'],[160,0,1.1,'CRASH SITE'],
    [168,0,1.1,'CRASH SITE'],[200,0,1.1,'THE CUT-THROUGH'],[230,0,1.1,'GRAFF SHOP']
  ]){
    s.move(x,z,y);
    assert.equal(s.element.textContent,`${label} · DUSK`);
  }
});

test('location subtitle picks the nearest zone and uses the active camera position',()=>{
  const s=locationSetup();
  s.move(78,0);
  assert.equal(s.element.textContent,"BOSSMAN'S 24/7 · DUSK");
  s.move(96,0,1.1,'walk',{x:40,y:1.1,z:0});
  assert.equal(s.element.textContent,'LATE-NIGHT CHIPPY · DUSK');
  s.move(40,0,1.1,'orbit',{x:100,y:1.1,z:0});
  assert.equal(s.element.textContent,"BOSSMAN'S 24/7 · DUSK");
  s.move(40,0,1.1,'follow',{x:100,y:1.1,z:0});
  assert.equal(s.element.textContent,'LATE-NIGHT CHIPPY · DUSK');
});

test('location checks are throttled and the DOM changes only for a new zone or phase',()=>{
  const s=locationSetup();
  s.move(40,0);assert.equal(s.writes(),1);
  s.subtitle.update({time:.4,mode:'walk',cameraPosition:{x:100,y:1.1,z:0},eyeHeight:1.1});
  assert.equal(s.writes(),1);
  s.subtitle.setPhase('RETRO NIGHT');
  assert.equal(s.element.textContent,"BOSSMAN'S 24/7 · RETRO NIGHT");
  s.subtitle.setPhase('RETRO NIGHT');assert.equal(s.writes(),2);
  s.move(40,0);assert.equal(s.writes(),2);
  s.move(100,0);assert.equal(s.element.textContent,'LATE-NIGHT CHIPPY · RETRO NIGHT');
  assert.equal(s.writes(),3);
});

class Target{
  constructor(){this.listeners=new Map();this.attributes={};this.hidden=false;this.children=[];this.focused=false}
  addEventListener(type,handler){
    if(!this.listeners.has(type))this.listeners.set(type,new Set());
    this.listeners.get(type).add(handler);
  }
  removeEventListener(type,handler){this.listeners.get(type)?.delete(handler)}
  dispatch(type,event={}){for(const handler of [...(this.listeners.get(type)||[])])handler(event)}
  setAttribute(name,value){this.attributes[name]=value}
  contains(target){return this===target||this.children.includes(target)}
  focus(){this.focused=true}
}

test('familiarity dialog opens with focus and closes by button, backdrop, or Escape',()=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
  const trigger=new Target(),close=new Target(),dialog=new Target(),card=new Target();
  dialog.open=false;
  dialog.showModal=()=>{dialog.open=true};
  dialog.close=()=>{dialog.open=false;dialog.dispatch('close')};
  const nodes={'#familiarityOpen':trigger,'#familiarityClose':close,'#earthFamiliarityModal':dialog};
  Object.defineProperty(globalThis,'document',{value:{querySelector:selector=>nodes[selector]},configurable:true});
  let opened=0;
  try{
    createFamiliarityModal({onOpen:()=>opened++});
    trigger.dispatch('click');
    assert.equal(opened,1);assert.equal(dialog.open,true);
    assert.equal(trigger.attributes['aria-expanded'],'true');assert.equal(close.focused,true);
    dialog.dispatch('click',{target:card});assert.equal(dialog.open,true);
    close.dispatch('click');assert.equal(dialog.open,false);
    assert.equal(trigger.attributes['aria-expanded'],'false');assert.equal(trigger.focused,true);
    trigger.dispatch('click');dialog.dispatch('click',{target:dialog});assert.equal(dialog.open,false);
    trigger.dispatch('click');
    let stopped=false,prevented=false;
    dialog.dispatch('keydown',{key:'Escape',stopPropagation(){stopped=true},preventDefault(){prevented=true}});
    assert.equal(stopped,true);assert.equal(prevented,false);
    dialog.close();
    assert.equal(dialog.open,false);assert.equal(trigger.attributes['aria-expanded'],'false');
  }finally{
    if(previous)Object.defineProperty(globalThis,'document',previous);else delete globalThis.document;
  }
});

test('needs retain their own card while familiarity content lives in the dialog',()=>{
  const needsStart=html.indexOf('<div class="left-panel-stack"');
  const modalStart=html.indexOf('<dialog class="memory"',needsStart);
  const modalEnd=html.indexOf('</dialog>',modalStart);
  assert.ok(needsStart>=0&&modalStart>needsStart&&modalEnd>modalStart);
  const needs=html.slice(needsStart,modalStart),modal=html.slice(modalStart,modalEnd);
  for(const id of ['needMood','currentVibe','pocketChange','beaconCount','familiarityOpen','leftPanelCollapse']){
    assert.ok(needs.includes(`id="${id}"`),id);
  }
  for(const id of ['familiarityFill','familiarityLevel','memoryList','personalitySummary','comfySpotList','fragmentList']){
    assert.ok(modal.includes(`id="${id}"`),id);
  }
  assert.ok(!needs.includes('id="memoryList"'));
});

test('familiarity progress and learned items update even while the dialog is closed',()=>{
  const start=html.indexOf('    function renderAlienMemory(){');
  const end=html.indexOf('    function hasDiscovery(',start);
  assert.ok(start>=0&&end>start);
  const attributes={},items=[],fill={style:{},parentElement:{setAttribute:(key,value)=>{attributes[key]=value}}},
    level={},badge={},list={replaceChildren(){items.length=0},append:item=>items.push(item)};
  const context={familiarityFill:fill,familiarityLevel:level,familiarityBadge:badge,memoryList:list,
    alienMemory:{familiarity:42,learned:[{label:'Binx',opinion:'Curious'}]},
    document:{createElement:()=>({})},renderComfySpots(){},renderRecoveredMemories(){}};
  runInNewContext(`${html.slice(start,end)} globalThis.render=renderAlienMemory;`,context);
  context.render();
  assert.equal(badge.textContent,'42%');assert.equal(attributes['aria-valuenow'],'42');
  assert.equal(fill.style.transform,'scaleX(0.42)');
  assert.equal(level.textContent,'LEARNING EARTH · 42%');assert.equal(items[0].textContent,'Binx — Curious');
  context.alienMemory.familiarity=100;context.render();
  assert.equal(badge.textContent,'100%');assert.equal(attributes['aria-valuenow'],'100');
});

function setup({storage=new Map(),touch=false,storageFails=false,onOpenPhone=()=>{}}={}){
  const previous=Object.fromEntries(['window','document','navigator','setTimeout','clearTimeout']
    .map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
  const nodes=new Map();
  for(const id of ['controlsHelpButton','controlsHelpPanel','controlsHelpClose','aboutPhoneButton',
    'welcomeControls','welcomeControlsText','welcomeControlsClose']){
    nodes.set(`#${id}`,new Target());
  }
  const button=nodes.get('#controlsHelpButton'),panel=nodes.get('#controlsHelpPanel'),
    close=nodes.get('#controlsHelpClose'),banner=nodes.get('#welcomeControls'),message=nodes.get('#welcomeControlsText');
  panel.hidden=true;banner.hidden=true;panel.children.push(close);
  const document=new Target(),canvas=new Target(),timers=new Map();
  document.querySelector=selector=>nodes.get(selector);
  let nextTimer=0;
  const window={innerWidth:touch?375:1200,
    sessionStorage:{getItem:key=>{if(storageFails)throw Error('storage blocked');return storage.get(key)},
      setItem:(key,value)=>{if(storageFails)throw Error('storage blocked');storage.set(key,value)}}};
  Object.defineProperty(window,'localStorage',{get(){throw Error('localStorage must not be used')}});
  for(const [name,value] of Object.entries({window,document,navigator:{maxTouchPoints:touch?1:0},
    setTimeout:(handler,delay)=>{const id=++nextTimer;timers.set(id,{handler,delay});return id},
    clearTimeout:id=>timers.delete(id)})){
    Object.defineProperty(globalThis,name,{value,configurable:true,writable:true});
  }
  const phoneButton=nodes.get('#aboutPhoneButton');
  const guide=createControlsGuide({canvas,onOpenPhone});
  return{guide,document,canvas,button,panel,close,phoneButton,banner,message,timers,nodes,
    cleanup(){for(const [name,descriptor] of Object.entries(previous)){
      if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];
    }}};
}

test('phone QR button closes About & Controls before opening the phone modal',()=>{
    let opened=0;
    const s=setup({onOpenPhone:()=>{opened++}});
    try{
      s.button.dispatch('click');
      assert.equal(s.panel.hidden,false);
      s.phoneButton.dispatch('click');
      assert.equal(s.panel.hidden,true);
      assert.equal(s.button.attributes['aria-expanded'],'false');
      assert.equal(opened,1);
    }finally{s.cleanup()}
});

test('welcome uses desktop text, dismisses on canvas without consuming input, and is once per tab',()=>{
  const storage=new Map(),s=setup({storage});
  try{
    assert.equal(s.banner.hidden,true);
    s.guide.showWelcome();
    assert.equal(s.message.textContent,'Click view to look around · TAB for cursor · WASD to move · P for Photo Mode');
    assert.equal(s.banner.hidden,false);
    assert.equal([...s.timers.values()][0].delay,8000);
    const event={target:s.canvas,defaultPrevented:false};
    s.document.dispatch('pointerdown',event);
    assert.equal(s.banner.hidden,true);assert.equal(event.defaultPrevented,false);assert.equal(s.timers.size,0);
    s.guide.showWelcome();assert.equal(s.banner.hidden,true);
  }finally{s.cleanup()}
  const next=setup({storage});
  try{next.guide.showWelcome();assert.equal(next.banner.hidden,true);assert.equal(next.timers.size,0)}
  finally{next.cleanup()}
});

test('touch welcome dismisses on timeout or close button, with blocked session storage',()=>{
  const previousWarn=console.warn;console.warn=()=>{};
  const s=setup({touch:true,storageFails:true});
  try{
    s.guide.showWelcome();
    assert.equal(s.message.textContent,'Left thumb to walk · Drag right side to look · Tap shops, ramps & Blip to explore');
    s.document.dispatch('pointerdown',{target:new Target()});assert.equal(s.banner.hidden,false);
    [...s.timers.values()][0].handler();assert.equal(s.banner.hidden,true);assert.equal(s.timers.size,0);
  }finally{s.cleanup();console.warn=previousWarn}
  const next=setup({touch:true});
  try{
    next.guide.showWelcome();next.nodes.get('#welcomeControlsClose').dispatch('click');
    assert.equal(next.banner.hidden,true);assert.equal(next.timers.size,0);
  }finally{next.cleanup()}
});

test('controls button, Escape, close and outside click keep panel state and focus consistent',()=>{
  const s=setup();
  try{
    s.button.dispatch('click');assert.equal(s.panel.hidden,false);
    assert.equal(s.button.attributes['aria-expanded'],'true');assert.equal(s.close.focused,true);
    s.document.dispatch('keydown',{key:'Escape'});
    assert.equal(s.panel.hidden,true);assert.equal(s.button.attributes['aria-expanded'],'false');assert.equal(s.button.focused,true);
    s.button.dispatch('click');s.close.dispatch('click');assert.equal(s.panel.hidden,true);
    s.button.dispatch('click');s.document.dispatch('pointerdown',{target:s.close});assert.equal(s.panel.hidden,false);
    const link=new Target();s.panel.children.push(link);
    s.document.dispatch('pointerdown',{target:link});assert.equal(s.panel.hidden,false);
    s.document.dispatch('pointerdown',{target:s.canvas});assert.equal(s.panel.hidden,true);
    s.button.dispatch('click');s.button.dispatch('click');assert.equal(s.panel.hidden,true);
  }finally{s.cleanup()}
});
