import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as tick} from 'node:timers/promises';
import {Music} from '../public/play/music.js';

function studio(t){
  const store=new Map([['casinoLite.room','40']]);
  const requests=[],sources=[];
  const ctx={
    currentTime:1,
    destination:{},
    async decodeAudioData(){return {duration:92}},
    createGain(){
      const gain={setTargetAtTime(n){this.value=n}};
      return {gain,connect(){},disconnect(){}};
    },
    createBufferSource(){
      const node={
        connect(){},disconnect(){},
        start(when,position){this.position=position},
        stop(){this.stopped=true;this.onended()}
      };
      sources.push(node);
      return node;
    }
  };
  const mocks={
    document:new EventTarget(),window:new EventTarget(),
    localStorage:{getItem:key=>store.get(key)??null,setItem:(k,v)=>store.set(k,v)},
    async fetch(url){requests.push(url.pathname);return {ok:true,async arrayBuffer(){return new ArrayBuffer(10)}}}
  };
  for(const [key,value] of Object.entries(mocks)){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>{
      if(previous)Object.defineProperty(globalThis,key,previous);
      else delete globalThis[key];
    });
  }
  return {ctx,store,requests,sources,player:new Music()};
}

test('music loads once after interaction, respects volume and does not restart on every hand',async t=>{
  const {player,store,ctx,requests,sources}=studio(t);
  window.dispatchEvent(new Event('pageshow'));
  player.sync(false,ctx);
  assert.equal(requests.length,0);
  player.sync(true,ctx);
  player.sync(true,ctx);
  await tick();
  assert.equal(requests.length,1);
  assert.match(requests[0],/velvet-ace\.mp3$/);
  assert.equal(player.level,30);
  assert.ok(sources[0].loop);
  player.volume(55);
  assert.equal(store.get('casinoLite.room'),'40');
  assert.equal(new Music().level,55);
  player.sync(true,ctx);
  assert.equal(sources.length,1);
  player.volume(0);
  assert.ok(sources[0].stopped);
  new Music().sync(true,ctx);
  assert.equal(requests.length,1);
});

test('hiding and restoring the table preserves the musical position across loops',async t=>{
  const {player,ctx,sources}=studio(t);
  player.sync(true,ctx);
  await tick();
  ctx.currentTime+=99.75;
  document.hidden=true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.ok(sources[0].stopped);
  ctx.currentTime+=33;
  document.hidden=false;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(sources[1].position,7.75);
  window.dispatchEvent(new Event('pagehide'));
  assert.ok(sources[1].stopped);
  player.sync(false,ctx);
  window.dispatchEvent(new Event('pageshow'));
  assert.equal(sources.length,2);
});

test('muting during decode prevents late playback and a failed load does not block gameplay',async t=>{
  const {player,ctx,sources,requests}=studio(t);
  player.sync(true,ctx);
  player.sync(false,ctx);
  await tick();
  assert.equal(sources.length,0);
  player.sync(true,ctx);
  assert.equal(sources.length,1);
  player.sync(false,ctx);
  const offline=new Music();
  ctx.decodeAudioData=async()=>{throw new Error('offline')};
  offline.sync(true,ctx);
  await tick();
  offline.sync(true,ctx);
  assert.equal(requests.length,2);
  assert.equal(sources.length,1);
});
