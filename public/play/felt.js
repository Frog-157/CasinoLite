import { surface } from './art.js';
export const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export function geometry(w,h) {
  const narrow = w/h < 1;
  const tiny = h < 340;
  const topWidth = Math.min(w * (narrow?.268:.185),h*(tiny?.158:.184),216);
  const bottomWidth = Math.min(w*.352,h*(tiny?.196:.221),260);
  const center = h*.473;
  const title = Math.min(h*(tiny?.074:.066),w*.082,76);
  const unit = Math.min(w/1340,h/690);
  const prop = Math.min(w*(narrow?.111:.104),h*.169,191);
  const side = narrow ? .119 : Math.max(.142, .5 - h*.86/w);
  return {
    w,h,center,narrow,tiny, unit, title,
    dealer:{ w:topWidth,y:h*(tiny?.268:.237), scoreY:h*(tiny?.083:.060), angle:.37 },
    you:{ w:bottomWidth,y:h*.732,scoreY:h*(tiny?.927:.943), angle:.23 },
    deck:{x:w*(1-side), y:h*(narrow?.149:.201),w:prop, angle:.54},
    bank:{x:w*side,y:h*(narrow?.154:.207),size:prop*(narrow?.562:.66)},
    label:clamp(Math.min(h*.022,w*.034),tiny?10:12,18),
    detail:clamp(Math.min(h*.025,w*.036),tiny?10:12,21)
  };
}
let fiber, flecks;
function cloth() {
  if(fiber) return;
  // A repeatable weave, plus low-frequency nap for small variations in the felt.
  let seed=2346;
  function rand() { seed=(seed*16807)%2147483647;return seed/2147483647; }
  const grain=surface(512);
  const pixels=grain.createImageData(512,512);
  for(let i=0;i<512*512;i++) {
    const n=(rand()+rand()-1)*100;
    const stride=4*i;
    pixels.data[stride]=pixels.data[stride+1]=pixels.data[stride+2]=n<0?0:245;
    pixels.data[stride+3]=Math.abs(n)*.8;
  }
  grain.putImageData(pixels,0,0);
  for(let i=0;i<23000;i++){
    grain.beginPath();
    const x=rand()*512,y=rand()*512;
    grain.moveTo(x,y);grain.lineTo(x+rand()*3-1.5,y+rand()*4-2);
    grain.strokeStyle=i%2?'#031b1392':'#ccffdd65';grain.lineWidth=.65;grain.stroke();
  }
  fiber=grain.canvas;
  const nap=surface(198);
  for(let y=0;y<198;y++) for(let x=0;x<198;x++) {
    nap.fillStyle=rand()<.51?'#ffffff':'#000000';nap.globalAlpha=.12*rand();nap.fillRect(x,y,1,1);
  }
  flecks=nap.canvas;
}
function trim(c,x,y,r,paint,outline=false){
  c.save();c.translate(x,y);
  c.beginPath();c.moveTo(-r,0);c.lineTo(0,-r);c.lineTo(r,0);c.lineTo(0,r);c.closePath();
  if(outline){c.strokeStyle=paint;c.lineWidth=1;c.stroke()}
  else{c.fillStyle=paint;c.fill()}
  c.restore();
}
function line(c,pts,stroke,width=1) {
  c.beginPath();c.moveTo(...pts[0]); for(const p of pts.slice(1))c.lineTo(...p);
  c.strokeStyle=stroke;c.lineWidth=width;c.stroke();
}
function metal(c,w) {
  const ink=c.createLinearGradient(0,0,w,0);
  ['#b0884a','#f6ce82','#c1994f','#ffdd91','#c1994f','#f6ce82','#b0884a'].forEach((x,i)=>ink.addColorStop(i/6,x));
  return ink;
}
function words(c,s,font,size,space,center,y,bend,color) {
  c.font='700 '+size+'px '+font;
  c.textAlign='center'; c.textBaseline='middle'; c.fillStyle=color;
  const parts = Array.from(s).map(v=>[v,c.measureText(v).width]);
  const length=parts.reduce((n,p)=>n+p[1]+space,0)-space;
  let x=-length/2;
  for(const [v,adv] of parts) {
    x+=adv/2;
    const t=x/(length*.5);
    c.save();c.translate(center+x,y+bend*t*t);
    c.rotate(Math.atan(4*bend*t/length));
    c.fillText(v,0,0);c.restore();x+=adv/2+space;
  }
  return length;
}
function branding(c,g,result,home) {
  const {w,h,center,title,narrow}=g;
  const cx=w/2, m=Math.min(title,w*.0445);
  if(home){
    c.save();
    const r=Math.min(w*.43,h*.52);
    c.translate(cx,h*.24);
    const glow=c.createRadialGradient(0,0,0,0,0,r);
    glow.addColorStop(0,'#ffeaa434');glow.addColorStop(1,'#ffde8000');
    c.fillStyle=glow;c.fillRect(-r,-r,2*r,2*r);
    for(let i=0;i<128;i++){
      const angle=Math.PI*2*i/128,dx=Math.cos(angle),dy=Math.sin(angle);
      const l=r*(i%2?.63:.83)*(1-Math.abs(dy)*.54);
      const ray=c.createLinearGradient(0,0,dx*l,dy*l);
      ray.addColorStop(0,'#ffdd8a88');ray.addColorStop(1,'#ffdc8200');
      line(c,[[0,0],[l*dx,l*dy]],ray,i%4?1:1.8);
      if(i%8===0)trim(c,dx*l*.78,dy*l*.78,m*.058,'#ebc17691');
    }
    c.restore();
    return;
  }
  const paint='#e9c17c', accent='#efca83';
  const gap=Math.min(w*.39, m*(result?5.2:4.22));
  const cy=center+m*.06;
  const lift=h*(narrow?.109:.17);
  const slope = (p)=>lift*(p*p-gap*gap)/(cx*cx);
  // The outer arcs share their tangent with the diamond inlays.
  for(const sign of [-1,1]){
    c.save();c.translate(cx,cy);c.scale(sign,1);
    const gapEnd=gap+m*.37;
    const gold=c.createLinearGradient(gap,0,cx,0);
    gold.addColorStop(0,'#f6d899ba');
    // Leave the betting circles and their printed amounts a clear margin.
    const spot=Math.min(w*.341,h*.691);
    const rim=spot-Math.min(w*.111,h*.091,100)*1.42;
    const stop=clamp((rim-gap)/Math.max(1,cx-gap),.02,1);
    gold.addColorStop(stop*.5,'#e1b26a73');
    gold.addColorStop(stop,'#c1a56300');
    for(let k of [-1,1]) {
      c.beginPath();
      const off=k*Math.max(2.2,m*.075);
      for(let x=gapEnd;x<cx+6;x+=3) {
        const y=off-slope(x);
        if(x===gapEnd) c.moveTo(x,y); else c.lineTo(x,y);
      }
      c.lineWidth=k>0?Math.max(1,m*.044):.95;c.strokeStyle=gold;c.stroke();
    }
    if(gap < cx-m*.5){
      c.save();c.translate(gap,0);c.rotate(-Math.atan(2*lift*gap/(cx*cx)));
      trim(c,0,0,m*.22,'#f7cc80b0',true);
      trim(c,0,0,m*.11,'#ffda91b5');
      trim(c,m*.38,0,m*.046,'#ffda91ab');
      c.restore();
    }
    c.restore();
  }
  if (result) return;
  c.save();
  c.globalAlpha=.81;
  c.shadowColor='#00241899';c.shadowOffsetY=Math.max(1,m*.04);
  words(c,'BLACKJACK','Cinzel,serif',m,m*.082,cx,center-m*.06,m*.25,paint);
  const size=Math.max(9,Math.min(m*.30,w*.028));
  const subY=center+m*.70;
  const len=words(c,'PAYS 3 TO 2','Manrope,sans-serif',size,size*.245,cx,subY,0,accent);
  c.font='700 '+Math.max(9,size*.9)+'px Manrope,sans-serif';c.fillStyle='#f9dea5';
  if(narrow&&h>420){
    c.fillText('DEALER STANDS ON ALL 17s',cx,subY+size*1.37,w*.37);
    c.fillText('6 DECKS',cx,subY+size*2.51,w*.37);
  }else c.fillText('DEALER STANDS ON ALL 17s  ·  6 DECKS',cx,subY+size*1.35,Math.min(w*.46,m*9.8));
  c.shadowColor='transparent';
  for (const sign of [-1,1]) {
    c.save();c.translate(cx,subY);c.scale(sign,1);
    const start=len/2+m*.34;
    trim(c,start,0,m*.081,paint);
    line(c,[[start+m*.18,0],[start+m*1.14,0]],'#edcb85bc',1.15);
    c.restore();
  }
  c.restore();
}
function rail(c,g,split) {
  const {w,h,narrow,title}=g;
  const b=Math.max(1,Math.min(w/1150,h/655));
  const side=h*(narrow?.069:.171);
  const rimY=h*(narrow?1.03:1.018);
  function arc(offset,closed=false){
    c.beginPath();c.moveTo(-2,rimY+offset-side);
    c.quadraticCurveTo(w/2,rimY+offset+side,w+2,rimY+offset-side);
    if(closed){c.lineTo(w,h+1);c.lineTo(-1,h+1);c.closePath()}
  }
  const border = metal(c,w);
  // Inlaid pinstripes on the inside of the cushioned rail.
  const centerGap=split ? Math.min(w*.235,g.you.w*1.4)+g.label*6.4 : g.label*4.75;
  const start=w*.5-centerGap;
  c.save();
  c.beginPath(); c.rect(0,0,Math.max(0,start),h); c.rect(w-start,0,Math.max(0,start),h);c.clip();
  for(const [off,lw,opacity] of [[-title*.98,1,.32],[-title*.84,2,.36]]) {
    arc(off); c.lineWidth=lw;c.globalAlpha=opacity;c.strokeStyle=border;c.stroke();
  }
  c.restore();
  if (start>4) {
    const capY=rimY-title*.91-4*side*(centerGap/w)**2;
    for(const end of [start,w-start])trim(c,end,capY,title*.092,'#efc5838c');
  }
  if(narrow) return;
  const thick=clamp(h*.095,18,108);
  const y=rimY-side;
  arc(1,true);
  c.save();c.shadowColor='#000b';c.shadowBlur=thick*.55;c.shadowOffsetY=-thick*.15;c.fillStyle='#060c0b';c.fill();c.restore();
  c.save();c.clip();
  // Layered contours create the sheen and the stitched seam along the rail.
  for(let i=0;i<=thick+3;i++) {
    const t=i/thick, shine=Math.exp(-Math.pow((t-.32)*4.5,2));
    const rgb=[11+30*shine,16+29*shine,16+27*shine].map(Math.round);
    arc(i);c.lineWidth=2.1;c.strokeStyle='rgb('+rgb.join(',')+')';c.stroke();
  }
  c.setLineDash([4*b,4*b]);arc(thick*.24);c.strokeStyle='#baa16f77';c.lineWidth=1.3*b;c.stroke();c.setLineDash([]);
  c.globalAlpha=.26;c.fillStyle=c.createPattern(fiber,'repeat');c.fillRect(0,y,w,h-y);c.restore();
  for (const [off,width,tone] of [[0,7*b,'#000b'],[0,4*b,border],[-1,1,'#ffedc385'],[7*b,1,'#0008']]){
    arc(off);c.lineWidth=width;c.strokeStyle=tone;c.stroke();
  }
}
export function drawFelt(canvas,g,result=false,split=false,home=false) {
  const {w,h}=g;
  const ratio=clamp(Math.min(g.lite?1:2.4,3200/w,2200/h,Math.max(devicePixelRatio,1.35)),1,2.4);
  canvas.width=w*ratio;canvas.height=h*ratio;
  const c=canvas.getContext('2d',{alpha:false});
  c.setTransform(ratio,0,0,ratio,0,0);
  cloth();
  c.save();c.scale(w,h);
  const base=c.createRadialGradient(.47,.42,.035,.5,.493,.67);
  const theme=document.documentElement.dataset.felt;
  const colors={
    black:['#37434b','#263038','#1c252d','#131a21','#0d1317','#080c11'],
    royal:['#714596','#61387e','#48255f','#351947','#231233','#160c23'],
    vip:['#913344','#7e283a','#561827','#40131e','#300e19','#160710']
  };
  (colors[theme]||['#10785b','#0a694f','#07523e','#053c30','#03271f','#021d19']).forEach((ink,i)=>base.addColorStop([0,.26,.54,.75,.92,1][i],ink));
  c.fillStyle=base;c.fillRect(0,0,1,1);c.restore();
  c.globalCompositeOperation='soft-light';c.globalAlpha=.55;
  c.drawImage(flecks,0,0,w,h); c.globalAlpha=.34;
  c.drawImage(flecks,0,0,w*.69,h*.77);
  c.globalCompositeOperation='source-over';c.globalAlpha=1;
  const shadow=c.createLinearGradient(0,0,0,h);
  for(const [t,clr] of [[0,'#001914ae'],[.17,'#071c1800'],[.83,'#04181200'],[1,'#00181263']])shadow.addColorStop(t,clr);
  c.fillStyle=shadow;c.fillRect(0,0,w,h);
  if(theme==='vip'){
    c.save();c.strokeStyle='#ffd68130';
    for(const sign of [-1,1]){
      c.save();c.translate(sign<0?w:0,0);c.scale(sign,1);
      for(let i=1;i<=9;i++){
        const x=Math.min(w*.17,h*.29)*i/9;
        line(c,[[0,x*1.4],[x*.33,x*.33],[x*1.4,0]],'#ffce745c',1.4);
      }
      c.restore();
    }
    c.restore();
  }
  branding(c,g,result,home);
  c.save();c.globalCompositeOperation='overlay';c.globalAlpha=.87;c.scale(.76,.76);
  c.fillStyle=c.createPattern(fiber,'repeat');c.fillRect(0,0,w/.76,h/.76);c.restore();
  rail(c,g,split);
}
