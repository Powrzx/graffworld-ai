import { validCurrencyState } from './pocket-change.js';
import { isRetiredMusicKey,migrateRetiredMusicValue } from './legacy-music.js';
import { createBlipBrain,validBlipBrain,validCatBrains,validEstateZineState,validBlipLexiconWords } from './characters-ai.js?v=20261221-3';
import { validBoomboxPlaybackState,validBoomboxBeatsState,validLaunderetteState,validCosmicGardenState,
  validSculptures } from './poi-interactions.js?v=20261221-3';
import { validGarageCoOpState,GARAGE_GRAFFITI_PANEL_IDS } from './blip-graffiti-studio.js';
import { validWeatherState } from './world-environment.js';

const url='https://wuwttkylumdnzghejnps.supabase.co';
const key='sb_publishable_TmBdedkb_5UA-7Nz4kgc6Q_mMN7waHC';
const channelName='last-stop-somewhere';
const chunkSize=64000,maxImageLength=4000000,maxBrainLength=180000;
const allowedCatEmotes=new Set(['💤','🐟','🐾','❓','❗','❤️','🎵']);
const beaconIds=['billboard-ladder','embankment-ridge','bossman-back','flats-dark-corner','ufo-crater'];
const transmissionIds=['home-relay-01','home-relay-02','home-relay-03','deep-orbit-relay'];
const allowedValues=new Set(['underpassDiary','underpassGuestbook','underpassBoomboxTrack','underpassNeeds',
  'underpassAlienMemory','underpassShopState','underpassBlipBrain','underpassAlienIdentity',
  'underpassPersonality','underpassComfySpots','underpassAlienBeacons','underpassRadioTransmissions',
  'underpassUfoTuner','underpassEstateInteractions','underpassCyberVisorUnlocked','underpassCyberVisorOn','underpassBlipRequests',
  'underpassBlipGraffitiProgress','underpassBlipBuilds','underpassLocalThoughtHistory','underpassSleepState',
  'underpassWeatherState','underpassOfflineCatchup','underpassBlipMarkers','underpassEarthResearch',
  'underpassCatBrains','underpassLaunderetteState','underpassGarageCoop','underpassCosmicGarden','underpassEstateZines',
  'underpassBoomboxBeats','underpassSculptures']);
const hostManagedValues=new Set(['underpassNeeds','underpassAlienMemory','underpassShopState','underpassBlipBrain',
  'underpassAlienIdentity','underpassPersonality','underpassComfySpots','underpassAlienBeacons',
  'underpassRadioTransmissions','underpassUfoTuner','underpassEstateInteractions','underpassCyberVisorUnlocked','underpassCyberVisorOn',
  'underpassBlipRequests','underpassBlipGraffitiProgress','underpassBlipBuilds','underpassLocalThoughtHistory',
  'underpassSleepState','underpassWeatherState','underpassOfflineCatchup','underpassBlipMarkers',
  'underpassEarthResearch','underpassCatBrains','underpassLaunderetteState','underpassGarageCoop',
  'underpassCosmicGarden','underpassEstateZines','underpassBoomboxBeats','underpassSculptures']);
const garagePanelGlowIds=GARAGE_GRAFFITI_PANEL_IDS.map(side=>`glow-${side}`);
const validVisionReaction=text=>typeof text==='string'&&text.length>0&&text.length<=240&&
  text.trim()===text&&!/[\x00-\x1f\x7f]/.test(text);
const allowedWalls=new Set(['east','west','billboard','skate','halfpipe','funbox','garage',
  ...GARAGE_GRAFFITI_PANEL_IDS,'glow-east','glow-west','glow-billboard','glow-skate','glow-halfpipe',
  'glow-funbox','glow-garage',...garagePanelGlowIds]);

export function isOnlineWorld(location,fileSaveSupported=false){
  return /^https?:$/.test(location.protocol)&&!fileSaveSupported&&
    !/^(localhost|127(?:\.\d{1,3}){3}|\[::1\])$/i.test(location.hostname);
}

export function createWorldSync({createClient,onStatus,onValue,onWall,onPose,onError,onShopAction=()=>({ok:false,message:'Shop unavailable'}),
  onOfferingRequest=()=>false,onVisitorRitualRequest=()=>false,onGarageCoopRequest=()=>false,
  onVideoResearchRequest=()=>{},onLexiconRequest=()=>{},onVisionReactionRequest=()=>{},onHostReady=()=>{},now=()=>Date.now(),
  makeId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte=>byte.toString(16).padStart(2,'0')).join(''),setTimer=setTimeout,clearTimer=clearTimeout}){
  const id=makeId();
  let joinedAt=null;
  let client,channel,subscriptionHandler=null,connected=false,hostId=null,ready=false,hostReadyNotified=false,onlineCount=0,
    saveTimer=null,saving=false,dirty=false,active=true,broadcastTimer=null,reconnectTimer=null,
    reconnectDelay=500,reconnectAttempt=0,lastBroadcastWarning=0;
  let queuedBroadcasts=new Map();
  let wallQueue=Promise.resolve();
  let activityQueue=Promise.resolve();
  let state={walls:{},values:{}};
  const pending=[],transfers=new Map(),shopRequests=new Map(),shopResults=new Map(),garageCoopRequests=new Set();
  function report(error){
    console.error('Live world sync:',error);
    onError(error);
  }
  function status(){onStatus({connected,host:connected&&hostId===id,guest:connected&&!!hostId&&hostId!==id,count:onlineCount})}
  function isHost(){return connected&&hostId===id}
  function isGuest(){return connected&&!!hostId&&hostId!==id}
  function notifyHostReady(){
    if(!ready||!isHost()||hostReadyNotified)return;
    hostReadyNotified=true;
    try{
      const result=onHostReady();
      if(result&&typeof result.then==='function')Promise.resolve(result).catch(report);
    }catch(error){report(error)}
  }
  async function withTimeout(promise,message){
    let timer;
    try{
      return await Promise.race([promise,new Promise((_,reject)=>{
        timer=setTimer(()=>reject(new Error(message)),10000);
      })]);
    }finally{clearTimer(timer)}
  }
  function scheduleSave(){
    if(!isHost())return;
    dirty=true;
    if(saveTimer!==null||saving)return;
    saveTimer=setTimer(()=>{saveTimer=null;void flush()},5000);
  }
  async function flush(){
    if(!isHost()||!dirty||saving)return;
    dirty=false;saving=true;
    try{
      const {data,error}=await withTimeout(
        client.from('world_state').update({data:structuredClone(state),updated_at:new Date().toISOString()})
          .eq('id','main').select('id').single(),'Shared world save timed out');
      if(error)throw error;
      if(data?.id!=='main')throw new Error('Shared world save was not confirmed');
    }catch(error){dirty=true;report(error)}
    finally{
      saving=false;
      if(dirty&&isHost()&&saveTimer===null)saveTimer=setTimer(()=>{saveTimer=null;void flush()},5000);
    }
  }
  function warnBroadcast(error){
    const at=now();
    if(at-lastBroadcastWarning<10000)return;
    lastBroadcastWarning=at;console.warn('Live world broadcast paused; reconnecting:',error);
  }
  function queueBroadcast(event,payload){
    const key=event==='value'?`${event}:${payload?.name||''}`:event;
    queuedBroadcasts.set(key,{event,payload});
  }
  function flushQueuedBroadcasts(){
    if(!connected||channel?.state!=='joined')return;
    const queued=[...queuedBroadcasts.values()];queuedBroadcasts.clear();
    for(const {event,payload} of queued)void send(event,payload);
  }
  function scheduleReconnect(){
    if(reconnectTimer!==null||!active)return;
    connected=false;hostId=null;status();
    reconnectTimer=setTimer(()=>{
      reconnectTimer=null;
      if(!active)return;
      try{channel.subscribe(subscriptionHandler)}catch(error){warnBroadcast(error);scheduleReconnect()}
      reconnectDelay=Math.min(reconnectDelay*2,15000);
    },reconnectDelay);
  }
  async function send(event,payload){
    if(!active||!connected||channel?.state!=='joined'){
      if(event==='pose'||event==='value')queueBroadcast(event,payload);
      return false;
    }
    try{
      const result=await channel.send({type:'broadcast',event,payload});
      if(result!=='ok')throw new Error(`Realtime broadcast failed: ${result}`);
      return true;
    }catch(error){
      if(event==='pose'||event==='value')queueBroadcast(event,payload);
      warnBroadcast(error);scheduleReconnect();return false;
    }
  }
  function publish(event,payload){
    if(event==='pose'){
      queueBroadcast(event,payload);
      if(broadcastTimer!==null)return;
      broadcastTimer=setTimer(()=>{
        broadcastTimer=null;
        flushQueuedBroadcasts();
      },250);
      return;
    }
    void send(event,payload);
  }
  function validValue(name,value){
    if(typeof value!=='string'||value.length>200000)return false;
    if(name==='underpassBoomboxTrack')return value.length>0&&value.length<=512&&validBoomboxPlaybackState(value);
    if(['underpassCyberVisorUnlocked','underpassCyberVisorOn'].includes(name))return value==='true'||value==='false';
    try{
      const parsed=JSON.parse(value);
      if(name==='underpassSculptures')return value.length<=8192&&validSculptures(parsed);
      if(name==='underpassBoomboxBeats')return value.length<=8192&&validBoomboxBeatsState(parsed);
      if(name==='underpassEstateZines')return validEstateZineState(parsed);
      if(name==='underpassWeatherState')return value.length<=2048&&validWeatherState(parsed);
      if(name==='underpassCatBrains')return value.length<=12000&&validCatBrains(parsed);
      if(name==='underpassCosmicGarden')return value.length<=8192&&validCosmicGardenState(parsed);
      if(name==='underpassOfflineCatchup')return value.length<=1024&&parsed&&typeof parsed==='object'&&
        !Array.isArray(parsed)&&parsed.version===1&&Number.isFinite(parsed.lastActiveAt)&&parsed.lastActiveAt>=0;
      if(name==='underpassBlipBrain')return value.length<=maxBrainLength&&validBlipBrain(parsed);
      if(name==='underpassDiary')return Array.isArray(parsed)&&parsed.length<=80&&
        parsed.every(entry=>entry&&typeof entry.time==='string'&&entry.time.length<=50&&
          typeof entry.text==='string'&&entry.text.length<=2048);
      if(name==='underpassGuestbook')return Array.isArray(parsed)&&parsed.length<=40&&
        parsed.every(entry=>entry&&typeof entry.name==='string'&&entry.name.length<=24&&
          typeof entry.message==='string'&&entry.message.length<=100&&
          (entry.id===undefined||typeof entry.id==='string'&&entry.id.length<=128));
      if(name==='underpassNeeds')return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&
        Object.values(parsed).every(Number.isFinite);
      if(name==='underpassAlienMemory')return parsed&&typeof parsed==='object'&&!Array.isArray(parsed);
      if(name==='underpassAlienIdentity')return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&
        typeof parsed.displayName==='string'&&parsed.displayName.trim().length>0&&parsed.displayName.length<=24&&
        typeof parsed.trueNameDiscovered==='boolean';
      if(name==='underpassPersonality')return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&parsed.version===1&&
        typeof parsed.mood==='string'&&Number.isFinite(parsed.creativity)&&parsed.creativity>=0&&parsed.creativity<=100&&
        Array.isArray(parsed.opinions)&&parsed.opinions.length<=32&&Array.isArray(parsed.wants)&&parsed.wants.length<=16;
      if(name==='underpassComfySpots')return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&
        Array.isArray(parsed.discovered)&&parsed.discovered.length<=32&&parsed.discovered.every(id=>typeof id==='string'&&id.length<=80)&&
        typeof parsed.favorite==='string'&&parsed.favorite.length<=80&&parsed.visits&&typeof parsed.visits==='object'&&
        !Array.isArray(parsed.visits)&&Object.values(parsed.visits).every(count=>Number.isSafeInteger(count)&&count>=0&&count<=1000000);
      if(name==='underpassAlienBeacons')return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&
        Array.isArray(parsed.found)&&parsed.found.length<=beaconIds.length&&parsed.found.every(id=>beaconIds.includes(id))&&
        new Set(parsed.found).size===parsed.found.length;
      if(name==='underpassRadioTransmissions')return Array.isArray(parsed)&&parsed.length<=transmissionIds.length&&
        parsed.every(id=>transmissionIds.includes(id))&&new Set(parsed).size===parsed.length;
      if(name==='underpassEstateInteractions')return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&
        parsed.version===1&&Number.isFinite(parsed.nextRingAt)&&parsed.nextRingAt>=0&&
        Number.isFinite(parsed.ringUntil)&&parsed.ringUntil>=0&&typeof parsed.deepOrbitUnlocked==='boolean'&&
        Number.isFinite(parsed.alarmUntil)&&parsed.alarmUntil>=0&&Number.isFinite(parsed.alarmCooldownUntil)&&
        parsed.alarmCooldownUntil>=0&&Number.isFinite(parsed.vendingCanUntil)&&parsed.vendingCanUntil>=0&&
        Number.isFinite(parsed.deepSignalUntil)&&parsed.deepSignalUntil>=0;
      if(name==='underpassUfoTuner')return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&
        Number.isFinite(parsed.frequency)&&parsed.frequency>=88&&parsed.frequency<=110&&typeof parsed.locked==='boolean'&&
        Array.isArray(parsed.parts)&&parsed.parts.length<=12&&parsed.parts.every(id=>typeof id==='string'&&id.length<=80)&&
        (parsed.activePart===null||parsed.activePart&&typeof parsed.activePart==='object'&&
          typeof parsed.activePart.id==='string'&&Number.isFinite(parsed.activePart.x)&&Number.isFinite(parsed.activePart.z));
      if(name==='underpassBlipRequests')return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&parsed.version===1&&
        Array.isArray(parsed.active)&&parsed.active.length<=16&&Array.isArray(parsed.completed)&&parsed.completed.length<=40;
      if(name==='underpassBlipGraffitiProgress')return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&
        Number.isFinite(parsed.xp)&&parsed.xp>=0&&parsed.xp<=1000000&&
        Number.isFinite(parsed.sessions)&&parsed.sessions>=0&&Array.isArray(parsed.motifs)&&parsed.motifs.length<=64&&
        parsed.motifs.every(motif=>typeof motif==='string'&&motif.length<=120)&&
        (parsed.lastWall===null||parsed.lastWall==='east'||parsed.lastWall==='west')&&parsed.placements&&
        typeof parsed.placements==='object'&&!Array.isArray(parsed.placements)&&['east','west'].every(side=>
          Array.isArray(parsed.placements[side])&&parsed.placements[side].length<=64&&
          parsed.placements[side].every(position=>Number.isFinite(position)&&position>=0&&position<=1));
      if(name==='underpassBlipBuilds')return Array.isArray(parsed)&&parsed.length<=20&&
        parsed.every(build=>build&&typeof build.type==='string'&&build.type.length<=80);
      if(name==='underpassBlipMarkers')return Array.isArray(parsed)&&parsed.length<=20&&
        parsed.every(marker=>marker&&typeof marker==='object'&&!Array.isArray(marker)&&
          Object.keys(marker).sort().join(',')==='at,id,kind,note,x,y,z'&&
          typeof marker.id==='string'&&marker.id.length>0&&marker.id.length<=128&&
          ['pebble_cairn','chalk_glyph'].includes(marker.kind)&&typeof marker.note==='string'&&marker.note.length<=100&&
          ['x','y','z'].every(key=>Number.isFinite(marker[key])&&Math.abs(marker[key])<10000)&&
          Number.isFinite(marker.at)&&marker.at>=0);
      if(name==='underpassEarthResearch')return Array.isArray(parsed)&&parsed.length<=30&&
        parsed.every(entry=>entry&&typeof entry==='object'&&!Array.isArray(entry)&&
          typeof entry.title==='string'&&entry.title.length>0&&entry.title.length<=200&&
          typeof entry.interpretation==='string'&&entry.interpretation.length>0&&entry.interpretation.length<=512&&
          typeof entry.source==='string'&&entry.source.length<=40&&typeof entry.time==='string'&&entry.time.length<=100&&
          (entry.feedId===undefined||typeof entry.feedId==='string'&&entry.feedId.length>0&&entry.feedId.length<=100)&&
          (entry.feedKind===undefined||['on_this_day','cosmic'].includes(entry.feedKind))&&
          (entry.feedDate===undefined||typeof entry.feedDate==='string'&&
            (entry.feedDate===''||/^\d{4}-\d{2}-\d{2}$/.test(entry.feedDate)))&&
          Number.isFinite(entry.at)&&entry.at>=0);
      if(name==='underpassLocalThoughtHistory')return Array.isArray(parsed)&&parsed.length<=20&&
        parsed.every(thought=>typeof thought==='string'&&thought.length<=400);
      if(name==='underpassSleepState')return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&
        ['dreamCount','consolidations'].every(key=>Number.isSafeInteger(parsed[key])&&parsed[key]>=0&&parsed[key]<=1000000)&&
        ['lastSleepAt','dreamInspiredUntil'].every(key=>Number.isFinite(parsed[key])&&parsed[key]>=0);
      if(name==='underpassShopState')return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&
        Number.isSafeInteger(parsed.pence)&&parsed.pence>=0&&Array.isArray(parsed.purchases)&&parsed.purchases.length<=20&&
        parsed.purchases.every(item=>item&&typeof item.id==='string'&&item.id.length<=100&&Number.isFinite(item.at))&&
        (parsed.paintLevel===undefined||Number.isFinite(parsed.paintLevel)&&parsed.paintLevel>=0&&parsed.paintLevel<=100)&&
        (parsed.canTier===undefined||['starter','matte','budget','pro','cosmic'].includes(parsed.canTier))&&
        (parsed.currency===undefined||validCurrencyState(parsed.currency));
      if(name==='underpassLaunderetteState')return validLaunderetteState(parsed);
      if(name==='underpassGarageCoop')return validGarageCoOpState(parsed);
    }catch(error){return false}
    return false;
  }
  function applyValue(name,value,remote){
    if(!allowedValues.has(name))return;
    if(!validValue(name,value)){report(new Error(`Invalid shared value: ${name}`));return}
    state.values[name]=value;
    if(remote)onValue(name,value);
    scheduleSave();
  }
  function validOfferingRequest(offering){
    return offering&&typeof offering==='object'&&!Array.isArray(offering)&&
      Object.keys(offering).sort().join(',')==='createdAt,id,kind,label,position,text'&&
      typeof offering.id==='string'&&offering.id.length>0&&offering.id.length<=128&&
      ['note','treat','graffiti'].includes(offering.kind)&&
      typeof offering.label==='string'&&offering.label.length>0&&offering.label.length<=80&&
      typeof offering.text==='string'&&offering.text.length<=160&&
      offering.position&&typeof offering.position==='object'&&!Array.isArray(offering.position)&&
      Object.keys(offering.position).sort().join(',')==='x,y,z'&&
      ['x','y','z'].every(axis=>Number.isFinite(offering.position[axis])&&Math.abs(offering.position[axis])<10000)&&
      Number.isFinite(offering.createdAt)&&offering.createdAt>=0;
  }
  function validVisitorRitualRequest(ritual){
    return ['beatzDigger','snapper','treatGiver','nightOwl','graffPartner'].includes(ritual);
  }
  function validGarageCoopRequest(request){
    return request&&typeof request==='object'&&!Array.isArray(request)&&
      Object.keys(request).sort().join(',')==='color,normal,panelId,point,uv'&&
      GARAGE_GRAFFITI_PANEL_IDS.includes(request.panelId)&&
      typeof request.color==='string'&&/^#[\da-f]{6}$/i.test(request.color)&&
      request.point&&typeof request.point==='object'&&!Array.isArray(request.point)&&
      Object.keys(request.point).sort().join(',')==='x,y,z'&&
      ['x','y','z'].every(axis=>Number.isFinite(request.point[axis])&&Math.abs(request.point[axis])<10000)&&
      request.normal&&typeof request.normal==='object'&&!Array.isArray(request.normal)&&
      Object.keys(request.normal).sort().join(',')==='x,y,z'&&
      ['x','y','z'].every(axis=>Number.isFinite(request.normal[axis])&&Math.abs(request.normal[axis])<=1)&&
      Math.abs(Math.hypot(request.normal.x,request.normal.y,request.normal.z)-1)<.05&&
      request.uv&&typeof request.uv==='object'&&!Array.isArray(request.uv)&&
      Object.keys(request.uv).sort().join(',')==='x,y'&&
      Number.isFinite(request.uv.x)&&request.uv.x>=0&&request.uv.x<=1&&
      Number.isFinite(request.uv.y)&&request.uv.y>=0&&request.uv.y<=1;
  }
  function mergeGuestbook(value){
    const entries=JSON.parse(state.values.underpassGuestbook||'[]');
    const seen=new Set(entries.map(entry=>entry.id||JSON.stringify([entry.name,entry.message])));
    for(const entry of JSON.parse(value)){
      const entryId=entry.id||JSON.stringify([entry.name,entry.message]);
      if(!seen.has(entryId)){seen.add(entryId);entries.push(entry)}
    }
    return JSON.stringify(entries.slice(-40));
  }
  function applyWall(side,image,remote){
    if(!allowedWalls.has(side)||typeof image!=='string'||!image.startsWith('data:image/webp;')||image.length>maxImageLength)return;
    state.walls[side]=image;
    if(remote)onWall(side,image);
    scheduleSave();
  }
  function validPose(pose){
    const actor=value=>value&&['x','y','z','yaw'].every(key=>Number.isFinite(value[key])&&Math.abs(value[key])<10000)&&
      (value.bubble===null||typeof value.bubble==='string'&&value.bubble.length<=2048);
    const telemetry=brain=>brain&&typeof brain.action==='string'&&brain.action.length<=32&&
      typeof brain.tell==='string'&&brain.tell.length<=80&&brain.drives&&
      ['energy','hunger','playfulness','curiosity','comfort'].every(key=>
        Number.isFinite(brain.drives[key])&&brain.drives[key]>=0&&brain.drives[key]<=100)&&
      brain.attention&&['none','sight','sound','scent'].includes(brain.attention.kind)&&
      typeof brain.attention.label==='string'&&brain.attention.label.length<=80&&
      Number.isFinite(brain.attention.until)&&
      (brain.attention.x===undefined||brain.attention.x===null||Number.isFinite(brain.attention.x))&&
      (brain.attention.z===undefined||brain.attention.z===null||Number.isFinite(brain.attention.z));
    const cat=value=>actor(value)&&(value.bubble===null||allowedCatEmotes.has(value.bubble))&&
      (value.brain===undefined||telemetry(value.brain));
    return pose&&actor(pose.blip)&&
      (pose.blip.gait===undefined||['walk','jog','sprint'].includes(pose.blip.gait))&&
      (pose.blip.gaitReason===undefined||['stroll','tired','approaching','jackpot','zoomies','coin',
        'weather','offering','visitor','wish','alert','recovering'].includes(pose.blip.gaitReason))&&
      pose.cats&&cat(pose.cats.Binx)&&cat(pose.cats.Chip);
  }
  async function sendWall(side,image,target=null){
    const transfer=makeId(),total=Math.ceil(image.length/chunkSize);
    for(let part=0;part<total;part++){
      await send('wall',{sender:id,target,transfer,side,part,total,data:image.slice(part*chunkSize,(part+1)*chunkSize)});
    }
  }
  function queueWall(side,image,target=null){
    wallQueue=wallQueue.then(()=>sendWall(side,image,target)).catch(report);
  }
  function broadcastState(target=null){
    for(const [name,value] of Object.entries(state.values)){
      if(allowedValues.has(name))publish('value',{sender:id,target,name,value});
    }
    for(const [side,image] of Object.entries(state.walls)){
      if(allowedWalls.has(side))queueWall(side,image,target);
    }
  }
  function receive(event,payload){
    if(!payload||payload.sender===id||payload.target&&payload.target!==id)return;
    if(!ready){pending.push([event,payload]);return}
    if(event==='guestbook-add'){
      if(!isHost())return;
      const incoming=JSON.stringify([payload.entry]);
      if(!validValue('underpassGuestbook',incoming)){report(new Error('Invalid shared guestbook entry'));return}
      const value=mergeGuestbook(incoming);
      applyValue('underpassGuestbook',value,true);
      publish('value',{sender:id,name:'underpassGuestbook',value});
    }else if(event==='offering-request'){
      if(!isHost())return;
      if(!validOfferingRequest(payload.offering)){report(new Error('Invalid Blip offering request'));return}
      try{onOfferingRequest(payload.offering)}
      catch(error){report(error)}
    }else if(event==='visitor-ritual-request'){
      if(!isHost())return;
      if(!validVisitorRitualRequest(payload.ritual)){report(new Error('Invalid visitor ritual request'));return}
      try{onVisitorRitualRequest(payload.ritual)}
      catch(error){report(error)}
    }else if(event==='video-research-request'){
      if(!isHost()||typeof payload.videoId!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(payload.videoId))return;
      try{Promise.resolve(onVideoResearchRequest(payload.videoId)).catch(report)}
      catch(error){report(error)}
    }else if(event==='lexicon-request'){
      if(!isHost()||!validBlipLexiconWords(payload.words))return;
      try{Promise.resolve(onLexiconRequest(payload.words)).catch(report)}
      catch(error){report(error)}
    }else if(event==='vision-reaction-request'){
      if(!isHost()||!validVisionReaction(payload.text))return;
      try{onVisionReactionRequest(payload.text)}
      catch(error){report(error)}
    }else if(event==='garage-coop-request'){
      if(!isHost())return;
      if(typeof payload.sender!=='string'||!payload.sender||payload.sender.length>128||
        typeof payload.requestId!=='string'||!payload.requestId||payload.requestId.length>128||
        !validGarageCoopRequest(payload.request)){report(new Error('Invalid garage co-op request'));return}
      const requestKey=`${payload.sender}:${payload.requestId}`;
      if(garageCoopRequests.has(requestKey))return;
      garageCoopRequests.add(requestKey);
      if(garageCoopRequests.size>256)garageCoopRequests.delete(garageCoopRequests.values().next().value);
      try{onGarageCoopRequest(payload.request)}
      catch(error){report(error)}
    }else if(event==='shop-action'){
      if(!isHost()||typeof payload.request!=='string'||payload.request.length>128||
        !payload.action||typeof payload.action!=='object')return;
      const requestKey=`${payload.sender}:${payload.request}`;
      let result=shopResults.get(requestKey);
      if(!result){
        try{result=onShopAction(payload.action)}
        catch(error){report(error);result={ok:false,message:'Shop transaction failed'}}
        if(!result||typeof result.ok!=='boolean')result={ok:false,message:'Shop transaction failed'};
        shopResults.set(requestKey,result);
        if(shopResults.size>256)shopResults.delete(shopResults.keys().next().value);
      }
      publish('shop-result',{sender:id,target:payload.sender,request:payload.request,result});
    }else if(event==='shop-result'){
      if(payload.sender!==hostId)return;
      const request=shopRequests.get(payload.request);
      if(!request||!payload.result||typeof payload.result.ok!=='boolean')return;
      clearTimer(request.timer);shopRequests.delete(payload.request);request.resolve(payload.result);
    }else if(event==='value'){
      if(!isHost()&&payload.sender!==hostId)return;
      if(isHost()&&payload.sender!==id&&hostManagedValues.has(payload.name)){
        report(new Error('Only the host can update shared world state'));return;
      }
      if(!allowedValues.has(payload.name)||!validValue(payload.name,payload.value)){
        report(new Error('Invalid shared value'));return;
      }
      const value=migrateRetiredMusicValue(payload.name,payload.value);
      applyValue(payload.name,value,true);
      if(isHost()&&payload.sender!==id)publish('value',{sender:id,name:payload.name,value});
    }
    else if(event==='pose'){
      if(payload.sender===hostId){
        if(validPose(payload.pose))onPose(payload.pose);
        else report(new Error('Invalid shared character state'));
      }
    }else if(event==='sync-request'){
      if(isHost())broadcastState(payload.sender);
    }else if(event==='wall'){
      const {sender,transfer,side,part,total,data}=payload;
      if(!isHost()&&sender!==hostId)return;
      if(typeof sender!=='string'||typeof transfer!=='string'||!allowedWalls.has(side)||
        !Number.isInteger(total)||total<1||total>Math.ceil(maxImageLength/chunkSize)||
        !Number.isInteger(part)||part<0||part>=total||typeof data!=='string'||data.length>chunkSize)return;
      const transferKey=`${sender}:${transfer}`;
      let item=transfers.get(transferKey);
      if(!item){
        if(transfers.size>=32){report(new Error('Too many incomplete wall snapshots'));return}
        item={side,total,parts:new Array(total),count:0};
        transfers.set(transferKey,item);
      }
      if(item.side!==side||item.total!==total||item.parts[part]!==undefined)return;
      if(item.timer!==undefined)clearTimer(item.timer);
      item.timer=setTimer(()=>{
        transfers.delete(transferKey);report(new Error('Wall snapshot transfer timed out'));
      },30000);
      item.parts[part]=data;item.count++;
      if(item.count===total){
        clearTimer(item.timer);transfers.delete(transferKey);
        const image=item.parts.join('');
        if(!image.startsWith('data:image/webp;')||image.length>maxImageLength){
          report(new Error('Invalid shared wall snapshot'));return;
        }
        applyWall(side,image,true);
        if(isHost()&&sender!==id)queueWall(side,image);
      }
    }
  }
  function elect(){
    const peers=Object.values(channel.presenceState()).flat().filter(peer=>
      peer&&typeof peer.id==='string'&&Number.isFinite(peer.joinedAt));
    peers.sort((a,b)=>a.joinedAt-b.joinedAt||a.id.localeCompare(b.id));
    const previous=hostId;hostId=peers[0]?.id||null;onlineCount=peers.length;status();
    if(isHost()&&previous!==id){
      scheduleSave();
      if(ready)broadcastState();
    }
    notifyHostReady();
  }
  async function start(){
    client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    channel=client.channel(channelName,{config:{presence:{key:id},broadcast:{self:false,ack:false}}});
    for(const event of ['value','guestbook-add','offering-request','visitor-ritual-request','garage-coop-request',
      'video-research-request','lexicon-request','vision-reaction-request','wall','pose','sync-request','shop-action','shop-result']){
      channel.on('broadcast',{event},({payload})=>receive(event,payload));
    }
    channel.on('presence',{event:'sync'},elect);
    try{
      await new Promise((resolve,reject)=>{
        const timer=setTimer(()=>reject(new Error('Realtime connection timed out')),10000);
        subscriptionHandler=async stateName=>{
          if(stateName==='SUBSCRIBED'){
            clearTimer(timer);connected=true;reconnectDelay=500;reconnectAttempt=0;status();
            if(reconnectTimer!==null){clearTimer(reconnectTimer);reconnectTimer=null}
            if(queuedBroadcasts.size)flushQueuedBroadcasts();
            if(ready&&active){
              try{
                joinedAt=now();
                const tracked=await withTimeout(channel.track({id,joinedAt}),'Realtime presence timed out');
                if(tracked!=='ok')throw new Error(`Realtime presence failed: ${tracked}`);
                publish('sync-request',{sender:id});
              }catch(error){report(error)}
            }else if(!ready)resolve();
          }else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(stateName)){
            clearTimer(timer);connected=false;hostId=null;status();
            const error=new Error(`Realtime channel ${stateName.toLowerCase()}`);
            if(!ready)reject(error);else{warnBroadcast(error);scheduleReconnect()}
          }
        };
        channel.subscribe(subscriptionHandler);
      });
      const {data,error}=await withTimeout(client.from('world_state').select('data').eq('id','main').single(),
        'Shared world load timed out');
      if(error)throw error;
      if(!data||!data.data||typeof data.data!=='object'||Array.isArray(data.data))throw new Error('Invalid shared world row');
      const values=data.data.values??{},walls=data.data.walls??{};
      if(typeof values!=='object'||Array.isArray(values)||typeof walls!=='object'||Array.isArray(walls)){
        throw new Error('Invalid shared world data');
      }
      if(Object.hasOwn(values,'underpassGeminiKey'))throw new Error('Shared world contains a private key');
      state={...data.data,walls:{...walls},values:{...values}};
      for(const [name,value] of Object.entries(values)){
        if(name==='underpassBlipBrain'&&!validValue(name,value)&&typeof value==='string'&&value.length<=maxBrainLength){
          const parsed=JSON.parse(value);
          if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error(`Invalid saved shared value: ${name}`);
          state.values[name]=JSON.stringify(createBlipBrain(parsed,()=>.5));
        }
        if(allowedValues.has(name)&&!validValue(name,state.values[name]))throw new Error(`Invalid saved shared value: ${name}`);
        if(isRetiredMusicKey(name))delete state.values[name];
        else if(allowedValues.has(name))state.values[name]=migrateRetiredMusicValue(name,state.values[name]);
      }
      for(const [side,image] of Object.entries(walls)){
        if(allowedWalls.has(side)&&(typeof image!=='string'||!image.startsWith('data:image/webp;')||image.length>maxImageLength)){
          throw new Error(`Invalid saved wall snapshot: ${side}`);
        }
      }
      joinedAt=now();
      const tracked=await withTimeout(channel.track({id,joinedAt}),'Realtime presence timed out');
      if(tracked!=='ok')throw new Error(`Realtime presence failed: ${tracked}`);
      return {
        walls:Object.fromEntries(Object.entries(state.walls).filter(([side])=>allowedWalls.has(side))),
        values:Object.fromEntries(Object.entries(state.values).filter(([name])=>allowedValues.has(name)))
      };
    }catch(error){
      connected=false;hostId=null;status();
      if(channel)await client.removeChannel(channel);
      throw error;
    }
  }
  function activate(){
    ready=true;
    for(const [event,payload] of pending.splice(0))receive(event,payload);
    publish('sync-request',{sender:id});
    notifyHostReady();
  }
  function setValue(name,value){
    if(!connected||!allowedValues.has(name))return;
    if(hostManagedValues.has(name)&&!isHost())return;
    if(!validValue(name,value)){report(new Error(`Invalid shared value: ${name}`));return}
    value=migrateRetiredMusicValue(name,value);
    if(name==='underpassGuestbook'&&isGuest()){
      const entries=JSON.parse(value);
      if(!entries.length){report(new Error('Cannot submit an empty guestbook entry'));return}
      applyValue(name,value,false);
      publish('guestbook-add',{sender:id,entry:entries[entries.length-1]});
      return;
    }
    applyValue(name,value,false);publish('value',{sender:id,name,value});
  }
  function setWall(side,image){
    if(!connected)return;
    if(!allowedWalls.has(side)||typeof image!=='string'||!image.startsWith('data:image/webp;')||image.length>maxImageLength){
      report(new Error('Wall snapshot is invalid or too large to synchronize'));return;
    }
    applyWall(side,image,false);
    queueWall(side,image);
  }
  function sendPose(pose){if(isHost())publish('pose',{sender:id,pose})}
  function requestOffering(offering){
    if(!isGuest()||!validOfferingRequest(offering))return false;
    publish('offering-request',{sender:id,offering});
    return true;
  }
  function requestVisitorRitual(ritual){
    if(!isGuest()||!validVisitorRitualRequest(ritual))return false;
    publish('visitor-ritual-request',{sender:id,ritual});
    return true;
  }
  function requestGarageCoop(request){
    if(!isGuest()||!validGarageCoopRequest(request))return false;
    publish('garage-coop-request',{sender:id,requestId:makeId(),request});
    return true;
  }
  function requestVideoResearch(videoId){
    if(!isGuest()||typeof videoId!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(videoId))return false;
    publish('video-research-request',{sender:id,target:hostId,videoId});
    return true;
  }
  function requestLexicon(words){
    if(!isGuest()||!validBlipLexiconWords(words))return false;
    publish('lexicon-request',{sender:id,target:hostId,words});
    return true;
  }
  function requestVisionReaction(text){
    if(!isGuest()||!validVisionReaction(text))return false;
    publish('vision-reaction-request',{sender:id,target:hostId,text});
    return true;
  }
  function requestShopAction(action,request=makeId()){
    if(!isGuest())return Promise.reject(new Error('Shared shop host is unavailable'));
    if(typeof request!=='string'||!request||request.length>128||shopRequests.has(request)){
      return Promise.reject(new Error('Invalid shared shop request'));
    }
    return new Promise((resolve,reject)=>{
      const timer=setTimer(()=>{shopRequests.delete(request);reject(new Error('Shared shop request timed out'))},10000);
      shopRequests.set(request,{resolve,reject,timer});
      void send('shop-action',{sender:id,target:hostId,request,action}).catch(error=>{
        clearTimer(timer);shopRequests.delete(request);reject(error);
      });
    });
  }
  function setActive(next){
    if(active===next)return activityQueue;
    active=next;
    activityQueue=activityQueue.then(async()=>{
      if(!connected)return;
      if(!next){
        if(isHost()&&dirty){
          if(saveTimer!==null){clearTimer(saveTimer);saveTimer=null}
          await flush();
        }
        const result=await withTimeout(channel.untrack(),'Realtime presence timed out');
        if(result!=='ok')throw new Error(`Realtime presence failed: ${result}`);
      }else{
        joinedAt=now();
        const result=await withTimeout(channel.track({id,joinedAt}),'Realtime presence timed out');
        if(result!=='ok')throw new Error(`Realtime presence failed: ${result}`);
        publish('sync-request',{sender:id});
      }
    }).catch(report);
    return activityQueue;
  }
  return{start,activate,isHost,isGuest,setValue,setWall,sendPose,setActive,requestShopAction,requestOffering,requestVideoResearch,requestLexicon,requestVisionReaction,
    requestVisitorRitual,requestGarageCoop,createEntryId:makeId};
}
