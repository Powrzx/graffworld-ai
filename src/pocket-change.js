export const MAX_CURRENCY_PICKUPS=6;
const currencyWeights=[
  {value:5,limit:400},{value:10,limit:680},{value:20,limit:850},
  {value:50,limit:940},{value:100,limit:980},{value:200,limit:995},{value:500,limit:1000}
];
const currencyValues=new Set(currencyWeights.map(entry=>entry.value));

export function rollCurrency(random=Math.random){
  const roll=random();
  if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Currency RNG must be in [0, 1)');
  return currencyWeights.find(entry=>roll*1000<entry.limit).value;
}

export function currencyIntervalMs(random=Math.random){
  const roll=random();
  if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Currency RNG must be in [0, 1)');
  return 50000+Math.floor(roll*30000);
}

export function formatCurrencyPickup(value){
  if(!currencyValues.has(value))throw new RangeError('Invalid currency value');
  return value>=100?`£${value/100}`:`${value}p`;
}

export function emptyCurrencyState(){
  return {version:1,nextSpawnAt:0,recent:[],items:[]};
}

export function validCurrencyState(state){
  if(!state||typeof state!=='object'||Array.isArray(state)||state.version!==1||
    !Number.isSafeInteger(state.nextSpawnAt)||state.nextSpawnAt<0||
    !Array.isArray(state.recent)||state.recent.length>3||
    !state.recent.every(id=>typeof id==='string'&&id.length>0&&id.length<=80)||
    !Array.isArray(state.items)||state.items.length>MAX_CURRENCY_PICKUPS)return false;
  const ids=new Set(),anchors=new Set();
  return state.items.every(item=>{
    if(!item||typeof item.id!=='string'||!item.id||item.id.length>128||
      typeof item.anchor!=='string'||!item.anchor||item.anchor.length>80||
      !currencyValues.has(item.value)||![item.x,item.y,item.z].every(value=>Number.isFinite(value)&&Math.abs(value)<10000)||
      ids.has(item.id)||anchors.has(item.anchor))return false;
    ids.add(item.id);anchors.add(item.anchor);return true;
  });
}

export function currencyAnchors({graffShop,shop,halfpipe,skateLedge,skateArea,chippyVan}={}){
  const anchors=[
    ['flats-steps',37,-40],['flats-courtyard',44,-39],['phone-box',54,-39],
    ['flats-side',48,-46],['flats-pavement',34,-36],
    ['tunnel-north',0,-14],['tunnel-south',0,13],['tunnel-middle',0,-3],
    ['north-portal',-5,-20],['south-portal',6,20],['east-embankment',12,-18],
    ['west-embankment',-12,19],['green-north',-35,-14],['green-west',-59,-8],
    ['ufo-approach',-35,3],['green-south',-44,14],
    ['roadworks',14,-29],['bus-shelter',33,28],['bus-pavement',26,27],
    ['north-road',-79,-33],['west-road',-106,50],['south-road',-76,55]
  ].map(([id,x,z])=>({id,x,z}));
  function around(position,entries){
    if(!position)return;
    for(const [id,dx,dz] of entries)anchors.push({id,x:position.x+dx,z:position.z+dz});
  }
  around(graffShop?.target?.position,[['graff-front',0,0],['graff-side',-3,4],['graff-pavement',-3,-4]]);
  around(shop,[['bossman-front',0,0],['bossman-curb',-4,2],['vending',-3,4]]);
  around(chippyVan?.group?.position,[['chippy-front',0,-3.3],['chippy-side',-4,-2],['chippy-curb',4,-3]]);
  around(halfpipe?.center,[['halfpipe-back',-3.5,0],['halfpipe-side',2,-3.5]]);
  around(skateLedge?.ledge?.position,[['skate-ledge',2,0],['skate-wall',-2,2]]);
  around(skateArea?.railCenter,[['flatbar-end',0,3],['flatbar-side',2,0]]);
  return anchors;
}

export function chooseCurrencySpawn({anchors,state,avoid=[],random=Math.random,locate}){
  const excluded=new Set([...state.recent,...state.items.map(item=>item.anchor)]);
  const available=anchors.filter(anchor=>!excluded.has(anchor.id));
  while(available.length){
    const index=Math.floor(random()*available.length);
    const anchor=available.splice(index,1)[0];
    for(let attempt=0;attempt<3;attempt++){
      const x=anchor.x+(random()*2-1)*1.2,z=anchor.z+(random()*2-1)*1.2;
      if(avoid.some(position=>position&&Math.hypot(x-position.x,z-position.z)<3)||
        state.items.some(item=>Math.hypot(x-item.x,z-item.z)<1))continue;
      const position=locate(x,z);
      if(position)return {anchor:anchor.id,x:position.x,y:position.y,z:position.z};
    }
  }
  return null;
}
