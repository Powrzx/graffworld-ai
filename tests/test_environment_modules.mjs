import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
const environmentSource=readFileSync(new URL('../src/world-environment.js',import.meta.url));
const {createPrecipitation,createSkySystem,setupOrbitWeather,createDynamicWeatherController,
  classifyWalkSurface,dayNightLightingBlend,
  seasonalWeatherWeights,chooseNaturalWeather,weatherFrontDurationMs,manualWeatherHoldMs,
  weatherTransitionDurationMs,validWeatherState}=await import(`data:text/javascript;base64,${environmentSource.toString('base64')}`);
const hudSource=readFileSync(new URL('../src/ui-hud.js',import.meta.url));
const {updateWeatherSelect}=await import(`data:text/javascript;base64,${hudSource.toString('base64')}`);

test('building lights ease from daylight through dusk and stay full at night',()=>{
  assert.equal(dayNightLightingBlend(0),0);
  assert.equal(dayNightLightingBlend(.21),.5);
  assert.equal(dayNightLightingBlend(.42),1);
  assert.equal(dayNightLightingBlend(1),1);
  assert.throws(()=>dayNightLightingBlend(NaN),TypeError);
});

test('walk surfaces distinguish garden grass, exposed snow, and sheltered concrete',()=>{
  assert.equal(classifyWalkSurface({zoneId:'community-garden'}),'grass');
  assert.equal(classifyWalkSurface({zoneId:'estate-pond'}),'grass');
  assert.equal(classifyWalkSurface({zoneId:'ufo'}),'gravel');
  assert.equal(classifyWalkSurface({weatherMode:'rain'}),'puddle');
  assert.equal(classifyWalkSurface({zoneId:'estate-pond',weatherMode:'rain'}),'grass');
  assert.equal(classifyWalkSurface({weatherMode:'rain',insideUnderpass:true}),'concrete');
  assert.equal(classifyWalkSurface({weatherMode:'snow',snowActive:true}),'snow');
  assert.equal(classifyWalkSurface({zoneId:'community-garden',weatherMode:'snow',
    snowActive:true,insideUnderpass:true}),'concrete');
  assert.equal(classifyWalkSurface({weatherMode:'snow',snowActive:false}),'concrete');
  assert.throws(()=>classifyWalkSurface({weatherMode:'hail'}),TypeError);
});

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

test('precipitation covers a 110-unit field, stays within 32 units, and blends rain streaks with snow',()=>{
  const world=new THREE.Group(),camera=new THREE.PerspectiveCamera();
  camera.position.set(17,2,-23);
  const roof=new THREE.Box3(new THREE.Vector3(-1,2,-1),new THREE.Vector3(1,3,1));
  let weather='clear',intensity=0;
  const particles=createPrecipitation({THREE,world,camera,rainColor:'#bad8e8',shelterRoofBounds:roof,
    findSceneObject:()=>null,getWeatherMode:()=>weather,getRainIntensity:()=>intensity});
  weather='drizzle';intensity=.4;particles.setPrecipitation(weather,intensity,true);
  assert.equal(particles.rain.geometry.drawRange.count,1440);
  assert.equal(particles.rain.visible,true);
  assert.equal(particles.rainStreaks.visible,true);
  const positions=particles.rain.geometry.attributes.position;
  for(let i=0;i<positions.count;i++){
    assert.ok(positions.getX(i)>=-38&&positions.getX(i)<=72);
    assert.ok(positions.getZ(i)>=-78&&positions.getZ(i)<=32);
    assert.ok(positions.getY(i)>=0&&positions.getY(i)<=32);
  }
  camera.position.set(117,2,-123);
  particles.updateRainParticles(.016,1);
  for(let i=0;i<particles.rain.geometry.drawRange.count;i++){
    assert.ok(positions.getX(i)>=62&&positions.getX(i)<=172);
    assert.ok(positions.getZ(i)>=-178&&positions.getZ(i)<=-68);
  }
  weather='snow';intensity=0;particles.setPrecipitation(weather,intensity,true);
  assert.equal(particles.rain.geometry.drawRange.count,3600);
  assert.equal(particles.rain.material.size,.12);
  assert.equal(particles.isUnderSnowShelter(new THREE.Vector3(0,1,0)),true);
  assert.equal(particles.isUnderSnowShelter(new THREE.Vector3(2,1,0)),false);
  particles.updateRainParticles(.016,2);
  weather='clear';particles.setPrecipitation(weather,0,true);
  assert.equal(particles.rain.visible,false);
  assert.equal(particles.rainStreaks.visible,false);
  assert.equal(particles.rainSplashes.visible,false);
});

test('additional awnings provide dry shelter and stop rain at the roof surface',()=>{
  const world=new THREE.Group(),camera=new THREE.PerspectiveCamera(),shelters=[];
  let weather='clear',intensity=0;
  const particles=createPrecipitation({THREE,world,camera,rainColor:'#bad8e8',
    shelterRoofBounds:new THREE.Box3(),findSceneObject:()=>null,getWeatherMode:()=>weather,
    getRainIntensity:()=>intensity,additionalShelters:shelters});
  shelters.push({bounds:new THREE.Box3(new THREE.Vector3(4,0,4),new THREE.Vector3(6,4,6)),roofY:2});
  weather='rain';intensity=1;particles.setPrecipitation(weather,intensity,true);
  assert.equal(particles.isUnderSnowShelter(new THREE.Vector3(5,1,5)),true);
  assert.equal(particles.isUnderSnowShelter(new THREE.Vector3(5,2.1,5)),false);
  const position=particles.rain.geometry.attributes.position;
  position.setXYZ(0,5,1,5);
  particles.updateRainParticles(.016,1);
  assert.ok(position.getY(0)>2);
});

test('weather fronts use seasonal weights, bounded durations, manual holds, and gradual blending',()=>{
  assert.deepEqual(seasonalWeatherWeights(11),{snow:.42,clear:.38,drizzle:.14,rain:.06});
  assert.deepEqual(seasonalWeatherWeights(0),{snow:.42,clear:.38,drizzle:.14,rain:.06});
  assert.deepEqual(seasonalWeatherWeights(6),{clear:.4,drizzle:.3,rain:.2,snow:.1});
  assert.equal(chooseNaturalWeather(()=>.419,11),'snow');
  assert.equal(chooseNaturalWeather(()=>.42,11),'clear');
  assert.equal(weatherFrontDurationMs(()=>0),12*60*1000);
  assert.equal(weatherFrontDurationMs(()=>.999),12*60*1000+Math.floor(.999*10*60*1000));
  assert.equal(manualWeatherHoldMs(()=>0),15*60*1000);
  assert.equal(weatherTransitionDurationMs(()=>.999),34990);
  let now=1000000;
  const changed=[];
  const controller=createDynamicWeatherController({now:()=>now,random:()=>.5,month:()=>11,
    onStateChange:(next,previous,reason)=>changed.push({next,previous,reason})});
  const picked=controller.setManualPreset('snow',now);
  const state=controller.getState();
  assert.equal(picked.mode,'snow');
  assert.equal(state.transitionDurationMs,30000);
  assert.ok(state.manualUntil-now>=15*60*1000);
  assert.ok(validWeatherState(state));
  now+=15000;
  const midpoint=controller.snapshot(now);
  assert.ok(midpoint.mix.snow>.4&&midpoint.mix.snow<.6);
  now=state.manualUntil-1;
  assert.equal(controller.update(now,true).mode,'snow');
  now=state.manualUntil;
  assert.equal(controller.update(now,true).mode,'clear');
  assert.equal(controller.getState().manualUntil,0);
  assert.equal(changed.at(-1).reason,'resume');
  assert.equal(validWeatherState({...state,manualUntil:-1}),false);
});

test('dynamic weather only updates the existing four dropdown presets',()=>{
  const options=['clear','drizzle','rain','snow'].map(value=>({value}));
  const select={value:'clear',options};
  assert.equal(updateWeatherSelect(select,'snow'),true);
  assert.equal(select.value,'snow');
  assert.equal(select.options.length,4);
  assert.throws(()=>updateWeatherSelect(select,'storm'),/existing weather mode/);
});

test('Orbit weather sync maps a valid response and stops its timer when disabled',async()=>{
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
    setupOrbitWeather({worldStore,weather,setWeather:value=>values.push(value),
      log:value=>logs.push(value),thoughtBubble,showToast:()=>assert.fail('unexpected weather error')});
    click();await new Promise(resolve=>setImmediate(resolve));
    assert.equal(weather.value,'rain');
    assert.deepEqual(values,['rain']);
    assert.match(logs[0],/heavy rain/);
    click();
    assert.equal(cleared,true);
    assert.equal(saved.get('underpassRealOrbitWeather'),'false');
  }finally{
    Object.assign(globalThis,original);
  }
});
