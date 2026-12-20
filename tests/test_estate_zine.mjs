import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {createBlipBrain,createEstateZineState,validEstateZineState,publishEstateZine,collectEstateZine,learnBlipLexicon}=
  await import(`data:text/javascript;base64,${source.toString('base64')}`);
const hudSource=readFileSync(new URL('../src/ui-hud.js',import.meta.url));
const {createZineReader}=await import(`data:text/javascript;base64,${hudSource.toString('base64')}`);
const artSource=readFileSync(new URL('../src/blip-graffiti-studio.js',import.meta.url));
const {captureZineMural}=await import(`data:text/javascript;base64,${artSource.toString('base64')}`);

test('zines capture current memories, enforce cooldown and retain the last twelve collected issues',()=>{
  const brain=createBlipBrain(null,()=>.5);
  brain.coreBeliefs=[{text:'Friends make a place feel like home.',score:4}];
  brain.musicMemory={track:{label:'Cosmic Loop',listens:1,affinity:.7}};
  let state=createEstateZineState();
  state=publishEstateZine(state,{brain,research:[{title:'Moon',interpretation:'A rocky neighbour.'}],
    lexicon:'Launderette',now:1000});
  assert.equal(state.pending.number,1);
  assert.match(state.pending.belief,/Friends/);
  assert.match(state.pending.research,/Moon/);
  assert.equal(state.pending.track,'Cosmic Loop');
  assert.equal(state.pending.lexicon,'Launderette');
  assert.equal(publishEstateZine(state,{brain,now:2000000}),null);
  assert.equal(collectEstateZine(state,2),null);
  state=collectEstateZine(state,1);
  assert.equal(publishEstateZine(state,{brain,now:1200999}),null);
  for(let n=2;n<=14;n++){
    state=publishEstateZine(state,{brain,now:1000+(n-1)*1200000});
    state=collectEstateZine(state,n);
  }
  assert.equal(state.archive.length,12);
  assert.equal(state.archive[0].number,3);
  assert.equal(state.archive.at(-1).number,14);
  assert.equal(validEstateZineState(state),true);
  assert.equal(validEstateZineState({...state,latestArt:'not an image'}),false);
  assert.deepEqual(createEstateZineState().archive,[]);
});

test('new issues snapshot a learned word and its alien definition',()=>{
  const brain=createBlipBrain(null,()=>.5);
  learnBlipLexicon(brain,'galaxy',100);
  const issue=publishEstateZine(createEstateZineState(),{brain,now:1000}).pending;
  assert.match(issue.lexicon,/^galaxy — Blip imagines/);
  assert.equal(validEstateZineState({...createEstateZineState(),nextIssue:2,pending:issue}),true);
});

test('mailbox interaction uses a strict 1.6-unit distance and chooses the nearest object',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const first=html.indexOf('    function nearestEstateInteraction(){');
  const last=html.indexOf('    function useEstateInteraction(kind){',first);
  const position={x:1.6,y:0,z:0};
  const context={worldDressing:{launderetteWash:null},zineMailbox:{position},
    shopCounterReady:false,chippyVan:null,graffShop:null,
    targetAnchors:{launderetteDoor:{position:{x:50,z:50}}},camera:{position:{x:0,y:1.1,z:0}},
    isSleeping:false,cameraMode:'walk',walkEyeHeight:1.1,arcadeInteractionRadius:1.8,
    launderetteInteractionRadius:1.6,sculptureInstances:[]};
  runInNewContext(`${html.slice(first,last)} globalThis.nearest=nearestEstateInteraction;`,context);
  assert.equal(context.nearest(),'zine');
  position.x=1.6001;assert.equal(context.nearest(),null);
  position.x=1;context.worldDressing.vendingApproach={x:.5,z:0};
  assert.equal(context.nearest(),'vending');
});

test('mural capture reduces pixels to the four-colour zine palette',()=>{
  const data=new Uint8ClampedArray(96*48*4);
  for(let i=0;i<data.length;i+=4){const shade=(i/4%4)*80;data[i]=shade;data[i+1]=shade;data[i+2]=shade}
  let drawArgs;
  const context={fillRect(){},drawImage(...args){drawArgs=args},getImageData(){return{data}},putImageData(){}};
  const canvas={getContext:()=>context,toDataURL:()=> 'data:image/png;base64,AA=='};
  assert.equal(captureZineMural({},{x:10,y:20,width:30,height:40},()=>canvas),'data:image/png;base64,AA==');
  assert.deepEqual(drawArgs.slice(1,5),[10,20,30,40]);
  const colors=new Set();
  for(let i=0;i<data.length;i+=4)colors.add([...data.slice(i,i+4)].join(','));
  assert.equal(colors.size,4);
});

test('reader opens the newest issue, navigates and downloads its displayed page',()=>{
  const handlers={},text=[],context={fillRect(){},fillText(value){text.push(value)},measureText:value=>({width:value.length*6}),
    getImageData:()=>({data:new Uint8ClampedArray(320*480*4)}),putImageData(){}};
  const canvas={getContext:()=>context,toDataURL:()=> 'data:image/png;base64,AA=='};
  const button=name=>({disabled:false,addEventListener:(event,handler)=>{handlers[name]=handler}});
  const previous=button('prev'),next=button('next'),save=button('save'),close=button('close'),status={};
  const elements={'canvas':canvas,'[data-zine-prev]':previous,'[data-zine-next]':next,
    '[data-zine-save]':save,'[data-zine-close]':close,'[data-zine-status]':status};
  const dialog={open:false,querySelector:selector=>elements[selector],showModal(){this.open=true},close(){this.open=false}};
  let downloaded='';
  const root={querySelector:()=>dialog,createElement:()=>({set download(value){downloaded=value},set href(value){},click(){}})};
  const issue=number=>({number,at:1000,belief:'Friends',research:'Moon',track:'Music',
    lexicon:number===2?'galaxy — A sky mystery.':'',thumbnail:''});
  const reader=createZineReader({root,getIssues:()=>[issue(1),issue(2)],showToast:()=>{}});
  reader.open();assert.equal(dialog.open,true);assert.match(status.textContent,/2 OF 2/);
  assert.ok(text.includes('EARTH WORD · GALAXY'));
  handlers.prev();assert.match(status.textContent,/1 OF 2/);
  handlers.save();assert.equal(downloaded,'orbit-stray-zine-1.png');
  handlers.next();assert.match(status.textContent,/2 OF 2/);
  handlers.close();assert.equal(dialog.open,false);
});
