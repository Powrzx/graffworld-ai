import { migrateRetiredMusicValue } from './legacy-music.js';

const beaconIds=['billboard-ladder','embankment-ridge','bossman-back','flats-dark-corner','ufo-crater'];

async function transformSnapshot(bytes,compress,limit){
  const Stream=compress?globalThis.CompressionStream:globalThis.DecompressionStream;
  if(!Stream)throw new Error('This browser does not support compressed world links');
  const reader=new Blob([bytes]).stream().pipeThrough(new Stream('deflate')).getReader();
  const chunks=[];let size=0;
  while(true){
    const {value,done}=await reader.read();if(done)break;
    size+=value.length;
    if(size>limit){await reader.cancel();throw new Error('World snapshot is too large')}
    chunks.push(value);
  }
  const result=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length}
  return result;
}

function validateWorldSnapshot(data){
  const bounded=(value,max)=>Number.isFinite(value)&&value>=0&&value<=max;
  if(!data||typeof data!=='object'||data.v!==1||
    !Array.isArray(data.s)||data.s.length!==5||!data.s.every(value=>bounded(value,100))||
    !Array.isArray(data.i)||data.i.length!==2||typeof data.i[0]!=='string'||!data.i[0].trim()||data.i[0].length>24||typeof data.i[1]!=='boolean'||
    !Array.isArray(data.b)||data.b.length>5||
    !data.b.every(id=>beaconIds.includes(id))||new Set(data.b).size!==data.b.length||
    !Number.isSafeInteger(data.p)||!bounded(data.p,1000000000)||!bounded(data.x,1000000000)||!bounded(data.f,100)||
    !(data.d===null||(data.d&&typeof data.d==='object'&&typeof data.d.time==='string'&&data.d.time.length<=50&&
      typeof data.d.text==='string'&&data.d.text.length<=2048))){
    throw new Error('Invalid world snapshot');
  }
  return {v:data.v,s:data.s,i:data.i,b:data.b,d:data.d,p:data.p,x:data.x,f:data.f};
}

export async function encodeWorldSnapshot(data){
  const bytes=new TextEncoder().encode(JSON.stringify(validateWorldSnapshot(data)));
  if(bytes.length>8192)throw new Error('World snapshot is too large');
  const compressed=await transformSnapshot(bytes,true,4500);
  return btoa(String.fromCharCode(...compressed)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}

export async function decodeWorldSnapshot(value){
  if(!value||value.length>6000||!/^[A-Za-z0-9_-]+$/.test(value))throw new Error('Invalid world link');
  const binary=atob(value.replace(/-/g,'+').replace(/_/g,'/'));
  const compressed=Uint8Array.from(binary,char=>char.charCodeAt(0));
  const bytes=await transformSnapshot(compressed,false,8192);
  return validateWorldSnapshot(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
}

export function createWorldStore(){
  const data=new Map();
  return {
    get length(){return data.size},
    key:index=>Array.from(data.keys())[index]??null,
    getItem:key=>data.has(String(key))?data.get(String(key)):null,
    setItem:(key,value)=>data.set(String(key),String(value)),
    removeItem:key=>data.delete(String(key))
  };
}

export function temporaryWorldStorage(snapshot){
  const storage=createWorldStore();
  storage.setItem('underpassNeeds',JSON.stringify(Object.fromEntries(
    ['energy','fullness','wonder','joy','calm'].map((key,index)=>[key,snapshot.s[index]]))));
  storage.setItem('underpassAlienIdentity',JSON.stringify({displayName:snapshot.i[0],trueNameDiscovered:snapshot.i[1]}));
  storage.setItem('underpassAlienMemory',JSON.stringify({familiarity:snapshot.f,learned:[],
    fragments:snapshot.i[1]?['blip-identity']:[],milestones:[]}));
  storage.setItem('underpassAlienBeacons',JSON.stringify({found:snapshot.b}));
  storage.setItem('underpassDiary',migrateRetiredMusicValue('underpassDiary',JSON.stringify(snapshot.d?[snapshot.d]:[])));
  storage.setItem('underpassShopState',JSON.stringify({pence:snapshot.p}));
  return storage;
}
