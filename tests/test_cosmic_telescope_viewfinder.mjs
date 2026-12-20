import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../src/ui-hud.js',import.meta.url));
const {createCosmicTelescopeViewfinder,formatOrbitalTelemetry}=await import(
  `data:text/javascript;base64,${source.toString('base64')}`);

test('viewfinder opens, animates, and labels a rare UFO sighting',()=>{
  const callbacks=new Map(),cancelled=[];
  let nextFrame=1;
  const context={
    clearRect(){},save(){},beginPath(){},arc(){},clip(){},fillRect(){},fill(){},stroke(){},moveTo(){},lineTo(){},
    restore(){},createRadialGradient(){return{addColorStop(){}}},
    createLinearGradient(){return{addColorStop(){}}}
  };
  const canvas={width:512,height:512,getContext:()=>context};
  const status={textContent:''},telemetry={textContent:''},listeners={};
  const closeButton={addEventListener(type,handler){listeners[`button:${type}`]=handler},focus(){}};
  const dialog={
    open:false,addEventListener(type,handler){listeners[type]=handler},
    querySelector(selector){
      if(selector==='canvas')return canvas;
      if(selector==='[data-telescope-status]')return status;
      if(selector==='[data-telescope-telemetry]')return telemetry;
      if(selector==='[data-telescope-close]')return closeButton;
      return null;
    },
    showModal(){this.open=true},close(){this.open=false;listeners.close()}
  };
  const root={querySelector(selector){
    if(selector==='#cosmicTelescopeDialog')return dialog;
    if(selector==='canvas')return canvas;
    if(selector==='[data-telescope-status]')return status;
    if(selector==='[data-telescope-telemetry]')return telemetry;
    if(selector==='[data-telescope-close]')return closeButton;
    return null;
  },defaultView:{
    requestAnimationFrame(callback){const id=nextFrame++;callbacks.set(id,callback);return id},
    cancelAnimationFrame(id){cancelled.push(id);callbacks.delete(id)}
  }};
  const viewfinder=createCosmicTelescopeViewfinder(root);
  const snapshot={latitude:-51.5,longitude:12.25,altitude:418.2,velocity:27650,receivedAt:Date.now()};
  assert.equal(viewfinder.open({ufoStreak:true,orbitalTelemetry:snapshot}),true);
  assert.equal(dialog.open,true);
  assert.equal(status.textContent,'UFO STREAK · RESEARCH LOGGED');
  assert.equal(telemetry.textContent,'ISS LIVE · 51.50° S, 12.25° E · 418 km · 27,650 km/h');
  assert.match(formatOrbitalTelemetry(snapshot,snapshot.receivedAt+900000),/^ISS LAST READING/);
  viewfinder.setTelemetry(null);assert.match(telemetry.textContent,/AWAITING SIGNAL/);
  const [frame,draw]=callbacks.entries().next().value;
  callbacks.delete(frame);draw(1000);
  assert.equal(callbacks.size,1);
  viewfinder.close();
  assert.equal(dialog.open,false);
  assert.equal(callbacks.size,0);
  assert.ok(cancelled.length>0);
});
