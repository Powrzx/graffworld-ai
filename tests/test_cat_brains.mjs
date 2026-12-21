import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {createCatBrains,validCatBrains,updateCatBrain,scoreCatUtilities,chooseCatUtilityAction,
  recordCatBrainSpot,catBrainRecentlyVisited,resetBlipMind,catHasForwardSightline}=await import(
  `data:text/javascript;base64,${source.toString('base64')}`);
const hudSource=readFileSync(new URL('../src/ui-hud.js',import.meta.url));
const {updateCatBrainHud}=await import(`data:text/javascript;base64,${hudSource.toString('base64')}`);

test('Binx and Chip retain distinct feline drives and utility preferences',()=>{
  const brains=createCatBrains();
  assert.equal(validCatBrains(brains),true);
  assert.ok(brains.binx.drives.curiosity>brains.chip.drives.curiosity);
  assert.ok(brains.binx.drives.playfulness>brains.chip.drives.playfulness);
  assert.ok(brains.chip.drives.comfort>brains.binx.drives.comfort);
  assert.ok(brains.chip.drives.hunger>brains.binx.drives.hunger);
  const binx=scoreCatUtilities(brains.binx,{hasPlayTarget:true});
  const chip=scoreCatUtilities(brains.chip,{hasFoodTarget:true,hasWarmTarget:true});
  const coldChip=scoreCatUtilities(brains.chip,{weather:'snow',hasFoodTarget:true,hasWarmTarget:true});
  assert.ok(binx.perch>binx.food);
  assert.ok(chip.food>chip.play);
  assert.ok(coldChip.warmth>coldChip.food);
  assert.equal(chooseCatUtilityAction(brains.chip,{hasFoodTarget:true,hasWarmTarget:true}),'food');
  assert.equal(chooseCatUtilityAction(brains.binx,{hasPlayTarget:true,hasSoundTarget:true,
    hasFoodTarget:false,hasWarmTarget:false}),'investigate');
  assert.equal(chooseCatUtilityAction(brains.chip,{hasSoundTarget:true,hasFoodTarget:true,
    hasWarmTarget:false}),'food');
});

test('drives respond to rest, weather, and nearby feline sensory cues',()=>{
  const {binx,chip}=createCatBrains(),binxHunger=binx.drives.hunger,
    chipEnergy=chip.drives.energy,chipComfort=chip.drives.comfort;
  updateCatBrain(binx,{dt:2,time:4,phase:'NIGHT',stimuli:[
    {label:'pigeons',kind:'sight',distance:3,duration:5}
  ]});
  assert.equal(binx.attention.label,'pigeons');
  assert.equal(binx.attention.until,9);
  assert.ok(binx.drives.hunger>binxHunger);
  updateCatBrain(chip,{dt:2,time:4,weather:'snow',resting:true,
    stimuli:[{label:'warm food',kind:'scent',distance:2}]});
  assert.equal(chip.attention.kind,'scent');
  assert.ok(chip.drives.energy>chipEnergy);
  assert.ok(chip.drives.comfort>chipComfort);
  assert.ok(chip.drives.hunger>64);
  updateCatBrain(binx,{dt:1,time:8,stimuli:[
    {label:'pigeons',kind:'sight',distance:2,x:1,z:2},
    {label:'Ringing phone box',kind:'sound',distance:19,duration:4,x:16,z:11},
    {label:'Distant car',kind:'sound',distance:20.1,duration:4,x:20,z:0}
  ]});
  assert.equal(binx.attention.kind,'sound');
  assert.equal(binx.attention.label,'Ringing phone box');
  assert.deepEqual([binx.attention.x,binx.attention.z],[16,11]);
  assert.equal(binx.tell,'ears swivelling · listening');
  assert.equal(validCatBrains(createCatBrains({binx,chip})),true);
  const origin={x:0,z:0};
  assert.equal(catHasForwardSightline(origin,0,{x:0,z:19}),true);
  assert.equal(catHasForwardSightline(origin,0,{x:19,z:0}),false);
  assert.equal(catHasForwardSightline(origin,0,{x:0,z:-2}),false);
  assert.equal(catHasForwardSightline(origin,0,{x:0,z:20.1}),false);
});

test('recent spots prevent repetition, gain fondness, and reset cleanly',()=>{
  const brain=createCatBrains().binx;
  recordCatBrainSpot(brain,'Arcade cabinet top',{perch:true});
  recordCatBrainSpot(brain,'Skate ledge',{perch:true});
  assert.equal(catBrainRecentlyVisited(brain,'Arcade cabinet top'),true);
  recordCatBrainSpot(brain,'Launderette dryer vent',{perch:true});
  assert.equal(catBrainRecentlyVisited(brain,'Arcade cabinet top'),false);
  recordCatBrainSpot(brain,'Arcade cabinet top',{perch:true});
  assert.equal(catBrainRecentlyVisited(brain,'Arcade cabinet top'),true);
  assert.equal(brain.favoritePerches['Arcade cabinet top'],2);
  assert.equal(brain.recentSpots.at(-1),'Arcade cabinet top');
  assert.equal(validCatBrains(createCatBrains(JSON.parse(JSON.stringify({
    binx:brain,chip:createCatBrains().chip
  })))),true);
  assert.equal(validCatBrains({...createCatBrains(),chip:{...createCatBrains().chip,drives:{energy:101}}}),false);

  const brains=createCatBrains();
  brains.binx.drives.curiosity=12;
  brains.chip.drives.hunger=99;
  recordCatBrainSpot(brains.binx,'Arcade cabinet top',{perch:true});
  brains.chip.recentSpots.push('Warm hatchback bonnet');
  resetBlipMind(()=>.5,null,[],brains);
  assert.equal(brains.binx.drives.curiosity,92);
  assert.equal(brains.chip.drives.hunger,64);
  assert.deepEqual(brains.binx.recentSpots,[]);
  assert.equal(brains.binx.favoritePerches['Arcade cabinet top'],0);
  assert.deepEqual(brains.chip.recentSpots,[]);
  assert.equal(validCatBrains(brains),true);
});

test('Binx remembers the pond reed perch and Chip remembers the sunny pond bench',()=>{
  const {binx,chip}=createCatBrains();
  assert.equal(binx.favoritePerches['Estate Pond reed perch'],0);
  assert.equal(chip.favoritePerches['Estate Pond sunny bench'],0);
  recordCatBrainSpot(binx,'Estate Pond reed perch',{perch:true});
  recordCatBrainSpot(chip,'Estate Pond sunny bench',{perch:true});
  assert.equal(binx.favoritePerches['Estate Pond reed perch'],1);
  assert.equal(chip.favoritePerches['Estate Pond sunny bench'],1);
  assert.equal(validCatBrains(createCatBrains({binx,chip})),true);
});

test('cat status card exposes state, active drive, sensory focus, and favorite perch',()=>{
  const rows=new Map();
  for(const name of ['binx','chip']){
    const fields={
      '[data-cat-state]':{textContent:''},'[data-cat-drive-summary]':{textContent:''},
      '[data-cat-favorite-perch]':{textContent:''},'[data-cat-tell]':{textContent:''},
      '[data-cat-attention]':{textContent:''}
    };
    rows.set(name,{fields,querySelector:selector=>fields[selector]});
  }
  const root={querySelector:selector=>rows.get(selector.match(/data-cat-brain="([^"]+)"/)?.[1])};
  const brains=createCatBrains();
  brains.binx.action='perch';brains.binx.state='pigeon-watch';brains.binx.tell='ears forward · surveying';
  brains.binx.attention={kind:'sight',label:'pigeons',until:10,x:null,z:null};
  brains.binx.drives.energy=34.6;
  recordCatBrainSpot(brains.binx,'Arcade cabinet top',{perch:true});
  assert.equal(updateCatBrainHud(root,brains),true);
  assert.equal(rows.get('binx').fields['[data-cat-state]'].textContent,'Binx · Watching Pigeons');
  assert.equal(rows.get('binx').fields['[data-cat-tell]'].textContent,'ears forward · surveying');
  assert.equal(rows.get('binx').fields['[data-cat-attention]'].textContent,'SIGHT · pigeons');
  assert.equal(rows.get('binx').fields['[data-cat-drive-summary]'].textContent,'TOP DRIVE · CURIOSITY 96%');
  assert.equal(rows.get('binx').fields['[data-cat-favorite-perch]'].textContent,
    'FAVORITE PERCH · Arcade cabinet top');
});
