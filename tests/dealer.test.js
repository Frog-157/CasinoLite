import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeGlove} from '../public/play/dealer.js';
import {Room} from '../public/play/room.js';
import {Vector3} from '../public/play/vendor/three.module.min.js';

const bytes=readFileSync(new URL('../public/play/glove.bin',import.meta.url));
const data=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);

test('glove remains a single closed surface and no faces reverse during the grip',()=>{
  const mesh=decodeGlove(data);
  const {position,normal,gripPosition,gripNormal,color,uv}=mesh.attributes;
  const count=position.count;
  assert.ok(gripPosition.array.some((v,i)=>Math.abs(v-position.array[i])>.05));
  for(const attribute of [position,normal,gripPosition,gripNormal,color,uv]){
    assert.equal(attribute.count,count);
    assert.ok(attribute.array.every(Number.isFinite));
  }
  const parent=Uint32Array.from({length:count},(_,i)=>i);
  function root(i){
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
    return i;
  }
  const edges=new Map();
  function edge(a,b){
    assert.ok(a<count&&a!==b);
    parent[root(a)]=root(b);
    const key=Math.min(a,b)*count+Math.max(a,b);
    edges.set(key,(edges.get(key)||0)+1);
  }
  const p=new Vector3(),u=new Vector3(),v=new Vector3();
  const first=new Vector3(),last=new Vector3(),middle=new Vector3();
  function face(pose,a,b,c,out){
    p.fromBufferAttribute(pose,a);
    u.fromBufferAttribute(pose,b).sub(p);
    v.fromBufferAttribute(pose,c).sub(p);
    return out.crossVectors(u,v).normalize();
  }
  const mid=position.clone();
  for(let i=0;i<mid.array.length;i++)mid.array[i]=(position.array[i]+gripPosition.array[i])*.5;
  const idx=mesh.index.array;
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2];
    edge(a,b);edge(b,c);edge(c,a);
    face(position,a,b,c,first);
    face(gripPosition,a,b,c,last);
    face(mid,a,b,c,middle);
    assert.ok(first.dot(last)>0&&first.dot(middle)>0&&middle.dot(last)>0);
  }
  assert.ok(parent.every((_,i)=>root(i)===root(0)));
  for(const incidence of edges.values())assert.equal(incidence,2);
});

test('corrupt cosmetic asset is rejected before geometry construction',()=>{
  assert.throws(()=>decodeGlove(data.slice(0,24)),/Invalid glove mesh/);
});

test('ambience follows master mute, volume and tab visibility without autostart',t=>{
  const store=new Map();
  let creations=0;
  const mocks={
    document:new EventTarget(),window:new EventTarget(),
    localStorage:{getItem:key=>store.get(key)??null,setItem:(k,v)=>store.set(k,v)},
    Audio:class{
      constructor(src){this.src=src;this.paused=true;creations++}
      async play(){this.paused=false}
      pause(){this.paused=true}
    }
  };
  for(const [key,value] of Object.entries(mocks)){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>{
      if(previous)Object.defineProperty(globalThis,key,previous);
      else delete globalThis[key];
    });
  }
  const room=new Room();
  window.dispatchEvent(new Event('pageshow'));
  assert.equal(creations,0);
  room.sync(true);
  const track=room.track;
  assert.match(track.src,/card-room\.mp3$/);
  assert.equal(track.loop,true);
  assert.equal(track.paused,false);
  room.sync(false);
  room.volume(35,false);
  assert.equal(track.paused,true);
  room.sync(true);
  assert.equal(track.volume,.35);
  assert.equal(track.paused,false);
  for(const hidden of [true,false]){
    document.hidden=hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(track.paused,hidden);
  }
  room.volume(0,true);
  assert.equal(track.paused,true);
  assert.equal(new Room().level,0);
  assert.equal(creations,1);
});
