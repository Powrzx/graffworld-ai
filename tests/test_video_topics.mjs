import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {extractVideoTopic,videoTopicHobbies,createBlipBrain,recordBlipHobbySession,validBlipBrain}=
  await import(`data:text/javascript;base64,${source.toString('base64')}`);

test('video topics remove promotional noise and map to sustained hobbies',()=>{
  assert.equal(extractVideoTopic('Cats and Stars [Official Video] (4K)'), 'Cats and Stars');
  assert.equal(extractVideoTopic('A guide (astronomy)'), 'A guide astronomy');
  assert.deepEqual(videoTopicHobbies('Cats and Stars'),['radioAstronomy','catWhispering']);
  assert.deepEqual(videoTopicHobbies('Graffiti mural and skateboarding from urban exploration'),
    ['streetArt','skateCulture','urbanScavenging']);
  assert.deepEqual(videoTopicHobbies('A quiet afternoon'),[]);
  assert.equal(extractVideoTopic('Official Video (HD)'), '');
});

test('matched video hobbies use the existing bounded XP and cooldown behavior',()=>{
  const brain=createBlipBrain(null,()=>.5);
  for(const hobby of videoTopicHobbies('cats and astronomy')){
    assert.ok(recordBlipHobbySession(brain,hobby,1000000)>0);
    assert.equal(recordBlipHobbySession(brain,hobby,1000001),0);
  }
  assert.equal(validBlipBrain(brain),true);
});

test('video learning records public context and topic research without claiming a viewing',async()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const start=html.indexOf('    async function learnFromSharedVideo(preview){');
  const end=html.indexOf('    async function researchSharedVideoId',start);
  assert.ok(start>=0&&end>start);
  const calls={hobbies:[],diary:[],topics:[],words:[]};
  const noop=()=>{};
  const context={blipBrain:{},extractVideoTopic,videoTopicHobbies,ownsBlipBrain:()=>true,
    readLocalVideoSummary:async()=>({source:'description',summary:'Its public description discusses cat behavior.',
      excerpt:'This video discusses cat behavior.'}),
    researchEarthTopic:async(topic,source)=>{calls.topics.push([topic,source]);return{articleFound:true,interpretation:'Cats communicate with their ears.'}},
    recordBrainHobbySession:id=>calls.hobbies.push(id),submitBlipVocabulary:text=>calls.words.push(text),
    personalityText:(value,max)=>value.slice(0,max),
    observePersonality:noop,refreshPersonality:noop,savePersonality:noop,earthResearch:[],
    saveEarthResearch:noop,renderEarthResearch:noop,log:entry=>calls.diary.push(entry),
    increaseFamiliarity:noop,changeNeed:noop,renderNeeds:noop,saveNeeds:noop,
    saveBlipBrain:noop,renderBlipLearning:noop,noteBlipRequestEvent:noop,postFileSave:async()=>{},
    reactToVideoWithGemini:async()=>null,thoughtBubble:{style:{}},console:{warn:noop},
    Math:Object.assign(Object.create(Math),{random:()=>.9}),Date};
  vm.createContext(context);
  vm.runInContext(html.slice(start,end),context);
  const result=await context.learnFromSharedVideo({title:'Cat behavior',videoId:'abcdefghijk'});
  assert.deepEqual(calls.topics,[['Cat behavior','shared-video']]);
  assert.deepEqual(calls.words,['Cat behavior']);
  assert.deepEqual(calls.hobbies,['catWhispering']);
  assert.match(context.earthResearch[0].interpretation,/public description.*cat behavior/i);
  assert.ok(context.earthResearch[0].interpretation.length<=240);
  assert.ok(calls.diary.some(entry=>entry.includes('Cats communicate')));
  assert.equal(result.researched,true);
  assert.doesNotMatch(result.reaction,/watched/i);
  context.readLocalVideoSummary=async()=>{throw Error('offline')};
  context.researchEarthTopic=async()=>({articleFound:false});
  context.reactToVideoWithGemini=async()=>{throw Error('offline')};
  const fallback=await context.learnFromSharedVideo({title:'Cat behavior',videoId:'abcdefghijk'});
  assert.equal(fallback.researched,false);
  assert.match(fallback.reaction,/haven't found a reliable fact/);
});
