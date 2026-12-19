import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../src/ui-hud.js',import.meta.url));
const {createControlsGuide,createLocationSubtitle}=await import(`data:text/javascript;base64,${source.toString('base64')}`);

function locationSetup(){
  const zones=[
    ['shop',40,0,9],['skatepark',70,0,12],['chippy',100,0,9],
    ['billboard',130,0,10],['ufo',160,0,8],['trees',168,0,12],['bus',200,0,7]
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
    [168,0,1.1,'CRASH SITE'],[200,0,1.1,'THE CUT-THROUGH']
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

function setup({storage=new Map(),touch=false,storageFails=false}={}){
  const previous=Object.fromEntries(['window','document','navigator','setTimeout','clearTimeout']
    .map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
  const nodes=new Map();
  for(const id of ['controlsHelpButton','controlsHelpPanel','controlsHelpClose','welcomeControls','welcomeControlsText','welcomeControlsClose']){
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
  const guide=createControlsGuide({canvas});
  return{guide,document,canvas,button,panel,close,banner,message,timers,nodes,
    cleanup(){for(const [name,descriptor] of Object.entries(previous)){
      if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];
    }}};
}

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
