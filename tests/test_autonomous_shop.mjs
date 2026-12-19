import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function section(start,end){
  const first=source.indexOf(start),last=source.indexOf(end,first);
  assert.ok(first>=0&&last>first);
  return source.slice(first,last);
}

function createWorld(){
  const context={};
  runInNewContext(`
    ${section('    const chippyMenuItems=[','    let pocketChangePence=')}
    let pocketChangePence=0,shopPurchaseHistory=[],shopZoomUntil=0,shopCounterReady=true,
      chippyVan={open:true},foodComaPending=false,isSleeping=false,foodComaSleepUntil=0,foodComaWaitUntil=0,worldSync=null;
    const needs={fullness:10,energy:80,wonder:80,joy:80,calm:80};
    const snackBuffs={freezeUntil:0,zoomUntil:0,spicyUntil:0},clock={elapsedTime:10};
    const chip={shopRun:false,mode:'wander'},thoughtBubble={style:{}};
    const calls={closed:0,goals:[],logs:[],toasts:[],discoveries:[],saves:0,chipRuns:0};
    function changeNeed(key,value){needs[key]=Math.max(0,Math.min(100,needs[key]+value))}
    function saveShopState(){calls.saves++;return true}
    function saveNeeds(){} function renderNeeds(){} function renderPocketChange(){}
    function recordDiscovery(id){calls.discoveries.push(id)}
    function log(text){calls.logs.push(text)} function showToast(text){calls.toasts.push(text)}
    function formatPence(value){return String(value)}
    function closeChippyMenu(){calls.closed++} function closeBossmanMenu(){calls.closed++}
    function finishChipShopRun(){calls.chipRuns++;chip.shopRun=false}
    function getCompanion(){return chip}
    function setCompanionTarget(cat,target,mode){cat.mode=mode}
    function assignNeedsGoal(goal){calls.goals.push(goal)}
    async function postFileSave(){}
    ${section('    function canBuyBossmanSnack(){','    try{\n      const savedShop=')}
    ${section('    function buyChippyItem(item,',"    document.querySelector('#chippyMenuClose')")}
    ${section('    function buyBossmanItem(item,','    let snackEffects=null;')}
    ${section('    function getNeedsGoal(){','    function assignNeedsGoal(goal){')}
    globalThis.world={buy:blipAutonomousPurchase,buyBossmanItem,buyChippyItem,
      bossmanMenuItems,chippyMenuItems,needs,chip,calls,buffs:snackBuffs,getNeedsGoal,
      money:value=>{pocketChangePence=value},cash:()=>pocketChangePence,
      close:()=>{chippyVan.open=false},setReady:value=>{shopCounterReady=value},
      coma:()=>foodComaPending};
  `,context);
  return context.world;
}

test('autonomous Bossman purchase pays, applies buffs and logs without closing a menu',()=>{
  const w=createWorld();
  w.money(50);w.chip.shopRun=true;
  assert.equal(w.buy('bossman'),true);
  assert.equal(w.cash(),25);
  assert.equal(w.needs.fullness,28);
  assert.equal(w.buffs.spicyUntil,70);
  assert.equal(w.calls.chipRuns,1);
  assert.ok(w.calls.logs.some(text=>text.includes("Bossman's review")));
  assert.ok(w.calls.toasts.some(text=>text.includes('BLIP GRABBED')));
  assert.equal(w.calls.closed,0);
});

test('a casual visit leaves an unrelated Chip activity alone',()=>{
  const w=createWorld();
  w.money(25);w.chip.mode='food-rush';
  assert.equal(w.buy('bossman'),true);
  assert.equal(w.calls.chipRuns,0);
  assert.equal(w.chip.mode,'food-rush');
});

test('autonomous chippy purchase respects hours and available change',()=>{
  const w=createWorld();
  w.money(150);
  assert.equal(w.buy('chippy'),true);
  assert.equal(w.cash(),25);
  assert.equal(w.needs.fullness,35);
  assert.ok(w.calls.logs.some(text=>text.includes('Chippy review')));
  assert.equal(w.calls.closed,0);
  w.close();w.money(200);
  assert.equal(w.buy('chippy'),false);
  assert.equal(w.cash(),200);
  assert.equal(w.calls.closed,0);
});

test('an unaffordable visit does not buy or trap Chip in the shop run',()=>{
  const w=createWorld();
  w.chip.shopRun=true;w.chip.mode='shop-escort';
  assert.equal(w.buy('bossman'),false);
  assert.equal(w.cash(),0);
  assert.equal(w.chip.shopRun,false);
  assert.equal(w.chip.mode,'wander');
  assert.ok(w.calls.logs.some(text=>text.includes("didn't have enough")));
  assert.equal(w.calls.closed,0);
  assert.equal(w.getNeedsGoal(),null);
  w.needs.energy=30;
  assert.equal(w.getNeedsGoal(),'rest');
  w.needs.energy=80;w.money(25);
  assert.equal(w.getNeedsGoal(),'snack');
  w.setReady(false);
  assert.equal(w.getNeedsGoal(),null);
});

test('autonomous chicken preserves the player menu and schedules rest through needs',()=>{
  const w=createWorld();
  w.money(250);
  assert.equal(w.buy('bossman'),true);
  assert.equal(w.cash(),0);
  assert.equal(w.needs.fullness,100);
  assert.equal(w.coma(),true);
  assert.equal(w.calls.closed,0);
  assert.equal(w.calls.goals.length,0);
  assert.equal(w.getNeedsGoal(),'rest');
  const player=createWorld();
  player.money(250);
  player.buyBossmanItem(player.bossmanMenuItems[2]);
  assert.equal(player.calls.closed,1);
  assert.equal(player.calls.goals[0],'rest');
});
