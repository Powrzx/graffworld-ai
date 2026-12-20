import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../src/poi-interactions.js',import.meta.url));
const {
  createCosmicGardenState,validCosmicGardenState,scoopCosmicGardenWater,
  plantCosmicSeed,waterCosmicSprout,advanceCosmicGarden,markCosmicSproutObserved
}=await import(`data:text/javascript;base64,${source.toString('base64')}`);

test('cosmic garden state validates four bounded growing slots',()=>{
  const state=createCosmicGardenState(1000);
  assert.equal(validCosmicGardenState(state),true);
  assert.equal(validCosmicGardenState(JSON.stringify(state)),true);
  assert.equal(validCosmicGardenState({...state,slots:state.slots.slice(1)}),false);
  assert.equal(validCosmicGardenState({...state,scoops:5}),false);
  assert.equal(validCosmicGardenState({...state,slots:[{...state.slots[0],stage:2},...state.slots.slice(1)]}),false);
});

test('cosmic seeds grow through bud and bloom faster with water and rain',()=>{
  let state=createCosmicGardenState(1000);
  state=scoopCosmicGardenWater(state).state;
  state=plantCosmicSeed(state,0,1000).state;
  state=advanceCosmicGarden(state,31000,'clear').state;
  assert.equal(state.slots[0].stage,1);
  state=waterCosmicSprout(state,0,31000).state;
  assert.equal(state.scoops,0);
  state=advanceCosmicGarden(state,61000,'clear').state;
  assert.equal(state.slots[0].stage,2);
  const result=advanceCosmicGarden(state,91000,'drizzle');
  state=result.state;
  assert.deepEqual(result.bloomed,[0]);
  assert.equal(state.slots[0].stage,3);
  assert.equal(markCosmicSproutObserved(state,0).state.slots[0].observed,true);
  assert.equal(markCosmicSproutObserved(markCosmicSproutObserved(state,0).state,0).ok,false);
});

test('cosmic garden water has a four-scoop cap and seeds can be replanted after bloom',()=>{
  let state=createCosmicGardenState(5);
  for(let index=0;index<4;index++){
    const result=scoopCosmicGardenWater(state);
    assert.equal(result.ok,true);state=result.state;
  }
  assert.equal(scoopCosmicGardenWater(state).ok,false);
  state=plantCosmicSeed(state,2,5).state;
  state=advanceCosmicGarden(state,120005,'clear').state;
  assert.equal(state.slots[2].stage,3);
  state=plantCosmicSeed(state,2,120006).state;
  assert.equal(state.slots[2].stage,1);
  assert.equal(state.slots[2].observed,false);
});
