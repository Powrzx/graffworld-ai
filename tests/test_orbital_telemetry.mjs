import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

test('fresh ISS readings drive Blip, the radio, and telescope without inventing an overhead pass',()=>{
  const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=source.indexOf('    function playOrbitalRadioPing(){');
  const end=source.indexOf('    setInterval(()=>{if(!worldSync||worldSync.isHost())persistOfflineCatchup()',start);
  assert.ok(start>=0&&end>start);
  const calls=[],intervals=[],brain={orbitalTelemetry:null},bubble={textContent:'',style:{}};
  const readout={textContent:''},viewfinder={dialog:{open:true},
    setTelemetry:value=>calls.push(['telescope',value])};
  let config,near=true;
  const context={
    blipBrain:brain,worldSync:null,syncReady:false,ownsBlipBrain:()=>true,
    invalidateOrbitalTelemetry:null,environmentLoaded:true,ufoCrashCenter:{},
    camera:{position:{distanceTo:()=>near?10:21}},thoughtBubble:bubble,
    createOrbitalTelemetryMonitor:options=>{config=options;return {update:()=>calls.push(['poll']),invalidate(){}}},
    changeNeed:(...args)=>calls.push(['need',...args]),renderNeeds:()=>{},saveNeeds:()=>{},
    recordBrainHobbySession:id=>calls.push(['hobby',id]),
    log:text=>calls.push(['diary',text]),saveBlipBrain:()=>calls.push(['save']),
    renderRadioArchive:()=>calls.push(['radio']),cosmicTelescopeViewfinder:viewfinder,
    playEstateTone:kind=>calls.push(['tone',kind]),postFileSave:async()=>{},
    document:{querySelector:()=>readout},formatOrbitalTelemetry:()=> 'ISS READING',
    setInterval:(fn,delay)=>{intervals.push({fn,delay})},console
  };
  runInNewContext(source.slice(start,end),context);
  assert.equal(config.hasAuthority(),true);
  assert.equal(intervals[0].delay,30000);
  assert.deepEqual(calls.shift(),['poll']);
  const snapshot={altitude:418.2,velocity:27650};
  config.onUpdate(snapshot);
  assert.ok(calls.some(call=>call[0]==='need'&&call[1]==='wonder'&&call[2]===10));
  assert.ok(calls.some(call=>call[0]==='hobby'&&call[1]==='radioAstronomy'));
  assert.ok(calls.some(call=>call[0]==='tone'&&call[1]==='orbit'));
  assert.match(bubble.textContent,/418 km.*27,650 km\/h/);
  assert.doesNotMatch(bubble.textContent,/overhead/i);
  assert.ok(calls.some(call=>call[0]==='diary'&&call[1].includes(bubble.textContent)));
  assert.ok(calls.some(call=>call[0]==='telescope'&&call[1]===snapshot));
  assert.ok(calls.some(call=>call[0]==='radio'));
  near=false;calls.length=0;config.onUpdate(snapshot);
  assert.equal(calls.some(call=>call[0]==='tone'),false);
  intervals[0].fn();assert.equal(readout.textContent,'ISS READING');
});
