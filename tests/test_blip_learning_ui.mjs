import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../src/ui-hud.js',import.meta.url));
const url=`data:text/javascript;base64,${source.toString('base64')}`;

test('sculpture plaques present title and inspiration as plain text',async()=>{
  const {createSculpturePlaque}=await import(url);
  const title={},inspiration={},dialog={open:false,showModal(){this.open=true},close(){this.open=false}};
  let onClose;
  const close={addEventListener:(event,handler)=>{onClose=handler}};
  const elements={'#sculpturePlaqueDialog':dialog,'#sculpturePlaqueTitle':title,
    '#sculpturePlaqueInspiration':inspiration,'#sculpturePlaqueClose':close};
  const plaque=createSculpturePlaque({querySelector:selector=>elements[selector]});
  plaque.open({title:'Moon Stack',inspiration:'Lunar orbit'});
  assert.equal(title.textContent,'Moon Stack');assert.equal(inspiration.textContent,'Inspired by Lunar orbit');
  assert.equal(dialog.open,true);onClose();assert.equal(dialog.open,false);
});

test('diary supports backdated offline entries and keeps identity prefixes',async()=>{
  const {createDiary}=await import(url);
  const previousDocument=globalThis.document,values=new Map();
  globalThis.document={createElement:()=>({style:{},append(...children){this.children=children}})};
  try{
    const diaryList={children:[],replaceChildren(){this.children=[]},append(entry){this.children.push(entry)}};
    const diaryCount={textContent:''};
    const diary=createDiary({worldStore:{getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)},
      diaryList,diaryCount,getAlienIdentity:()=>({displayName:'Blip',trueNameDiscovered:true})});
    diary.logAt('Visited the arcade after dark.',Date.UTC(2026,0,1,18));
    assert.match(diary.savedLogs[0].time,/^\d{1,2}:\d{2}/);
    assert.equal(diary.savedLogs[0].text,'Blip: Visited the arcade after dark.');
    assert.deepEqual(JSON.parse(values.get('underpassDiary')),diary.savedLogs);
    assert.throws(()=>diary.logAt('Bad timestamp',-1),/timestamp/);
  }finally{globalThis.document=previousDocument}
});

test('co-op garage mural diary entries use the shared diary and a stable milestone prefix',async()=>{
  const {createDiary}=await import(url);
  const previousDocument=globalThis.document,values=new Map();
  globalThis.document={createElement:()=>({style:{},append(...children){this.children=children}})};
  try{
    const diaryList={children:[],replaceChildren(){this.children=[]},append(entry){this.children.push(entry)}};
    const diary=createDiary({worldStore:{getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)},
      diaryList,diaryCount:{textContent:''},getAlienIdentity:()=>({displayName:'Blip',trueNameDiscovered:false})});
    diary.logCoOpMural('garage-door-3',Date.UTC(2026,0,1,18));
    assert.match(diary.savedLogs[0].text,/^\[CO-OP MURAL\] Blip and the visitor painted garage-door-3 together\.$/);
    assert.deepEqual(JSON.parse(values.get('underpassDiary')),diary.savedLogs);
    assert.throws(()=>diary.logCoOpMural('arcade',100),/valid panel ID/);
  }finally{globalThis.document=previousDocument}
});

test('familiarity learning renderer presents opinions, art identity and timestamped episodes as text',async()=>{
  const {createBlipLearningRenderer}=await import(url);
  const createList=()=>({items:[],replaceChildren(){this.items=[]},append(item){this.items.push(item)}});
  const opinionsElement=createList(),memoriesElement=createList(),artElement=createList(),hobbiesElement=createList(),
    lexiconElement=createList();
  const standingLabel={textContent:''},standingFill={style:{},setAttribute(name,value){this[name]=value}};
  const previousDocument=globalThis.document;
  globalThis.document={createElement:()=>({style:{},attributes:{},append(...items){this.children=items},
    setAttribute(name,value){this.attributes[name]=value}})};
  try{
    const renderer=createBlipLearningRenderer({opinionsElement,memoriesElement,artElement,hobbiesElement,lexiconElement,
      standingLabel,standingFill});
    renderer.render({opinions:['Signature style: Wildstyle'],art:['Favorite motif: Binx & Chip'],
      memories:[{time:'9:30 PM',text:'Found a £2 coin.'}],
      hobbies:[{label:'Street Art',level:'Hobbyist',xp:35}],standing:{tier:'Familiar Face',value:24},
      lexicon:[{word:'galaxy',definition:'A sky-sized invitation to wonder.'}]});
  }finally{globalThis.document=previousDocument}
  assert.equal(opinionsElement.items[0].textContent,'Signature style: Wildstyle');
  assert.equal(artElement.items[0].textContent,'Favorite motif: Binx & Chip');
  assert.equal(memoriesElement.items[0].children[0].textContent,'9:30 PM');
  assert.equal(memoriesElement.items[0].children[1].textContent,'Found a £2 coin.');
  assert.equal(hobbiesElement.items[0].children[0].children[1].textContent,'Hobbyist · 35%');
  assert.equal(hobbiesElement.items[0].children[1].children[0].style.width,'35%');
  assert.equal(lexiconElement.items[0].textContent,'galaxy · A sky-sized invitation to wonder.');
  assert.equal(standingLabel.textContent,'Familiar Face · 24/100');
  assert.equal(standingFill.style.width,'24%');
});

test('brain scan avoids DOM work while closed and renders live telemetry while open',async()=>{
  const {updateBrainScanUI}=await import(url);
  const characterSource=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
  const {createCatBrains,recordCatBrainSpot}=await import(
    `data:text/javascript;base64,${characterSource.toString('base64')}`);
  const ids=['brainScanPulse','brainScanBpm','brainScanAuthority','brainScanRing','brainScanCountdown',
    'brainScanGeminiStatus','brainScanLastTool','brainScanSemanticStatus','brainScanGait',
    'brainScanGoal','brainScanReason','brainScanAttention','brainScanDailyCount','brainScanDailyPreview','brainScanBeliefCount',
    'brainScanBeliefPreview','brainScanTreasureCount','brainScanTreasurePreview','brainScanFavoriteTrack','brainScanStanding',
    'brainScanStandingFill'];
  const elements=new Map(ids.map(id=>[`#${id}`,{textContent:'',dataset:{},style:{setProperty(name,value){this[name]=value}},
    classList:{toggle(){}},setAttribute(name,value){this[name]=value}}]));
  const structuresContainer={children:[],append(row){this.children.push(row)}};
  elements.set('#brainScanStructures',structuresContainer);
  const rows=new Map();
  for(const id of ['creativeUrge','scavenge','social','curiosity','food','rest']){
    rows.set(`[data-drive="${id}"]`,{classList:{toggle(){}},setAttribute(){},
      querySelector(selector){return selector==='[data-value]'?{textContent:''}:{style:{}}}});
  }
  for(const id of ['streetArt','radioAstronomy','catWhispering','skateCulture','urbanScavenging']){
    rows.set(`[data-hobby="${id}"]`,{setAttribute(){},
      querySelector(selector){return selector==='[data-value]'?{textContent:''}:{style:{}}}});
  }
  const buildingRows=new Map();
  for(const id of ['community-garden','substation-yard','control-yard','launderette','garages','arcade']){
    const row={textContent:'',classList:{toggle(name,value){this[name]=value}}};
    buildingRows.set(id,row);rows.set(`[data-building="${id}"]`,row);
  }
  const catFields=new Map();
  for(const name of ['binx','chip']){
    const fields=new Map(['state','tell','attention','drive-summary','favorite-perch']
      .map(field=>[`[data-cat-${field}]`,{textContent:''}]));
    catFields.set(name,fields);
    rows.set(`[data-cat-brain="${name}"]`,{querySelector:selector=>fields.get(selector)});
  }
  let queries=0;
  const root={hidden:true,querySelector(selector){queries++;return elements.get(selector)||rows.get(selector)}};
  const brain={currentBpmLabel:'ALERT · 96 BPM',heartbeatIntervalMs:5000,heartbeatAt:1000,
    activeGoalPlan:{goal:'explore',steps:['travel_explore','inspect'],index:0},
    lastFiredReason:'Curiosity · 82% → investigating the ship beacon.',
    attentionFocus:{kind:'heard',label:'Distant phone ring by Flats',until:2500},
    driveScores:{creativeUrge:.2,scavenge:.4,social:.3,curiosity:.82,food:.1,rest:.05},
    spatialMemory:{
      'community-garden':{discovered:true,knownName:'Crooked Timber Hut',nameLearned:false,observations:1},
      arcade:{discovered:true,knownName:'Retro Arcade',nameLearned:true,observations:3},
      observatory:{nickname:'Spinning-Window Box',realName:'New Observatory',
        knownName:'Spinning-Window Box',discovered:false,isNewStructure:true,nameLearned:false,observations:0}
    },
    dailyBuffer:[{text:'Found a £2 coin.',at:1200}],coreBeliefs:[],treasuredMemories:[],
    geminiStatus:{mode:'COOLDOWN',cooldownUntil:42000,lastToolInvoked:'search_earth_archive',
      lastToolSummary:'Read the moon summary',lastToolAt:1800},
    musicMemory:{'jazzy-boom-bap':{id:'jazzy-boom-bap',label:'Jazzy Boom-Bap · Boom-Bap',listens:5,affinity:.8}},
    hobbies:{streetArt:{xp:35},radioAstronomy:{xp:0},catWhispering:{xp:0},skateCulture:{xp:0},urbanScavenging:{xp:0}},
    blipStanding:24};
  const catBrains=createCatBrains();
  catBrains.binx.state='pigeon-stalk';
  recordCatBrainSpot(catBrains.binx,'Arcade cabinet top',{perch:true});
  assert.equal(updateBrainScanUI(root,brain,2000),false);
  assert.equal(queries,0);
  root.hidden=false;
  const previousDocument=globalThis.document;
  globalThis.document={createElement:()=>({dataset:{},classList:{toggle(name,value){this[name]=value}}})};
  try{
    assert.equal(updateBrainScanUI(root,brain,2000,'GUEST SYNC',catBrains,'active',
      {gait:'sprint',reason:'jackpot'}),true);
  }finally{globalThis.document=previousDocument}
  assert.equal(elements.get('#brainScanBpm').textContent,'ALERT · 96 BPM');
  assert.equal(elements.get('#brainScanAuthority').textContent,'GUEST SYNC');
  assert.equal(elements.get('#brainScanGait').textContent,'SPRINTING · £5 FIND');
  assert.equal(elements.get('#brainScanSemanticStatus').textContent,'SEMANTIC RECALL · ACTIVE');
  updateBrainScanUI(root,brain,2000,'GUEST SYNC',catBrains,'loading');
  assert.equal(elements.get('#brainScanSemanticStatus').textContent,'SEMANTIC RECALL · LOADING');
  updateBrainScanUI(root,brain,2000,'GUEST SYNC',catBrains,'fallback');
  assert.equal(elements.get('#brainScanSemanticStatus').textContent,'SEMANTIC RECALL · FALLBACK');
  assert.equal(elements.get('#brainScanGeminiStatus').textContent,'COOLDOWN (40s) · LOCAL BRAIN');
  assert.equal(elements.get('#brainScanGeminiStatus').dataset.state,'cooldown');
  assert.equal(elements.get('#brainScanLastTool').textContent,'SEARCH EARTH ARCHIVE · Read the moon summary');
  assert.equal(elements.get('#brainScanGoal').textContent,'Explore a curiosity · Travel to a curiosity');
  assert.equal(elements.get('#brainScanReason').textContent,brain.lastFiredReason);
  assert.equal(elements.get('#brainScanAttention').textContent,'HEARD · Distant phone ring by Flats');
  assert.equal(elements.get('#brainScanDailyCount').textContent,'DAILY BUFFER · 1/8');
  assert.equal(elements.get('#brainScanDailyPreview').textContent,'Found a £2 coin.');
  assert.equal(elements.get('#brainScanFavoriteTrack').textContent,'Jazzy Boom-Bap · Boom-Bap · 80% fondness');
  assert.equal(elements.get('#brainScanStanding').textContent,'Familiar Face · 24/100');
  assert.equal(buildingRows.get('community-garden').textContent,'Crooked Timber Hut · MAPPING 1/3');
  assert.equal(buildingRows.get('arcade').textContent,'Retro Arcade · LEARNED');
  assert.equal(structuresContainer.children[0].textContent,'Spinning-Window Box · UNCHARTED');
  assert.equal(catFields.get('binx').get('[data-cat-state]').textContent,'Binx · Stalking Pigeons');
  assert.equal(catFields.get('binx').get('[data-cat-drive-summary]').textContent,'TOP DRIVE · CURIOSITY 96%');
  assert.equal(catFields.get('binx').get('[data-cat-favorite-perch]').textContent,
    'FAVORITE PERCH · Arcade cabinet top');
});

test('Gemini status pill exposes ready, cooldown, and local-only states',async()=>{
  const {updateGeminiStatusPill}=await import(url);
  const pill={textContent:'',dataset:{},classList:{toggle(name,value){this[name]=value}},setAttribute(){}};
  updateGeminiStatusPill(pill,{mode:'GEMINI_READY',cooldownUntil:0},1000);
  assert.equal(pill.textContent,'GEMINI READY · AGENT ACTIVE');
  assert.equal(pill.dataset.state,'ready');
  updateGeminiStatusPill(pill,{mode:'COOLDOWN',cooldownUntil:52500},1000);
  assert.equal(pill.textContent,'COOLDOWN (52s) · LOCAL BRAIN');
  updateGeminiStatusPill(pill,{mode:'LOCAL_ONLY',cooldownUntil:0},1000);
  assert.equal(pill.textContent,'LOCAL BRAIN ONLY');
});

test('Blip reset requires a second click and reveals every beacon again',async()=>{
  const {createResetConfirmation}=await import(url);
  const poiSource=readFileSync(new URL('../src/poi-interactions.js',import.meta.url));
  const {resetBlipPoiProgress}=await import(`data:text/javascript;base64,${poiSource.toString('base64')}`);
  const listeners=new Map(),attributes=new Map();
  const button={textContent:"RESET BLIP'S MIND",disabled:false,
    addEventListener(name,handler){listeners.set(name,handler)},
    setAttribute(name,value){attributes.set(name,value)},
    removeAttribute(name){attributes.delete(name)}};
  let confirmations=0,renderedCount=5,saved=false;
  const confirmation=createResetConfirmation(button,()=>{confirmations++},{timeout:10000});
  listeners.get('click')();
  assert.equal(button.textContent,'CONFIRM RESET?');
  assert.equal(confirmations,0);
  listeners.get('click')();
  assert.equal(confirmations,1);
  assert.equal(button.textContent,"RESET BLIP'S MIND");
  confirmation.disarm();

  const foundBeacons=['beacon-a','beacon-b'];
  const beaconGroups=new Map([['a',{group:{visible:false}}],['b',{group:{visible:false}}]]);
  resetBlipPoiProgress({foundBeacons,beaconGroups,saveBeaconCollection(){saved=true},
    renderBeaconCount(){renderedCount=foundBeacons.length}});
  assert.deepEqual(foundBeacons,[]);
  assert.deepEqual([...beaconGroups.values()].map(entry=>entry.group.visible),[true,true]);
  assert.equal(saved,true);
  assert.equal(renderedCount,0);
});
