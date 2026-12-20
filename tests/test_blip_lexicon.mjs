import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {createBlipBrain,validBlipBrain,resetBlipMind,extractBlipLexiconWords,learnBlipLexicon,
  createBlipLexiconLearner,triggerDaydream}=await import(`data:text/javascript;base64,${source.toString('base64')}`);

test('lexicon extracts distinct meaningful words, excludes URLs, and retains the newest 24',()=>{
  const brain=createBlipBrain(null,()=>.5);
  assert.deepEqual(extractBlipLexiconWords('Please explore galaxy and galaxy https://example.com/cosmic'),['explore','galaxy']);
  assert.deepEqual(extractBlipLexiconWords('The cat and the sky'),['cat','sky']);
  assert.deepEqual(extractBlipLexiconWords('contact me@example.com about stars'),['contact','stars']);
  assert.deepEqual(learnBlipLexicon(brain,'Galaxy galaxy stars',1).map(entry=>entry.word),['galaxy','stars']);
  assert.deepEqual(learnBlipLexicon(brain,'GALAXY lunar',2).map(entry=>entry.word),['lunar']);
  const words=['amber','beacon','cloud','dream','ember','forest','garden','harbor','island','jungle',
    'lantern','meteor','nebula','ocean','pigeon','quasar','rocket','signal','telescope','universe',
    'velvet','window','xenon','yellow','zephyr'];
  for(const word of words)learnBlipLexicon(brain,word,3);
  assert.equal(brain.lexicon.length,24);
  assert.equal(brain.lexicon.at(-1).word,'zephyr');
  assert.equal(brain.lexicon.some(entry=>entry.word==='galaxy'),false);
  assert.equal(validBlipBrain(brain),true);
  assert.equal(validBlipBrain({...brain,lexicon:[brain.lexicon[0],brain.lexicon[0]]}),false);
  assert.equal(validBlipBrain({...brain,lexicon:[{word:'BAD WORD',definition:'bad',at:1}]}),false);
});

test('older saves migrate, serialized lexicons restore, and reset clears them',()=>{
  const brain=createBlipBrain(null,()=>.5),legacy={...brain,version:10};
  delete legacy.lexicon;
  const migrated=createBlipBrain(legacy);
  assert.deepEqual(migrated.lexicon,[]);
  learnBlipLexicon(migrated,'galaxy',100);
  assert.deepEqual(createBlipBrain(JSON.parse(JSON.stringify(migrated))).lexicon,migrated.lexicon);
  assert.deepEqual(resetBlipMind(()=>.5).lexicon,[]);
});

test('definitions fall back immediately, update asynchronously, and never write after brain or host changes',async()=>{
  let brain=createBlipBrain(null,()=>.5),host=true,resolve,changes=0;
  const learner=createBlipLexiconLearner({getBrain:()=>brain,ownsBrain:()=>host,onChanged:()=>{changes++},
    define:()=>new Promise(done=>{resolve=done})});
  const entries=learner.learn('galaxy');
  assert.match(entries[0].definition,/Blip imagines/);
  await Promise.resolve();
  resolve({galaxy:'A sky full of wandering lanterns.'});
  await learner.settled();
  assert.equal(brain.lexicon[0].definition,'A sky full of wandering lanterns.');
  assert.equal(changes,2);
  learner.learn('nebula');await Promise.resolve();
  host=false;resolve({nebula:'A different definition.'});await learner.settled();
  assert.match(brain.lexicon.at(-1).definition,/Blip imagines/);
  host=true;learner.learn('quasar');await Promise.resolve();
  const old=brain;brain=resetBlipMind(()=>.5);
  resolve({quasar:'A stale definition.'});await learner.settled();
  assert.match(old.lexicon.at(-1).definition,/Blip imagines/);
  assert.deepEqual(brain.lexicon,[]);
  host=false;assert.deepEqual(learner.learn('meteor'),[]);
});

test('offline definition errors preserve local words and daydreams weave them into reflection',async()=>{
  const brain=createBlipBrain(null,()=>.5),warnings=[];
  const originalWarn=console.warn;console.warn=(...args)=>warnings.push(args);
  try{
    const learner=createBlipLexiconLearner({getBrain:()=>brain,ownsBrain:()=>true,onChanged:()=>{},
      define:async()=>{throw new Error('offline')}});
    learner.learn('galaxy');await learner.settled();
    assert.match(brain.lexicon[0].definition,/Blip imagines/);
    assert.equal(warnings.length,1);
    const dream=triggerDaydream(brain,{at:100,random:()=>0,recalledMemories:[
      {text:'Binx napping',kind:'cat'},{text:'A radio signal',kind:'music'}]});
    assert.match(dream.text,/galaxy/);
    assert.equal(brain.daydreamHistory[0].text,dream.text);
  }finally{console.warn=originalWarn}
});

test('chat teaches the host directly and forwards only extracted words from a guest',async()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const helperStart=html.indexOf('    function submitBlipVocabulary(text){');
  const helperEnd=html.indexOf('    function saveGarageCoopState()',helperStart);
  const chatStart=html.indexOf("    document.querySelector('#blipChatForm').addEventListener('submit',");
  const chatEnd=html.indexOf('    renderBlipChat();',chatStart);
  assert.ok(helperStart>=0&&helperEnd>helperStart&&chatStart>=0&&chatEnd>chatStart);
  async function send(guest){
    const calls={requested:[],learned:[],messages:[]},brain=createBlipBrain(null,()=>.5);
    let handler;
    const status={textContent:''},button={disabled:false},form={addEventListener:(event,fn)=>{handler=fn}};
    const context={blipBrain:brain,blipChatBusy:false,blipChatInput:{value:'Galaxy stars'},
      worldSync:{isGuest:()=>guest,requestLexicon:words=>{calls.requested.push([...words]);return true}},
      vocabularyLearner:{learn:text=>calls.learned.push(text)},extractBlipLexiconWords,
      document:{querySelector:selector=>selector==='#blipChatForm'?form:selector==='#blipChatSend'?button:status},
      addBlipMessage:(...args)=>calls.messages.push(args),semanticMemory:{recall:async()=>[]},
      collectBlipRecallMemories:()=>[],earthResearch:[],blipChatReply:()=> 'A curious sky.',console};
    runInNewContext(html.slice(helperStart,helperEnd)+html.slice(chatStart,chatEnd),context);
    await handler({preventDefault(){}});
    return calls;
  }
  const host=await send(false),guest=await send(true);
  assert.deepEqual(host.learned,['Galaxy stars']);assert.deepEqual(host.requested,[]);
  assert.deepEqual(guest.requested,[['galaxy','stars']]);assert.deepEqual(guest.learned,[]);
});
