import * as T from './vendor/three.module.min.js';

// One continuous cloth surface. The sculpt and its articulated grip share
// triangles down to the finger webs. See art-tools/sculpt-glove.py.
let loading;
export function decodeGlove(buffer){
  const [count,indices]=new Uint32Array(buffer,0,2);
  if(!count||!indices||indices%3||count>65535||8+14*count+2*indices!==buffer.byteLength)
    throw Error('Invalid glove mesh');
  const src=new Int16Array(buffer,8,count*7);
  const index=new T.BufferAttribute(new Uint16Array(buffer,8+14*count,indices),1);
  const rest=new Float32Array(count*3),grip=new Float32Array(count*3);
  const colors=new Float32Array(count*3),uv=new Float32Array(count*2);
  for(let i=0;i<count;i++){
    const v=i*7,j=i*3;
    const ao=src[v+6]/26000;
    // Very subtle reflected felt color near the contact side of the glove.
    const bounce=Math.max(0,1-src[v+2]/3800);
    for(let k=0;k<3;k++){
      rest[j+k]=src[v+k]/16384;
      grip[j+k]=rest[j+k]+src[v+3+k]/16384;
      colors[j+k]=ao;
    }
    colors[j]*=1-.107*bounce;
    colors[j+2]*=1-.052*bounce;
    uv[2*i]=rest[j]*.91;
    uv[2*i+1]=(rest[j+1]+rest[j+2]*.17)*.91;
  }
  const pose=vertices=>{
    const g=new T.BufferGeometry();
    g.setIndex(index);
    g.setAttribute('position',new T.BufferAttribute(vertices,3));
    g.computeVertexNormals();
    return g;
  };
  const mesh=pose(rest),closed=pose(grip);
  mesh.setAttribute('color',new T.BufferAttribute(colors,3));
  mesh.setAttribute('uv',new T.BufferAttribute(uv,2));
  // With only one alternate pose we can interpolate in two vertex attributes.
  // This avoids large floating-point texture arrays on mobile GPUs.
  mesh.setAttribute('gripPosition',closed.attributes.position);
  mesh.setAttribute('gripNormal',closed.attributes.normal);
  mesh.computeBoundingSphere();
  closed.computeBoundingSphere();
  mesh.boundingSphere.union(closed.boundingSphere);
  return mesh;
}
export function prepareDealer(){
  if(!loading){
    loading=fetch(new URL('./glove.bin',import.meta.url)).then(r=>{
      if(!r.ok)throw Error('Glove asset unavailable');
      return r.arrayBuffer();
    }).then(decodeGlove).catch(()=>{
      // A failed cosmetic download never blocks a move or the card animation.
      loading=null;
      return null;
    });
  }
  return loading;
}

function textile(dark=false){
  const size=192,data=new Uint8Array(size*size*4);
  let seed=123;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    seed=(1664525*seed+1013904223)>>>0;
    const fibers=(seed/4294967296-.5)*(dark?40:15);
    const thread=(x+y)%4?0:dark?-25:-10;
    const stripe=dark&&x%16<2?28:0;
    const value=Math.min(255,Math.round((dark?215:246)+fibers+thread+stripe));
    const i=4*(y*size+x);
    data[i]=data[i+1]=data[i+2]=value;data[i+3]=255;
  }
  const map=new T.DataTexture(data,size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.needsUpdate=true;return map;
}

// Each transverse section is [height, half width, half depth, fold depth].
// Broken horizontal creases across the outer wrist soften the sleeve profile.
function tailoring(sections,material,pleats=false){
  const n=64,positions=[],uv=[],colors=[],triangles=[];
  const profile=new T.CatmullRomCurve3(sections.map(([y,w,d])=>new T.Vector3(w,y,d)));
  const rings=profile.getPoints((sections.length-1)*5);
  for(const [j,{x:w,y,z:d}] of rings.entries()){
    const q=j/5,k=Math.min(sections.length-2,Math.floor(q));
    const folds=T.MathUtils.lerp(sections[k][3]||0,sections[k+1][3]||0,q-k);
    for(let i=0;i<=n;i++){
      const t=i*2*Math.PI/n;
      const s=Math.sin(t),c=Math.cos(t);
      const ripple=.34*Math.sin(t*5+y*2)+.35*Math.cos(t*8-y*1.1)+.31*Math.sin(t*12-y*3);
      const drape=pleats?folds*ripple:0;
      const wr=pleats?Math.max(0,1-Math.abs(y-2.18)/.54):0;
      const crease=wr*Math.sin(22*y+t*3+s*4.6);
      const offset=y+(.015*s-.042*c)+.24*drape;
      const x=w*c+drape*c+.013*Math.sin(y*4);
      const z=.213+d*s+drape*s+.019*crease;
      positions.push(x,offset,z);
      const ao=1+crease*.1+drape*3.6-(pleats?.22*Math.exp(-Math.abs(y-1.67)*18):0);
      colors.push(ao,ao,ao);
      uv.push(i/n*2,offset);
      if(i<n&&j){
        const a=(j-1)*(n+1)+i,b=a+n+1;
        triangles.push(a,b,a+1,a+1,b,b+1);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(triangles);
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return new T.Mesh(geo,material);
}

function jacket(){
  const tail=new T.Group();
  const wool=textile(true);
  const fabric=new T.MeshStandardMaterial({color:0x25303d,roughness:.92,map:wool,bumpMap:wool,bumpScale:.003,vertexColors:true});
  const ivory=new T.MeshStandardMaterial({color:0xcac8bd,roughness:.79,map:textile(),vertexColors:true});
  const piping=new T.MeshStandardMaterial({color:0x9e9d93,roughness:.68});
  const gold=new T.MeshStandardMaterial({color:0xeeb968,roughness:.32,metalness:.45});
  const onyx=new T.MeshStandardMaterial({color:0x142122,roughness:.49});
  tail.add(tailoring([
    [1.47,.257,.148],[1.47,.278,.159],[1.48,.292,.17],[1.50,.294,.173],
    [1.59,.304,.174],[1.69,.317,.18],[1.73,.306,.167]
  ],ivory));
  for(const y of [1.497,1.514]){
    tail.add(tailoring([[y,.295,.174],[y+.005,.296,.175]],piping));
  }
  tail.add(tailoring([
    [1.655,.29,.165],[1.658,.345,.192],[1.673,.36,.213],[1.717,.361,.223,.009],
    [1.803,.355,.214,.015],[1.916,.365,.229,.035],[2.06,.388,.232,.048],
    [2.15,.38,.238,.054],[2.29,.399,.25,.052],[2.52,.407,.268,.035],
    [2.94,.43,.277,.022],[3.6,.467,.31,.018],[5.2,.50,.32,.012],[10,.58,.37,.008]
  ],fabric,true));
  const button=new T.Group();
  button.position.set(.145,1.568,.371);
  button.rotation.y=.31;
  const bezel=new T.Mesh(new T.CylinderGeometry(.06,.062,.024,32),gold);
  bezel.rotation.x=Math.PI/2;
  const inset=new T.Mesh(new T.CylinderGeometry(.046,.05,.014,32),onyx);
  inset.rotation.x=Math.PI/2;inset.position.z=.015;
  const seal=new T.Mesh(new T.OctahedronGeometry(.03),gold);
  seal.scale.set(.72,1,.4);seal.position.z=.022;
  button.add(bezel,inset,seal);tail.add(button);
  return tail;
}

// Project the real finger outline onto the felt and the cards. A tight contact
// shadow around the pads blends into a softer shadow under the raised palm.
function shadowMap(position){
  const source=document.createElement('canvas'),target=document.createElement('canvas');
  const w=source.width=target.width=256,h=source.height=target.height=512;
  const a=source.getContext('2d'),b=target.getContext('2d');
  const mask=a.createImageData(w,h);
  for(let i=0;i<position.count;i++){
    const x=Math.round(128+128*position.getX(i)),y=Math.round(455-128*position.getY(i));
    for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)mask.data[4*((y+j)*w+x+k)+3]=255;
  }
  a.putImageData(mask,0,0);
  a.beginPath();a.moveTo(64,0);a.lineTo(86,264);a.lineTo(170,264);a.lineTo(192,0);a.fill();
  b.filter='blur(8px)';b.globalAlpha=.42;b.drawImage(source,7,11);
  b.filter='blur(2px)';b.globalAlpha=.28;b.drawImage(source,2,3);
  b.filter='none';
  const tint=b.createLinearGradient(0,0,0,h);
  tint.addColorStop(0,'#0000');tint.addColorStop(.20,'#0009');tint.addColorStop(.92,'#000');
  b.globalAlpha=1;b.globalCompositeOperation='destination-in';b.fillStyle=tint;b.fillRect(0,0,w,h);
  return new T.CanvasTexture(target);
}

function build(geo){
  const group=new T.Group(),cloth=textile();
  const material=new T.MeshStandardMaterial({
    color:0xbdbcb3,vertexColors:true,roughness:.86,map:cloth,bumpMap:cloth,bumpScale:.003
  });
  const pressure={value:0};
  material.onBeforeCompile=shader=>{
    shader.uniforms.pressure=pressure;
    shader.vertexShader=`attribute vec3 gripPosition, gripNormal;
      uniform float pressure;
      `+shader.vertexShader
        .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        objectNormal=normalize(mix(objectNormal,gripNormal,pressure));`)
        .replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed=mix(transformed,gripPosition,pressure);`);
  };
  material.customProgramCacheKey=()=>'fitted-glove';
  const glove=new T.Mesh(geo,material);
  const arm=new T.Group();arm.add(glove,jacket());group.add(arm);
  const shades=[geo.attributes.position,geo.attributes.gripPosition].map(position=>{
    const m=new T.MeshBasicMaterial({map:shadowMap(position),transparent:true,depthWrite:false});
    const plane=new T.Mesh(new T.PlaneGeometry(2,4),m);
    plane.position.set(0,1.555,0);
    group.add(plane);return plane;
  });
  return {group,pressure,arm,shades};
}

export class Dealer {
  constructor(scene){this.scene=scene}
  async prepare(renderer,camera){
    if(this.hand||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const geometry=await prepareDealer();
    if(!geometry||this.hand)return;
    try{
      // Have the shaders ready before the first fast deal.
      const hand=build(geometry);
      hand.group.visible=false;
      renderer.compile(hand.group,camera,this.scene);
      this.scene.add(hand.group);
      this.hand=hand;
    }catch(error){
      console.warn('Dealer animation unavailable.',error);
    }
  }
  pose(p,h){
    if(!this.hand)return;
    if(!p){
      this.hand.group.visible=false;
      return;
    }
    const {group,pressure,arm,shades}=this.hand;
    const grip=p.grip;
    group.visible=true;
    group.scale.set(p.side*p.size,p.size,p.size);
    group.position.set(p.x,h-p.y,340);
    group.rotation.z=p.angle;
    arm.position.z=175/p.size;
    arm.rotation.set(-.17+.14*grip,.065-.105*grip,0,'ZXY');
    pressure.value=grip;
    for(const [i,plane] of shades.entries()){
      plane.visible=i?grip>0:grip<1;
      plane.material.opacity=(i?grip:1-grip)*(.55+.45*grip);
    }
  }
}
