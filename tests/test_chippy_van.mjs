import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const poiSource=readFileSync(new URL('../src/poi-interactions.js',import.meta.url));
const {createChippyController}=await import(`data:text/javascript;base64,${poiSource.toString('base64')}`);
function section(start,end){
  const first=source.indexOf(start),last=source.indexOf(end,first);
  assert.ok(first>=0&&last>first);
  return source.slice(first,last);
}

test('chippy shutter and lighting transition with presets and the simulated clock',()=>{
  const context={createChippyController};
  runInNewContext(`
    let timeOfDayMode='auto',simulationMinutes=19*60,nightBlend=.42,closed=0;
    const THREE={MathUtils:{clamp:(value,min,max)=>Math.max(min,Math.min(max,value))}};
    const chippyVan={open:false,servingHours:false,shutterProgress:0,
      shutter:{scale:{},position:{}},awning:{},hatchContents:{},steam:{children:[]},warm:{},menuMaterial:{},light:{}};
    function sceneBrightness(){return 1}
    function closeChippyMenu(){closed++}
    const {chippyOpenForTime,updateChippyVan}=createChippyController({
      THREE,getVan:()=>chippyVan,getTimeState:()=>({timeOfDayMode,simulationMinutes,nightBlend}),
      sceneBrightness,closeChippyMenu,getAudioState:()=>({audioContext:null,audioNodes:null})
    });
    globalThis.check={hours:chippyOpenForTime,van:chippyVan,closed:()=>closed,
      set:(mode,minutes,dt)=>{timeOfDayMode=mode;simulationMinutes=minutes;updateChippyVan(0,dt)}};
  `,context);
  const {check}=context;
  for(const [mode,minute,open] of [
    ['auto',1049,false],['auto',1050,true],['auto',0,true],['auto',239,true],
    ['auto',240,false],['auto',1440,true],['dusk',720,true],['night',300,true],['day',1140,false]
  ])assert.equal(check.hours(mode,minute),open,`${mode} ${minute}`);
  check.set('dusk',720,.75);
  assert.equal(check.van.open,false);
  assert.equal(check.van.shutter.scale.y,.5);
  assert.equal(check.van.shutter.position.y,1.975);
  assert.ok(check.van.light.intensity>0&&check.van.steam.visible);
  const partialLight=check.van.light.intensity;
  check.set('dusk',720,.75);
  assert.equal(check.van.open,true);
  assert.equal(check.van.shutter.visible,false);
  assert.ok(check.van.light.intensity>partialLight);
  check.set('auto',240,.75);
  assert.equal(check.van.open,false);
  assert.equal(check.van.shutter.visible,true);
  assert.equal(check.van.shutter.scale.y,.5);
  assert.ok(check.van.light.intensity>0&&check.van.light.intensity<partialLight*2);
  assert.equal(check.van.steam.visible,false);
  assert.equal(check.closed(),1);
  check.set('auto',240,.75);
  assert.equal(check.van.shutter.scale.y,1);
  assert.equal(check.van.light.intensity,0);
  assert.equal(check.van.warm.emissiveIntensity,0);
  assert.equal(check.van.menuMaterial.emissiveIntensity,0);
  assert.equal(check.van.steam.visible,false);
  assert.equal(check.closed(),1);
  check.set('night',300,.75);
  check.set('day',300,.75);
  assert.equal(check.van.open,false);
  assert.equal(check.van.shutter.scale.y,1);
  assert.equal(check.closed(),1);
});

test('chippy purchases require an open van and enough pocket change',()=>{
  const context={};
  runInNewContext(`
    ${section('    const chippyMenuItems=[','    const bossmanMenuItems=[')}
    let chippyVan={open:true},pocketChangePence=200,closed=0,saves=0,worldSync=null;
    const needs={},logs=[],thoughtBubble={style:{}};
    function changeNeed(key,value){needs[key]=(needs[key]||0)+value}
    function saveShopState(){saves++} function saveNeeds(){} function renderNeeds(){}
    function renderPocketChange(){} function recordDiscovery(){} function showToast(){}
    function closeChippyMenu(){closed++} function log(text){logs.push(text)}
    function formatPence(value){return String(value)}
    async function postFileSave(){}
    ${section('    function buyChippyItem(item,',"    document.querySelector('#chippyMenuClose')")}
    globalThis.purchase={buy:buyChippyItem,items:chippyMenuItems,needs,logs,
      cash:()=>pocketChangePence,saves:()=>saves,close:()=>{chippyVan.open=false},closed:()=>closed};
  `,context);
  const {purchase}=context;
  purchase.buy(purchase.items[0]);
  assert.equal(purchase.cash(),0);
  assert.equal(purchase.needs.fullness,42);
  assert.equal(purchase.saves(),1);
  assert.match(purchase.logs[0],/Chippy review/);
  purchase.buy(purchase.items[1]);
  assert.equal(purchase.saves(),1);
  purchase.close();purchase.buy(purchase.items[2]);
  assert.equal(purchase.closed(),1);
  assert.equal(purchase.cash(),0);
});

test('chippy ambience is quiet when closed or distant and uses the ambient output',()=>{
  const context={createChippyController};
  runInNewContext(`
    let distance=2,soundOn=true,starts=0,stops=0;
    const outputs=[],targets=[],masterAmbientGain={};
    function node(){
      return {gain:{value:0,setTargetAtTime:value=>targets.push(value)},frequency:{value:0},
        connect(other){outputs.push(other);return other},disconnect(){},start(){starts++},stop(){stops++}};
    }
    const audioContext={sampleRate:10,currentTime:1,
      createBuffer:()=>({getChannelData:()=>new Float32Array(20)}),
      createBufferSource:node,createBiquadFilter:node,createGain:node,createOscillator:node};
    const audioNodes={masterAmbientGain},camera={position:{distanceTo:()=>distance}};
    const chippyVan={servingHours:false,shutterProgress:0,blipSpot:{}};
    const {updateChippyAudio}=createChippyController({
      camera,getVan:()=>chippyVan,getAudioState:()=>({audioContext,audioNodes,soundOn})
    });
    globalThis.audio={update:updateChippyAudio,van:chippyVan,targets,outputs,masterAmbientGain,
      starts:()=>starts,stops:()=>stops,setDistance:value=>{distance=value},mute:()=>{soundOn=false}};
  `,context);
  const {audio}=context;
  audio.update();assert.equal(audio.starts(),0);
  audio.van.servingHours=true;audio.van.shutterProgress=.5;audio.update();
  assert.equal(audio.starts(),2);
  assert.ok(audio.outputs.includes(audio.masterAmbientGain));
  assert.ok(audio.targets.at(-1)>0);
  audio.setDistance(16);audio.update();assert.equal(audio.targets.at(-1),0);
  audio.setDistance(2);audio.van.servingHours=false;audio.van.shutterProgress=.25;audio.update();
  assert.ok(audio.targets.at(-1)>0);
  audio.van.shutterProgress=0;audio.update();
  assert.equal(audio.stops(),2);
  assert.equal(audio.van.audio,null);
  const count=audio.targets.length;
  audio.mute();audio.update();assert.equal(audio.targets.length,count);
});
