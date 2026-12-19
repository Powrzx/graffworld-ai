export const sprayCanItems = [
  {id:'budget',name:'Budget Matte Can',price:250,restore:60,detail:'+60% paint · standard colours'},
  {id:'pro',name:'Pro Bomber Can',price:350,restore:100,detail:'Full refill · faster, cleaner strokes'},
  {id:'cosmic',name:'Cosmic Glow Can',price:450,restore:100,detail:'Full refill · neon accents after dark'}
];

export function readSpraySupply(saved) {
  if(saved?.paintLevel!==undefined&&(!Number.isFinite(saved.paintLevel)||saved.paintLevel<0||saved.paintLevel>100)){
    console.warn('Invalid saved spray paint level; restoring it to the valid range.');
  }
  if(saved?.canTier!==undefined&&!['starter','matte',...sprayCanItems.map(item=>item.id)].includes(saved.canTier)){
    console.warn('Invalid saved spray can tier; using the matte can.');
  }
  const level=Number.isFinite(saved?.paintLevel)?Math.max(0,Math.min(100,saved.paintLevel)):100;
  const tier=saved?.canTier==='starter'?'matte':
    ['matte',...sprayCanItems.map(item=>item.id)].includes(saved?.canTier)?saved.canTier:'matte';
  return {level,tier};
}

export function buySprayCan(supply,pence,id) {
  const item=sprayCanItems.find(entry=>entry.id===id);
  if(!item||!Number.isSafeInteger(pence)||pence<item.price)return null;
  return {pence:pence-item.price,supply:{level:Math.min(100,supply.level+item.restore),tier:item.id},item};
}

export function bestAffordableSprayCan(pence) {
  return [...sprayCanItems].reverse().find(item=>item.price<=pence)||null;
}

export function consumeSprayStroke(supply) {
  if(supply.level<=0)return false;
  supply.level=Math.max(0,Math.round((supply.level-.5)*100)/100);
  return true;
}
