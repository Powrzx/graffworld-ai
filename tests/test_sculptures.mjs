import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const poiSource=readFileSync(new URL('../src/poi-interactions.js',import.meta.url));
const {createSculptureRecipe}=await import(`data:text/javascript;base64,${poiSource.toString('base64')}`);
const threeSource=readFileSync(new URL('../vendor/three.module.js',import.meta.url));
const THREE=await import(`data:text/javascript;base64,${threeSource.toString('base64')}`);
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const start=html.indexOf('    function startSculpture({concept,parts}){');
const end=html.indexOf("    try{\n      const savedBuilds=",start);
const updateStart=html.indexOf('    function updateBlipBrain(dt,time){');
const updateEnd=html.indexOf('    async function triggerAlienFreeWill(',updateStart);
const resetStart=html.indexOf('      pendingSculpture=null;\n      if(!saveSculptures([]))');
const resetEnd=html.indexOf('      if(activeAlienGraffiti){',resetStart);
assert.ok(start>=0&&end>start&&updateStart>=0&&updateEnd>updateStart&&resetStart>=0&&resetEnd>resetStart);

function harness(){
  const diary=[],groundChecks=[];
  const context={THREE,createSculptureRecipe,Math:Object.assign(Object.create(Math),{random:()=>0}),Date,
    owns:true,ownsBlipBrain(){return context.owns},sculptureReadFailed:false,sculptures:[],
    sculptureInstances:[],pendingSculpture:null,navigationReady:true,isSleeping:false,activeAlienGraffiti:null,
    skateRide:null,gravityLeak:null,needs:{energy:80},foodComaPending:false,blipBuilds:[],
    blipBrain:{activeGoalPlan:null,pendingOffering:null,drives:{creativeUrge:.9}},
    character:{position:new THREE.Vector3(0,.04,0)},clock:{elapsedTime:10},
    findWalkableGround(x,z){groundChecks.push([x,z]);return .04},isOpenGroundSpot:()=>true,
    earthResearch:[{title:'Lunar orbit'}],personality:{mood:'curious'},personalityText:value=>value,
    saveBlipBrain(){},renderBlipIntent(){},playAlienAnimation(){},thoughtBubble:{style:{}},
    alienDecisionTarget:null,atWaypoint:false,waypointPause:0,nextAlienDecisionAt:0,nextBrainEvaluation:0,
    hadBrainAuthority:true,pendingVisitorRituals:[],
    saveSculptures(next){context.sculptures=next;return true},log:value=>diary.push(value),showToast(){}};
  runInNewContext(`${html.slice(start,end)}\n${html.slice(updateStart,updateEnd)}
    function resetSculptures(){${html.slice(resetStart,resetEnd)}}
    globalThis.start=startSculpture;globalThis.update=updateBlipBrain;globalThis.reset=resetSculptures;`,context);
  return{context,diary,groundChecks};
}

test('a host checks level ground, walks to a build site, and persists only after assembling',()=>{
  const {context,diary,groundChecks}=harness();
  const result=context.start({concept:'Moon',parts:['crate','cone','wheel']});
  assert.equal(result.ok,true);
  assert.ok(groundChecks.length>=5);
  assert.equal(context.sculptures.length,0);
  assert.equal(context.alienDecisionTarget.action,'assemble_sculpture');
  context.pendingSculpture.phase='assembling';context.pendingSculpture.finishAt=13;
  context.alienDecisionTarget.action='assembling_sculpture';
  context.update(0,12.9);assert.equal(context.sculptures.length,0);
  context.update(0,13);assert.equal(context.sculptures.length,1);
  assert.equal(context.sculptures[0].y,.04);
  assert.equal(context.sculptures[0].inspiration,'Lunar orbit');
  assert.match(diary[0],/^\[CREATION\]/);
  assert.equal(context.pendingSculpture,null);
});

test('blocked sites and loss of host authority never create a sculpture',()=>{
  const {context}=harness();
  context.isOpenGroundSpot=()=>false;
  assert.equal(context.start({concept:'Moon',parts:['crate','cone','wheel']}).ok,false);
  context.isOpenGroundSpot=()=>true;
  assert.equal(context.start({concept:'Moon',parts:['crate','cone','wheel']}).ok,true);
  context.owns=false;context.update(0,11);
  assert.equal(context.pendingSculpture,null);
  assert.equal(context.sculptures.length,0);
});

test('mind reset clears finished sculptures and cancels an unfinished build',()=>{
  const {context}=harness();
  context.start({concept:'Moon',parts:['crate','cone','wheel']});
  context.pendingSculpture.phase='assembling';context.pendingSculpture.finishAt=10;
  context.alienDecisionTarget.action='assembling_sculpture';context.update(0,10);
  assert.equal(context.sculptures.length,1);
  context.start({concept:'Stars',parts:['crate','antenna','plate']});
  assert.ok(context.pendingSculpture);
  context.reset();
  assert.equal(context.sculptures.length,0);
  assert.equal(context.pendingSculpture,null);
});
