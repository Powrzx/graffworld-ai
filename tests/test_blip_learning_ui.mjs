import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../src/ui-hud.js',import.meta.url));
const url=`data:text/javascript;base64,${source.toString('base64')}`;

test('familiarity learning renderer presents opinions, art identity and timestamped episodes as text',async()=>{
  const {createBlipLearningRenderer}=await import(url);
  const createList=()=>({items:[],replaceChildren(){this.items=[]},append(item){this.items.push(item)}});
  const opinionsElement=createList(),memoriesElement=createList(),artElement=createList();
  const previousDocument=globalThis.document;
  globalThis.document={createElement:()=>({append(...items){this.children=items}})};
  try{
    const renderer=createBlipLearningRenderer({opinionsElement,memoriesElement,artElement});
    renderer.render({opinions:['Signature style: Wildstyle'],art:['Favorite motif: Binx & Chip'],
      memories:[{time:'9:30 PM',text:'Found a £2 coin.'}]});
  }finally{globalThis.document=previousDocument}
  assert.equal(opinionsElement.items[0].textContent,'Signature style: Wildstyle');
  assert.equal(artElement.items[0].textContent,'Favorite motif: Binx & Chip');
  assert.equal(memoriesElement.items[0].children[0].textContent,'9:30 PM');
  assert.equal(memoriesElement.items[0].children[1].textContent,'Found a £2 coin.');
});
