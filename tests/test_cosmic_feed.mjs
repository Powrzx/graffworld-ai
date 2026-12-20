import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {selectCosmicFeedResearch,wikipediaSummaryEndpoint,isWikipediaSummary}=await import(
  `data:text/javascript;base64,${source.toString('base64')}`);
const hudSource=readFileSync(new URL('../src/ui-hud.js',import.meta.url));
const {formatEarthResearchEntry}=await import(`data:text/javascript;base64,${hudSource.toString('base64')}`);
const feed={source:'wikimedia',date:'2026-05-03',items:[
  {id:'event-one',title:'1962 · Sky survey',summary:'Astronomers shared a new map of the sky.',kind:'on_this_day',year:1962},
  {id:'event-two',title:'Moonlight',summary:'The Moon reflects sunlight.',kind:'cosmic'}
]};

test('feed selection skips read entries and labels historical and curated facts accurately',()=>{
  const first=selectCosmicFeedResearch(feed,[],1800000000000);
  assert.equal(first.feedId,'event-one');
  assert.match(first.interpretation,/05-03 in 1962.*map of the sky/);
  assert.match(formatEarthResearchEntry(first),/^HISTORY · 2026-05-03/);
  const next=selectCosmicFeedResearch(feed,['event-one'],1800000000000);
  assert.equal(next.feedId,'event-two');
  assert.match(next.interpretation,/A cosmic fact/);
  assert.match(formatEarthResearchEntry(next),/^COSMIC FACT/);
  assert.equal(selectCosmicFeedResearch(feed,['event-one','event-two']),null);
  assert.throws(()=>selectCosmicFeedResearch({...feed,date:''},[]),/date/);
});

function researchHarness(fetchImpl){
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('    function recordEarthResearch(entry,vocabularyText=entry.interpretation){');
  const end=html.indexOf('    renderEarthResearch();\n    if(!personality.lastResearch)',start);
  assert.ok(start>=0&&end>start);
  const saved=new Map(),notes=[],brain={};
  const context={earthResearch:[],cosmicFeedReadIds:[],cosmicFeedHistoryReadable:true,fileSaveSupported:true,blipBrain:brain,
    ownsBlipBrain:()=>true,worldStore:{setItem:(key,value)=>saved.set(key,value)},
    saveEarthResearch:()=>{},renderEarthResearch:()=>{},submitBlipVocabulary:text=>notes.push(`WORD SOURCE: ${text}`),personality:{},
    personalityText:(value,length)=>value.slice(0,length),observePersonality:()=>{},
    refreshPersonality:()=>{},savePersonality:()=>{},increaseFamiliarity:()=>{},
    changeNeed:()=>{},renderNeeds:()=>{},saveNeeds:()=>{},thoughtBubble:{textContent:'',style:{}},
    log:text=>notes.push(text),showToast:()=>{},createBlipBuild:()=>{},createGraffitiBuild:()=>{},
    postFileSave:async()=>{},selectCosmicFeedResearch,wikipediaSummaryEndpoint,isWikipediaSummary,
    alienInterpretation:(title,extract)=>`${title}: ${extract}`,fetch:fetchImpl,
    AbortController,setTimeout,clearTimeout,console,Date,Math,Set};
  runInNewContext(`${html.slice(start,end)} globalThis.research=researchEarthTopic;`,context);
  return{context,saved,notes};
}

test('local autonomous search records an unread feed item and falls back to topic lookup when exhausted',async()=>{
  const urls=[];
  const {context,saved,notes}=researchHarness(async url=>{
    urls.push(url);
    return{ok:true,json:async()=>url==='./api/cosmic-feed'?feed:
      {title:'Earth',extract:'Earth is a planet.'}};
  });
  const first=await context.research('Earth','gemini-agent');
  assert.equal(first.feedId,'event-one');
  assert.equal(first.articleFound,true);
  assert.equal(context.earthResearch[0].feedId,'event-one');
  assert.deepEqual(JSON.parse(saved.get('underpassCosmicFeedReads')),['event-one']);
  assert.match(context.thoughtBubble.textContent,/05-03 in 1962/);
  assert.ok(notes.some(note=>/Earth Research/.test(note)));
  assert.ok(notes.some(note=>/WORD SOURCE:.*map of the sky/.test(note)));
  const second=await context.research('Earth','auto-comfy');
  assert.equal(second.feedId,'event-two');
  const third=await context.research('Earth','gemini-agent');
  assert.equal(third.title,'Earth');
  assert.ok(notes.some(note=>/WORD SOURCE: Earth Earth is a planet/.test(note)));
  assert.equal(urls.filter(url=>url==='./api/cosmic-feed').length,3);
  assert.match(urls.at(-1),/en\.wikipedia\.org/);
  await context.research('Moon','manual');
  assert.match(urls.at(-1),/Moon/);
});

test('an in-flight feed request cannot mutate a reset or non-host brain',async()=>{
  let resolve;
  const {context}=researchHarness(()=>new Promise(done=>{resolve=done}));
  const pending=context.research('Earth','gemini-agent');
  context.blipBrain={};
  resolve({ok:true,json:async()=>feed});
  assert.equal(await pending,undefined);
  assert.equal(context.earthResearch.length,0);
});

test('simultaneous searches consume different unread feed items',async()=>{
  const {context}=researchHarness(async()=>({ok:true,json:async()=>feed}));
  const [first,second]=await Promise.all([
    context.research('Earth','gemini-agent'),context.research('Earth','auto-comfy')
  ]);
  assert.notEqual(first.feedId,second.feedId);
  assert.equal(context.earthResearch.length,2);
});

test('network failures keep the existing research fallback and do not mark items read',async()=>{
  const {context,saved}=researchHarness(async()=>{throw new Error('offline')});
  const result=await context.research('Earth','gemini-agent');
  assert.equal(result.articleFound,false);
  assert.match(result.interpretation,/could not reach/);
  assert.equal(saved.has('underpassCosmicFeedReads'),false);
});
