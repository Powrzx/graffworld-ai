import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {createBlipBrain,validBlipBrain,scoreBlipActions,planBlipGoal,advanceBlipGoal,blipGoalDescription}=
  await import(`data:text/javascript;base64,${source.toString('base64')}`);
const input=(changes={})=>({needs:{energy:80,fullness:80,wonder:70,joy:70,calm:80},
  paintLevel:100,pocketChange:0,nightBlend:0,weather:'clear',canBuyFood:false,hasCats:true,canPaint:true,...changes});

test('brain chooses urgent rest, affordable restocking, or food scavenging from live needs',()=>{
  const brain=createBlipBrain(null,()=>.5);
  assert.equal(planBlipGoal(brain,input({paintLevel:0,pocketChange:250})).goal,'restock');
  assert.equal(brain.activeGoalPlan.index,1);
  assert.equal(planBlipGoal(brain,input({paintLevel:0,pocketChange:0,needs:{energy:10,fullness:80,wonder:70,joy:70,calm:80}})).goal,'rest');
  assert.equal(planBlipGoal(brain,input({needs:{energy:80,fullness:10,wonder:70,joy:70,calm:80}})).goal,'forage_food');
  const day=scoreBlipActions(brain,input()).paint;
  brain.traits.nocturnalVsDay=.9;
  assert.ok(scoreBlipActions(brain,input({nightBlend:1})).paint>day);
  assert.ok(scoreBlipActions(brain,input({weather:'rain'})).explore<scoreBlipActions(brain,input()).explore);
});

test('a saved cosmic plan advances only on successful matching steps and reinforces completed habits',()=>{
  const brain=createBlipBrain(null,()=>.5);
  brain.traits.boldVsMethodicalPainter=.7;brain.drives.creativeUrge=.8;
  const plan=planBlipGoal(brain,input({paintLevel:0,pocketChange:0}));
  assert.equal(plan.goal,'restock');assert.equal(plan.targetPence,450);
  assert.match(blipGoalDescription(brain),/£4\.50/);
  const restored=createBlipBrain(JSON.parse(JSON.stringify(brain)));
  assert.equal(advanceBlipGoal(restored,'restock'),false);
  assert.equal(restored.activeGoalPlan.index,0);
  for(const step of ['scavenge','restock','travel_paint'])assert.equal(advanceBlipGoal(restored,step),true);
  assert.equal(restored.traits.boldVsMethodicalPainter,.7);
  assert.equal(advanceBlipGoal(restored,'paint',{boldPaint:true}),true);
  assert.equal(restored.activeGoalPlan,null);
  assert.ok(restored.traits.boldVsMethodicalPainter>.7);
  assert.ok(restored.drives.creativeUrge<.8);
});

test('invalid saved traits and altered plan sequences are rejected',()=>{
  const brain=createBlipBrain(null,()=>.5);
  brain.traits.catBondedVsLone=2;
  assert.equal(validBlipBrain(brain),false);
  assert.throws(()=>createBlipBrain(brain),/Invalid Blip brain/);
  const valid=createBlipBrain(null,()=>.5);
  planBlipGoal(valid,input({paintLevel:0,pocketChange:0}));
  valid.activeGoalPlan.steps[0]='paint';
  assert.equal(validBlipBrain(valid),false);
});
