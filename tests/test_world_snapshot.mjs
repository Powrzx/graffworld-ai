import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { encodeWorldSnapshot,decodeWorldSnapshot,temporaryWorldStorage,createWorldStore } from '../src/world-snapshot.mjs';

const snapshot={
  v:1,s:[11.5,22.3,33.4,44.5,55.6],i:['Étoile 🛸',true],
  b:['billboard-ladder','ufo-crater'],d:{time:'8:42 PM',text:'Tea & stars ☕'},
  p:235,x:4.5,f:30
};

test('compressed links round-trip all snapshot fields and Unicode',async()=>{
  const encoded=await encodeWorldSnapshot(snapshot);
  assert.match(encoded,/^[A-Za-z0-9_-]+$/);
  assert.ok(encoded.length<300);
  assert.deepEqual(await decodeWorldSnapshot(encoded),snapshot);
  assert.deepEqual(await decodeWorldSnapshot(await encodeWorldSnapshot({...snapshot,b:[],d:null})),
    {...snapshot,b:[],d:null});
  const legacy=deflateSync(Buffer.from(JSON.stringify({...snapshot,t:true}))).toString('base64url');
  assert.deepEqual(await decodeWorldSnapshot(legacy),snapshot);
  assert.deepEqual(await decodeWorldSnapshot(await encodeWorldSnapshot({...snapshot,t:true})),snapshot);
});

test('invalid, oversized and malicious snapshots are rejected',async()=>{
  await assert.rejects(encodeWorldSnapshot({...snapshot,b:['ufo-crater','ufo-crater']}),/Invalid world snapshot/);
  await assert.rejects(encodeWorldSnapshot({...snapshot,s:[101,0,0,0,0]}),/Invalid world snapshot/);
  await assert.rejects(decodeWorldSnapshot('!invalid'),/Invalid world link/);
  await assert.rejects(decodeWorldSnapshot('a'.repeat(6001)),/Invalid world link/);
  await assert.rejects(decodeWorldSnapshot(deflateSync(Buffer.alloc(8193,65)).toString('base64url')),/too large/);
});

test('temporary snapshot storage is isolated and seeds saved fields',()=>{
  const shared=temporaryWorldStorage(snapshot),other=temporaryWorldStorage(snapshot);
  assert.deepEqual(JSON.parse(shared.getItem('underpassNeeds')),
    {energy:11.5,fullness:22.3,wonder:33.4,joy:44.5,calm:55.6});
  assert.deepEqual(JSON.parse(shared.getItem('underpassDiary')),[snapshot.d]);
  assert.deepEqual(JSON.parse(shared.getItem('underpassAlienBeacons')).found,snapshot.b);
  assert.equal(shared.getItem('underpassWrongSideTrack'),null);
  const retired=temporaryWorldStorage({...snapshot,d:{time:'8:42 PM',text:'New Track Discovered — Artifacts - Wrong Side of da Tracks (cassette-tape).'}});
  assert.deepEqual(JSON.parse(retired.getItem('underpassDiary')),[]);
  shared.setItem('underpassNeeds','changed');
  shared.removeItem('underpassDiary');
  assert.notEqual(other.getItem('underpassNeeds'),'changed');
  assert.deepEqual(JSON.parse(other.getItem('underpassDiary')),[snapshot.d]);
});

test('ordinary world stores are memory-only and isolated between sessions',()=>{
  const first=createWorldStore(),next=createWorldStore();
  first.setItem('underpassGuestbook','hello');
  first.setItem('underpassNeeds','{}');
  assert.equal(first.length,2);
  assert.equal(next.getItem('underpassGuestbook'),null);
  first.removeItem('underpassNeeds');
  assert.equal(first.key(0),'underpassGuestbook');
});
