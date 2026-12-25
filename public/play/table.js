import * as THREE from './vendor/three.module.min.js';
import {cardSurface, chipSurface, sideSurface, colors, surface} from './art.js';
import {geometry, drawFelt, clamp} from './felt.js';

import {Dealer} from './dealer.js';

const pi = Math.PI;
const mix = (a,b,t)=>a+(b-a)*t;
const poses = ['x','y','z','w','tilt','roll','flip','lift'];
const blend = (a,b,t)=>Object.fromEntries(poses.map(k=>[k,mix(a[k],b[k],t)]));

function bankLayout(g) {
  const {x,y,size:s}=g.bank;
  const a=.66, gain = Math.sin(a)*s*.091;
  const all = [[-.33,-.1,14,100,-.18],[.72,.02,10,25,.18],[-1.02,.61,8,5,-.14],[.04,.73,5,10,.1],[1.04,.88,1,5,.38]];
  return all.map(([u,v,n,val,roll])=>({x:x+s*u,y:y+s*(v+.23),w:s,tilt:a,roll,n,val,gain}));
}

function placements(g,state) {
  const result = new Map();
  if (!state) return result;
  if(state.phase==='ready'){
    const w=Math.min(g.h*.21,g.w*.24,232);
    const cards=[{id:'crestK',rank:'K',suit:'H'},{id:'crestA',rank:'A',suit:'S'}];
    cards.forEach((card,i)=>{
      const k=i?1:-1;
      result.set(card.id,{card,x:g.w*.5+k*w*.337,y:g.h*.242+(i?.018:0)*w,w,
        tilt:.19,roll:k*.217,flip:0,z:i*32,lift:0});
    });
    return result;
  }
  const two=state.hands.length>1;
  function fan(cards,house,handIndex) {
    const loc = house?g.dealer:g.you;
    const split = !house && two;
    const {w,h}=g;
    const center = w*.5 + (split?(handIndex?1:-1)*Math.min(w*.235,loc.w*1.4):0);
    const num=cards.length;
    const free = w - 2*(g.bank.x + g.bank.size*1.69);
    const bound = split ? Math.min(w*.44,loc.w*2.65) : house ? free : w*.88;
    // Preserve enough of every corner to see the indices, even after a long draw.
    const width = Math.min(loc.w*(split?.92:1),bound/(1.12+.248*(num-1)));
    const step = Math.min(width*(num>3?.57:(house?.86:.864)),(bound-width*1.08)/Math.max(1,num-1));
    const factor = num===2 ? (house ? .062:.084) : Math.min(.053,.22/num);
    cards.forEach((card,i) => {
      const k=i-(num-1)*.5, roll=num===1?-.02:2*k*factor;
      const y=loc.y+width*(Math.abs(k)*.022+(i%2)*.017);
      result.set(card.id,{
        card, x:center+k*step, y, w:width, tilt:loc.angle, roll,
        won:!house && state.result?.net>0 && state.hands[handIndex].profit>0,
        flip:house && state.hidden && i===1?pi:0,
        z:i*4+Math.tan(loc.angle)*(y-loc.y),lift:0, muted:split && state.phase==='turn' && handIndex!==state.active
      });
    });
  }
  fan(state.dealer,true,0);
  state.hands.forEach((hand,index)=>fan(hand.cards,false,index));
  return result;
}
function deckStart(g) {
  const {x,y,w,angle}=g.deck;
  return {x,y:y-w*.185,z:140,w,tilt:angle,roll:.235,flip:pi,lift:0};
}
function cardGeo() {
  const w=.5,h=.7,r=.052;
  const shape = new THREE.Shape();
  shape.moveTo(-w+r,-h); shape.lineTo(w-r,-h);
  shape.quadraticCurveTo(w,-h,w,-h+r);shape.lineTo(w,h-r);
  shape.quadraticCurveTo(w,h,w-r,h);shape.lineTo(-w+r,h);
  shape.quadraticCurveTo(-w,h,-w,h-r);shape.lineTo(-w,-h+r);
  shape.quadraticCurveTo(-w,-h,-w+r,-h);
  const geom=new THREE.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false,curveSegments:7});
  const {position,uv,normal} = geom.attributes;
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    if(Math.abs(normal.getZ(i))>.8) uv.setXY(i,x+.5,y/1.4+.5);
    else uv.setXY(i,x+.5,z);
    position.setZ(i,z-1);
  }
  // Use a separate back material, with the texture facing towards the viewer.
  const faces=geom.groups[0].count;
  geom.groups[0].count=faces/2;
  geom.addGroup(faces/2,faces/2,2);
  return geom;
}
function deckSide() {
  const c=surface(512,256);
  c.fillStyle='#f9f2de'; c.fillRect(0,0,512,256);
  for(let j=0;j<256;j+=18){
    c.fillStyle='#716961';c.fillRect(0,j,512,4);
    c.fillStyle='#cbc3b5';c.fillRect(0,j+4,512,5);
    c.fillStyle='#fff';c.fillRect(0,j+15,512,3);
  }
  const shade=c.createLinearGradient(0,0,0,256);
  shade.addColorStop(0,'#18170b00');shade.addColorStop(1,'#190e0288');
  c.fillStyle=shade;c.fillRect(0,0,512,256);
  return c.canvas;
}
function contactMap(){
  const c=surface(340,440);
  for(let i=0;i<3;i++){
    c.shadowColor='#000000ae';c.shadowBlur=11;c.shadowOffsetY=4;c.fillStyle='#000000';
    c.beginPath();c.roundRect(45,45,250,350,13);c.fill();
  }
  return c.canvas;
}

class ThreeTable {
  constructor(canvas,context) {
    this.renderer = new THREE.WebGLRenderer({canvas,context,alpha:true,antialias:true,powerPreference:'low-power'});
    this.renderer.setClearColor(0,0);

    this.scene = new THREE.Scene();
    this.dealer=new Dealer(this.scene);
    this.camera = new THREE.OrthographicCamera(0,1,1,0,1,3500);
    this.camera.position.z=1500;
    this.scene.add(new THREE.AmbientLight(0xffffff,1.75));
    const fill=new THREE.DirectionalLight(0xfff7ec,2.25);
    fill.position.set(-3,2,6);this.scene.add(fill);
    this.materials=new Map();this.cards=new Map();
    this.block=cardGeo();
    this.coin=new THREE.CircleGeometry(.5,64);
    this.edge=new THREE.CylinderGeometry(.5,.5,.094,64,1,true);
    this.plane=new THREE.PlaneGeometry(1.36,1.76);
    this.paper=this.material(deckSide(),true);
    this.back=this.material(cardSurface(null));
    this.shade = new THREE.MeshBasicMaterial({map:this.texture(contactMap()),transparent:true,depthWrite:false,opacity:.34});
    this.slimEdge = new THREE.MeshBasicMaterial({color:0xc8bfae});
  }
  texture(source) {
    const tex = new THREE.CanvasTexture(source);
    tex.colorSpace=THREE.SRGBColorSpace;
    tex.anisotropy=Math.min(4,this.renderer.capabilities.getMaxAnisotropy());
    return tex;
  }
  material(source,lit=false) {
    if (!this.materials.has(source)) {
      const props={map:this.texture(source)};
      this.materials.set(source,lit?new THREE.MeshLambertMaterial(props):new THREE.MeshBasicMaterial(props));
    }
    return this.materials.get(source);
  }
  place(item,p,z=0){
    item.position.set(p.x,this.g.h-p.y,z);
    item.rotation.set(-p.tilt,0,-p.roll,'XYZ');
    item.scale.setScalar(p.w);
  }
  resize(g,stacks){
    this.g=g;
    this.back=this.material(cardSurface(null));
    const dpr = Math.min(g.lite?1:2.25, Math.max(devicePixelRatio,1.25),Math.sqrt(5200000/(g.w*g.h)));
    this.renderer.setDrawingBufferSize(g.w,g.h,dpr);
    this.camera.right=g.w;this.camera.top=g.h;this.camera.updateProjectionMatrix();
    if(!g.lite)this.dealer.prepare(this.renderer,this.camera);
    if(this.props){
      this.props.traverse(m=>{if(m.isInstancedMesh)m.dispose()});
      this.scene.remove(this.props);
    }
    const props=this.props=new THREE.Group();this.scene.add(props);
    const deck=new THREE.Group();
    this.place(deck,{...g.deck,tilt:g.deck.angle,roll:.235},-280);
    for (let i=0;i<4;i++) {
      const block=new THREE.Mesh(this.block,[this.back,this.paper,this.back]);
      block.scale.z=i===0?.327:.016;
      block.rotation.z=[0,-.009,.014,-.018][i];
      block.position.z=.327+i*.016;
      deck.add(block);
    }
    props.add(deck);
    for(const s of stacks) {
      const group=new THREE.Group();
      this.place(group,s,-290+(s.y-g.bank.y)*Math.tan(s.tilt));
      const side=this.material(sideSurface(s.val),true),face=this.material(chipSurface(s.val));
      // Batch each static pile into two draws, independent of stack height.
      const sides=new THREE.InstancedMesh(this.edge,side,s.n);
      const faces=new THREE.InstancedMesh(this.coin,face,s.n);
      const pose=new THREE.Object3D();
      for(let i=0;i<s.n;i++){
        const angle=i===s.n-1?0:.055*Math.sin(i*3)+.024*i;
        pose.position.set(Math.sin(i*4)*.007,Math.cos(i*3)*.005,(i+.5)*.091);
        pose.rotation.set(pi/2,0,angle,'ZXY');
        pose.updateMatrix();sides.setMatrixAt(i,pose.matrix);
        pose.position.z+=.047;pose.rotation.x=0;
        pose.updateMatrix();faces.setMatrixAt(i,pose.matrix);
      }
      group.add(sides,faces);
      props.add(group);
    }
  }
  draw(frame,hand){
    this.dealer.pose(hand,this.g.h);
    for(const [key,item] of this.cards) {
      if(!frame.has(key)){
        this.scene.remove(item);
        item.children[0].material[2].dispose();this.cards.delete(key);
      }
    }
    for(const [key,p] of frame) {
      let item=this.cards.get(key);
      const source=this.material(cardSurface(p.card));
      if(!item) {
        item=new THREE.Group();
        const face=source.clone();
        const sweep={value:-1};
        item.userData.sweep=sweep;
        // A narrow reflected strip of light moves across the varnish as it turns.
        face.onBeforeCompile=shader=>{
          shader.uniforms.uSweep=sweep;
          shader.fragmentShader='uniform float uSweep;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
            float distanceToLight = abs(vMapUv.x + 0.32 * vMapUv.y - uSweep);
            float glint = 1. - smoothstep(0.0,0.19,distanceToLight);
            outgoingLight += vec3(0.19,0.165,0.115) * glint * glint;
            #include <opaque_fragment>
          `);
        };
        face.customProgramCacheKey=()=>'card-varnish';
        const paper=new THREE.Mesh(this.block,[this.back,this.slimEdge,face]);
        const contact=new THREE.Mesh(this.plane,this.shade);contact.position.z=-.017;
        item.add(paper,contact);this.cards.set(key,item);this.scene.add(item);
      }
      this.place(item,p,p.z+p.lift);
      const paper=item.children[0];paper.scale.z=clamp(1.5/p.w,.008,.018);
      // The hidden mesh initially has the back texture on both sides.
      // Only a committed reveal supplies a face. Slots repeat across rounds.
      if(paper.material[2].map!==source.map) paper.material[2].map=source.map;
      paper.material[0]=this.back;
      item.userData.sweep.value=p.lift>0&&!this.g.lite?1.62-2.1*p.flip/pi:-1;
      paper.rotation.y=p.flip;
      paper.material[2].color.setScalar((p.muted?.70:1)*(.995-.28*Math.abs(Math.sin(p.flip))));
      item.children[1].visible=p.lift<3 && p.flip<.1;
    }
    this.renderer.render(this.scene,this.camera);
  }
}

function onMat(c,p,draw) {
  c.save();c.translate(p.x,p.y);c.scale(1,Math.cos(p.tilt));c.rotate(p.roll);
  draw();c.restore();
}
function projectedCard(c,p) {
  const w=p.w;
  onMat(c,p,()=>{
    c.scale(Math.max(.013,Math.abs(Math.cos(p.flip))),1);
    c.beginPath();c.roundRect(-w*.5,-w*.7,w,w*1.4,w*.052);
    c.shadowColor='#08181485';c.shadowOffsetY=3;c.shadowBlur=8;
    c.fillStyle='#d9cdbb';c.fill();c.shadowBlur=0;c.shadowOffsetY=0;c.clip();
    c.drawImage(cardSurface(p.flip>pi/2?null:p.card),-w*.5,-w*.7,w,w*1.4);
    if(p.muted){c.fillStyle='#1420193a';c.fillRect(-w,-w,w*2,w*2)}
  });
}
function fallbackProps(c,g,stacks) {
  c.save();
  for (const s of stacks) {
    const w=s.w;
    for (let i=0;i<s.n;i++) {
      const y=s.y-i*s.gain;
      const roll=s.roll+(i+1===s.n?0:Math.sin(i*3)*.12);
      for (const t of [0,.46,.92]) {
        onMat(c,{...s,y:y-s.gain*t,roll},()=>{
          c.beginPath();c.arc(0,0,w*.496,0,2*pi);c.clip();
          c.drawImage(chipSurface(s.val),-w/2,-w/2,w,w);
          if (t<.9) {c.fillStyle=t?'#0805124c':colors[s.val][2]+'c9';c.fillRect(-w,-w,w*2,w*2)}
        });
      }
    }
  }
  for(let i=0;i<24;i++) {
    const {w,x,y,angle}=g.deck;
    onMat(c,{x,y:y-w*.0083*i,tilt:angle,roll:i===23?.25:.235},()=>{
      c.beginPath();c.roundRect(-w*.5,-w*.7,w,w*1.4,w*.052);
      c.fillStyle=i%2===0?'#948f83':'#f0e8d7';c.fill();
      if(i===23){c.clip();c.drawImage(cardSurface(null),-w*.5,-w*.7,w,w*1.4)}
    });
  }
  c.restore();
}
function shadow(c,p,coin=false,prop=false) {
  const w=p.w;
  for(const scale of [1,.26]) {
    const depth=scale*(w*(prop?.22:.10)+(p.lift||0)*.4);
    // Draw outside the clipped canvas, leaving only the shadow.
    const shift=2*c.canvas.width;
    const dpi=c.getTransform().a;
    c.save();c.translate(p.x-shift/dpi,p.y);
    c.shadowOffsetX=shift+depth*dpi*.24;c.shadowOffsetY=depth*dpi*.58;
    c.shadowBlur=depth*dpi*1.12;c.shadowColor=prop?'#000e0ccc':'#00160ee0';
    c.scale(1,Math.cos(p.tilt));c.rotate(p.roll);
    c.beginPath();
    if(coin)c.arc(0,0,w*.501,0,2*pi);
    else{
      const width=w*Math.max(.05,Math.abs(Math.cos(p.flip||0)));
      c.roundRect(-width/2,-w*.7,width,w*1.4,w*.055)
    }
    c.fillStyle='#04110c';c.fill();c.restore();
  }
}

export class Table {
  constructor(region,showLabels) {
    this.region=region;this.showLabels=showLabels;
    this.felt=region.querySelector('#felt');this.shadows=region.querySelector('#shadows');
    const canvas=region.querySelector('#scene');
    try {
      const ctx=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
      if (ctx) this.webgl=new ThreeTable(canvas,ctx);
    } catch(e) { console.warn('Using a canvas table.', e); }
    if(!this.webgl) { canvas.hidden=true; }
    this.frame=new Map();
    this.outcome=false;this.home=false;
    this.split=false;
    this.resize();
    this.observer=new ResizeObserver(()=>{if(region.clientWidth!==this.g.w||region.clientHeight!==this.g.h)this.resize()});this.observer.observe(region);
    canvas.addEventListener('webglcontextrestored',()=>this.resize());
  }
  resize(){
    const g=this.g=geometry(this.region.clientWidth,this.region.clientHeight);
    if(g.w<1||g.h<1)return;
    g.lite=document.documentElement.classList.contains('lite');
    this.stacks=bankLayout(g);
    drawFelt(this.felt,g,this.outcome,this.split,this.home);
    const dpr=Math.min(g.lite?1:2,devicePixelRatio||1,Math.sqrt(4200000/(g.w*g.h)));
    this.shadows.width=g.w*dpr;this.shadows.height=g.h*dpr;
    this.under=this.shadows.getContext('2d');this.under.setTransform(dpr,0,0,dpr,0,0);
    this.webgl?.resize(g,this.stacks);
    const base=this.felt.getContext('2d');
    for(const stack of this.stacks) shadow(base,stack,true,true);
    shadow(base,{...g.deck,tilt:g.deck.angle,roll:.235},false,true);
    if(!this.webgl)fallbackProps(base,g,this.stacks);
    this.render(placements(g,this.state));
    if(this.state)this.showLabels(this.state,g);
  }
  entrance(){
    if(!this.webgl||this.g.lite||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const start=performance.now(),scene=this.webgl,cam=scene.camera,initial=this.state;
    const tick=now=>{
      const t=initial===this.state?clamp((now-start)/1050,0,1):1;
      const gap=(1-t)**3;
      cam.zoom=1-gap*.24;
      cam.position.set(.064*gap*this.g.w,-.17*gap*this.g.h,1500);
      cam.rotation.z=-.068*gap;
      cam.updateProjectionMatrix();
      this.render(this.frame);
      if(t<1)requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  sweep(p,t){
    if(!this.webgl||this.g.lite)return;
    if(!p||t>=1){
      if(this.sweeping)this.render(this.frame);
      this.sweeping=false;
      return;
    }
    this.sweeping=true;
    const size=this.g.dealer.w;
    const a=clamp(Math.min(t/.22,(1-t)/.26),0,1);
    const f=a*a*(3-2*a);
    this.render(this.frame,{x:mix(this.g.bank.x,p.x,f),y:mix(-size*.14,p.y-p.size*.24,f),
      angle:clamp((p.x-this.g.bank.x)/this.g.w*.87,-.08,.68),size,side:1,grip:f});
  }
  render(frame,hand){
    this.frame=frame;
    const c=this.under;c.clearRect(0,0,this.g.w,this.g.h);
    for (const p of frame.values()) shadow(c,p);
    // Light the edges of winning cards without tinting the card faces.
    for(const p of frame.values()){
      if(!p.won)continue;
      onMat(c,p,()=>{
        const r=p.w;
        c.beginPath();c.roundRect(-r*.5,-r*.7,r,1.4*r,.054*r);
        c.fillStyle='#fff2ad';c.shadowBlur=.19*r;c.shadowColor='#ffbf29';c.fill();
        c.lineWidth=Math.max(2,.031*r);c.strokeStyle='#ffdf86';c.shadowBlur=.047*r;c.stroke();
      });
    }
    if(this.webgl)this.webgl.draw(frame,hand);
    else for(const p of frame.values()) projectedCard(c,p);
  }
  async step({kind,state},fast=false) {
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const durations={clear:260,deal:505,hit:562,separate:290,dealer:593,flip:606};
    const duration=fast||reduced?0:durations[kind]||0;
    const startFrame=this.frame;
    let g=this.g;
    this.state=state;
    const outcome=!!state.result;
    const home=state.phase==='ready';
    if(this.home!==home||this.outcome!==outcome || this.split !== (state.hands.length>1)){
      this.split=state.hands.length>1;
      this.home=home;
      this.outcome=outcome;this.resize();g=this.g;
    } else if (kind!=='flip') this.showLabels(state,g);
    const end=placements(g,state);
    if (duration && startFrame.size+end.size) {
      await new Promise(resolve=>{
        const start=performance.now();
        const animate=(now)=>{
          const t=clamp((now-start)/duration,0,1);
          if(t>=1 || g!==this.g) { resolve();return; }
          const ease=t*t*(3-2*t),frame=new Map();
          let hand;
          if(kind==='clear') {
            for (const [id,a] of startFrame) frame.set(id,{...a,x:mix(a.x,-a.w,t*t),roll:a.roll-.3*t});
          } else for(const [id,b] of end) {
            const prev=startFrame.get(id),a=prev||deckStart(g);
            const moving=!prev||kind==='flip'&&a.flip!==b.flip;
            const slide=clamp((t-.17)/.72,0,1);
            const p={...b,...blend(a,b,moving?slide*slide*(3-2*slide):ease)};
            if(!prev||kind==='flip' && a.flip!==b.flip){
              const arc=Math.sin(slide*pi);
              p.lift=arc*b.w*.7;p.y-=arc*b.w*.22;
              p.roll+=arc*.09;
              if(this.webgl&&!g.lite){
                // Push the top edge, release the card before it settles and lift away.
                const size=g.dealer.w;
                const grab=clamp(Math.min(t/.20,(1-t)/.365),0,1),reach=grab*grab*(3-2*grab);
                const edgeY=p.y-p.w*(kind==='flip'?.39:.525);
                const x=p.x+Math.sin(p.roll)*p.w*.47-size*.11;
                const rest=kind==='flip'?x:g.deck.x;
                const turn=clamp((x-g.w*.77)/g.w*1.4,-.56,.28);
                hand={size,side:-1,x:mix(rest,x,reach),y:mix(-size*.14,edgeY,reach),
                  angle:turn+.062*arc,grip:reach*(1-.12*arc)};
              }
            }
            frame.set(id,p);
          }
          this.render(frame,hand);requestAnimationFrame(animate);
        };
        requestAnimationFrame(animate);
      });
    }
    this.render(placements(this.g,state));
    this.showLabels(state,this.g);
  }
}
