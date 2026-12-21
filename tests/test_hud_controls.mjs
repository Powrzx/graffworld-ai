import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const hudSource=readFileSync(new URL('../src/ui-hud.js',import.meta.url),'utf8');

function section(start,end){
  const first=source.indexOf(start),last=source.indexOf(end,first);
  assert.ok(first>=0&&last>first,`Missing section: ${start}`);
  return source.slice(first,last);
}

function element(){
  return {textContent:'',title:'',attributes:{},handlers:{},
    classList:{toggle(){}},
    setAttribute(name,value){this.attributes[name]=value},
    addEventListener(name,handler){this.handlers[name]=handler}};
}

test('early startup toasts tolerate an unavailable HUD and queue once it exists',()=>{
  const messages=[],timers=[],toast={textContent:'',classList:{add(){},remove(){}}};
  let ready=false;
  const context={document:{querySelector:()=>ready?toast:null},
    console:{warn:(...args)=>messages.push(args)},setTimeout:fn=>{timers.push(fn);return timers.length}};
  runInNewContext(`
    ${section('    let toastTimer=null;const toastQueue=[];','    const topHud=')}
    globalThis.notify=showToast;
  `,context);
  assert.doesNotThrow(()=>context.notify('EARLY ERROR'));
  assert.equal(messages[0][1],'EARLY ERROR');
  ready=true;
  context.notify('FIRST');context.notify('SECOND');
  assert.equal(toast.textContent,'FIRST');
  timers.shift()();timers.shift()();
  assert.equal(toast.textContent,'SECOND');
});

test('clock pill retains all time modes and device clock synchronization',()=>{
  const context={timeOfDayButton:element(),timeOfDayLabel:element(),sceneClock:element(),
    syncClockToggle:element(),saved:[]};
  runInNewContext(`
    let syncRealClock=false,simulationMinutes=19*60,timeOfDayMode='auto';
    const timeModeNames={auto:'AUTO',day:'DAY',dusk:'DUSK',night:'NIGHT'};
    const timeModeDescriptions={auto:'Auto Cycle',day:'Day',dusk:'Dusk',night:'Retro Night'};
    const timeModes=['auto','day','dusk','night'];
    let displayedClockMinute=-1,displayedClockSync=null,lastTimeModeUI='',lastTimePhaseUI='',locationSubtitle=null;
    function saveClockSyncPreference(){saved.push(syncRealClock)}
    function localMinuteOfDay(){return 8*60+32}
    ${section('    function updateClockDisplay(){','    function applyHudTheme(')}
    function applyTimeOfDay(){updateClockDisplay();updateClockSyncButton();updateTimeOfDayUI('DUSK')}
    ${section("    timeOfDayButton.addEventListener('click'",'    const world=new THREE.Group()')}
    applyTimeOfDay();
    globalThis.state=()=>({syncRealClock,timeOfDayMode,simulationMinutes});
  `,context);
  assert.equal(context.sceneClock.textContent,'19:00');
  for(const mode of ['DAY','DUSK','NIGHT','AUTO']){
    context.timeOfDayButton.handlers.click();
    assert.equal(context.timeOfDayLabel.textContent,mode);
    assert.equal(context.sceneClock.textContent,'19:00');
  }
  context.syncClockToggle.handlers.click();
  assert.equal(context.state().syncRealClock,true);
  assert.equal(context.sceneClock.textContent,'08:32');
  assert.equal(context.syncClockToggle.attributes['aria-pressed'],'true');
  context.timeOfDayButton.handlers.click();
  assert.equal(context.state().syncRealClock,false);
  assert.equal(context.state().timeOfDayMode,'day');
  assert.equal(context.timeOfDayLabel.textContent,'DAY');
  assert.match(context.timeOfDayButton.attributes['aria-label'],/08:32.*Day/);
  assert.deepEqual(context.saved,[true,false]);
});

test('tunnel lighting retains authored color and responds to night and brightness',()=>{
  const material={emissive:'authored blue',emissiveIntensity:0};
  const context={blueLedMaterials:[{material,blueIntensity:.6}],nightBlend:0,brightness:1,
    THREE:{MathUtils:{lerp:(start,end,amount)=>start+(end-start)*amount}}};
  runInNewContext(`
    function sceneBrightness(){return brightness}
    ${section('    function updateTunnelLighting(){','    // Load the Blender-authored environment')}
    globalThis.updateTunnelLighting=updateTunnelLighting;
  `,context);
  context.updateTunnelLighting();
  assert.equal(material.emissiveIntensity,.6);
  context.nightBlend=1;context.brightness=.5;
  context.updateTunnelLighting();
  assert.equal(material.emissiveIntensity,1.25);
  assert.equal(material.emissive,'authored blue');
});

test('HUD preserves controls and mobile audio menus without the light toggle',()=>{
  const hud=section('  <div class="top-hud">','  <section class="controls-guide"');
  for(const id of ['environmentSubtitle','controlsHelpButton','liveSyncStatus','blipMenuButton',
    'weatherSelect','sceneClock','timeOfDayToggle','syncClockToggle','soundToggle','trackSwitcher',
    'photoModeButton','scrapbookButton','tuneSignalButton','sprayModeToggle']){
    assert.equal((hud.match(new RegExp(`id="${id}"`,'g'))||[]).length,1,id);
  }
  assert.doesNotMatch(hud,/PHONE/i);
  assert.doesNotMatch(source,/phoneLinkButton/);
  assert.equal((source.match(/id="aboutPhoneButton"/g)||[]).length,1);
  assert.match(source,/GITHUB ↗<\/a>\s*<button id="aboutPhoneButton"[^>]*>PHONE \/ QR<\/button>/);
  assert.match(hud,/<button id="timeOfDayToggle"[^>]*><time[^>]*id="sceneClock"/);
  assert.doesNotMatch(source,/lightToggle|blueMode|blue_led_on|WARM WHITE/);
  assert.match(source,/#trackSwitcher\{[^}]*text-overflow:ellipsis/);
  assert.match(source,/#hudAudioGroup \.track-menu-list,#hudAudioGroup \.sound-menu-list\{position:fixed/);
  assert.match(source,/body\.mobile-drawer-mode \.track-menu-list\{position:static/);
  assert.match(source,/audioGroup\.append\(trackMenu\)/);
  assert.match(source,/audioGroup\.prepend\(soundMenu\)/);
});

test('interaction prompts expose the active world action to assistive technology',()=>{
  const first=hudSource.indexOf('export function createInteractionPrompt(');
  const last=hudSource.indexOf('export function formatEarthResearchEntry(',first);
  assert.ok(first>=0&&last>first);
  const button=element(),root={append(value){this.button=value}};
  const context={document:{createElement:()=>button}};
  const promptCode=hudSource.slice(first,last).replace('export function','function');
  runInNewContext(`${promptCode} globalThis.create=createInteractionPrompt;`,context);
  let used=0;const prompt=context.create(root);
  prompt.show('USE LAUNDERETTE · 50p · E / F',()=>used++);
  assert.equal(button.attributes['aria-label'],'USE LAUNDERETTE · 50p · E / F');
  button.handlers.click();
  assert.equal(used,1);
  prompt.hide();
  assert.equal(button.attributes['aria-label'],'Use nearby object');
});
