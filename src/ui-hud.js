const brainScanDriveNames={
  creativeUrge:'Creative Urge',scavenge:'Scavenge','social':'Social / Cats',
  curiosity:'Curiosity',food:'Food / Fizz',rest:'Rest / Sleep'
};
const brainScanHobbyNames={
  streetArt:'Street Art',radioAstronomy:'Radio Astronomy',catWhispering:'Cat Whispering',
  skateCulture:'Skate Culture',urbanScavenging:'Urban Scavenging'
};
const brainScanBuildingNames={
  launderette:'Spinning-Window Box','substation-yard':'Humming Brick Box',
  'control-yard':'Tall Ladder Fortress',garages:'Corrugated Shutter Row',
  arcade:'Neon Blinking Den','community-garden':'Crooked Timber Hut'
};
const brainScanHobbyLevels=xp=>xp>=75?'Master':xp>=55?'Obsessed':xp>=35?'Hobbyist':'Curious';
const brainStandingTier=value=>value>=80?'Cosmic Kin':value>=50?'Trusted Mate':value>=20?'Familiar Face':'A New Face';
const brainScanGoalNames={
  paint:'Paint street art',restock:'Restock paint',forage_food:'Find food change',food:'Grab food',
  social:'Hang with Binx & Chip',radio:'Listen to the Broken Ship Radio',explore:'Explore a curiosity',
  arcade:'Play the Retro Arcade',launderette:'Wash the black hoodie',rest:'Rest & recharge'
};
const brainScanStepNames={
  scavenge:'Scavenge Pocket Change',scavenge_food:'Find snack change',restock:'Restock at Graff Shop',
  travel_paint:'Head to a painting spot',paint:'Paint a mural',buy_food:'Buy food or fizz',
  find_cat:'Find a cat',hang_out:'Hang out with a cat',radio:'Tune in to night static',
  travel_explore:'Travel to a curiosity',inspect:'Inspect the place',travel_arcade:'Walk to the arcade cabinet',
  play_arcade:'Play a round',travel_launderette:'Walk to the launderette',wash_launderette:'Start hoodie wash',
  travel_rest:'Find a comfy spot',sleep:'Rest and recharge'
};
const catActionLabels={
  wander:'WANDERING',play:'READY TO PLAY',perch:'SEEKING A PERCH',explore:'SCOUTING',
  investigate:'INVESTIGATING A SOUND',food:'FOLLOWING A SCENT',warmth:'SEEKING WARMTH',social:'SOCIAL',rest:'RESTING',
  zoomies:'ZOOMIES',groom:'GROOMING',beg:'HOPING FOR A SNACK'
};
const catStateLabels={
  'pigeon-stalk':'Stalking Pigeons','pigeon-watch':'Watching Pigeons',
  'football-chase':'Chasing Football','football-bat':'Batted Football',
  'warm-rest':'Toasting at a Warm Spot','box-nap':'Napping in a Cardboard Box',
  'shop-watch':'Waiting for a Snack','chippy-watch':'Waiting at the Chippy',
  'cat-cuddle':'Curled Up with a Friend','cuddle':'Curled Up Nearby','ledge-watch':'Watching from a Perch',
  'weather-shelter':'Sheltering from the Weather','snow-shelter':'Sheltering from Snow',
  'zoomies':'Zoomies','groom':'Grooming','pounce':'Pouncing','food-greed':'Eating a Treat',
  'sound-watch':'Listening to a Sound','wander':'Wandering'
};
const catDriveLabels={
  energy:'Energy',hunger:'Hunger',playfulness:'Playfulness',curiosity:'Curiosity',comfort:'Comfort'
};

export function updateCatBrainHud(root,catBrains){
  if(!root||!catBrains)return false;
  for(const name of ['Binx','Chip']){
    const brain=catBrains[name.toLowerCase()];
    if(!brain?.drives)continue;
    const row=root.querySelector(`[data-cat-brain="${name.toLowerCase()}"]`);
    if(!row)continue;
    const state=brain.state==='warm-rest'&&brain.lastSpot
      ?`Toasting by ${brain.lastSpot}`
      :catStateLabels[brain.state]||catActionLabels[brain.action]||'WANDERING';
    const stateNode=row.querySelector('[data-cat-state]');
    if(stateNode)stateNode.textContent=`${name} · ${state}`;
    const tell=row.querySelector('[data-cat-tell]');
    if(tell)tell.textContent=brain.tell||'ears alert · observing';
    const attention=row.querySelector('[data-cat-attention]');
    if(attention)attention.textContent=brain.attention?.label
      ?`${brain.attention.kind.toUpperCase()} · ${brain.attention.label}`:'SENSING · THE ESTATE';
    const pressures={
      energy:100-brain.drives.energy,hunger:brain.drives.hunger,playfulness:brain.drives.playfulness,
      curiosity:brain.drives.curiosity,comfort:100-brain.drives.comfort
    };
    const leadingDrive=Object.keys(pressures).sort((a,b)=>pressures[b]-pressures[a])[0];
    const driveValue=Math.round(Math.max(0,Math.min(100,pressures[leadingDrive]||0)));
    const driveNode=row.querySelector('[data-cat-drive-summary]');
    if(driveNode)driveNode.textContent=`TOP DRIVE · ${catDriveLabels[leadingDrive].toUpperCase()} ${driveValue}%`;
    const favorite=Object.entries(brain.favoritePerches||{}).filter(([,count])=>count>0)
      .sort((a,b)=>b[1]-a[1])[0]?.[0]||'Not discovered yet';
    const perchNode=row.querySelector('[data-cat-favorite-perch]');
    if(perchNode)perchNode.textContent=`FAVORITE PERCH · ${favorite}`;
  }
  return true;
}

export function updateWeatherSelect(select,mode){
  if(!select||!['clear','drizzle','rain','snow'].includes(mode)){
    throw new TypeError('Weather selector requires an existing weather mode');
  }
  if(select.options&&!Array.from(select.options).some(option=>option.value===mode)){
    throw new RangeError(`Weather option is missing: ${mode}`);
  }
  if(select.value!==mode)select.value=mode;
  return select.value===mode;
}

export function updateGeminiStatusPill(pill,status,now=Date.now()){
  if(!pill)return false;
  const active=status?.mode==='GEMINI_READY'||
    status?.mode==='COOLDOWN'&&Number.isFinite(status.cooldownUntil)&&status.cooldownUntil<=now;
  const cooling=status?.mode==='COOLDOWN'&&!active&&Number.isFinite(status.cooldownUntil);
  const seconds=cooling?Math.max(1,Math.ceil((status.cooldownUntil-now)/1000)):0;
  const label=active?'GEMINI READY · AGENT ACTIVE'
    :cooling?`COOLDOWN (${seconds}s) · LOCAL BRAIN`:'LOCAL BRAIN ONLY';
  pill.textContent=label;
  pill.dataset.state=active?'ready':cooling?'cooldown':'local';
  pill.classList?.toggle('is-ready',active);
  pill.classList?.toggle('is-cooldown',cooling);
  pill.classList?.toggle('is-local',!active&&!cooling);
  pill.setAttribute?.('aria-label',label);
  return label;
}

export function createOrbitLoader({root=globalThis.document,setTimeoutFn=globalThis.setTimeout,initialProgress=0}={}){
  const overlay=root?.querySelector('#orbit-loader');
  const progress=root?.querySelector('#orbit-loader-progress');
  const percentage=root?.querySelector('#orbit-loader-percent');
  const status=root?.querySelector('#orbit-loader-status');
  const segments=Array.from(progress?.querySelectorAll('.orbit-loader-segment')||[]);
  if(!overlay||!progress||!percentage||!status||segments.length===0){
    throw new TypeError('Orbit loader requires its overlay, progress bar, percentage, status, and segments');
  }
  let current=0,finished=false,failed=false;
  const statusFor=value=>value<=35?'TUNING ORBITAL FREQUENCY...'
    :value<=75?'MATERIALIZING NEIGHBORHOOD BLOCKS...'
      :value<=94?'WAKING BLIP, BINX & CHIP...':'SYNCING COSMIC ATMOSPHERE...';
  function setProgress(value){
    if(!Number.isFinite(value))throw new TypeError('Orbit loader progress must be a finite number');
    if(finished||failed)return current;
    current=Math.max(current,Math.min(100,Math.round(value)));
    progress.setAttribute('aria-valuenow',String(current));
    percentage.textContent=`${String(current).padStart(2,'0')}%`;
    status.textContent=statusFor(current);
    status.dataset.state='';
    const filled=Math.round(current*segments.length/100);
    segments.forEach((segment,index)=>segment.classList.toggle('is-lit',index<filled));
    return current;
  }
  function showError(message){
    if(finished)return false;
    if(typeof message!=='string'||!message.trim())throw new TypeError('Orbit loader error requires a message');
    failed=true;
    status.textContent=message;
    status.dataset.state='error';
    return true;
  }
  function finish(force=false){
    if(finished||failed&&!force)return false;
    failed=false;
    setProgress(100);
    finished=true;
    overlay.classList.add('is-fading');
    overlay.style.pointerEvents='none';
    overlay.setAttribute('aria-hidden','true');
    const hide=()=>{
      overlay.hidden=true;
      overlay.style.display='none';
    };
    overlay.addEventListener('transitionend',event=>{
      if(event.target===overlay&&event.propertyName==='opacity')hide();
    },{once:true});
    setTimeoutFn(hide,500);
    return true;
  }
  setProgress(initialProgress);
  return{setProgress,showError,finish,get progress(){return current}};
}

export function updateBrainScanUI(root,brain,now=Date.now(),authority='LIVE BRAIN',catBrains=null,semanticState='fallback',
  movement={gait:'walk',reason:'stroll'}){
  if(!root||root.hidden||!brain)return false;
  const query=selector=>root.querySelector(selector);
  const pulse=query('#brainScanPulse'),bpmLabel=brain.currentBpmLabel||'CURIOUS · 68 BPM';
  query('#brainScanBpm').textContent=bpmLabel;
  query('#brainScanAuthority').textContent=authority;
  const gait=query('#brainScanGait');
  if(gait){
    const labels={walk:'WALKING',jog:'JOGGING',sprint:'SPRINTING'};
    const reasons={stroll:'STROLLING',tired:'RESTING PACE',approaching:'NEARING DESTINATION',jackpot:'£5 FIND',
      zoomies:'BINX ZOOMIES',coin:'SPOTTED A COIN',weather:'SEEKING SHELTER',offering:'VISITOR OFFERING',
      visitor:'GREETING VISITOR',wish:'POND WISH',alert:'ALERT',recovering:'CATCHING BREATH'};
    const still=movement?.moving===false;
    gait.textContent=`${still?'STILL':labels[movement?.gait]||labels.walk} · ${
      still&&movement?.reason==='stroll'?'PAUSED':reasons[movement?.reason]||reasons.stroll}`;
  }
  const semanticStatus=query('#brainScanSemanticStatus');
  if(semanticStatus)semanticStatus.textContent=semanticState==='active'?'SEMANTIC RECALL · ACTIVE':
    semanticState==='loading'?'SEMANTIC RECALL · LOADING':'SEMANTIC RECALL · FALLBACK';
  updateGeminiStatusPill(query('#brainScanGeminiStatus'),brain.geminiStatus,now);
  const lastTool=query('#brainScanLastTool');
  if(lastTool){
    const tool=brain.geminiStatus?.lastToolInvoked;
    lastTool.textContent=tool
      ?`${tool.replaceAll('_',' ').toUpperCase()}${brain.geminiStatus.lastToolSummary
        ?` · ${brain.geminiStatus.lastToolSummary}`:''}`
      :'No tool invoked yet.';
  }
  const bpm=Number(bpmLabel.match(/(\d{2,3}) BPM$/)?.[1])||68;
  pulse.style.setProperty('--brain-pulse-duration',`${60/bpm}s`);
  const interval=Math.max(1000,brain.heartbeatIntervalMs||5000),elapsed=Math.max(0,now-(brain.heartbeatAt||now));
  const remaining=Math.max(0,interval-elapsed),progress=Math.min(1,elapsed/interval),circumference=2*Math.PI*23;
  query('#brainScanRing').style.strokeDashoffset=String(circumference*(1-progress));
  query('#brainScanCountdown').textContent=remaining>0
    ?`Next thought · ${(remaining/1000).toFixed(1)}s`:'Next thought · syncing';

  const plan=brain.activeGoalPlan,step=plan?.steps?.[plan.index];
  query('#brainScanGoal').textContent=plan
    ?`${brainScanGoalNames[plan.goal]||plan.goal} · ${brainScanStepNames[step]||String(step||'').replaceAll('_',' ')}`
    :'Choosing what to do next';
  query('#brainScanReason').textContent=brain.lastFiredReason||'Waiting for the next thought beat.';
  const attention=brain.attentionFocus;
  query('#brainScanAttention').textContent=attention&&attention.kind!=='none'&&attention.until>now
    ?`${attention.kind==='heard'?'HEARD':'EYEING'} · ${attention.label}`:'ATTENTION · SCANNING THE ESTATE';
  const structures=brain.spatialMemory||{},structureContainer=query('#brainScanStructures');
  const structureRows=new Map(Array.from(structureContainer?.children||[])
    .filter(row=>row.dataset?.building).map(row=>[row.dataset.building,row]));
  for(const [id,memory] of Object.entries(structures)){
    if(!memory||typeof memory.nickname!=='string'&&!Object.hasOwn(brainScanBuildingNames,id))continue;
    let row=structureRows.get(id)||query(`[data-building="${id}"]`);
    if(!row&&structureContainer){
      const documentRef=structureContainer.ownerDocument||globalThis.document;
      if(!documentRef?.createElement)continue;
      row=documentRef.createElement('div');
      row.className='brain-scan-structure';
      row.dataset.building=id;
      structureContainer.append(row);
    }
    if(!row)continue;
    structureRows.set(id,row);
    const nickname=memory.nickname||brainScanBuildingNames[id]||memory.knownName||id;
    row.textContent=memory?.nameLearned
      ?`${memory.knownName||memory.realName||nickname} · LEARNED`
      :memory?.discovered?`${nickname} · MAPPING ${Math.min(3,memory.observations)}/3`
        :`${nickname} · UNCHARTED`;
    row.classList?.toggle('is-learned',Boolean(memory?.nameLearned));
  }

  const driveEntries=Object.entries(brain.driveScores||{});
  const leadingDrive=driveEntries.sort((a,b)=>b[1]-a[1])[0]?.[0];
  for(const [id,label] of Object.entries(brainScanDriveNames)){
    const row=query(`[data-drive="${id}"]`),value=Math.round(Math.max(0,Math.min(1,brain.driveScores?.[id]||0))*100);
    row.querySelector('[data-value]').textContent=`${value}%`;
    row.querySelector('[data-fill]').style.width=`${value}%`;
    row.classList.toggle('is-leading',id===leadingDrive&&value>0);
    row.setAttribute('aria-label',`${label}: ${value}%`);
  }
  const daily=brain.dailyBuffer||[],beliefs=brain.coreBeliefs||[],treasures=brain.treasuredMemories||[];
  query('#brainScanDailyCount').textContent=`DAILY BUFFER · ${daily.length}/8`;
  query('#brainScanDailyPreview').textContent=daily.slice().sort((a,b)=>b.at-a.at)[0]?.text||'No recent moments.';
  query('#brainScanBeliefCount').textContent=`CORE BELIEFS · ${beliefs.length}/6`;
  query('#brainScanBeliefPreview').textContent=beliefs.slice().sort((a,b)=>b.at-a.at)[0]?.text||'Beliefs are still forming.';
  query('#brainScanTreasureCount').textContent=`TREASURED · ${treasures.length}/5`;
  query('#brainScanTreasurePreview').textContent=treasures[treasures.length-1]?.text||'Nothing treasured yet.';
  const favoriteTrack=Object.values(brain.musicMemory||{}).filter(track=>track.listens>0)
    .sort((a,b)=>b.affinity-a.affinity||b.listens-a.listens)[0];
  query('#brainScanFavoriteTrack').textContent=favoriteTrack
    ?`${favoriteTrack.label} · ${Math.round(favoriteTrack.affinity*100)}% fondness`
    :'Still listening.';
  for(const [id,label] of Object.entries(brainScanHobbyNames)){
    const row=query(`[data-hobby="${id}"]`),hobby=brain.hobbies?.[id],xp=Math.max(0,Math.min(100,hobby?.xp||0));
    row.querySelector('[data-value]').textContent=`${brainScanHobbyLevels(xp)} · ${Math.round(xp)}%`;
    row.querySelector('[data-fill]').style.width=`${xp}%`;
    row.setAttribute('aria-label',`${label}: ${brainScanHobbyLevels(xp)} ${Math.round(xp)}%`);
  }
  const standing=Math.max(0,Math.min(100,brain.blipStanding||0));
  query('#brainScanStanding').textContent=`${brainStandingTier(standing)} · ${Math.round(standing)}/100`;
  query('#brainScanStandingFill').style.width=`${standing}%`;
  if(catBrains)updateCatBrainHud(root,catBrains);
  return true;
}

export function formatOrbitalTelemetry(snapshot,now=Date.now()){
  if(!snapshot)return 'ISS TELEMETRY · AWAITING SIGNAL';
  const latitude=`${Math.abs(snapshot.latitude).toFixed(2)}° ${snapshot.latitude<0?'S':'N'}`;
  const longitude=`${Math.abs(snapshot.longitude).toFixed(2)}° ${snapshot.longitude<0?'W':'E'}`;
  const freshness=now-snapshot.receivedAt>=15*60*1000?'LAST READING':'LIVE';
  return `ISS ${freshness} · ${latitude}, ${longitude} · ${Math.round(snapshot.altitude)} km · ${Math.round(snapshot.velocity).toLocaleString('en-US')} km/h`;
}

export function formatCurrencyDropFeedback(value,kind){
  if(![5,10,20,50,100,200,500].includes(value)||
    kind!==(value===500?'note':'coin'))throw new TypeError('Currency pickup value or kind is invalid');
  if(kind==='note')return '£5 Note!';
  return value>=100?`£${value/100}`:`${value}p`;
}

export function createInteractionPrompt(root=document.body){
  if(!root||typeof root.append!=='function')throw new TypeError('Interaction prompt requires a DOM root');
  const button=document.createElement('button');
  button.type='button';button.className='world-interaction-prompt';button.hidden=true;
  button.setAttribute('aria-live','polite');button.setAttribute('aria-label','Use nearby object');
  root.append(button);
  let handler=null;
  button.addEventListener('click',()=>handler?.());
  return {
    show(label,onUse){
      button.textContent=label;button.setAttribute('aria-label',label);
      handler=typeof onUse==='function'?onUse:null;button.hidden=!handler;
    },
    hide(){button.hidden=true;handler=null;button.setAttribute('aria-label','Use nearby object')},
    element:button
  };
}

export function formatEarthResearchEntry(entry){
  const label=entry.source==='cosmic-feed'
    ?entry.feedKind==='on_this_day'?`HISTORY · ${entry.feedDate}`:'COSMIC FACT'
    :'';
  return `${label?`${label} · `:''}${entry.title}: ${entry.interpretation}`;
}

export function createPondInteractionPrompt(root=document.body){
  if(!root||typeof root.append!=='function')throw new TypeError('Pond prompt requires a DOM root');
  const container=document.createElement('div');container.className='pond-interaction-prompt';container.hidden=true;
  const watch=document.createElement('button'),wish=document.createElement('button');
  for(const button of [watch,wish]){
    button.type='button';button.className='world-interaction-prompt';
    button.setAttribute('aria-live','polite');
  }
  watch.textContent='WATCH THE POND · [E / F]';watch.setAttribute('aria-label','Watch the pond');
  wish.textContent='TOSS 5P WISH';wish.setAttribute('aria-label','Toss a 5p wish coin');
  container.append(watch,wish);root.append(container);
  let onWatch=null,onWish=null;
  watch.addEventListener('click',()=>onWatch?.());
  wish.addEventListener('click',()=>onWish?.());
  return{
    show({hasCoins,onWatch:watchHandler,onWish:wishHandler}={}){
      if(typeof hasCoins!=='boolean'||typeof watchHandler!=='function'||typeof wishHandler!=='function'){
        throw new TypeError('Pond prompt actions are invalid');
      }
      onWatch=watchHandler;onWish=wishHandler;wish.disabled=!hasCoins;
      wish.textContent=hasCoins?'TOSS 5P WISH':'TOSS 5P WISH · NEED 5P';
      container.hidden=false;
    },
    hide(){container.hidden=true;onWatch=null;onWish=null},
    element:container,watchButton:watch,wishButton:wish
  };
}

export function createSculpturePlaque(root=document){
  const dialog=root.querySelector('#sculpturePlaqueDialog'),title=root.querySelector('#sculpturePlaqueTitle');
  const inspiration=root.querySelector('#sculpturePlaqueInspiration'),close=root.querySelector('#sculpturePlaqueClose');
  if(!dialog||!title||!inspiration||!close)throw new TypeError('Sculpture plaque elements are unavailable');
  close.addEventListener('click',()=>dialog.close());
  return {open(recipe){
    title.textContent=recipe.title;
    inspiration.textContent=`Inspired by ${recipe.inspiration}`;
    if(!dialog.open)dialog.showModal();
  }};
}

export function createZineReader({root=document,getIssues,showToast}){
  const dialog=root.querySelector('#zineDialog'),canvas=dialog?.querySelector('canvas');
  const context=canvas?.getContext('2d'),previous=dialog?.querySelector('[data-zine-prev]');
  const next=dialog?.querySelector('[data-zine-next]'),save=dialog?.querySelector('[data-zine-save]');
  const close=dialog?.querySelector('[data-zine-close]'),status=dialog?.querySelector('[data-zine-status]');
  if(!dialog||!context||!previous||!next||!save||!close||!status||typeof getIssues!=='function'){
    throw new TypeError('Zine reader elements are unavailable');
  }
  let index=0,revision=0;
  function quantize(){
    const palette=[[19,28,37],[59,86,86],[135,180,158],[238,232,200]];
    const pixels=context.getImageData(0,0,320,480);
    for(let i=0;i<pixels.data.length;i+=4){
      let closest=palette[0],distance=Infinity;
      for(const color of palette){
        const score=(pixels.data[i]-color[0])**2+(pixels.data[i+1]-color[1])**2+(pixels.data[i+2]-color[2])**2;
        if(score<distance){distance=score;closest=color}
      }
      pixels.data[i]=closest[0];pixels.data[i+1]=closest[1];pixels.data[i+2]=closest[2];pixels.data[i+3]=255;
    }
    context.putImageData(pixels,0,0);
  }
  function draw(){
    const issues=getIssues(),issue=issues[index],version=++revision;
    context.imageSmoothingEnabled=false;context.fillStyle='#eee8c8';context.fillRect(0,0,320,480);
    context.fillStyle='#131c25';context.fillRect(8,8,304,464);
    context.fillStyle='#87b49e';context.fillRect(14,14,292,452);
    context.fillStyle='#131c25';context.font='bold 18px monospace';context.fillText('ORBIT STRAY ZINE',24,39);
    context.font='10px monospace';
    if(!issue){context.fillText('NO ISSUES COLLECTED YET',24,80);save.disabled=true}
    else{
      context.fillText(`ISSUE #${issue.number} · STARDATE ${new Date(issue.at).toISOString().slice(0,10)}`,24,57);
      let y=79;
      function section(title,text){
        context.font='bold 10px monospace';context.fillText(title,24,y);y+=14;context.font='10px monospace';
        const words=(text||'Still discovering.').split(/\s+/);let line='',count=0;
        for(const word of words){
          const candidate=line?`${line} ${word}`:word;
          if(context.measureText(candidate).width>270&&line){
            context.fillText(line,24,y);y+=12;line=word;if(++count>=4)break;
          }else line=candidate;
        }
        if(line&&count<4){context.fillText(line,24,y);y+=12}
        y+=9;
      }
      section('CORE BELIEF',issue.belief);section('EARTH RESEARCH',issue.research);
      if(issue.lexicon){
        const [word]=issue.lexicon.split(' — ');
        section(issue.lexicon.includes(' — ')?`EARTH WORD · ${word.toUpperCase()}`:'LEARNED WORD',issue.lexicon);
      }
      section('FAVOURITE TRACK',issue.track);
      context.fillText('LATEST MURAL',24,340);
      save.disabled=Boolean(issue.thumbnail);
      if(issue.thumbnail){
        const image=new Image();
        image.onload=()=>{if(version!==revision)return;context.drawImage(image,24,348,192,96);quantize();save.disabled=false};
        image.onerror=()=>{if(version!==revision)return;showToast('ZINE MURAL COULD NOT BE READ');save.disabled=false};
        image.src=issue.thumbnail;
      }else context.fillText('A blank wall awaits.',24,365);
    }
    previous.disabled=index<=0;next.disabled=index>=issues.length-1;
    status.textContent=issue?`ISSUE ${index+1} OF ${issues.length}`:'NO COLLECTED ISSUES';
    quantize();
  }
  previous.addEventListener('click',()=>{if(index>0){index--;draw()}});
  next.addEventListener('click',()=>{if(index<getIssues().length-1){index++;draw()}});
  close.addEventListener('click',()=>dialog.close());
  save.addEventListener('click',()=>{
    const issue=getIssues()[index];if(!issue)return;
    const link=root.createElement('a');link.download=`orbit-stray-zine-${issue.number}.png`;
    link.href=canvas.toDataURL('image/png');link.click();
  });
  return{open(){index=Math.max(0,getIssues().length-1);draw();if(!dialog.open)dialog.showModal()},
    refresh(){if(dialog.open){index=Math.min(index,Math.max(0,getIssues().length-1));draw()}},dialog};
}

export function createCosmicTelescopeViewfinder(root=document){
  const dialog=root?.querySelector?.('#cosmicTelescopeDialog');
  const canvas=dialog?.querySelector?.('canvas');
  const status=dialog?.querySelector?.('[data-telescope-status]');
  const telemetry=dialog?.querySelector?.('[data-telescope-telemetry]');
  const closeButton=dialog?.querySelector?.('[data-telescope-close]');
  const context=canvas?.getContext?.('2d');
  const requestFrame=root?.defaultView?.requestAnimationFrame?.bind(root.defaultView)||
    globalThis.requestAnimationFrame;
  const cancelFrame=root?.defaultView?.cancelAnimationFrame?.bind(root.defaultView)||
    globalThis.cancelAnimationFrame;
  if(!dialog||!canvas||!context||!status||!telemetry||!closeButton||typeof requestFrame!=='function'||
    typeof cancelFrame!=='function'||typeof dialog.showModal!=='function'){
    throw new TypeError('Cosmic telescope viewfinder elements are unavailable');
  }
  const width=canvas.width,height=canvas.height,centerX=width/2,centerY=height/2;
  const stars=Array.from({length:112},()=>({
    x:Math.random()*width,y:Math.random()*height,radius:.5+Math.random()*1.7,
    phase:Math.random()*Math.PI*2
  }));
  let frame=null,ufoUntil=0,openedAt=0;
  function draw(timestamp){
    if(!dialog.open){frame=null;return}
    context.clearRect(0,0,width,height);
    context.save();
    context.beginPath();context.arc(centerX,centerY,centerX-2,0,Math.PI*2);context.clip();
    const sky=context.createRadialGradient(centerX,centerY*.68,12,centerX,centerY,width*.76);
    sky.addColorStop(0,'#1b2b50');sky.addColorStop(1,'#050812');context.fillStyle=sky;
    context.fillRect(0,0,width,height);
    for(const star of stars){
      context.globalAlpha=.35+.65*(.5+.5*Math.sin(timestamp*.0015+star.phase));
      context.fillStyle='#d7efff';context.beginPath();
      context.arc(star.x,star.y,star.radius,0,Math.PI*2);context.fill();
    }
    context.globalAlpha=1;
    const satelliteProgress=((timestamp-openedAt)*.00008)%1;
    const satelliteX=-30+satelliteProgress*(width+60);
    const satelliteY=height*.28+Math.sin(satelliteProgress*Math.PI*2)*24;
    context.strokeStyle='#8de4e4';context.lineWidth=2;context.beginPath();
    context.moveTo(satelliteX-13,satelliteY-3);context.lineTo(satelliteX+10,satelliteY+3);context.stroke();
    context.fillStyle='#d4ffff';context.beginPath();context.arc(satelliteX,satelliteY,2.4,0,Math.PI*2);context.fill();
    if(timestamp<ufoUntil){
      const progress=1-(ufoUntil-timestamp)/2400;
      const x=width*.18+progress*width*.66,y=height*.55-progress*height*.3;
      const trail=context.createLinearGradient(x-105,y+36,x,y);
      trail.addColorStop(0,'rgba(153,115,255,0)');trail.addColorStop(1,'rgba(130,255,245,.95)');
      context.strokeStyle=trail;context.lineWidth=4;context.beginPath();
      context.moveTo(x-105,y+36);context.lineTo(x,y);context.stroke();
      context.fillStyle='#e2ffff';context.shadowColor='#9b7dff';context.shadowBlur=18;
      context.beginPath();context.arc(x,y,5,0,Math.PI*2);context.fill();context.shadowBlur=0;
    }
    context.restore();
    frame=requestFrame(draw);
  }
  function setTelemetry(snapshot){telemetry.textContent=formatOrbitalTelemetry(snapshot)}
  function open({ufoStreak=false,orbitalTelemetry=null}={}){
    if(typeof ufoStreak!=='boolean')throw new TypeError('UFO streak state must be boolean');
    status.textContent=ufoStreak?'UFO STREAK · RESEARCH LOGGED':'SCANNING STARS & ORBITAL SATELLITES';
    setTelemetry(orbitalTelemetry);
    const now=globalThis.performance?.now?.()??Date.now();
    if(dialog.open){
      if(frame!==null)cancelFrame(frame);
    }else dialog.showModal();
    openedAt=now;ufoUntil=ufoStreak?now+2400:0;
    frame=requestFrame(draw);
    closeButton.focus();
    return true;
  }
  function close(){
    if(dialog.open)dialog.close();
  }
  closeButton.addEventListener('click',close);
  dialog.addEventListener('close',()=>{
    if(frame!==null)cancelFrame(frame);
    frame=null;ufoUntil=0;
  });
  return{open,close,setTelemetry,dialog};
}

export function createLocationSubtitle({element,worldZones,tunnelBounds,moundBounds,landmarks=[]}){
  const labels={skatepark:'DIY SKATEPARK',chippy:'LATE-NIGHT CHIPPY',shop:"BOSSMAN'S 24/7",'graff-shop':'GRAFF SHOP',
    billboard:'THE BILLBOARD',ufo:'CRASH SITE',trees:'CRASH SITE','community-garden':'COMMUNITY GARDEN',
    'substation-yard':'SUBSTATION YARD','control-yard':'CONTROL YARD',launderette:'LAUNDERETTE',
    garages:'LOCK-UP GARAGES',arcade:'RETRO ARCADE'};
  let location='THE CUT-THROUGH',phase='DUSK',nextUpdate=0;
  function render(){
    const text=`${location} · ${phase}`;
    if(element.textContent!==text)element.textContent=text;
  }
  function distanceToBounds(position,bounds){
    return Math.hypot(Math.max(bounds.min.x-position.x,0,position.x-bounds.max.x),
      Math.max(bounds.min.z-position.z,0,position.z-bounds.max.z));
  }
  function update({time,mode,cameraPosition,focusPosition,eyeHeight}){
    if(time<nextUpdate)return;
    nextUpdate=time+.25;
    const source=mode==='follow'?focusPosition:cameraPosition;
    const position={x:source.x,y:source.y-eyeHeight,z:source.z};
    let bestDistance=Infinity,next='THE CUT-THROUGH';
    function consider(label,distance,radius){
      if(distance<=radius&&distance<bestDistance){bestDistance=distance;next=label}
    }
    const hasTunnel=!tunnelBounds.isEmpty(),hasMound=!moundBounds.isEmpty();
    const tunnelDistance=hasTunnel?distanceToBounds(position,tunnelBounds):Infinity;
    if(hasMound&&distanceToBounds(position,moundBounds)===0&&position.y>=1.2&&
      (tunnelDistance>1.5||position.y>=tunnelBounds.max.y-.5)){
      consider('THE MOUND',0,0);
    }
    if(hasTunnel&&position.y<tunnelBounds.max.y-.5)consider('THE UNDERPASS',tunnelDistance,2);
    for(const zone of [...worldZones.all(),...landmarks]){
      const label=Object.hasOwn(labels,zone.id)?labels[zone.id]:null,center=label&&zone.position();
      if(center)consider(label,Math.hypot(center.x-position.x,center.z-position.z),zone.radius);
    }
    location=next;render();
  }
  function setPhase(value){phase=value;render()}
  return{update,setPhase};
}

export function createFamiliarityModal({onOpen}){
  const trigger=document.querySelector('#familiarityOpen'),dialog=document.querySelector('#earthFamiliarityModal');
  const closeButton=document.querySelector('#familiarityClose');
  trigger.addEventListener('click',()=>{
    if(dialog.open)return;
    onOpen();dialog.showModal();trigger.setAttribute('aria-expanded','true');closeButton.focus();
  });
  closeButton.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});
  dialog.addEventListener('keydown',event=>event.stopPropagation());
  dialog.addEventListener('close',()=>{trigger.setAttribute('aria-expanded','false');trigger.focus()});
}

export function createResetConfirmation(button,onConfirm,{timeout=5000,onError=error=>console.error('Blip reset failed:',error)}={}){
  if(!button||typeof button.addEventListener!=='function'||typeof onConfirm!=='function'||
    !Number.isFinite(timeout)||timeout<=0||typeof onError!=='function'){
    throw new TypeError('Blip reset confirmation dependencies are invalid');
  }
  const label=button.textContent;
  let armed=false,busy=false,timer=null;
  function disarm(){
    if(timer!==null){clearTimeout(timer);timer=null}
    armed=false;button.textContent=label;button.removeAttribute('aria-pressed');
  }
  button.addEventListener('click',()=>{
    if(busy)return;
    if(!armed){
      armed=true;button.textContent='CONFIRM RESET?';button.setAttribute('aria-pressed','true');
      timer=setTimeout(disarm,timeout);return;
    }
    disarm();busy=true;button.disabled=true;
    let result;
    try{result=onConfirm()}
    catch(error){onError(error);busy=false;button.disabled=false;return}
    Promise.resolve(result).catch(onError).finally(()=>{
      busy=false;button.disabled=false;
    });
  });
  return {disarm};
}

export function createBlipLearningRenderer({opinionsElement,memoriesElement,artElement=null,
  hobbiesElement=null,lexiconElement=null,standingLabel=null,standingFill=null}){
  if(!opinionsElement||!memoriesElement)throw new TypeError('Blip learning sections are unavailable');
  function render({opinions=[],memories=[],art=[],hobbies=[],lexicon=[],standing=null}={}){
    opinionsElement.replaceChildren();
    memoriesElement.replaceChildren();
    artElement?.replaceChildren();
    hobbiesElement?.replaceChildren();
    lexiconElement?.replaceChildren();
    const addEmpty=(list,text)=>{
      const item=document.createElement('li');item.className='memory-empty';item.textContent=text;list.append(item);
    };
    if(opinions.length){
      for(const text of opinions){
        const item=document.createElement('li');item.textContent=text;opinionsElement.append(item);
      }
    }else addEmpty(opinionsElement,'Blip is still learning about the estate.');
    if(memories.length){
      for(const memory of memories){
        const item=document.createElement('li'),time=document.createElement('time'),text=document.createElement('span');
        time.textContent=memory.time||'';text.textContent=memory.text||'';
        item.append(time,text);memoriesElement.append(item);
      }
    }else addEmpty(memoriesElement,'No standout moments remembered yet.');
    if(lexiconElement){
      if(lexicon.length){
        for(const entry of lexicon){
          const item=document.createElement('li');
          item.textContent=`${entry.word} · ${entry.definition}`;lexiconElement.append(item);
        }
      }else addEmpty(lexiconElement,'Blip has not collected any Earth words yet.');
    }
    if(artElement){
      if(art.length){
        for(const text of art){
          const item=document.createElement('li');item.textContent=text;artElement.append(item);
        }
      }else addEmpty(artElement,'Blip is still finding his artistic signature.');
    }
    if(standing&&standingLabel&&standingFill){
      standingLabel.textContent=`${standing.tier} · ${Math.round(standing.value)}/100`;
      standingFill.style.width=`${standing.value}%`;
      standingFill.setAttribute('aria-valuenow',String(Math.round(standing.value)));
    }
    if(hobbiesElement){
      if(hobbies.length){
        for(const hobby of hobbies){
          const item=document.createElement('li'),heading=document.createElement('div'),
            name=document.createElement('span'),level=document.createElement('span'),
            track=document.createElement('div'),fill=document.createElement('div');
          item.className='hobby-row';heading.className='hobby-heading';
          name.textContent=hobby.label;level.textContent=`${hobby.level} · ${Math.round(hobby.xp)}%`;
          track.className='hobby-track';track.setAttribute('role','meter');
          track.setAttribute('aria-label',hobby.label);track.setAttribute('aria-valuemin','0');
          track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(Math.round(hobby.xp)));
          fill.className='hobby-fill';fill.style.width=`${hobby.xp}%`;
          heading.append(name,level);track.append(fill);item.append(heading,track);hobbiesElement.append(item);
        }
      }else addEmpty(hobbiesElement,'Blip is still finding his longer-term interests.');
    }
  }
  return {render};
}

export function createControlsGuide({canvas,onOpenPhone=()=>{}}){
  if(typeof onOpenPhone!=='function')throw new TypeError('Phone modal callback must be a function');
  const button=document.querySelector('#controlsHelpButton'),panel=document.querySelector('#controlsHelpPanel');
  const banner=document.querySelector('#welcomeControls'),message=document.querySelector('#welcomeControlsText');
  const closeButton=document.querySelector('#controlsHelpClose'),phoneButton=document.querySelector('#aboutPhoneButton');
  const sessionKey='graffworldControlsHintSeen';
  let welcomeShown=false,timer=null;
  function closePanel(restoreFocus=false){
    panel.hidden=true;button.setAttribute('aria-expanded','false');
    if(restoreFocus)button.focus();
  }
  button.addEventListener('click',()=>{
    panel.hidden=!panel.hidden;button.setAttribute('aria-expanded',String(!panel.hidden));
    if(!panel.hidden)closeButton.focus();
  });
  closeButton.addEventListener('click',()=>closePanel(true));
  phoneButton?.addEventListener('click',()=>{
    closePanel();
    void onOpenPhone();
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!panel.hidden)closePanel(true);
  });
  document.addEventListener('pointerdown',event=>{
    if(!panel.hidden&&!panel.contains(event.target)&&!button.contains(event.target))closePanel();
  });
  function dismissWelcome(){
    banner.hidden=true;
    if(timer!==null){clearTimeout(timer);timer=null}
    document.removeEventListener('pointerdown',dismissOnCanvas,true);
  }
  function dismissOnCanvas(event){
    if(event.target===canvas)dismissWelcome();
  }
  document.querySelector('#welcomeControlsClose').addEventListener('click',dismissWelcome);
  function showWelcome(){
    if(welcomeShown)return;
    welcomeShown=true;
    try{
      if(window.sessionStorage.getItem(sessionKey))return;
      window.sessionStorage.setItem(sessionKey,'1');
    }catch(error){console.warn('Controls hint session preference is unavailable:',error)}
    const touch='ontouchstart' in window||navigator.maxTouchPoints>0||window.innerWidth<=900;
    message.textContent=touch
      ?'Left thumb to walk · Drag right side to look · Tap shops, ramps & Blip to explore'
      :'Click view to look around · TAB for cursor · WASD to move · P for Photo Mode';
    banner.hidden=false;
    document.addEventListener('pointerdown',dismissOnCanvas,true);
    timer=setTimeout(dismissWelcome,8000);
  }
  return{showWelcome};
}

const polaroidStickerSpecs=[
  {id:'ufo-badge',label:'UFO Badge',shortLabel:'UFO',palette:[null,'#345d8b','#69d9d3','#ffe080'],
    pixels:['00011000','00122100','01222210','11222211','00133100','01100110','11000011','00000000']},
  {id:'spray-can',label:'Spray Can',shortLabel:'CAN',palette:[null,'#324653','#ed89ca','#ffe080'],
    pixels:['00001100','00001110','00001100','00111110','01122210','01123210','01122210','00111100']},
  {id:'cat-paw',label:'Cat Paw',shortLabel:'PAW',palette:[null,'#60433b','#efa6bd','#f5d9a1'],
    pixels:['00101000','01010100','01000100','00111000','01122110','01222210','01222210','00111100']},
  {id:'snowflake',label:'Snowflake',shortLabel:'SNOW',palette:[null,'#426d96','#9be1f1','#f5ffff'],
    pixels:['00011000','01011010','00122100','11222211','00122100','01011010','00011000','00000000']},
  {id:'cassette-tape',label:'Cassette Tape',shortLabel:'TAPE',palette:[null,'#384a58','#f0c46d','#9be0ca'],
    pixels:['01111110','01222210','01222210','01222210','01222210','01111110','00133100','01100110']}
];

function photoStickerIds(photo){
  const selected=new Set(Array.isArray(photo.stickers)?photo.stickers:[]);
  return polaroidStickerSpecs.filter(sticker=>selected.has(sticker.id)).map(sticker=>sticker.id);
}

function createStickerGraphic(id){
  const sticker=polaroidStickerSpecs.find(entry=>entry.id===id);
  if(!sticker)throw new RangeError(`Unknown Polaroid sticker: ${id}`);
  const graphic=document.createElementNS('http://www.w3.org/2000/svg','svg');
  graphic.setAttribute('viewBox','0 0 8 8');graphic.setAttribute('aria-hidden','true');
  graphic.setAttribute('shape-rendering','crispEdges');
  for(let y=0;y<sticker.pixels.length;y++){
    for(let x=0;x<sticker.pixels[y].length;x++){
      const color=sticker.palette[Number(sticker.pixels[y][x])];
      if(!color)continue;
      const pixel=document.createElementNS('http://www.w3.org/2000/svg','rect');
      pixel.setAttribute('x',String(x));pixel.setAttribute('y',String(y));
      pixel.setAttribute('width','1');pixel.setAttribute('height','1');pixel.setAttribute('fill',color);
      graphic.append(pixel);
    }
  }
  return graphic;
}

function drawPixelSticker(context,id,x,y,size){
  const sticker=polaroidStickerSpecs.find(entry=>entry.id===id);
  if(!sticker)throw new RangeError(`Unknown Polaroid sticker: ${id}`);
  const pixelSize=size/8;
  for(let row=0;row<sticker.pixels.length;row++){
    for(let column=0;column<sticker.pixels[row].length;column++){
      const color=sticker.palette[Number(sticker.pixels[row][column])];
      if(!color)continue;
      context.fillStyle=color;
      context.fillRect(x+column*pixelSize,y+row*pixelSize,pixelSize,pixelSize);
    }
  }
}

export function createScrapbook({THREE,renderer,scene,camera,worldStore,postFileSave,showToast,getAlienName,
  getZoneCaption=()=>null,getTimeOfDay=()=>null,onSnap=()=>{},onPhotoModeChange=()=>{}}){
  if(typeof getZoneCaption!=='function'||typeof getTimeOfDay!=='function'||
    typeof onSnap!=='function'||typeof onPhotoModeChange!=='function'){
    throw new TypeError('Scrapbook callbacks must be functions');
  }
  let photoModeActive=false,photoZoom=1,photoTilt=0,pendingPhotoCaptures=0,photoSequence=0;
  let scrapbookPhotos=[];
  try{
    const savedPhotos=JSON.parse(worldStore.getItem('underpassScrapbook')||'[]');
    if(Array.isArray(savedPhotos))scrapbookPhotos=savedPhotos.filter(photo=>photo&&typeof photo.dataUrl==='string').slice(-24);
  }catch(error){console.warn('Scrapbook could not be read:',error)}
  function saveScrapbook(photos){
    worldStore.setItem('underpassScrapbook',JSON.stringify(photos));
    scrapbookPhotos=photos;
    void postFileSave();
  }
  async function downloadPhoto(photo){
    try{
      let dataUrl=photo.dataUrl;
      const stickers=photoStickerIds(photo);
      if(!dataUrl.startsWith('data:image/png;')||stickers.length){
        const image=new Image();image.src=dataUrl;await image.decode();
        const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
        const context=canvas.getContext('2d');if(!context)throw new Error('Could not create download canvas');
        context.drawImage(image,0,0);
        if(stickers.length){
          const size=Math.max(8,Math.min(64,Math.floor(Math.min(canvas.width,canvas.height)/128)*8));
          const gap=Math.floor(size/4),padding=Math.floor(size/2);
          const rowWidth=stickers.length*size+(stickers.length-1)*gap;
          const left=canvas.width-padding-rowWidth,top=canvas.height-padding-size;
          stickers.forEach((id,index)=>drawPixelSticker(context,id,left+index*(size+gap),top,size));
        }
        dataUrl=canvas.toDataURL('image/png');
      }
      const anchor=document.createElement('a');
      anchor.href=dataUrl;anchor.download=`graffworld-polaroid-${photo.timestamp||Date.now()}.png`;
      document.body.append(anchor);anchor.click();anchor.remove();
    }catch(error){console.error('Polaroid download failed:',error);showToast('POLAROID DOWNLOAD FAILED')}
  }
  function renderScrapbook(){
    const grid=document.querySelector('#scrapbookGrid');grid.replaceChildren();
    if(!scrapbookPhotos.length){
      const empty=document.createElement('p');empty.textContent='No Polaroids yet. Enter Photo Mode and snap the crew.';empty.style.color='#a9aaa0';grid.append(empty);return;
    }
    for(const photo of [...scrapbookPhotos].reverse()){
      const card=document.createElement('article'),frame=document.createElement('div'),image=document.createElement('img'),
        caption=document.createElement('p'),time=document.createElement('time'),button=document.createElement('button'),
        stickers=photoStickerIds(photo),stickerControls=document.createElement('div');
      card.className='polaroid';frame.className='polaroid-image-frame';image.src=photo.dataUrl;
      image.alt=[photo.caption||'Orbit Stray Polaroid',photo.time].filter(Boolean).join(' · ');
      caption.className='polaroid-caption';caption.textContent=photo.caption||'A little moment from the estate.';
      time.textContent=photo.time||'';button.type='button';button.textContent='SAVE PNG';
      stickerControls.className='polaroid-sticker-controls';stickerControls.setAttribute('role','group');
      stickerControls.setAttribute('aria-label','Polaroid stickers');
      frame.append(image);
      if(stickers.length){
        const stamp=document.createElement('div');stamp.className='polaroid-stamp';
        stamp.setAttribute('aria-hidden','true');
        for(const id of stickers)stamp.append(createStickerGraphic(id));
        frame.append(stamp);
      }
      for(const sticker of polaroidStickerSpecs){
        const toggle=document.createElement('button'),selected=stickers.includes(sticker.id);
        toggle.type='button';toggle.className='polaroid-sticker-toggle';
        toggle.title=sticker.label;toggle.setAttribute('aria-label',sticker.label);
        toggle.setAttribute('aria-pressed',String(selected));
        if(selected)toggle.classList.add('active');
        toggle.append(createStickerGraphic(sticker.id));
        const label=document.createElement('span');label.textContent=sticker.shortLabel;toggle.append(label);
        toggle.addEventListener('click',()=>togglePhotoSticker(photo,sticker.id));
        stickerControls.append(toggle);
      }
      button.addEventListener('click',()=>downloadPhoto(photo));
      if(photo.cardComposited){card.classList.add('polaroid-composited');card.append(frame)}
      else card.append(frame,caption,time);
      if(typeof photo.visionNote==='string'&&photo.visionNote){
        const note=document.createElement('p');note.className='polaroid-note';
        note.textContent=`Blip: ${photo.visionNote}`;card.append(note);
      }
      card.append(stickerControls,button);
      grid.append(card);
    }
  }
  function togglePhotoSticker(photo,id){
    const selected=new Set(photoStickerIds(photo));
    if(selected.has(id))selected.delete(id);else selected.add(id);
    const stickers=polaroidStickerSpecs.filter(sticker=>selected.has(sticker.id)).map(sticker=>sticker.id);
    saveScrapbook(scrapbookPhotos.map(entry=>entry===photo?{...entry,stickers}:entry));
    renderScrapbook();
  }
  function openScrapbook(){
    renderScrapbook();document.querySelector('#scrapbook').classList.add('open');
    if(document.pointerLockElement===renderer.domElement&&typeof document.exitPointerLock==='function')document.exitPointerLock();
  }
  function closeScrapbook(){document.querySelector('#scrapbook').classList.remove('open')}
  function applyPhotoView(){
    camera.zoom=photoZoom;camera.updateProjectionMatrix();
    camera.rotation.z=photoTilt;
  }
  function enterPhotoMode(){
    photoModeActive=true;photoZoom=1;photoTilt=0;
    document.body.classList.add('photo-active');
    document.querySelector('#photoMode').classList.add('active');
    document.querySelector('#photoMode').setAttribute('aria-hidden','false');
    if(document.pointerLockElement===renderer.domElement&&typeof document.exitPointerLock==='function')document.exitPointerLock();
    applyPhotoView();
    onPhotoModeChange(true);
  }
  function exitPhotoMode(){
    photoModeActive=false;
    document.body.classList.remove('photo-active');
    document.querySelector('#photoMode').classList.remove('active');
    document.querySelector('#photoMode').setAttribute('aria-hidden','true');
    photoZoom=1;photoTilt=0;applyPhotoView();
    onPhotoModeChange(false);
  }
  function snapPolaroid(){
    pendingPhotoCaptures++;
  }
  function capturePolaroid(){
    const size=renderer.getSize(new THREE.Vector2()),pixelRatio=renderer.getPixelRatio(),target=renderer.getRenderTarget();
    if(size.x<=0||size.y<=0)throw new Error('Renderer has no drawable size');
    const photoWidth=1776,photoHeight=Math.max(1,Math.round(photoWidth*size.y/size.x));
    const source=document.createElement('canvas');source.width=1920;source.height=photoHeight+372;
    const context=source.getContext('2d');if(!context)throw new Error('Could not create Polaroid canvas');
    context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';
    context.fillStyle='#eee9dc';context.fillRect(0,0,source.width,source.height);
    const gl=renderer.getContext(),viewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS),
      maxBuffer=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
    const requestedWidth=1920,requestedHeight=Math.round(requestedWidth*size.y/size.x);
    const limit=Math.min(1,viewport[0]/requestedWidth,viewport[1]/requestedHeight,
      maxBuffer/requestedWidth,maxBuffer/requestedHeight);
    if(limit<1)console.warn('Photo resolution reduced to fit this device.');
    const width=Math.max(1,Math.floor(requestedWidth*limit)),height=Math.max(1,Math.floor(requestedHeight*limit));
    try{
      renderer.setRenderTarget(null);renderer.setSize(width/2,height/2,false);renderer.setPixelRatio(2);
      if(gl.drawingBufferWidth!==width||gl.drawingBufferHeight!==height)throw new Error('High-resolution drawing buffer is unavailable');
      renderer.render(scene,camera);
      context.drawImage(renderer.domElement,72,72,photoWidth,photoHeight);
    }finally{
      renderer.setPixelRatio(pixelRatio);renderer.setSize(size.x,size.y,false);renderer.setRenderTarget(target);
    }
    const now=new Date(),zoneCaption=getZoneCaption(),phase=getTimeOfDay();
    const phaseCaption=typeof phase==='string'&&phase.trim()
      ?phase.trim().toLowerCase().replace(/\b[a-z]/g,letter=>letter.toUpperCase()):'';
    const captionParts=[`Blip, Binx & Chip · ${getAlienName()||'Blip'} at ORBIT STRAY`,
      typeof zoneCaption==='string'?zoneCaption.trim():'',phaseCaption].filter(Boolean);
    const caption=captionParts.join(' · ');
    const time=now.toLocaleString();
    context.fillStyle='#252927';context.font='44px ui-monospace, monospace';
    context.fillText(caption,78,photoHeight+171,1764);
    context.fillStyle='#6f716d';context.font='32px ui-monospace, monospace';
    context.fillText(time,78,photoHeight+241,1764);
    const dataUrl=source.toDataURL('image/png');
    if(!dataUrl.startsWith('data:image/png;'))throw new Error('PNG encoding failed');
    let visionId;
    do{visionId=`${now.getTime()}-${++photoSequence}`}
    while(scrapbookPhotos.some(photo=>photo.visionId===visionId));
    saveScrapbook([...scrapbookPhotos,{dataUrl,caption,time,timestamp:now.getTime(),cardComposited:true,visionId}].slice(-24));
    const setVisionNote=note=>{
      if(typeof note!=='string'||!note.trim()||note.length>240)throw new TypeError('Invalid photo vision note');
      if(!scrapbookPhotos.some(photo=>photo.visionId===visionId))return false;
      saveScrapbook(scrapbookPhotos.map(photo=>photo.visionId===visionId?{...photo,visionNote:note}:photo));
      renderScrapbook();return true;
    };
    try{onSnap({canvas:source,region:{x:72,y:72,width:photoWidth,height:photoHeight},setVisionNote})}
    catch(error){console.error('Polaroid reaction could not be started:',error);showToast('POLAROID REACTION FAILED')}
    showToast('POLAROID SAVED · SCRAPBOOK');
    renderScrapbook();
  }
  try{
    document.querySelector('#photoModeButton').addEventListener('click',enterPhotoMode);
    document.querySelector('#scrapbookButton').addEventListener('click',openScrapbook);
    document.querySelector('#scrapbookClose').addEventListener('click',closeScrapbook);
    document.querySelector('#photoExit').addEventListener('click',exitPhotoMode);
    document.querySelector('#photoSnap').addEventListener('click',snapPolaroid);
    document.querySelector('#photoZoomOut').addEventListener('click',()=>{photoZoom=THREE.MathUtils.clamp(photoZoom-.12,.72,1.6);applyPhotoView()});
    document.querySelector('#photoZoomIn').addEventListener('click',()=>{photoZoom=THREE.MathUtils.clamp(photoZoom+.12,.72,1.6);applyPhotoView()});
    document.addEventListener('keydown',event=>{
      if(document.querySelector('#blipDialog').open||
        (event.target instanceof HTMLElement&&event.target.matches('input,textarea,select,[contenteditable="true"]')))return;
      if(event.code==='KeyP'&&!event.repeat){
        event.preventDefault();photoModeActive?exitPhotoMode():enterPhotoMode();
      }else if(photoModeActive&&event.code==='Equal'){
        event.preventDefault();photoZoom=THREE.MathUtils.clamp(photoZoom+.12,.72,1.6);applyPhotoView();
      }else if(photoModeActive&&event.code==='Minus'){
        event.preventDefault();photoZoom=THREE.MathUtils.clamp(photoZoom-.12,.72,1.6);applyPhotoView();
      }else if(photoModeActive&&event.code==='KeyQ'){
        event.preventDefault();photoTilt=THREE.MathUtils.clamp(photoTilt-.035,-.18,.18);applyPhotoView();
      }else if(photoModeActive&&event.code==='KeyE'){
        event.preventDefault();photoTilt=THREE.MathUtils.clamp(photoTilt+.035,-.18,.18);applyPhotoView();
      }else if(photoModeActive&&event.code==='Escape'){
        event.preventDefault();exitPhotoMode();
      }
    });
    renderer.domElement.addEventListener('pointerdown',event=>{
      if(photoModeActive&&event.button===0){event.preventDefault();event.stopImmediatePropagation();snapPolaroid()}
    },{capture:true});
  }catch(error){console.error('Photo Mode initialization failed:',error)}

  function capturePending(){
    if(pendingPhotoCaptures<=0)return false;
    pendingPhotoCaptures--;
    try{capturePolaroid()}
    catch(error){console.error('Polaroid could not be captured:',error);showToast('POLAROID CAPTURE FAILED')}
    return true;
  }
  return {capturePending};
}

export function createDiary({worldStore,diaryList,diaryCount,getAlienIdentity}){
  let savedLogs=[];
  try{savedLogs=JSON.parse(worldStore.getItem('underpassDiary')||'[]');if(!Array.isArray(savedLogs))savedLogs=[];if(savedLogs.length>80)savedLogs.splice(0,savedLogs.length-80)}catch(error){console.warn('Diary storage could not be read:',error)}
  function renderLogs(){
    diaryList.replaceChildren();
    const entries=savedLogs.slice(-10).reverse();
    if(!entries.length){const li=document.createElement('li');li.className='diary-empty';li.style.gridColumn='1 / -1';li.textContent='A quiet cut-through. The evening is still young.';diaryList.append(li)}
    for(const entry of entries){const li=document.createElement('li'),time=document.createElement('time'),text=document.createElement('span');time.textContent=entry.time;text.textContent=entry.text;li.append(time,text);diaryList.append(li)}
    diaryCount.textContent=`TODAY · ${String(savedLogs.length).padStart(2,'0')}`;
  }
  function logAt(text,at){
    if(!Number.isFinite(at)||at<0||at>8640000000000000)throw new TypeError('Diary timestamp is invalid');
    const alienIdentity=getAlienIdentity();
    const entryText=String(text);
    const namedEntry=alienIdentity.trueNameDiscovered&&
      !entryText.toLowerCase().startsWith(`${alienIdentity.displayName.toLowerCase()}:`)
      ?`${alienIdentity.displayName}: ${entryText}`:entryText;
    const time=new Date(at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
    savedLogs.push({time,text:namedEntry});
    if(savedLogs.length>80)savedLogs.splice(0,savedLogs.length-80);
    worldStore.setItem('underpassDiary',JSON.stringify(savedLogs));renderLogs();
  }
  function log(text){logAt(text,Date.now())}
  function logCoOpMural(doorId,at=Date.now()){
    const panelId=['garage-door-2','garage-door-3','garage-door-4',
      'garage-left-side','garage-right-side','garage-back-wall'].includes(doorId);
    if(typeof doorId!=='string'||!panelId&&!/^garages(?:\.\d+)?:bay-\d{1,2}$/i.test(doorId)){
      throw new TypeError('Garage co-op diary entry requires a valid panel ID');
    }
    logAt(`[CO-OP MURAL] Blip and the visitor painted ${doorId.replace(':',' · ')} together.`,at);
  }
  function replaceLogs(value){
    const entries=JSON.parse(value);
    if(!Array.isArray(entries)||!entries.every(entry=>entry&&typeof entry.time==='string'&&typeof entry.text==='string')){
      throw new TypeError('Invalid shared diary');
    }
    savedLogs.splice(0,savedLogs.length,...entries.slice(-80));renderLogs();
  }
  renderLogs();
  return {savedLogs,log,logAt,logCoOpMural,replaceLogs};
}
