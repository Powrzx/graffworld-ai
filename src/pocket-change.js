export const MAX_CURRENCY_PICKUPS=7;
const currencyWeights=[
  {value:5,limit:350},{value:10,limit:630},{value:20,limit:810},
  {value:50,limit:910},{value:100,limit:960},{value:200,limit:990},{value:500,limit:1000}
];
const currencyValues=new Set(currencyWeights.map(entry=>entry.value));
export function currencyDropKind(value){return value===500?'note':'coin'}

export function rollCurrency(random=Math.random){
  const roll=random();
  if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Currency RNG must be in [0, 1)');
  return currencyWeights.find(entry=>roll*1000<entry.limit).value;
}

export function currencyIntervalMs(random=Math.random){
  const roll=random();
  if(!Number.isFinite(roll)||roll<0||roll>=1)throw new RangeError('Currency RNG must be in [0, 1)');
  return 45000+Math.floor(roll*30001);
}

export function formatCurrencyPickup(value){
  if(!currencyValues.has(value))throw new RangeError('Invalid currency value');
  return value>=100?`£${value/100}`:`${value}p`;
}

export function createCurrencyDropRegistry(){
  const active=[];
  return{
    active,
    add(drop){
      if(!drop||typeof drop.id!=='string'||!drop.id||!drop.position||
        !['x','y','z'].every(axis=>Number.isFinite(drop.position[axis]))||
        !currencyValues.has(drop.value)||!drop.mesh||active.some(entry=>entry.id===drop.id)){
        throw new TypeError('Currency drop is invalid or already registered');
      }
      const registered={...drop,kind:currencyDropKind(drop.value),claimedBy:null};
      active.push(registered);return registered;
    },
    get(id){return active.find(drop=>drop.id===id)||null},
    claim(id,claimant){
      if(typeof claimant!=='string'||!claimant)return null;
      const drop=active.find(entry=>entry.id===id);
      if(!drop||drop.claimedBy)return null;
      drop.claimedBy=claimant;return drop;
    },
    release(id,claimant){
      const drop=active.find(entry=>entry.id===id);
      if(!drop||drop.claimedBy!==claimant)return false;
      drop.claimedBy=null;return true;
    },
    remove(id,claimant){
      const index=active.findIndex(drop=>drop.id===id);
      if(index<0||claimant&&active[index].claimedBy!==claimant)return null;
      return active.splice(index,1)[0];
    }
  };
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
      item.kind!==undefined&&item.kind!==currencyDropKind(item.value)||
      ids.has(item.id)||anchors.has(item.anchor))return false;
    ids.add(item.id);anchors.add(item.anchor);return true;
  });
}

export function currencyAnchors({shop,chippyVan,vending,launderette,arcade,phone,busStop,parkBench}={}){
  const anchors=[
    ['tunnel-north',0,-14],['tunnel-south',0,13],['tunnel-middle',0,-3],
    ['north-portal',-5,-20],['south-portal',6,20],['east-embankment',12,-18],
    ['west-embankment',-12,19],['green-north',-35,-14],['green-west',-59,-8],
    ['ufo-approach',-35,3],['green-south',-44,14],
    ['roadworks',14,-29],['north-road',-79,-33],['west-road',-106,50],
    ['south-road',-76,55],['flats-pavement',34,-36],['flats-side',48,-46]
  ].map(([id,x,z])=>({id,x,z,kind:'road'}));
  function around(id,position,entries){
    if(!position)return;
    for(const [suffix,dx,dz] of entries)anchors.push({id:`${id}-${suffix}`,
      x:position.x+dx,z:position.z+dz,kind:'poi'});
  }
  around('bossman',shop,[['front',0,0],['curb',-3.5,1.8]]);
  around('chippy',chippyVan?.blipSpot||chippyVan?.group?.position,[['front',0,0],['curb',-2.8,-1]]);
  around('vending',vending,[['front',0,0]]);
  around('launderette',launderette,[['door',0,0]]);
  around('arcade',arcade,[['cabinet',0,0]]);
  around('phone-box',phone,[['front',0,0]]);
  around('bus-stop',busStop,[['shelter',0,0]]);
  around('estate-pond-bench',parkBench,[['under-slat',0,0]]);
  return anchors;
}

export function chooseCurrencySpawn({anchors,state,avoid=[],random=Math.random,locate,value}){
  const excluded=new Set([...state.recent,...state.items.map(item=>item.anchor)]);
  const available=anchors.filter(anchor=>!excluded.has(anchor.id));
  const poi=available.filter(anchor=>anchor.kind==='poi'),road=available.filter(anchor=>anchor.kind!=='poi');
  const preferred=value>=100?poi:random()<.7?poi:road;
  const choices=preferred.length?preferred:value>=100?[]:poi.length?poi:road;
  const pool=choices.slice();
  while(pool.length){
    const index=Math.floor(random()*pool.length);
    const anchor=pool.splice(index,1)[0];
    for(let attempt=0;attempt<3;attempt++){
      const angle=random()*Math.PI*2,radius=.6+random()*1.6;
      const x=anchor.x+Math.cos(angle)*radius,z=anchor.z+Math.sin(angle)*radius;
      if(avoid.some(position=>position&&Math.hypot(x-position.x,z-position.z)<3)||
        state.items.some(item=>Math.hypot(x-item.x,z-item.z)<1))continue;
      const position=locate(x,z);
      if(position)return {anchor:anchor.id,x:position.x,y:position.y,z:position.z};
    }
  }
  return null;
}
