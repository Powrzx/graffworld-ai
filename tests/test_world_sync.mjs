import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../src/world-sync.js',import.meta.url));
const {createWorldSync,isOnlineWorld}=await import(`data:text/javascript;base64,${source.toString('base64')}`);
const actorSource=readFileSync(new URL('../src/characters-ai.js',import.meta.url));
const {interpolateWorldActor}=await import(`data:text/javascript;base64,${actorSource.toString('base64')}`);
const artSource=readFileSync(new URL('../src/blip-graffiti-studio.js',import.meta.url));
const {captureSharedGraffiti}=await import(`data:text/javascript;base64,${artSource.toString('base64')}`);

function fakeRoom(initial={walls:{},values:{}}){
  const channels=new Set(),messages=[],writes=[],timers=new Map();
  let nextTimer=0,data=structuredClone(initial);
  function presence(){
    const result={};
    for(const channel of channels)if(channel.presence)result[channel.presence.id]=[channel.presence];
    return result;
  }
  function updatePresence(){
    for(const channel of channels)channel.handlers.get('presence:sync')?.();
  }
  function createClient(url,key,options){
    assert.match(url,/\.supabase\.co$/);assert.match(key,/^sb_publishable_/);
    assert.equal(options.auth.persistSession,false);
    return {
      channel(name,options){
        assert.equal(name,'last-stop-somewhere');assert.equal(options.config.broadcast.ack,true);
        const channel={handlers:new Map(),presence:null,
          on(type,filter,fn){this.handlers.set(`${type}:${filter.event}`,fn);return this},
          subscribe(fn){channels.add(this);fn('SUBSCRIBED');return this},
          async track(value){this.presence=value;updatePresence();return 'ok'},
          async untrack(){this.presence=null;updatePresence();return 'ok'},
          presenceState:presence,
          async send(message){
            messages.push(message);
            for(const other of channels)if(other!==this){
              other.handlers.get(`broadcast:${message.event}`)?.({payload:structuredClone(message.payload)});
            }
            return 'ok';
          }};
        return channel;
      },
      from(){
        return {
          select(){return {eq(){return {async single(){return {data:{data:structuredClone(data)},error:null}}}}}},
          update(update){return {eq(){return {select(){return {async single(){
            data=structuredClone(update.data);writes.push(data);return {data:{id:'main'},error:null};
          }}}}}}}
        };
      },
      async removeChannel(channel){channels.delete(channel);updatePresence()}
    };
  }
  function disconnect(channel){channels.delete(channel);updatePresence()}
  function setTimer(fn,delay){const id=++nextTimer;timers.set(id,{fn,delay});return id}
  function clearTimer(id){timers.delete(id)}
  function runSaves(){
    for(const [id,timer] of [...timers])if(timer.delay===5000){timers.delete(id);timer.fn()}
  }
  return{createClient,channels,messages,writes,disconnect,setTimer,clearTimer,runSaves};
}

function peer(room,id,joinedAt){
  const values=[],walls=[],poses=[],statuses=[],errors=[];let sequence=0;
  const sync=createWorldSync({createClient:room.createClient,now:()=>typeof joinedAt==='function'?joinedAt():joinedAt,
    makeId:()=>`${id}-${++sequence}`,
    setTimer:room.setTimer,clearTimer:room.clearTimer,
    onValue:(...args)=>values.push(args),onWall:(...args)=>walls.push(args),onPose:pose=>poses.push(pose),
    onStatus:status=>statuses.push(status),onError:error=>errors.push(error)});
  return{sync,values,walls,poses,statuses,errors};
}
const settle=async()=>{for(let i=0;i<100;i++)await Promise.resolve()};

test('only public HTTP pages without a local save API enter online mode',()=>{
  assert.equal(isOnlineWorld({protocol:'https:',hostname:'powrzx.github.io'}),true);
  assert.equal(isOnlineWorld({protocol:'http:',hostname:'localhost'}),false);
  assert.equal(isOnlineWorld({protocol:'http:',hostname:'127.0.0.1'}),false);
  assert.equal(isOnlineWorld({protocol:'http:',hostname:'192.168.1.3'},true),false);
  assert.equal(isOnlineWorld({protocol:'file:',hostname:''}),false);
});

test('presence elects earliest client, replicates state and poses, saves, and fails over',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  await host.sync.start();host.sync.activate();
  await guest.sync.start();guest.sync.activate();await settle();
  assert.equal(host.sync.isHost(),true);assert.equal(guest.sync.isGuest(),true);
  const image=`data:image/webp;base64,${'a'.repeat(130000)}`;
  guest.sync.setWall('east',image);
  guest.sync.setValue('underpassGuestbook','[{"name":"A","message":"Hello"}]');
  guest.sync.setValue('underpassGeminiKey','must-not-leak');
  guest.sync.setValue('underpassNeeds','{"energy":0}');
  const cat={x:0,y:0,z:0,yaw:0,bubble:null};
  host.sync.sendPose({blip:{x:1,y:2,z:3,yaw:0,bubble:null},cats:{Binx:cat,Chip:cat}});
  guest.sync.sendPose({blip:{x:9}});
  await settle();
  assert.deepEqual(host.walls,[['east',image]]);
  assert.deepEqual(host.values,[['underpassGuestbook','[{"name":"A","message":"Hello"}]']]);
  assert.equal(guest.poses.length,1);assert.equal(guest.poses[0].blip.x,1);
  assert.equal(room.messages.some(message=>JSON.stringify(message).includes('must-not-leak')),false);
  assert.ok(room.messages.filter(message=>message.event==='wall').length>=3);
  room.runSaves();await settle();
  assert.equal(room.writes.at(-1).walls.east,image);
  assert.equal(room.writes.at(-1).values.underpassGuestbook,'[{"name":"A","message":"Hello"}]');
  assert.deepEqual(guest.walls,[['east',image]]);
  room.disconnect([...room.channels][0]);await settle();
  assert.equal(guest.sync.isHost(),true);
  room.runSaves();await settle();
  assert.equal(room.writes.at(-1).walls.east,image);
  assert.deepEqual(host.errors,[]);assert.deepEqual(guest.errors,[]);
});

test('a late joiner receives the host’s unsaved wall and values',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),guest=peer(room,'guest',200);
  await host.sync.start();host.sync.activate();
  const image='data:image/webp;base64,latest';
  host.sync.setWall('west',image);host.sync.setValue('underpassBoomboxTrack','mute');
  await settle();
  await guest.sync.start();guest.sync.activate();await settle();
  assert.deepEqual(guest.walls,[['west',image]]);
  assert.deepEqual(guest.values,[['underpassBoomboxTrack','mute']]);
});

test('host merges simultaneous guestbook posts and orders competing wall snapshots',async()=>{
  const room=fakeRoom(),host=peer(room,'host',100),first=peer(room,'first',200),second=peer(room,'second',300);
  for(const client of [host,first,second]){await client.sync.start();client.sync.activate()}
  await settle();
  first.sync.setValue('underpassGuestbook',JSON.stringify([{id:'first-entry',name:'A',message:'Hi'}]));
  second.sync.setValue('underpassGuestbook',JSON.stringify([{id:'second-entry',name:'B',message:'Hi'}]));
  first.sync.setWall('east','data:image/webp;base64,first');
  second.sync.setWall('east','data:image/webp;base64,second');
  await settle();
  const guestbooks=[host,first,second].map(client=>JSON.parse(client.values.filter(([name])=>name==='underpassGuestbook').at(-1)[1]));
  for(const entries of guestbooks)assert.deepEqual(entries.map(entry=>entry.id),['first-entry','second-entry']);
  const latest=[host,first,second].map(client=>client.walls.at(-1)[1]);
  assert.deepEqual(latest,['data:image/webp;base64,second','data:image/webp;base64,second','data:image/webp;base64,second']);
});

test('a guest submits only its new guestbook entry, not its stale history',async()=>{
  const entries=Array.from({length:40},(_,i)=>({id:`entry-${i}`,name:'A',message:'Hi'}));
  const room=fakeRoom({walls:{},values:{underpassGuestbook:JSON.stringify(entries)}}),
    host=peer(room,'host',100),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  host.sync.setValue('underpassGuestbook',JSON.stringify([...entries.slice(1),{id:'new-host',name:'B',message:'Hi'}]));
  guest.sync.setValue('underpassGuestbook',JSON.stringify([...entries.slice(1),{id:'new-guest',name:'C',message:'Hi'}]));
  await settle();
  const result=JSON.parse(host.values.filter(([name])=>name==='underpassGuestbook').at(-1)[1]);
  assert.deepEqual(result.map(entry=>entry.id),[...entries.slice(2).map(entry=>entry.id),'new-host','new-guest']);
});

test('a hidden host saves pending changes and yields to a visible peer',async()=>{
  let time=100;
  const room=fakeRoom(),host=peer(room,'host',()=>time),guest=peer(room,'guest',200);
  for(const client of [host,guest]){await client.sync.start();client.sync.activate()}
  host.sync.setValue('underpassBoomboxTrack','mute');
  await host.sync.setActive(false);
  assert.equal(guest.sync.isHost(),true);
  assert.equal(room.writes.at(-1).values.underpassBoomboxTrack,'mute');
  time=300;
  await host.sync.setActive(true);await settle();
  assert.equal(guest.sync.isHost(),true);
  assert.equal(host.sync.isGuest(),true);
  assert.deepEqual(host.errors,[]);
});

test('saving shared fields preserves unrelated data already present in the row',async()=>{
  const room=fakeRoom({other:{keep:true},walls:{},values:{anotherFeature:'private'}}),host=peer(room,'host',100);
  const initial=await host.sync.start();host.sync.activate();
  assert.equal(initial.values.anotherFeature,undefined);
  host.sync.setValue('underpassBoomboxTrack','mute');room.runSaves();await settle();
  assert.deepEqual(room.writes.at(-1).other,{keep:true});
  assert.equal(room.writes.at(-1).values.anotherFeature,'private');
  assert.equal(room.messages.some(message=>JSON.stringify(message).includes('private')),false);
});

test('a saved private API key prevents joining and is never rebroadcast or overwritten',async()=>{
  const room=fakeRoom({walls:{},values:{underpassGeminiKey:'private'}}),host=peer(room,'host',100);
  await assert.rejects(host.sync.start(),/private key/);
  assert.equal(room.messages.length,0);assert.equal(room.writes.length,0);
});

test('a denied save is reported and retried instead of being treated as successful',async()=>{
  const room=fakeRoom(),baseCreateClient=room.createClient;
  room.createClient=(...args)=>{
    const client=baseCreateClient(...args),baseFrom=client.from;
    client.from=(...fromArgs)=>{
      const table=baseFrom(...fromArgs);
      table.update=()=>({eq:()=>({select:()=>({single:async()=>({data:null,error:new Error('RLS denied update')})})})});
      return table;
    };
    return client;
  };
  const host=peer(room,'host',100),previousError=console.error;
  console.error=()=>{};
  try{
    await host.sync.start();host.sync.activate();
    host.sync.setValue('underpassBoomboxTrack','mute');
    room.runSaves();await settle();
    assert.match(host.errors[0].message,/RLS denied/);
    room.runSaves();await settle();
    assert.equal(host.errors.length,2);
  }finally{console.error=previousError}
});

test('remote actors interpolate along the shortest rotation and reject invalid positions',()=>{
  const actor={position:{x:0,y:0,z:0},rotation:{y:Math.PI-.1}};
  assert.equal(interpolateWorldActor(actor,{x:10,y:2,z:-3,yaw:-Math.PI+.1},.1),true);
  assert.ok(actor.position.x>0&&actor.position.x<10);
  assert.ok(actor.rotation.y>Math.PI-.1);
  assert.equal(interpolateWorldActor(actor,{x:NaN,y:0,z:0,yaw:0},.1),false);
});

test('shared graffiti requests WebP and reports unsupported encoders',()=>{
  assert.equal(captureSharedGraffiti({toDataURL:(type,quality)=>{
    assert.equal(type,'image/webp');assert.equal(quality,.8);return 'data:image/webp;base64,test';
  }}),'data:image/webp;base64,test');
  assert.throws(()=>captureSharedGraffiti({toDataURL:()=> 'data:image/png;base64,test'}),/WebP/);
});
