import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../src/ui-hud.js',import.meta.url));
const {createControlsGuide}=await import(`data:text/javascript;base64,${source.toString('base64')}`);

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
    s.document.dispatch('pointerdown',{target:s.canvas});assert.equal(s.panel.hidden,true);
    s.button.dispatch('click');s.button.dispatch('click');assert.equal(s.panel.hidden,true);
  }finally{s.cleanup()}
});
