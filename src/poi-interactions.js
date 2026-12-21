export function createArcadeCabinetController({getBalance,charge,onInsufficient=()=>{}}){
  if(typeof getBalance!=='function'||typeof charge!=='function'||typeof onInsufficient!=='function'){
    throw new TypeError('Arcade cabinet transaction dependencies are unavailable');
  }
  function play(){
    const balance=getBalance();
    if(!Number.isSafeInteger(balance)||balance<0)throw new TypeError('Pocket change balance is invalid');
    if(balance<50){onInsufficient();return{ok:false,message:'Need 50p Pocket Change'};}
    if(charge(50)!==true)return{ok:false,message:'Arcade purchase could not be saved'};
    return{ok:true};
  }
  return{play};
}

export function createLaunderetteController({getBalance,charge,onInsufficient=()=>{}}){
  if(typeof getBalance!=='function'||typeof charge!=='function'||typeof onInsufficient!=='function'){
    throw new TypeError('Launderette transaction dependencies are unavailable');
  }
  function startWash(){
    const balance=getBalance();
    if(!Number.isSafeInteger(balance)||balance<0)throw new TypeError('Pocket change balance is invalid');
    if(balance<50){onInsufficient();return{ok:false,message:'Need 50p Pocket Change'};}
    if(charge(50)!==true)return{ok:false,message:'Launderette purchase could not be saved'};
    return{ok:true};
  }
  return{startWash};
}

export function validLaunderetteState(value){
  let state=value;
  if(typeof value==='string'){
    try{state=JSON.parse(value)}
    catch{return false}
  }
  return Boolean(state&&typeof state==='object'&&!Array.isArray(state)&&state.version===1&&
    Number.isSafeInteger(state.cycleUntil)&&state.cycleUntil>=0&&
    Number.isSafeInteger(state.buffUntil)&&state.buffUntil>=0);
}

const cosmicGardenSlotCount=4;
const cosmicGardenGrowthPerStageMs=60000;
const cosmicGardenMaximumGrowthMs=cosmicGardenGrowthPerStageMs*2;

export function createCosmicGardenState(now=Date.now()){
  if(!Number.isFinite(now)||now<0)throw new RangeError('Cosmic garden time is invalid');
  return{version:1,scoops:0,slots:Array.from({length:cosmicGardenSlotCount},()=>({
    stage:0,growthMs:0,lastAt:now,wateredUntil:0,observed:false
  }))};
}

export function validCosmicGardenState(value){
  let state=value;
  if(typeof value==='string'){
    try{state=JSON.parse(value)}
    catch{return false}
  }
  return Boolean(state&&typeof state==='object'&&!Array.isArray(state)&&state.version===1&&
    Number.isSafeInteger(state.scoops)&&state.scoops>=0&&state.scoops<=4&&
    Array.isArray(state.slots)&&state.slots.length===cosmicGardenSlotCount&&state.slots.every(slot=>
      slot&&typeof slot==='object'&&!Array.isArray(slot)&&
      Number.isSafeInteger(slot.stage)&&slot.stage>=0&&slot.stage<=3&&
      Number.isFinite(slot.growthMs)&&slot.growthMs>=0&&slot.growthMs<=cosmicGardenMaximumGrowthMs&&
      Number.isFinite(slot.lastAt)&&slot.lastAt>=0&&
      Number.isFinite(slot.wateredUntil)&&slot.wateredUntil>=0&&typeof slot.observed==='boolean'&&
      (!slot.observed||slot.stage===3)&&
      (slot.stage===0?slot.growthMs===0:slot.stage===Math.min(3,1+Math.floor(slot.growthMs/cosmicGardenGrowthPerStageMs))) ));
}

function assertCosmicGardenState(state,now){
  if(!validCosmicGardenState(state))throw new TypeError('Cosmic garden state is invalid');
  if(!Number.isFinite(now)||now<0)throw new RangeError('Cosmic garden time is invalid');
}

function copyCosmicGardenState(state){
  return{version:1,scoops:state.scoops,slots:state.slots.map(slot=>({...slot}))};
}

export function scoopCosmicGardenWater(state){
  if(!validCosmicGardenState(state))throw new TypeError('Cosmic garden state is invalid');
  if(state.scoops>=4)return{state:copyCosmicGardenState(state),ok:false};
  const next=copyCosmicGardenState(state);next.scoops++;
  return{state:next,ok:true};
}

export function plantCosmicSeed(state,index,now=Date.now()){
  assertCosmicGardenState(state,now);
  if(!Number.isSafeInteger(index)||index<0||index>=cosmicGardenSlotCount)throw new RangeError('Cosmic garden slot is invalid');
  const next=copyCosmicGardenState(state),slot=next.slots[index];
  if(slot.stage!==0&&slot.stage!==3)return{state:next,ok:false};
  next.slots[index]={stage:1,growthMs:0,lastAt:now,wateredUntil:0,observed:false};
  return{state:next,ok:true};
}

export function waterCosmicSprout(state,index,now=Date.now()){
  assertCosmicGardenState(state,now);
  if(!Number.isSafeInteger(index)||index<0||index>=cosmicGardenSlotCount)throw new RangeError('Cosmic garden slot is invalid');
  const next=copyCosmicGardenState(state),slot=next.slots[index];
  if(next.scoops===0||slot.stage<1||slot.stage>=3)return{state:next,ok:false};
  next.scoops--;
  slot.wateredUntil=Math.max(slot.lastAt,now)+120000;
  slot.lastAt=Math.max(slot.lastAt,now);
  return{state:next,ok:true};
}

export function advanceCosmicGarden(state,now=Date.now(),weather='clear'){
  assertCosmicGardenState(state,now);
  if(typeof weather!=='string')throw new TypeError('Cosmic garden weather is invalid');
  const next=copyCosmicGardenState(state),bloomed=[];
  const rainBoost=/drizzle|rain/i.test(weather)?1.35:1;
  for(let index=0;index<next.slots.length;index++){
    const slot=next.slots[index],delta=Math.min(86400000,Math.max(0,now-slot.lastAt));
    slot.lastAt=Math.max(slot.lastAt,now);
    if(slot.stage===0||slot.stage===3||delta===0)continue;
    const previousStage=slot.stage;
    slot.growthMs=Math.min(cosmicGardenMaximumGrowthMs,slot.growthMs+
      delta*rainBoost*(now<slot.wateredUntil?2:1));
    slot.stage=Math.min(3,1+Math.floor(slot.growthMs/cosmicGardenGrowthPerStageMs));
    if(previousStage<3&&slot.stage===3)bloomed.push(index);
  }
  return{state:next,bloomed};
}

export function markCosmicSproutObserved(state,index){
  if(!validCosmicGardenState(state))throw new TypeError('Cosmic garden state is invalid');
  if(!Number.isSafeInteger(index)||index<0||index>=cosmicGardenSlotCount)throw new RangeError('Cosmic garden slot is invalid');
  const next=copyCosmicGardenState(state),slot=next.slots[index];
  if(slot.stage!==3||slot.observed)return{state:next,ok:false};
  slot.observed=true;
  return{state:next,ok:true};
}

const buildingSoundProfiles={
  substation:{toneHz:50,toneGain:.014,noiseGain:.0008,lowpass:180,radius:20},
  launderette:{toneHz:68,toneGain:.008,noiseGain:.009,lowpass:520,radius:19,pulse:1.15},
  arcade:{toneHz:392,toneGain:.0038,noiseGain:.0015,lowpass:1100,radius:17,pulse:2.6},
  shedplot:{toneHz:145,toneGain:.0015,noiseGain:.008,lowpass:1500,radius:20,pulse:.38}
};

export function buildingSoundAttenuation(distance,radius){
  if(!Number.isFinite(distance)||distance<0||!Number.isFinite(radius)||radius<=0){
    throw new RangeError('Building sound distance and radius are invalid');
  }
  const value=Math.max(0,Math.min(1,1-distance/radius));
  return value*value*(3-2*value);
}

export function createBuildingMicroSoundscapes({getAudioState}){
  if(typeof getAudioState!=='function')throw new TypeError('Building soundscape audio state is unavailable');
  const loops=new Map();
  function createLoop(id,kind,state){
    const context=state.audioContext,output=state.audioNodes?.masterAmbientGain;
    if(!output)return null;
    const profile=buildingSoundProfiles[kind];
    if(!profile)throw new RangeError(`Unsupported building soundscape: ${kind}`);
    const sourceGain=context.createGain(),panner=context.createPanner(),tone=context.createOscillator(),
      toneGain=context.createGain(),filter=context.createBiquadFilter(),noise=context.createBufferSource(),
      noiseFilter=context.createBiquadFilter(),noiseGain=context.createGain();
    panner.panningModel='HRTF';panner.distanceModel='linear';panner.refDistance=2;
    panner.maxDistance=profile.radius;panner.rolloffFactor=1;
    filter.type='lowpass';filter.frequency.value=profile.lowpass;
    tone.type=kind==='arcade'?'triangle':'sine';tone.frequency.value=profile.toneHz;
    toneGain.gain.value=profile.toneGain;
    const overtone=context.createOscillator(),overtoneGain=context.createGain();
    overtone.type=kind==='arcade'?'triangle':'sine';
    overtone.frequency.value=kind==='arcade'?523.25:profile.toneHz*1.5;
    overtoneGain.gain.value=kind==='arcade'?profile.toneGain*.62:profile.toneGain*.18;
    const buffer=context.createBuffer(1,context.sampleRate,context.sampleRate),samples=buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    noise.buffer=buffer;noise.loop=true;noiseFilter.type='lowpass';noiseFilter.frequency.value=profile.lowpass;
    noiseGain.gain.value=profile.noiseGain;
    sourceGain.gain.value=0;
    tone.connect(toneGain).connect(filter);overtone.connect(overtoneGain).connect(filter);
    filter.connect(sourceGain);noise.connect(noiseFilter).connect(noiseGain).connect(sourceGain);
    sourceGain.connect(panner).connect(output);
    tone.start();overtone.start();noise.start();
    const loop={id,kind,profile,sourceGain,panner,toneGain,noiseGain,lastUpdate:-Infinity};
    loops.set(id,loop);return loop;
  }
  function update(sources,listener,time,nightBlend=1){
    if(!Array.isArray(sources)||!listener||
      !['x','y','z'].every(key=>Number.isFinite(listener[key]))||!Number.isFinite(time)||time<0||
      !Number.isFinite(nightBlend)||nightBlend<0||nightBlend>1){
      throw new TypeError('Building soundscape positions are invalid');
    }
    const state=getAudioState(),context=state?.audioContext,output=state?.audioNodes?.masterAmbientGain;
    if(!state?.soundOn||!Number.isFinite(state.ambientVolume)||state.ambientVolume<=0||
      !context||context.state!=='running'||!output){
      return false;
    }
    const liveIds=new Set();
    for(const source of sources){
      const profile=buildingSoundProfiles[source?.kind];
      if(!source||typeof source.id!=='string'||!profile||!source.position||
        !['x','y','z'].every(key=>Number.isFinite(source.position[key]))){
        throw new TypeError('Building sound source is invalid');
      }
      liveIds.add(source.id);
      const radius=Number.isFinite(source.radius)?source.radius:profile.radius;
      const distance=Math.hypot(source.position.x-listener.x,source.position.y-listener.y,
        source.position.z-listener.z);
      let loop=loops.get(source.id);
      if(!loop&&distance<radius)loop=createLoop(source.id,source.kind,state);
      if(!loop)continue;
      const now=context.currentTime;
      const level=buildingSoundAttenuation(distance,radius)*(source.nightOnly?nightBlend:1);
      if(loop.lastUpdate===-Infinity||now-loop.lastUpdate>=.15){
        const pulse=profile.pulse?(.45+.55*(.5+.5*Math.sin(time*profile.pulse*Math.PI*2))):1;
        loop.sourceGain.gain.setTargetAtTime(level,now,.28);
        loop.toneGain.gain.setTargetAtTime(profile.toneGain*pulse,now,.12);
        loop.noiseGain.gain.setTargetAtTime(profile.noiseGain*pulse,now,.12);
        loop.lastUpdate=now;
      }
      if(typeof loop.panner.positionX?.setValueAtTime==='function'){
        loop.panner.positionX.setValueAtTime(source.position.x,now);
        loop.panner.positionY.setValueAtTime(source.position.y,now);
        loop.panner.positionZ.setValueAtTime(source.position.z,now);
      }else loop.panner.setPosition(source.position.x,source.position.y,source.position.z);
    }
    for(const [id,loop] of loops){
      if(liveIds.has(id))continue;
      loop.sourceGain.gain.setTargetAtTime(0,context.currentTime,.28);
    }
    return true;
  }
  return{update};
}

export function createArcadeCabinetAudio({getAudioState}){
  if(typeof getAudioState!=='function')throw new TypeError('Arcade audio state is unavailable');
  let nextAttractAt=0,playbackUntil=0;
  function schedule(frequency,start,duration,volume=.035){
    const state=getAudioState(),context=state?.audioContext;
    if(!state?.soundOn||state.ambientVolume<=0||!context||context.state!=='running')return false;
    const oscillator=context.createOscillator(),gain=context.createGain();
    oscillator.type='square';oscillator.frequency.setValueAtTime(frequency,start);
    gain.gain.setValueAtTime(volume,start);
    gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
    oscillator.connect(gain).connect(state.audioNodes?.masterAmbientGain||context.destination);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect()};
    oscillator.start(start);oscillator.stop(start+duration);
    return true;
  }
  function playSequence(frequencies,spacing=.19,volume=.055){
    const state=getAudioState(),context=state?.audioContext;
    if(!state?.soundOn||state.ambientVolume<=0||!context||context.state!=='running')return false;
    const start=context.currentTime+.015;
    frequencies.forEach((frequency,index)=>schedule(frequency,start+index*spacing,.14,volume));
    playbackUntil=start+frequencies.length*spacing;
    return true;
  }
  function playAttract(){
    const state=getAudioState(),context=state?.audioContext;
    if(!context)return false;
    playbackUntil=context.currentTime+.14;
    return schedule(880,context.currentTime+.01,.12,.026);
  }
  function playCelebration(){
    return playSequence([659,784,880,1047,880,1047,1175,1319,1175,1047,880,784,659,784,880,1175],.19,.06);
  }
  function playBuzz(){
    const state=getAudioState(),context=state?.audioContext;
    if(!context)return false;
    playbackUntil=context.currentTime+.18;
    return schedule(110,context.currentTime+.01,.16,.045);
  }
  function update(distance,elapsed){
    if(!Number.isFinite(distance)||distance<0||!Number.isFinite(elapsed)||elapsed<0){
      throw new TypeError('Arcade audio proximity is invalid');
    }
    if(distance>5||elapsed<nextAttractAt)return false;
    const state=getAudioState(),context=state?.audioContext;
    if(context&&context.currentTime<playbackUntil)return false;
    nextAttractAt=elapsed+5.5;
    return playAttract();
  }
  return{playAttract,playCelebration,playBuzz,update};
}

export function createMasterAudioBus(context){
  const master=context.createGain(),limiter=context.createDynamicsCompressor();
  master.gain.value=.42;
  limiter.threshold.value=-12;limiter.knee.value=0;limiter.ratio.value=20;
  limiter.attack.value=.003;limiter.release.value=.15;
  master.connect(limiter);limiter.connect(context.destination);
  return {master,limiter};
}

export function installAudioUnlock({target,isEnabled,unlock,onError}){
  const events=['pointerdown','keydown','touchstart'];
  let pending=false;
  function handleGesture(){
    if(pending||!isEnabled())return;
    pending=true;
    let result;
    try{result=unlock()}
    catch(error){pending=false;onError(error);return}
    Promise.resolve(result).then(unlocked=>{
      pending=false;
      if(unlocked===false||!isEnabled())return;
      events.forEach(event=>target.removeEventListener(event,handleGesture,true));
    },error=>{pending=false;onError(error)});
  }
  events.forEach(event=>target.addEventListener(event,handleGesture,{capture:true,passive:true}));
}

export function createSprayHissAudio({getAudioState}){
  if(typeof getAudioState!=='function')throw new TypeError('Spray audio state is unavailable');
  let nextHissAt=0;
  return function playSprayHiss(){
    const state=getAudioState(),context=state?.audioContext,output=state?.audioNodes?.masterAmbientGain;
    if(!state?.soundOn||!Number.isFinite(state.ambientVolume)||state.ambientVolume<=0||
      !context||context.state!=='running'||!output)return;
    const now=context.currentTime;
    if(now<nextHissAt)return;
    nextHissAt=now+.12;
    const duration=.13,buffer=context.createBuffer(1,Math.ceil(context.sampleRate*duration),context.sampleRate);
    const samples=buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
    source.buffer=buffer;filter.type='highpass';filter.frequency.value=1500;
    gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(.045,now+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    source.connect(filter).connect(gain).connect(output);
    source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect()};
    source.start(now);source.stop(now+duration+.01);
  };
}

export function createProceduralFootstepAudio({getAudioState}){
  if(typeof getAudioState!=='function')throw new TypeError('Footstep audio state is unavailable');
  const profiles={
    concrete:{highpass:150,lowpass:1900,bodyHz:105,noiseGain:.108,bodyGain:.198},
    grass:{highpass:75,lowpass:900,bodyHz:92,noiseGain:.072,bodyGain:.126},
    gravel:{highpass:450,lowpass:3500,bodyHz:100,noiseGain:.135,bodyGain:.18},
    puddle:{highpass:300,lowpass:3000,bodyHz:85,noiseGain:.156,bodyGain:.144},
    snow:{highpass:750,lowpass:4200,bodyHz:125,noiseGain:.144,bodyGain:.162}
  };
  function audioOutput(){
    const state=getAudioState(),context=state?.audioContext,output=state?.audioNodes?.masterAmbientGain;
    if(!state?.soundOn||!Number.isFinite(state.ambientVolume)||state.ambientVolume<=0||
      !context||context.state!=='running'||!output)return null;
    return{context,output};
  }
  function makeNoise(context,output,profile,start,strength){
    const duration=.1,buffer=context.createBuffer(1,Math.ceil(context.sampleRate*duration),context.sampleRate);
    const samples=buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    const source=context.createBufferSource(),highpass=context.createBiquadFilter(),
      lowpass=context.createBiquadFilter(),gain=context.createGain();
    source.buffer=buffer;highpass.type='highpass';highpass.frequency.setValueAtTime(profile.highpass,start);
    lowpass.type='lowpass';lowpass.frequency.setValueAtTime(profile.lowpass,start);
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.linearRampToValueAtTime(profile.noiseGain*strength,start+.005);
    gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
    source.connect(highpass).connect(lowpass).connect(gain).connect(output);
    source.onended=()=>{source.disconnect();highpass.disconnect();lowpass.disconnect();gain.disconnect()};
    source.start(start);source.stop(start+duration);
  }
  function makeThud(context,output,profile,start,strength){
    const duration=.13,oscillator=context.createOscillator(),gain=context.createGain();
    oscillator.type='sine';oscillator.frequency.setValueAtTime(profile.bodyHz,start);
    oscillator.frequency.exponentialRampToValueAtTime(profile.bodyHz*.72,start+duration);
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.linearRampToValueAtTime(profile.bodyGain*strength,start+.005);
    gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
    oscillator.connect(gain).connect(output);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect()};
    oscillator.start(start);oscillator.stop(start+duration);
  }
  function emit(surface,strength,noiseScale=1,delay=0){
    const profile=profiles[surface];
    if(!profile)throw new RangeError('Footstep surface is unsupported');
    if(!Number.isFinite(strength)||strength<=0||strength>2||
      !Number.isFinite(noiseScale)||noiseScale<0||noiseScale>1){
      throw new RangeError('Footstep strength is invalid');
    }
    const audio=audioOutput();if(!audio)return false;
    const start=audio.context.currentTime+.005+delay;
    makeNoise(audio.context,audio.output,profile,start,strength*noiseScale);
    makeThud(audio.context,audio.output,profile,start,strength);
    return true;
  }
  function playStep(surface='concrete',strength=1){return emit(surface,strength)}
  function playLanding(surface='concrete'){
    const first=emit(surface,.72,.28);
    const second=emit(surface,.45,.16,.075);
    return first||second;
  }
  return{playStep,playLanding};
}

export function createBlipFootstepAudio({getAudioState}){
  if(typeof getAudioState!=='function')throw new TypeError('Blip footstep audio state is unavailable');
  let elapsed=0,panner=null,pannerContext=null;
  const footsteps=createProceduralFootstepAudio({getAudioState:()=>{
    const state=getAudioState();
    return {...state,audioNodes:{masterAmbientGain:panner}};
  }});
  function update({dt,moving,gait,position,surface}){
    if(!Number.isFinite(dt)||dt<0||!position||!['x','y','z'].every(key=>Number.isFinite(position[key]))||
      !['walk','jog','sprint'].includes(gait))throw new TypeError('Blip footstep input is invalid');
    if(!moving){elapsed=0;return false}
    const interval=gait==='sprint'?.3:gait==='jog'?.4:.58;
    elapsed+=dt;
    if(elapsed<interval)return false;
    elapsed%=interval;
    const state=getAudioState(),context=state?.audioContext,output=state?.audioNodes?.masterAmbientGain;
    if(!state?.soundOn||!Number.isFinite(state.ambientVolume)||state.ambientVolume<=0||
      !context||context.state!=='running'||!output)return false;
    if(!panner||pannerContext!==context){
      panner=context.createPanner();pannerContext=context;
      panner.panningModel='HRTF';panner.distanceModel='inverse';
      panner.refDistance=2;panner.maxDistance=20;panner.rolloffFactor=1;
      panner.connect(output);
    }
    if(panner.positionX){
      panner.positionX.value=position.x;panner.positionY.value=position.y;panner.positionZ.value=position.z;
    }else panner.setPosition(position.x,position.y,position.z);
    return footsteps.playStep(typeof surface==='function'?surface():surface,
      gait==='sprint'?.7:gait==='jog'?.6:.48);
  }
  return{update};
}

const blipToolHandlers=[
  'search_earth_archive','spend_pocket_change','adjust_boombox','leave_world_marker',
  'direct_graffiti_piece','social_chirp','publish_estate_zine','compose_boombox_beat','assemble_sculpture'
];
export const SCULPTURE_PARTS=Object.freeze(['crate','cone','antenna','plate','wheel']);
const sculptureMoods=['curious','cozy','inspired','playful','overwhelmed','nostalgic'];
const validSculptureParts=parts=>Array.isArray(parts)&&parts.length>=3&&parts.length<=5&&
  parts.every(part=>SCULPTURE_PARTS.includes(part));
export function validSculptures(value){
  return Array.isArray(value)&&value.length<=4&&new Set(value.map(item=>item?.id)).size===value.length&&
    value.every(item=>item&&typeof item==='object'&&!Array.isArray(item)&&
      typeof item.id==='string'&&/^sculpture-[a-z0-9-]{1,60}$/.test(item.id)&&
      typeof item.title==='string'&&item.title.trim().length>0&&item.title.length<=100&&
      typeof item.concept==='string'&&item.concept.trim().length>0&&item.concept.length<=80&&
      typeof item.inspiration==='string'&&item.inspiration.trim().length>0&&item.inspiration.length<=100&&
      sculptureMoods.includes(item.mood)&&validSculptureParts(item.parts)&&
      ['x','y','z'].every(axis=>Number.isFinite(item[axis])&&Math.abs(item[axis])<10000)&&
      Number.isFinite(item.at)&&item.at>=0);
}
export function createSculptureRecipe({id,concept,parts,mood,inspiration,position,at=Date.now()}){
  const clean=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim():'';
  concept=clean(concept);inspiration=clean(inspiration);
  const recipe={id,title:`${concept} · Orbit Assembly`,concept,parts:Array.isArray(parts)?parts.slice():parts,
    mood,inspiration,x:position?.x,y:position?.y,z:position?.z,at};
  if(!validSculptures([recipe]))throw new TypeError('Invalid sculpture recipe');
  return recipe;
}
const blipToolWallIds=['east','west','billboard','skate','halfpipe','funbox',
  'garage-door-2','garage-door-3','garage-door-4','garage-left-side','garage-right-side','garage-back-wall'];
function toolArgsMatch(args,required,optional=[]){
  return args&&typeof args==='object'&&!Array.isArray(args)&&
    required.every(key=>Object.hasOwn(args,key))&&
    Object.keys(args).every(key=>required.includes(key)||optional.includes(key));
}
export function validateBlipToolArguments(name,args){
  if(['publish_estate_zine','compose_boombox_beat'].includes(name)&&
    (args===undefined||toolArgsMatch(args,[])))return {};
  if(name==='assemble_sculpture'&&toolArgsMatch(args,['concept','parts'])&&
    typeof args.concept==='string'&&args.concept.trim().length>0&&args.concept.trim().length<=80&&
    validSculptureParts(args.parts)){
    return {concept:args.concept.trim(),parts:args.parts.slice()};
  }
  if(name==='search_earth_archive'&&toolArgsMatch(args,['topic'])&&
    typeof args.topic==='string'&&args.topic.trim().length>0&&args.topic.trim().length<=80){
    return {topic:args.topic.trim()};
  }
  if(name==='spend_pocket_change'&&toolArgsMatch(args,['item'])&&
    ['arcade_cabinet','vending_machine','graff_shop','launderette'].includes(args.item)){
    return {item:args.item};
  }
  if(name==='adjust_boombox'&&toolArgsMatch(args,['mode'],['trackIndex'])&&
    ['pause','track'].includes(args.mode)&&
    (args.mode==='pause'&&args.trackIndex===undefined||
      args.mode==='track'&&Number.isInteger(args.trackIndex)&&args.trackIndex>=0&&args.trackIndex<BOOMBOX_TRACKS.length)){
    return {mode:args.mode,...(args.trackIndex===undefined?{}:{trackIndex:args.trackIndex})};
  }
  if(name==='leave_world_marker'&&toolArgsMatch(args,['kind','note'])&&
    ['pebble_cairn','chalk_glyph'].includes(args.kind)&&typeof args.note==='string'&&
    args.note.trim().length>0&&args.note.trim().length<=100){
    return {kind:args.kind,note:args.note.trim()};
  }
  if(name==='direct_graffiti_piece'&&toolArgsMatch(args,['wallId','concept','palette'])&&
    blipToolWallIds.includes(args.wallId)&&typeof args.concept==='string'&&args.concept.trim().length>0&&
    args.concept.trim().length<=120&&Array.isArray(args.palette)&&args.palette.length>=2&&args.palette.length<=4&&
    args.palette.every(color=>typeof color==='string'&&/^#[\da-f]{6}$/i.test(color))){
    return {wallId:args.wallId,concept:args.concept.trim(),palette:args.palette.map(color=>color.toLowerCase())};
  }
  if(name==='social_chirp'&&toolArgsMatch(args,['action'])&&['group_stroll','feed_pigeons'].includes(args.action)){
    return {action:args.action};
  }
  throw new TypeError(`Invalid arguments for Blip tool: ${String(name)}`);
}
export function createBlipTools(handlers){
  if(!handlers||typeof handlers!=='object'||Array.isArray(handlers)||
    blipToolHandlers.some(name=>typeof handlers[name]!=='function')){
    throw new TypeError('Blip tool handlers are incomplete');
  }
  async function execute(name,args){
    if(!blipToolHandlers.includes(name))throw new RangeError(`Unknown Blip tool: ${String(name)}`);
    const result=await handlers[name](validateBlipToolArguments(name,args));
    if(result===false||result?.ok===false)return{ok:false,message:result?.message||'Tool action was not completed'};
    if(result?.ok===true)return{...result,message:String(result.message||'Tool action completed').slice(0,200)};
    return{ok:true,message:String(result?.message||'Tool action completed').slice(0,200)};
  }
  return{execute};
}

export function resetBlipPoiProgress({foundBeacons,beaconGroups,saveBeaconCollection,renderBeaconCount}){
  if(!Array.isArray(foundBeacons)||!beaconGroups||typeof beaconGroups.values!=='function'||
    typeof saveBeaconCollection!=='function'||typeof renderBeaconCount!=='function'){
    throw new TypeError('Blip beacon reset dependencies are unavailable');
  }
  foundBeacons.length=0;
  for(const entry of beaconGroups.values()){
    if(entry?.group)entry.group.visible=true;
  }
  saveBeaconCollection();
  renderBeaconCount();
}

export function isPhoneRingWindow(minutes){
  return Number.isFinite(minutes)&&((minutes>=1080&&minutes<1440)||(minutes>=0&&minutes<240));
}

export function phoneRingCooldownMs(random=Math.random){
  const roll=Number(random());
  if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Phone cooldown RNG must be in [0, 1)');
  return 8*60*1000+Math.floor(roll*4*60*1000);
}

export function rollPhoneOutcome(random=Math.random){
  const roll=Number(random());
  if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Phone outcome RNG must be in [0, 1)');
  return roll<.75?'common':roll<.95?'rare':'deep_orbit';
}

export function rollCosmicTelescopeUfoSighting({night=false,random=Math.random}={}){
  if(typeof random!=='function')throw new TypeError('Telescope RNG must be a function');
  if(!night)return false;
  const roll=Number(random());
  if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Telescope RNG must be in [0, 1)');
  return roll<.2;
}

export function isHatchbackAlarmTrigger(actor,bounds,roofY,previous=null){
  if(!actor||![actor.x,actor.y,actor.z,roofY].every(Number.isFinite)||!bounds)return false;
  const overRoof=actor.x>=bounds.minX&&actor.x<=bounds.maxX&&actor.z>=bounds.minZ&&actor.z<=bounds.maxZ&&
    actor.y>=roofY-.16&&actor.y<=roofY+1.25;
  const hardBump=previous&&[previous.x,previous.y,previous.z].every(Number.isFinite)&&
    Math.hypot(actor.x-previous.x,actor.z-previous.z)>.08&&
    Math.hypot(actor.x-bounds.centerX,actor.z-bounds.centerZ)<2.35&&
    actor.y>=roofY-1.6&&actor.y<=roofY+.2;
  return overRoof||Boolean(hardBump);
}

export const BOOMBOX_TRACKS=[
  {id:'catchy-garage',filename:'catchy-garage.mp3',title:'Catchy Garage',genre:'UK Garage',short:'CATCHY GARAGE',
    url:'./assets/audio/catchy-garage.mp3'},
  {id:'groove-boom-bap',filename:'groove-boom-bap.mp3',title:'Groove Boom-Bap',genre:'Boom-Bap',short:'GROOVE BOOM-BAP',
    url:'./assets/audio/groove-boom-bap.mp3'},
  {id:'club-garage',filename:'club-garage.mp3',title:'Club Garage',genre:'UK Garage',short:'CLUB GARAGE',
    url:'./assets/audio/club-garage.mp3'},
  {id:'jazzy-boom-bap',filename:'jazzy-boom-bap.mp3',title:'Jazzy Boom-Bap',genre:'Boom-Bap',short:'JAZZY BOOM-BAP',
    url:'./assets/audio/jazzy-boom-bap.mp3'},
  {id:'soft-garage',filename:'soft-garage.mp3',title:'Soft Garage',genre:'UK Garage',short:'SOFT GARAGE',
    url:'./assets/audio/soft-garage.mp3'},
  {id:'soulful-boom-bap',filename:'soulful-boom-bap.mp3',title:'Soulful Boom-Bap',genre:'Boom-Bap',short:'SOULFUL BOOM-BAP',
    url:'./assets/audio/soulful-boom-bap.mp3'}
];
const boomboxTrackIds=new Set(BOOMBOX_TRACKS.map(track=>track.id));
const isCustomBeatId=id=>typeof id==='string'&&/^blip-beat-[1-9]\d{0,5}$/.test(id);
export function createBoomboxBeatsState(){
  return {version:1,nextId:1,lastComposedAt:0,tracks:[]};
}
export function validBoomboxBeatsState(state){
  return Boolean(state&&state.version===1&&Number.isSafeInteger(state.nextId)&&state.nextId>=1&&
    state.nextId<=1000000&&Number.isFinite(state.lastComposedAt)&&state.lastComposedAt>=0&&
    Array.isArray(state.tracks)&&state.tracks.length<=3&&
    new Set(state.tracks.map(track=>track?.id)).size===state.tracks.length&&state.tracks.every(track=>
      track&&isCustomBeatId(track.id)&&Number(track.id.slice(10))<state.nextId&&
      typeof track.title==='string'&&track.title.length>0&&track.title.length<=100&&
      ['Synth Garage','Cosmic Boom-Bap'].includes(track.genre)&&
      Number.isInteger(track.bpm)&&track.bpm>=80&&track.bpm<=140&&
      Array.isArray(track.drums)&&track.drums.length===128&&
      track.drums.every(value=>Number.isInteger(value)&&value>=0&&value<=7)&&
      Array.isArray(track.bass)&&track.bass.length===128&&
      track.bass.every(value=>Number.isInteger(value)&&value>=-1&&value<=72)));
}
export function composeBoomboxBeat(state,{vibe='',favorite='',now=Date.now(),random=Math.random}={}){
  if(!validBoomboxBeatsState(state)||typeof vibe!=='string'||typeof favorite!=='string'||
    !Number.isFinite(now)||now<0||typeof random!=='function')throw new TypeError('Invalid beat composition');
  if(state.tracks.length>=3||state.nextId>=1000000||
    state.lastComposedAt&&now-state.lastComposedAt<15*60*1000)return null;
  const garage=!/boom.?bap|cozy|calm|rest/i.test(`${vibe} ${favorite}`);
  const genre=garage?'Synth Garage':'Cosmic Boom-Bap',number=state.nextId;
  const drums=[],bass=[],scale=garage?[36,39,43,46]:[33,36,40,43];
  for(let step=0;step<128;step++){
    const position=step%16,roll=Number(random());
    if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Beat RNG must be in [0, 1)');
    const kick=position===0||position===8||(garage&&position===6&&roll<.65);
    const snare=position===4||position===12;
    const hat=position%2===0||(garage&&position%4===3&&roll<.3);
    drums.push((kick?1:0)|(snare?2:0)|(hat?4:0));
    bass.push((kick||position===10&&roll<.45)?scale[(Math.floor(step/16)+Math.floor(roll*4))%scale.length]:-1);
  }
  const track={id:`blip-beat-${number}`,title:`Blip's Orbit Beat #${number}`,genre,
    bpm:garage?128:92,drums,bass};
  return {...state,nextId:number+1,lastComposedAt:now,tracks:[...state.tracks,track]};
}

export function createBoomboxBeatPlayer({context,output,setTimer=setInterval,clearTimer=clearInterval}){
  if(!context||!output)throw new TypeError('Beat player needs an audio context and output');
  let timer=null,bus=null;
  function stop(){
    if(timer!==null){clearTimer(timer);timer=null}
    if(bus){bus.disconnect();bus=null}
  }
  function start(track,{loop=false,onEnded=()=>{}}={}){
    if(!validBoomboxBeatsState({version:1,nextId:Number(track?.id?.slice(10))+1,
      lastComposedAt:0,tracks:[track]}))throw new TypeError('Invalid beat track');
    stop();bus=context.createGain();bus.gain.value=.65;bus.connect(output);
    const activeBus=bus,stepDuration=60/track.bpm/4,startAt=context.currentTime+.04;
    let step=0;
    const noise=context.createBuffer(1,Math.ceil(context.sampleRate*.12),context.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    function tone(at,frequency,duration,gain,type,endFrequency=frequency){
      const oscillator=context.createOscillator(),envelope=context.createGain();
      oscillator.type=type;oscillator.frequency.setValueAtTime(frequency,at);
      oscillator.frequency.exponentialRampToValueAtTime(endFrequency,at+duration);
      envelope.gain.setValueAtTime(gain,at);envelope.gain.exponentialRampToValueAtTime(.0001,at+duration);
      oscillator.connect(envelope).connect(activeBus);
      oscillator.onended=()=>{oscillator.disconnect();envelope.disconnect()};
      oscillator.start(at);oscillator.stop(at+duration);
    }
    function percussion(at,frequency,duration,gain){
      const source=context.createBufferSource(),filter=context.createBiquadFilter(),envelope=context.createGain();
      source.buffer=noise;filter.type='highpass';filter.frequency.value=frequency;
      envelope.gain.setValueAtTime(gain,at);envelope.gain.exponentialRampToValueAtTime(.0001,at+duration);
      source.connect(filter).connect(envelope).connect(activeBus);
      source.onended=()=>{source.disconnect();filter.disconnect();envelope.disconnect()};
      source.start(at);source.stop(at+duration);
    }
    function tick(){
      if(bus!==activeBus)return;
      const now=context.currentTime;
      if(!loop&&now>=startAt+128*stepDuration){stop();onEnded();return}
      step=Math.max(step,Math.floor((now-startAt)/stepDuration));
      while(startAt+step*stepDuration<now+.12&&(loop||step<128)){
        const index=step%128,at=Math.max(now,startAt+step*stepDuration),bits=track.drums[index];
        if(bits&1)tone(at,140,.13,.5,'sine',45);
        if(bits&2)percussion(at,1200,.1,.18);
        if(bits&4)percussion(at,6500,.035,.09);
        if(track.bass[index]>=0)tone(at,440*2**((track.bass[index]-69)/12),.18,.16,'triangle');
        step++;
      }
    }
    tick();timer=setTimer(tick,25);
  }
  return {start,stop};
}
export function readBoomboxPlaybackState(value){
  if(typeof value!=='string')return null;
  let state;
  try{state=JSON.parse(value)}catch{state=value}
  if(typeof state==='string'){
    if(state==='artifacts'||state==='file:Wrong Side of da Tracks.mp3'){
      return {version:1,trackId:'playlist',playlistIndex:0,playing:true};
    }
    if(state==='playlist'||state==='mute'||boomboxTrackIds.has(state)||isCustomBeatId(state)){
      return {version:1,trackId:state,playlistIndex:0,playing:state!=='mute'};
    }
    if(state.startsWith('file:')){
      const track=BOOMBOX_TRACKS.find(item=>item.filename===state.slice(5));
      if(track)return {version:1,trackId:track.id,playlistIndex:0,playing:true};
    }
    if(state==='garage'||state==='sterling'){
      return {version:1,trackId:'playlist',playlistIndex:0,playing:true};
    }
    return null;
  }
  if(!state||typeof state!=='object'||Array.isArray(state)||state.version!==1||
    !(state.trackId==='playlist'||state.trackId==='mute'||boomboxTrackIds.has(state.trackId)||isCustomBeatId(state.trackId))||
    !Number.isInteger(state.playlistIndex)||state.playlistIndex<0||
    state.playlistIndex>=(boomboxTrackIds.has(state.trackId)?BOOMBOX_TRACKS.length:BOOMBOX_TRACKS.length+3)||
    typeof state.playing!=='boolean'||state.trackId==='mute'&&state.playing)return null;
  return {version:1,trackId:state.trackId,playlistIndex:state.playlistIndex,playing:state.playing};
}
export function validBoomboxPlaybackState(value){
  return readBoomboxPlaybackState(value)!==null;
}

export function parseGuestbook(value){
  const entries=JSON.parse(value||'[]');
  if(!Array.isArray(entries))throw new TypeError('Invalid guestbook');
  return entries.filter(entry=>entry&&typeof entry.name==='string'&&entry.name.length<=24&&
    typeof entry.message==='string'&&entry.message.length<=100).slice(-40);
}

export function createWorldZoneRegistry(THREE){
  const zones=new Map(),discovered=new WeakSet();
  function register({id,label,tags,position,radius=8,object=null,visualTraits=[]}){
    if(typeof id!=='string'||!id||typeof label!=='string'||!label||!Array.isArray(tags)||
      !tags.every(tag=>typeof tag==='string')||!Array.isArray(visualTraits)||
      !visualTraits.every(trait=>typeof trait==='string')||typeof position!=='function'||
      !Number.isFinite(radius)||radius<=0){
      throw new TypeError('Invalid world zone');
    }
    if(zones.has(id))throw new Error(`Duplicate world zone: ${id}`);
    const bounds=object?new THREE.Box3().setFromObject(object,true):null;
    const zone={id,label,tags:tags.slice(),position,radius,object,bounds,
      visualTraits:visualTraits.slice(0,4)};zones.set(id,zone);return zone;
  }
  function discover(root){
    root.traverse(object=>{
      const metadata=object.userData?.worldZone;
      if(!metadata||discovered.has(object))return;
      const existing=zones.get(metadata.id);
      if(existing){
        const bounds=new THREE.Box3().setFromObject(object,true);
        if(existing.bounds)existing.bounds.union(bounds);
        else existing.bounds=bounds;
        if(!existing.object)existing.object=object;
        if(!existing.visualTraits.length&&Array.isArray(metadata.visualTraits)){
          existing.visualTraits=metadata.visualTraits.filter(trait=>typeof trait==='string').slice(0,4);
        }
        discovered.add(object);
        return;
      }
      const point=new THREE.Vector3();
      register({...metadata,object,position:()=>object.getWorldPosition(point)});
      discovered.add(object);
    });
  }
  function nearest(position){
    let best=null,bestDistance=Infinity;
    for(const zone of zones.values()){
      const center=zone.position();if(!center)continue;
      const distance=Math.hypot(center.x-position.x,center.z-position.z);
      if(Math.abs(center.y-position.y)<4&&distance<=zone.radius&&distance<bestDistance){
        best=zone;bestDistance=distance;
      }
    }
    return best;
  }
  return {register,discover,nearest,all:()=>Array.from(zones.values())};
}

function neighborhoodBuildingType(name){
  const normalized=String(name||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  if(normalized.startsWith('substation2'))return 'control-yard';
  if(normalized.startsWith('shedplot'))return 'community-garden';
  if(normalized.startsWith('substation'))return 'substation-yard';
  if(normalized.startsWith('launderette'))return 'launderette';
  if(normalized.startsWith('garages'))return 'garages';
  if(normalized.startsWith('arcade'))return 'arcade';
  return null;
}

function discoverWalkableSurfaces(THREE,root,bounds){
  const raycaster=new THREE.Raycaster(),origin=new THREE.Vector3(),down=new THREE.Vector3(0,-1,0);
  const normalMatrix=new THREE.Matrix3(),normal=new THREE.Vector3(),hits=[];
  const spanX=bounds.max.x-bounds.min.x,spanZ=bounds.max.z-bounds.min.z;
  const samples=7,levels=[];
  for(let ix=0;ix<samples;ix++)for(let iz=0;iz<samples;iz++){
    const x=bounds.min.x+spanX*(ix+.5)/samples,z=bounds.min.z+spanZ*(iz+.5)/samples;
    origin.set(x,bounds.max.y+1,z);raycaster.set(origin,down);
    raycaster.far=bounds.max.y-bounds.min.y+2;hits.length=0;
    raycaster.intersectObject(root,true,hits);
    for(const hit of hits){
      if(!hit.face)continue;
      normalMatrix.getNormalMatrix(hit.object.matrixWorld);
      normal.copy(hit.face.normal).applyMatrix3(normalMatrix).normalize();
      if(Math.abs(normal.y)<.72)continue;
      let level=levels.find(entry=>Math.abs(entry.y-hit.point.y)<.18);
      if(!level){level={y:hit.point.y,points:[],samples:new Set()};levels.push(level)}
      const sample=`${ix}:${iz}`;
      if(level.samples.has(sample))continue;
      level.samples.add(sample);level.points.push(hit.point.clone());
    }
  }
  return levels.filter(level=>level.points.length>=2).map(level=>{
    const center=new THREE.Vector3(),surfaceBounds={minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity};
    for(const point of level.points){
      center.add(point);surfaceBounds.minX=Math.min(surfaceBounds.minX,point.x);
      surfaceBounds.maxX=Math.max(surfaceBounds.maxX,point.x);
      surfaceBounds.minZ=Math.min(surfaceBounds.minZ,point.z);
      surfaceBounds.maxZ=Math.max(surfaceBounds.maxZ,point.z);
    }
    center.multiplyScalar(1/level.points.length);
    return {y:center.y,center,sampleCount:level.points.length,bounds:surfaceBounds};
  }).sort((a,b)=>a.y-b.y);
}

export function discoverNeighborhoodBuildings(THREE,model){
  if(!THREE?.Box3||!THREE?.Raycaster||!model?.isObject3D||typeof model.traverse!=='function'){
    throw new TypeError('Neighborhood building discovery requires Three.js and a loaded model');
  }
  model.updateWorldMatrix(true,true);
  const buildings={
    'community-garden':[],'substation-yard':[],'control-yard':[],
    launderette:[],garages:[],arcade:[]
  };
  model.traverse(object=>{
    const type=neighborhoodBuildingType(object.name);
    if(!type)return;
    for(let parent=object.parent;parent&&parent!==model;parent=parent.parent){
      if(neighborhoodBuildingType(parent.name)===type)return;
    }
    const bounds=new THREE.Box3().setFromObject(object,true);
    if(bounds.isEmpty())return;
    const walkableSurfaces=discoverWalkableSurfaces(THREE,object,bounds);
    buildings[type].push({
      name:object.name,root:object,bounds,walkableSurfaces,
      roofSurfaces:walkableSurfaces.filter(surface=>surface.y>=bounds.min.y+1.8&&surface.sampleCount>=3)
    });
  });
  return buildings;
}

export function controlYardRoofDecks(site){
  if(!site)return null;
  if(!Array.isArray(site.roofSurfaces))return null;
  const roofs=site.roofSurfaces.slice().sort((a,b)=>a.y-b.y);
  if(roofs.some(deck=>!deck?.bounds||!deck.center?.isVector3||!Number.isFinite(deck.y))){
    throw new TypeError('Control Yard roof surfaces must have measured bounds and elevations');
  }
  return roofs.length<2?null:{lower:roofs[roofs.length-2],upper:roofs[roofs.length-1]};
}

const brainZoneAliases={
  'graff-shop':'graff-shop',flats:'flats',underpass:'underpass','cut-through':'cut-through',
  skatepark:'skatepark',shop:'bossman',chippy:'chippy',bus:'bus-stop','central-oval':'central-oval',
  'community-garden':'community-garden','substation-yard':'substation-yard','control-yard':'control-yard',
  launderette:'launderette',garages:'garages',arcade:'arcade'
};

export function resolveBlipMemoryZoneId(worldZones,position){
  if(!position||![position.x,position.z].every(Number.isFinite))return 'cut-through';
  let best=null,bestDistance=Infinity;
  for(const zone of worldZones.all()){
    const id=brainZoneAliases[zone.id]||zone.id,center=zone.position();
    if(!center)continue;
    const distance=Math.hypot(center.x-position.x,center.z-position.z);
    if(distance<=zone.radius&&distance<bestDistance){best=id;bestDistance=distance}
  }
  return best||'cut-through';
}

export function createGraffShop({THREE,model,world,renderer,groundSurfaces}){
  let shop=null;
  model.traverse(object=>{if(!shop&&object.name.toLowerCase()==='graffshop')shop=object});
  if(!shop)throw new Error('Graff Shop is missing from the neighborhood model');
  shop.updateWorldMatrix(true,true);
  const box=new THREE.Box3().setFromObject(shop,true);
  if(box.isEmpty())throw new Error('Graff Shop has no visible geometry');
  const ray=new THREE.Raycaster(),center=box.getCenter(new THREE.Vector3());
  function groundAt(x,z){
    ray.set(new THREE.Vector3(x,box.min.y+20,z),new THREE.Vector3(0,-1,0));
    const hit=ray.intersectObjects(groundSurfaces,false)[0];
    if(!hit)throw new Error('No ground beneath Graff Shop');
    return hit.point.y;
  }
  const position=shop.getWorldPosition(new THREE.Vector3());
  position.y+=groundAt(center.x,center.z)-box.min.y;
  shop.position.copy(shop.parent.worldToLocal(position));
  shop.updateWorldMatrix(true,true);box.setFromObject(shop,true);
  shop.traverse(object=>{
    if(!object.isMesh)return;
    for(const material of Array.isArray(object.material)?object.material:[object.material]){
      if(!material?.map)continue;
      material.map.colorSpace=THREE.SRGBColorSpace;
      material.map.anisotropy=renderer.capabilities.getMaxAnisotropy();
      material.map.needsUpdate=true;
    }
  });

  const size=box.getSize(new THREE.Vector3());
  const approach=new THREE.Vector3(box.min.x-1.8,0,box.min.z+size.z*.25);
  approach.y=groundAt(approach.x,approach.z);
  const interactionPosition=new THREE.Vector3(box.min.x,approach.y,approach.z);
  const lookAt=new THREE.Vector3(box.min.x,box.min.y+size.y*.4,approach.z);
  const target={id:'graff-shop',label:'Graff Shop',tags:['taggable','signal'],position:approach,lookAt,radius:9};
  const collider=new THREE.Mesh(new THREE.BoxGeometry(size.x,size.y,size.z),
    new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide}));
  collider.name='Graff Shop collider';collider.position.copy(box.getCenter(new THREE.Vector3()));world.add(collider);

  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;
  const context=canvas.getContext('2d');
  if(!context)throw new Error('Graff Shop sign canvas is unavailable');
  context.fillStyle='#153340';context.fillRect(0,0,canvas.width,canvas.height);
  context.fillStyle='#e7e5d7';context.textAlign='center';context.textBaseline='middle';
  context.font='bold 145px sans-serif';context.fillText('GRAFF SHOP',512,133);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
  const signMaterial=new THREE.MeshStandardMaterial({map:texture,emissive:'#d4f5ee',emissiveMap:texture,
    emissiveIntensity:.06,roughness:.8});
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(size.z*.43,size.y*.14),signMaterial);
  sign.name='Graff Shop sign';
  sign.position.set(box.min.x-1,box.min.y+size.y*.82,box.min.z+size.z*.35);
  ray.set(sign.position,new THREE.Vector3(1,0,0));
  const face=ray.intersectObject(shop,true)[0];
  if(!face)throw new Error('Graff Shop storefront could not be located');
  sign.position.x=face.point.x-.05;sign.rotation.y=-Math.PI/2;world.add(sign);
  const light=new THREE.PointLight('#a9e8e1',0,8,2);
  light.name='Graff Shop doorway light';light.position.set(box.min.x-.6,box.min.y+2.8,approach.z);
  world.add(light);
  function update(nightBlend,brightness){
    signMaterial.emissiveIntensity=(.06+nightBlend*.45)*brightness;
    light.intensity=nightBlend*1.6*brightness;
  }
  return {shop,box,collider,target,interactionPosition,sign,light,update};
}

export function createChippyController({THREE,camera,getVan,getTimeState,sceneBrightness,closeChippyMenu,getAudioState}){
  function chippyOpenForTime(mode,minutes){
    if(mode==='dusk'||mode==='night')return true;
    if(mode==='day')return false;
    const minute=((minutes%1440)+1440)%1440;
    return minute>=17*60+30||minute<4*60;
  }
  function updateChippyVan(time,dt){
    const chippyVan=getVan();
    if(!chippyVan)return;
    const {timeOfDayMode,simulationMinutes,nightBlend}=getTimeState();
    const van=chippyVan,servingHours=chippyOpenForTime(timeOfDayMode,simulationMinutes);
    van.shutterProgress=THREE.MathUtils.clamp(van.shutterProgress+(servingHours?dt:-dt)/1.5,0,1);
    const progress=van.shutterProgress;
    if(van.open&&!servingHours)closeChippyMenu();
    van.servingHours=servingHours;
    van.open=servingHours&&progress===1;
    van.shutter.scale.y=1-progress;
    van.shutter.position.y=1.76+.43*progress;
    van.shutter.visible=progress<1;
    van.awning.visible=progress>0;
    van.steam.visible=servingHours&&progress>0;
    van.hatchContents.visible=progress>0;
    van.warm.emissiveIntensity=progress*(.5+nightBlend);
    van.menuMaterial.emissiveIntensity=progress*(.55+nightBlend);
    van.light.intensity=progress*(2+nightBlend*5)*sceneBrightness();
    if(van.steam.visible)van.steam.children.forEach((puff,i)=>{
      const phase=(time*.32+i/van.steam.children.length)%1;
      puff.position.set(-.72+Math.sin(time+i*2)*.12,1.66+phase*1.35,-1.03+Math.cos(time*.7+i)*.08);
      puff.scale.setScalar(.65+phase*1.25);
      puff.material.opacity=(1-phase)*.32*progress;
    });
    van.audioElapsed=(van.audioElapsed||0)+dt;
    if(van.audioElapsed>=.25){van.audioElapsed=0;updateChippyAudio()}
  }
  function updateChippyAudio(){
    const chippyVan=getVan();
    const {audioContext,audioNodes,soundOn}=getAudioState();
    if(!chippyVan||!audioContext||!audioNodes)return;
    const van=chippyVan;
    if(van.shutterProgress===0&&van.audio){
      van.audio.noise.stop();van.audio.fan.stop();van.audio.gain.disconnect();van.audio=null;
    }
    if(!soundOn)return;
    const distance=camera.position.distanceTo(van.blipSpot);
    if(!van.audio&&van.servingHours&&van.shutterProgress>0&&distance<16){
      const buffer=audioContext.createBuffer(1,audioContext.sampleRate*2,audioContext.sampleRate);
      const samples=buffer.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      const noise=audioContext.createBufferSource(),filter=audioContext.createBiquadFilter(),noiseGain=audioContext.createGain();
      noise.buffer=buffer;noise.loop=true;filter.type='highpass';filter.frequency.value=1500;noiseGain.gain.value=.35;
      const fan=audioContext.createOscillator(),fanGain=audioContext.createGain();
      fan.type='sine';fan.frequency.value=68;fanGain.gain.value=.18;
      const gain=audioContext.createGain();gain.gain.value=0;gain.connect(audioNodes.masterAmbientGain);
      noise.connect(filter).connect(noiseGain).connect(gain);fan.connect(fanGain).connect(gain);
      noise.start();fan.start();van.audio={noise,fan,gain};
    }
    if(van.audio){
      const proximity=Math.max(0,1-distance/16);
      van.audio.gain.gain.setTargetAtTime(van.shutterProgress*proximity*proximity*.12,audioContext.currentTime,.25);
    }
  }
  return {chippyOpenForTime,updateChippyVan,updateChippyAudio};
}

export function createSkatepark({THREE,world,renderer,findSceneObject,findWalkableGround,isOpenGroundSpot,
  addGraffitiOverlay,registerCollisionModel,graffitiSurfaces,graffitiMeshes,graffitiMeshSides}){
  let skateLedge=null,halfpipe=null,skateArea=null;
  function createSkateLedge(model){
    const wall=findSceneObject(model,'billboardwall');
    if(!wall)throw new Error('Plaza perimeter wall is missing');
    const bounds=new THREE.Box3().setFromObject(wall);
    let placement=null;
    for(const z of [bounds.max.z-5,bounds.max.z-9,bounds.min.z+5]){
      const x=bounds.max.x+3.2,ground=findWalkableGround(x,z,5.5,2,.55);
      if(ground===null)continue;
      const samples=[[0,0],[0,-1.5],[0,1.5],[1.3,0],[2.5,2],[2.5,5],[2.5,-2]];
      if(samples.every(([dx,dz])=>{
        const y=findWalkableGround(x+dx,z+dz,5.5,2,.55);
        return y!==null&&Math.abs(y-ground)<.08&&isOpenGroundSpot(x+dx,z+dz,y);
      })){placement={x,z,ground};break}
    }
    if(!placement)throw new Error('No clear, level space beside the plaza wall');
    const concrete=new THREE.MeshStandardMaterial({color:'#8a8b83',roughness:1,flatShading:true});
    const worn=new THREE.MeshStandardMaterial({color:'#626962',roughness:1,flatShading:true});
    const metal=new THREE.MeshStandardMaterial({color:'#a9afb0',metalness:.8,roughness:.4,flatShading:true});
    const wood=new THREE.MeshStandardMaterial({color:'#a16e42',roughness:.9,flatShading:true});
    const grip=new THREE.MeshStandardMaterial({color:'#333533',roughness:1,flatShading:true});
    const wheelsMaterial=new THREE.MeshStandardMaterial({color:'#d2c8a9',roughness:.85,flatShading:true});
    const ledge=new THREE.Group();ledge.name='DIY Concrete Skate Ledge';
    ledge.position.set(placement.x,placement.ground,placement.z);ledge.rotation.y=Math.PI/2;
    const body=new THREE.Mesh(new THREE.BoxGeometry(3.2,.52,.8),concrete);
    body.position.y=.26;body.castShadow=true;body.receiveShadow=true;ledge.add(body);
    for(const [x,z] of [[-1.1,-.18],[-.25,.1],[.8,-.25],[1.3,.16]]){
      const scratch=new THREE.Mesh(new THREE.BoxGeometry(.4,.006,.035),worn);
      scratch.position.set(x,.524,z);ledge.add(scratch);
    }
    const coping=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,3.3,8),metal);
    coping.rotation.z=Math.PI/2;coping.position.set(0,.54,.39);coping.castShadow=true;ledge.add(coping);
    const face=new THREE.Mesh(new THREE.PlaneGeometry(3.16,.48),addGraffitiOverlay(concrete,'skate'));
    face.name='Skate Ledge Graffiti';face.position.set(0,.26,.401);face.receiveShadow=true;ledge.add(face);
    world.add(ledge);ledge.updateMatrixWorld(true);registerCollisionModel(body);
    graffitiSurfaces.skate.meshes.push(face);graffitiMeshes.push(face);graffitiMeshSides.set(face,'skate');
    const board=new THREE.Group();board.name='Scavenged Skateboard';
    board.position.set(placement.x+2.5,placement.ground,placement.z+2);
    const addBoardPart=(geometry,material,x,y,z)=>{
      const part=new THREE.Mesh(geometry,material);part.position.set(x,y,z);part.receiveShadow=true;board.add(part);return part;
    };
    addBoardPart(new THREE.BoxGeometry(.55,.08,1.35),wood,0,.19,0);
    addBoardPart(new THREE.BoxGeometry(.51,.012,1.15),grip,0,.236,0);
    const wheels=[];
    for(const z of [-.42,.42]){
      const axle=addBoardPart(new THREE.CylinderGeometry(.035,.035,.68,8),metal,0,.11,z);axle.rotation.z=Math.PI/2;
      for(const x of [-.36,.36]){
        const wheel=addBoardPart(new THREE.CylinderGeometry(.085,.085,.12,10),wheelsMaterial,x,.085,z);
        wheel.rotation.z=Math.PI/2;wheels.push(wheel);
      }
    }
    world.add(board);board.updateMatrixWorld(true);
    skateLedge={ledge,body,face,board,wheels,groundY:placement.ground,deckHeight:.242,
      lane:{minZ:bounds.min.z+2,maxZ:bounds.max.z+8},
      approach:new THREE.Vector3(placement.x+1.3,placement.ground,placement.z),
      lookout:new THREE.Vector3(placement.x,placement.ground+.52,placement.z),
      lookoutApproach:new THREE.Vector3(placement.x+1.3,placement.ground,placement.z)};
    renderer.shadowMap.needsUpdate=true;
    return skateLedge;
  }
  function createHalfpipe(model){
    const sideWall=findSceneObject(model,'billboardwall001'),backWall=findSceneObject(model,'billboardwall002');
    if(!sideWall||!backWall)throw new Error('Plaza corner walls are missing');
    const sideBounds=new THREE.Box3().setFromObject(sideWall),backBounds=new THREE.Box3().setFromObject(backWall);
    const x=sideBounds.max.x+2.25,z=backBounds.min.z-4.1;
    const ground=findWalkableGround(x,z,5.5,2,.55);
    if(ground===null)throw new Error('No walkable ground at the plaza corner');
    for(const [dx,dz] of [[0,0],[-1.45,-2.4],[-1.45,2.4],[1.45,-2.4],[1.45,2.4],[2.65,0]]){
      const y=findWalkableGround(x+dx,z+dz,ground,2,.55);
      if(y===null||Math.abs(y-ground)>.08||!isOpenGroundSpot(x+dx,z+dz,y)){
        throw new Error('Plaza corner is not clear and level');
      }
    }
    const plywood=new THREE.MeshStandardMaterial({color:'#967552',roughness:1,flatShading:true});
    const framing=new THREE.MeshStandardMaterial({color:'#604832',roughness:1,flatShading:true});
    const metal=new THREE.MeshStandardMaterial({color:'#abb2b2',metalness:.8,roughness:.4,flatShading:true});
    const ramp=new THREE.Group();ramp.name='DIY Mini Halfpipe';
    ramp.position.set(x,ground,z);ramp.rotation.y=Math.PI/2;
    const curveStart=.85,lipHeight=.005,curveRadius=1.2-lipHeight,curveEnd=curveStart+curveRadius;
    const extrude={depth:3,bevelEnabled:false,curveSegments:20};
    for(const sign of [-1,1]){
      const shape=new THREE.Shape();
      shape.moveTo(sign*curveStart,lipHeight);shape.lineTo(sign*curveEnd,0);shape.lineTo(sign*curveEnd,1.2);
      shape.absarc(sign*curveStart,1.2,curveRadius,sign<0?Math.PI:0,sign<0?Math.PI*1.5:-Math.PI/2,sign>0);
      shape.closePath();
      const transition=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,extrude),plywood);
      transition.position.z=-1.5;transition.castShadow=true;transition.receiveShadow=true;ramp.add(transition);
      const deck=new THREE.Mesh(new THREE.BoxGeometry(2.5-curveEnd,.12,3),plywood);
      deck.position.set(sign*(2.5+curveEnd)/2,1.14,0);deck.castShadow=true;deck.receiveShadow=true;ramp.add(deck);
      const coping=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,3.05,10),metal);
      coping.rotation.x=Math.PI/2;coping.position.set(sign*curveEnd,1.2,0);ramp.add(coping);
      const back=new THREE.Mesh(new THREE.BoxGeometry(.1,1.2,3),framing);
      back.position.set(sign*2.45,.6,0);ramp.add(back);
    }
    const profile=new THREE.Shape();
    profile.moveTo(-2.5,0);profile.lineTo(2.5,0);profile.lineTo(2.5,1.2);profile.lineTo(curveEnd,1.2);
    profile.absarc(curveStart,1.2,curveRadius,0,-Math.PI/2,true);
    profile.lineTo(-curveStart,lipHeight);profile.absarc(-curveStart,1.2,curveRadius,-Math.PI/2,-Math.PI,true);
    profile.lineTo(-2.5,1.2);profile.closePath();
    const panelGeometry=new THREE.ShapeGeometry(profile,20),positions=panelGeometry.getAttribute('position');
    const uvs=panelGeometry.getAttribute('uv');
    for(let i=0;i<positions.count;i++)uvs.setXY(i,(positions.getX(i)+2.5)/5,positions.getY(i)/1.2);
    const panels=[];
    for(const side of [-1,1]){
      const panel=new THREE.Mesh(panelGeometry,addGraffitiOverlay(plywood,'halfpipe'));
      panel.material.side=THREE.DoubleSide;panel.position.z=side*1.501;
      panel.name='Halfpipe Graffiti';panel.castShadow=true;panel.receiveShadow=true;ramp.add(panel);panels.push(panel);
      for(const offset of [-2.32,2.32]){
        const support=new THREE.Mesh(new THREE.BoxGeometry(.1,1.2,.06),framing);
        support.position.set(offset,.6,side*1.47);ramp.add(support);
      }
    }
    world.add(ramp);ramp.updateMatrixWorld(true);
    for(const panel of panels){registerCollisionModel(panel);graffitiSurfaces.halfpipe.meshes.push(panel);graffitiMeshes.push(panel);graffitiMeshSides.set(panel,'halfpipe')}
    for(const child of ramp.children)if(child.material===framing)registerCollisionModel(child);
    halfpipe={ramp,panels,groundY:ground,curveStart,curveRadius,lipHeight,center:new THREE.Vector3(x,ground,z),
      approach:new THREE.Vector3(x+2.65,ground,z),
      lookout:new THREE.Vector3(x,ground+1.2,z-2.27),
      lookoutApproach:new THREE.Vector3(x+2.65,ground,z-2.27)};
    renderer.shadowMap.needsUpdate=true;
    return halfpipe;
  }
  function createSkateArea(){
    if(!halfpipe||!skateLedge)throw new Error('Skate area landmarks are missing');
    const x=halfpipe.center.x+.7,z=(halfpipe.center.z+skateLedge.ledge.position.z)/2;
    const ground=findWalkableGround(x,z,halfpipe.groundY,2,.55);
    if(ground===null)throw new Error('No walkable ground for the funbox');
    const railX=x+4.4,crateX=halfpipe.center.x+2.7,crateZ=halfpipe.center.z+3.15;
    const lampX=x+3.4,lampZ=z+2.5;
    const lampGround=findWalkableGround(lampX,lampZ,ground,2,.55);
    if(lampGround===null||Math.abs(lampGround-ground)>.08||!isOpenGroundSpot(lampX,lampZ,lampGround)){
      throw new Error('Skate area streetlamp needs clear, level ground');
    }
    const locations=[[x,z],[x-1,z-1.6],[x+1,z+1.6],[railX,z],[railX,z-1.2],[railX,z+1.2],
      [x-1.6,z+2.7],[railX+1.1,z-2.8],[crateX,crateZ],[crateX+1.1,crateZ],
      [halfpipe.center.x+2.9,halfpipe.center.z+2]];
    for(const [px,pz] of locations){
      const y=findWalkableGround(px,pz,ground,2,.55);
      if(y===null||Math.abs(y-ground)>.08||!isOpenGroundSpot(px,pz,y)){
        throw new Error('Skate area props need clear, level ground');
      }
    }
    const plywood=new THREE.MeshStandardMaterial({color:'#987b5a',roughness:1,flatShading:true});
    const concrete=new THREE.MeshStandardMaterial({color:'#777c79',roughness:1,flatShading:true});
    const metal=new THREE.MeshStandardMaterial({color:'#8d9698',metalness:.8,roughness:.48,flatShading:true});
    const orange=new THREE.MeshStandardMaterial({color:'#c76e32',roughness:.95,flatShading:true});
    const white=new THREE.MeshStandardMaterial({color:'#d9d4c3',roughness:.95,flatShading:true});
    const crateMaterial=new THREE.MeshStandardMaterial({color:'#566862',roughness:1,flatShading:true});
    const funbox=new THREE.Group();funbox.name='DIY Funbox';funbox.position.set(x,ground,z);funbox.rotation.y=Math.PI/2;
    const shape=new THREE.Shape();
    shape.moveTo(-1.6,0);shape.lineTo(1.6,0);shape.lineTo(.55,.5);shape.lineTo(-.55,.5);shape.closePath();
    const body=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:2,bevelEnabled:false}),plywood);
    body.position.z=-1;body.castShadow=true;body.receiveShadow=true;funbox.add(body);
    const hubba=new THREE.Mesh(new THREE.BoxGeometry(1.1,.15,.22),concrete);
    hubba.position.set(0,.575,-.82);hubba.castShadow=true;funbox.add(hubba);
    for(const edge of [-.55,.55]){
      const coping=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,2,8),metal);
      coping.rotation.x=Math.PI/2;coping.position.set(edge,.51,0);funbox.add(coping);
    }
    const panelGeometry=new THREE.ShapeGeometry(shape),positions=panelGeometry.getAttribute('position'),uvs=panelGeometry.getAttribute('uv');
    for(let i=0;i<positions.count;i++)uvs.setXY(i,(positions.getX(i)+1.6)/3.2,positions.getY(i)/.5);
    const panels=[];
    for(const side of [-1,1]){
      const panel=new THREE.Mesh(panelGeometry,addGraffitiOverlay(plywood,'funbox'));
      panel.material.side=THREE.DoubleSide;panel.position.z=side*1.001;panel.name='Funbox Graffiti';
      panel.castShadow=true;panel.receiveShadow=true;funbox.add(panel);panels.push(panel);
    }
    world.add(funbox);funbox.updateMatrixWorld(true);registerCollisionModel(body);
    for(const panel of panels){graffitiSurfaces.funbox.meshes.push(panel);graffitiMeshes.push(panel);graffitiMeshSides.set(panel,'funbox')}

    const rail=new THREE.Group();rail.name='Steel Flatbar';rail.position.set(railX,ground,z);
    const railBar=new THREE.Mesh(new THREE.BoxGeometry(.08,.08,2.4),metal);
    railBar.position.y=.28;railBar.castShadow=true;rail.add(railBar);
    for(const offset of [-.83,.83]){
      const post=new THREE.Mesh(new THREE.BoxGeometry(.07,.25,.07),metal);post.position.set(0,.125,offset);rail.add(post);
      const base=new THREE.Mesh(new THREE.BoxGeometry(.38,.025,.32),metal);base.position.set(0,.0125,offset);rail.add(base);
    }
    world.add(rail);rail.updateMatrixWorld(true);registerCollisionModel(rail);

    const cone=(px,pz,fallen)=>{
      const prop=new THREE.Group();prop.name=fallen?'Fallen traffic cone':'Traffic cone';prop.position.set(px,ground+(fallen ? .23 : 0),pz);
      if(fallen)prop.rotation.z=Math.PI/2;
      const base=new THREE.Mesh(new THREE.BoxGeometry(.46,.055,.46),orange);base.position.y=.0275;prop.add(base);
      const body=new THREE.Mesh(new THREE.CylinderGeometry(.045,.2,.48,8),orange);body.position.y=.29;prop.add(body);
      const band=new THREE.Mesh(new THREE.CylinderGeometry(.115,.155,.12,8),white);band.position.y=.31;prop.add(band);
      world.add(prop);
      return prop;
    };
    const cones=[cone(x-1.6,z+2.7,false),cone(railX+1.1,z-2.8,true)];
    const crates=new THREE.Group();crates.name='Stacked skate spot crates';crates.position.set(crateX,ground,crateZ);
    for(let i=0;i<2;i++){
      const crate=new THREE.Mesh(new THREE.BoxGeometry(.62,.28,.62),crateMaterial);
      crate.position.y=.14+i*.28;crate.castShadow=true;crate.receiveShadow=true;crates.add(crate);
      for(const dx of [-.2,0,.2]){
        const slat=new THREE.Mesh(new THREE.BoxGeometry(.035,.18,.012),concrete);
        slat.position.set(dx,.14+i*.28,.316);crates.add(slat);
      }
    }
    world.add(crates);crates.updateMatrixWorld(true);registerCollisionModel(crates);
    const canColors=['#ed6e7c','#6bc6cf','#e5b65e'];
    for(let i=0;i<canColors.length;i++){
      const can=new THREE.Group();can.position.set(halfpipe.center.x+2.9+i*.17,ground+.075,halfpipe.center.z+2);
      can.rotation.z=Math.PI/2;
      const material=new THREE.MeshStandardMaterial({color:canColors[i],roughness:.65,metalness:.15,flatShading:true});
      can.add(new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,.27,8),material));
      const cap=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,.04,8),metal);cap.position.y=.15;can.add(cap);world.add(can);
    }
    const lamp=new THREE.Group();lamp.name='Skate area streetlamp';lamp.position.set(lampX,lampGround,lampZ);
    const poleMetal=new THREE.MeshStandardMaterial({color:'#50595b',metalness:.7,roughness:.52,flatShading:true});
    const pole=new THREE.Group();pole.name='Streetlamp column';lamp.add(pole);
    const flange=new THREE.Mesh(new THREE.CylinderGeometry(.18,.18,.04,12),poleMetal);
    flange.position.y=.02;pole.add(flange);
    const base=new THREE.Mesh(new THREE.CylinderGeometry(.115,.145,.72,12),poleMetal);
    base.position.y=.4;pole.add(base);
    const column=new THREE.Mesh(new THREE.CylinderGeometry(.065,.105,3.02,12),poleMetal);
    column.position.y=2.21;pole.add(column);
    const hatch=new THREE.Mesh(new THREE.BoxGeometry(.13,.25,.018),metal);
    hatch.position.set(0,.39,.135);pole.add(hatch);
    for(const hy of [.29,.49]){
      const bolt=new THREE.Mesh(new THREE.SphereGeometry(.012,6,4),poleMetal);
      bolt.position.set(0,hy,.148);pole.add(bolt);
    }
    const armStart=new THREE.Vector3(0,3.67,0),armEnd=new THREE.Vector3(-.72,3.94,-.25);
    const armDirection=armEnd.clone().sub(armStart);
    const arm=new THREE.Mesh(new THREE.CylinderGeometry(.045,.055,armDirection.length(),10),poleMetal);
    arm.position.copy(armStart).add(armEnd).multiplyScalar(.5);
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),armDirection.normalize());lamp.add(arm);
    const housing=new THREE.Mesh(new THREE.SphereGeometry(1,12,6),poleMetal);
    housing.scale.set(.43,.105,.21);housing.position.set(-.86,3.9,-.25);lamp.add(housing);
    const glow=new THREE.MeshStandardMaterial({color:'#ffd48c',emissive:'#ff9c36',emissiveIntensity:0});
    const diffuser=new THREE.Mesh(new THREE.BoxGeometry(.55,.018,.25),glow);
    diffuser.position.set(-.86,3.795,-.25);lamp.add(diffuser);
    const spotlight=new THREE.SpotLight('#ffc080',0,17,1.35,.45,2);
    spotlight.position.set(-.86,3.78,-.25);
    spotlight.target.position.set(-.86,0,-.25);lamp.add(spotlight,spotlight.target);
    const fillLight=new THREE.PointLight('#ffb86e',0,16,2);
    fillLight.position.copy(spotlight.position);lamp.add(fillLight);
    pole.traverse(object=>{if(object.isMesh)object.castShadow=true});
    world.add(lamp);lamp.updateMatrixWorld(true);registerCollisionModel(pole);
    const sparks=new THREE.Group();sparks.name='Flatbar grind sparks';sparks.visible=false;
    const sparkMaterial=new THREE.MeshBasicMaterial({color:'#ffd27a'});
    for(let i=0;i<9;i++)sparks.add(new THREE.Mesh(new THREE.IcosahedronGeometry(.025+(i%3)*.008,0),sparkMaterial));
    world.add(sparks);
    skateArea={funbox,panels,rail,lamp,spotlight,fillLight,glow,sparks,cones,groundY:ground,
      funboxCenter:new THREE.Vector3(x,ground,z),railCenter:new THREE.Vector3(railX,ground,z),
      graffitiApproach:new THREE.Vector3(x+1.8,ground,z),
      crateLookout:new THREE.Vector3(crateX,ground+.56,crateZ),
      crateApproach:new THREE.Vector3(crateX+1.1,ground,crateZ)};
    renderer.shadowMap.needsUpdate=true;
    return skateArea;
  }
  return {createSkateLedge,createHalfpipe,createSkateArea};
}

export function updateSkateAreaLighting(skateArea,nightBlend,sceneBrightness){
  if(!skateArea)return;
  const brightness=nightBlend*sceneBrightness();
  skateArea.spotlight.intensity=brightness*75;
  skateArea.fillLight.intensity=brightness*8;
  skateArea.glow.emissiveIntensity=nightBlend*2;
}
