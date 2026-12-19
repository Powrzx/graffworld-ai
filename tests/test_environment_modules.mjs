import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
const environmentSource=readFileSync(new URL('../src/world-environment.js',import.meta.url));
const {createPrecipitation,createSkySystem,setupSheffieldWeather}=await import(`data:text/javascript;base64,${environmentSource.toString('base64')}`);

test('sky presets and clock transitions retain their lighting and phase',()=>{
  const scene=new THREE.Scene();
  scene.background=new THREE.Color();scene.fog=new THREE.FogExp2();
  const camera=new THREE.PerspectiveCamera(),winterLight=new THREE.PointLight();
  const state={syncRealClock:false,simulationMinutes:720,timeOfDayMode:'day',nightBlend:0,
    weatherMode:'clear',snowBlend:0,weatherFogFactor:1};
  let phase='';
  const tunnelBlends=[];
  const sky=createSkySystem({THREE,scene,camera,state,
    timeModeDescriptions:{day:'Day',dusk:'Dusk',night:'Retro Night'},
    sceneBrightness:()=>1,localMinuteOfDay:()=>120,getWinterShopLight:()=>winterLight,
    updateClockDisplay(){},updateClockSyncButton(){},updateTimeOfDayUI:value=>{phase=value},
    applyHudTheme(){},updateTunnelLighting(){tunnelBlends.push(state.nightBlend)},updateNightGlowMaterials(){}});
  sky.applyTimeOfDay(0);
  assert.equal(phase,'DAY');
  assert.equal(scene.background.getHexString(),new THREE.Color('#8FAEC9').getHexString());
  assert.equal(state.nightBlend,0);
  state.timeOfDayMode='night';state.weatherMode='snow';
  sky.applyTimeOfDay(1,1);
  assert.equal(phase,'RETRO NIGHT');
  assert.equal(state.nightBlend,1);
  assert.deepEqual(tunnelBlends,[0,1]);
  assert.ok(state.snowBlend>0&&winterLight.visible);
  state.timeOfDayMode='auto';state.syncRealClock=true;
  sky.applyTimeOfDay(2);
  assert.equal(state.simulationMinutes,120);
  assert.equal(phase,'RETRO NIGHT');
});

test('precipitation switches between drizzle, snow and clear without losing shelter checks',()=>{
  const world=new THREE.Group(),camera=new THREE.PerspectiveCamera();
  const roof=new THREE.Box3(new THREE.Vector3(-1,2,-1),new THREE.Vector3(1,3,1));
  let weather='clear',intensity=0;
  const particles=createPrecipitation({THREE,world,camera,rainColor:'#bad8e8',shelterRoofBounds:roof,
    findSceneObject:()=>null,getWeatherMode:()=>weather,getRainIntensity:()=>intensity});
  weather='drizzle';intensity=.4;particles.setPrecipitation(weather,intensity,true);
  assert.equal(particles.rain.geometry.drawRange.count,700);
  assert.equal(particles.rain.visible,true);
  particles.updateRainParticles(.016,1);
  weather='snow';intensity=0;particles.setPrecipitation(weather,intensity,true);
  assert.equal(particles.rain.geometry.drawRange.count,1100);
  assert.equal(particles.rain.material.size,.1);
  assert.equal(particles.isUnderSnowShelter(new THREE.Vector3(0,1,0)),true);
  assert.equal(particles.isUnderSnowShelter(new THREE.Vector3(2,1,0)),false);
  particles.updateRainParticles(.016,2);
  weather='clear';particles.setPrecipitation(weather,0,true);
  assert.equal(particles.rain.visible,false);
  assert.equal(particles.rainSplashes.visible,false);
});

test('Sheffield weather sync maps a valid response and stops its timer when disabled',async()=>{
  const original={document:globalThis.document,fetch:globalThis.fetch,
    setInterval:globalThis.setInterval,clearInterval:globalThis.clearInterval};
  let click,cleared=false;
  const button={classList:{toggle(){}},setAttribute(){},addEventListener:(event,handler)=>{click=handler}};
  const weather={value:''},thoughtBubble={style:{}},saved=new Map(),values=[],logs=[];
  try{
    globalThis.document={querySelector:()=>button};
    globalThis.fetch=async()=>({ok:true,json:async()=>({current:{rain:1,weather_code:61,temperature_2m:8,snowfall:0}})});
    globalThis.setInterval=()=>17;
    globalThis.clearInterval=id=>{cleared=id===17};
    const worldStore={getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)};
    setupSheffieldWeather({worldStore,weather,setWeather:value=>values.push(value),
      log:value=>logs.push(value),thoughtBubble,showToast:()=>assert.fail('unexpected weather error')});
    click();await new Promise(resolve=>setImmediate(resolve));
    assert.equal(weather.value,'rain');
    assert.deepEqual(values,['rain']);
    assert.match(logs[0],/heavy rain/);
    click();
    assert.equal(cleared,true);
    assert.equal(saved.get('underpassRealSheffieldWeather'),'false');
  }finally{
    Object.assign(globalThis,original);
  }
});
