import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const start=source.indexOf('    async function buildFileSavePayload()');
const end=source.indexOf('    function updateFileSaveStatus()',start);
assert.ok(start>=0&&end>start);
const legacySource=readFileSync(new URL('../src/legacy-music.js',import.meta.url));
const {isRetiredMusicKey,migrateRetiredMusicValue}=
  await import(`data:text/javascript;base64,${legacySource.toString('base64')}`);
const graffitiSource=readFileSync(new URL('../src/blip-graffiti-studio.js',import.meta.url));
const {BLIP_GRAFFITI_SURFACE_IDS,GARAGE_GRAFFITI_PANEL_IDS}=
  await import(`data:text/javascript;base64,${graffitiSource.toString('base64')}`);
const poiSource=readFileSync(new URL('../src/poi-interactions.js',import.meta.url));
const {createCosmicGardenState,validCosmicGardenState,validLaunderetteState}=
  await import(`data:text/javascript;base64,${poiSource.toString('base64')}`);
const {validGarageCoOpState}=await import(`data:text/javascript;base64,${graffitiSource.toString('base64')}`);

function harness(hostname,loadData){
  const context={hostname,loadData,requests:[],isRetiredMusicKey,migrateRetiredMusicValue,
    BLIP_GRAFFITI_SURFACE_IDS};
  runInNewContext(`
    const graffitiSides=BLIP_GRAFFITI_SURFACE_IDS.slice();
    const graffitiImageSides=[...graffitiSides,...graffitiSides.map(side=>\`glow-\${side}\`)];
    const graffitiImages={};
    const graffitiStudioState={xp:0,motifs:[],lastWall:null,placements:{east:[],west:[]}};
    const isLegacyGraffitiKey=key=>key==='underpassGraffitiSkill'||key.startsWith('underpassGraffiti:');
    const values=new Map([['underpassNeeds','{}'],['underpassGraffiti:east','old'],['underpassGraffitiSkill','old']]);
    const worldStore={get length(){return values.size},key:i=>[...values.keys()][i],
      getItem:key=>values.get(key)||null,
      setItem:(key,value)=>values.set(key,value),
      removeItem:key=>values.delete(key)};
    const location={protocol:'https:',hostname};
    const sharedWorld=null,console={warn:()=>{}};
    let fileSaveSupported=false,fileSaveAvailable=false,fileSaveInFlight=null,fileSavePending=false;
    function updateFileSaveStatus(){}
    async function convertDataUrlToPng(value){return value}
    async function fetch(url,options){
      requests.push({url,body:options?.body});
      return {ok:true,status:200,headers:{get:()=> 'application/json'},
        json:async()=>url.endsWith('load')?{exists:true,data:loadData}:{saved:true}};
    }
    ${source.slice(start,end)}
    globalThis.api={initializeFileSave,postFileSave,buildFileSavePayload,graffitiImages,graffitiStudioState,worldStore};
  `,context);
  return context;
}

test('startup does not access browser storage',()=>{
  const first=source.indexOf('    const worldStore=sharedWorld?');
  const last=source.indexOf('\n    let fileSaveAvailable=',first);
  assert.ok(first>=0&&last>first);
  const window={get localStorage(){throw new Error('Startup accessed localStorage')}};
  runInNewContext(source.slice(first,last),{window,sharedWorld:null,createWorldStore:()=>({getItem:()=>null}),
    BLIP_GRAFFITI_SURFACE_IDS,createCosmicGardenState,validCosmicGardenState,
    validLaunderetteState,validGarageCoOpState});
});

test('GitHub Pages skips file API and does not read old browser graffiti',async()=>{
  const {api,requests}=harness('powrzx.github.io',{});
  await api.initializeFileSave();
  api.graffitiImages.east='data:image/png;base64,abc';
  api.worldStore.setItem('underpassGuestbook','[{"message":"hello"}]');
  api.worldStore.setItem('underpassGeminiKey','session-secret');
  const payload=await api.buildFileSavePayload();
  assert.equal(requests.length,0);
  assert.equal(payload.graffiti.east,'data:image/png;base64,abc');
  assert.equal(payload.localStorage.underpassGuestbook,'[{"message":"hello"}]');
  assert.equal(payload.localStorage.underpassGeminiKey,undefined);
  assert.equal(Object.keys(payload.localStorage).some(key=>key.startsWith('underpassGraffiti')),false);
});

test('server restores and saves guestbook, settings, graffiti and skill from memory',async()=>{
  const garageSnapshots=Object.fromEntries(GARAGE_GRAFFITI_PANEL_IDS.flatMap((id,index)=>[
    [id,`data:image/png;base64,garage-${index}`],
    [`glow-${id}`,`data:image/png;base64,garage-glow-${index}`]
  ]));
  const data={localStorage:{underpassGraffitiSkill:'{"xp":5}', 'underpassGraffiti:skate':'data:image/png;base64,old',
    underpassGuestbook:'[{"name":"Visitor","message":"Hello"}]',underpassBatterySaver:'true',
    underpassShopState:'{"pence":75,"purchases":[],"paintLevel":32,"canTier":"pro"}'},
    graffiti:{east:'data:image/png;base64,east',west:'data:image/png;base64,west',
      'glow-east':'data:image/png;base64,glow',...garageSnapshots}};
  const {api,requests}=harness('localhost',data);
  await api.initializeFileSave();
  assert.equal(api.graffitiStudioState.xp,5);
  assert.equal(api.graffitiImages.skate,'data:image/png;base64,old');
  assert.equal(api.graffitiImages['glow-east'],'data:image/png;base64,glow');
  for(const [side,image] of Object.entries(garageSnapshots))assert.equal(api.graffitiImages[side],image);
  assert.equal(api.worldStore.getItem('underpassGuestbook'),data.localStorage.underpassGuestbook);
  assert.equal(api.worldStore.getItem('underpassBatterySaver'),'true');
  assert.equal(api.worldStore.getItem('underpassShopState'),data.localStorage.underpassShopState);
  api.graffitiImages.funbox='data:image/png;base64,funbox';
  api.graffitiStudioState.motifs.push('cat');
  await api.postFileSave();
  const sent=JSON.parse(requests.find(request=>request.url.endsWith('save')).body);
  assert.equal(sent.graffiti.funbox,'data:image/png;base64,funbox');
  for(const [side,image] of Object.entries(garageSnapshots))assert.equal(sent.graffiti[side],image);
  assert.equal(sent.graffitiStudio.xp,5);
  assert.deepEqual(sent.graffitiStudio.motifs,['cat']);
  assert.equal(sent.localStorage.underpassGuestbook,data.localStorage.underpassGuestbook);
  assert.equal(sent.localStorage.underpassBatterySaver,'true');
  assert.equal(sent.localStorage.underpassShopState,data.localStorage.underpassShopState);
  assert.equal(Object.keys(sent.localStorage).some(key=>key.startsWith('underpassGraffiti')),false);
});

test('garage co-op completion milestones persist in the server save snapshot',async()=>{
  const state=JSON.stringify({version:1,completedDoors:[{id:'garages.001:bay-3',at:5000}]});
  const {api,requests}=harness('localhost',{localStorage:{underpassGarageCoop:state}});
  await api.initializeFileSave();
  assert.equal(api.worldStore.getItem('underpassGarageCoop'),state);
  await api.postFileSave();
  const sent=JSON.parse(requests.find(request=>request.url.endsWith('save')).body);
  assert.equal(sent.localStorage.underpassGarageCoop,state);
});

test('cosmic garden growth state survives the server save snapshot',async()=>{
  const state=JSON.stringify(createCosmicGardenState(5000));
  const {api,requests}=harness('localhost',{localStorage:{underpassCosmicGarden:state}});
  await api.initializeFileSave();
  assert.equal(api.worldStore.getItem('underpassCosmicGarden'),state);
  await api.postFileSave();
  const sent=JSON.parse(requests.find(request=>request.url.endsWith('save')).body);
  assert.equal(sent.localStorage.underpassCosmicGarden,state);
  const restored=harness('localhost',sent);
  await restored.api.initializeFileSave();
  assert.equal(restored.api.worldStore.getItem('underpassCosmicGarden'),state);
});

test('local legacy music state is removed while other saved data survives',async()=>{
  const saved={underpassWrongSideTrack:'true',underpassBoomboxTrack:'artifacts',
    underpassAlienMemory:JSON.stringify({learned:[{id:'music:wrong-side-da-tracks'},{id:'keep'}]}),
    underpassGuestbook:'[{"message":"keep"}]'};
  const {api,requests}=harness('localhost',{localStorage:saved});
  await api.initializeFileSave();
  assert.equal(api.worldStore.getItem('underpassWrongSideTrack'),null);
  assert.equal(api.worldStore.getItem('underpassBoomboxTrack'),'playlist');
  assert.equal(api.worldStore.getItem('underpassGuestbook'),saved.underpassGuestbook);
  assert.deepEqual(JSON.parse(api.worldStore.getItem('underpassAlienMemory')).learned,[{id:'keep'}]);
  await api.postFileSave();
  const sent=JSON.parse(requests.find(request=>request.url.endsWith('save')).body);
  assert.equal(sent.localStorage.underpassWrongSideTrack,undefined);
  assert.equal(sent.localStorage.underpassBoomboxTrack,'playlist');
});

test('scrapbook is saved once and restored from the polaroid list',async()=>{
  const photos=[{dataUrl:'data:image/png;base64,abc',caption:'Estate',cardComposited:true,
    visionNote:'A curious patch of sky.'}];
  const {api,requests}=harness('localhost',{localStorage:{underpassNeeds:'{}'},polaroids:photos});
  await api.initializeFileSave();
  assert.deepEqual(JSON.parse(api.worldStore.getItem('underpassScrapbook')),photos);
  await api.postFileSave();
  const sent=JSON.parse(requests.find(request=>request.url.endsWith('save')).body);
  assert.deepEqual(sent.polaroids,photos);
  assert.equal(sent.localStorage.underpassScrapbook,undefined);
  const restored=harness('localhost',sent);
  await restored.api.initializeFileSave();
  assert.deepEqual(JSON.parse(restored.api.worldStore.getItem('underpassScrapbook')),photos);
});
