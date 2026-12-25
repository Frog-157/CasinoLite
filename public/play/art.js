// High-resolution printed surfaces shared by the 3D meshes and the fallback renderer.
const TAU = Math.PI * 2;
let finish={};
export function styleArt(style){
  document.documentElement.dataset.felt=style.felt||'classic';
  finish=style;
}
const portraits = new Map();
const surfaces = new Map();
export function prepareArt() {
  const jobs = [document.fonts.load('700 36px Cinzel'), document.fonts.load('800 32px Manrope')];
  for (const s of 'SHDC') for (const r of 'KQJ') {
    const picture = new Image();
    picture.src = new URL('./court/'+s+r+'.svg', import.meta.url).href;
    jobs.push(picture.decode().then(() => portraits.set(s+r, picture)));
  }
  return Promise.allSettled(jobs);
}
export function surface(w,h=w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c.getContext('2d');
}
function ring(c,x,y,r,fill,stroke,width=1) {
  c.beginPath(); c.arc(x,y,r,0,TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}
function gradient(c,x,y,u,v,...tones) {
  const fill = c.createLinearGradient(x,y,u,v);
  tones.forEach((tone,i) => fill.addColorStop(i/(tones.length-1),tone));
  return fill;
}
const suitPaths = {
  H:new Path2D('M0 46C-10 29 -46 6 -46 -19C-46 -48 -12 -54 0 -30C12 -54 46 -48 46 -19C46 6 10 29 0 46Z'),
  S:new Path2D('M0 -50C-14 -27 -44 -11 -44 11C-44 34 -16 42 -4 22Q-5 37 -18 48H18Q5 37 4 22C16 42 44 34 44 11C44 -11 14 -27 0 -50Z'),
  D:new Path2D('M0 -50Q17 -20 38 0Q17 21 0 50Q-17 21 -38 0Q-17 -20 0 -50Z'),
  C:new Path2D('M-10 -8C-36 -37 -11 -50 0 -50C11 -50 36 -37 10 -8C49 -26 59 19 38 30Q19 40 4 18Q5 36 18 48H-18Q-5 36 -4 18Q-19 40 -38 30C-59 19 -49 -26 -10 -8Z')
};
function pip(c,suit,x,y,size,paint,invert=false) {
  c.save(); c.translate(x,y);
  if (invert) c.rotate(Math.PI);
  c.scale(size/100,size/100); c.fillStyle = paint; c.fill(suitPaths[suit]); c.restore();
}
function face(c,rank,suit) {
  const ink = 'HD'.includes(suit) ? '#ca2338' : '#141921';
  for (let k = 0; k < 2; k++) {
    c.save();
    if (k) { c.translate(500,700); c.rotate(Math.PI); }
    c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.font = 'bold 96px "Times New Roman",serif';
    c.fillText(rank,55,98,rank === '10' ? 88 : 73);
    pip(c,suit,55,143,65,ink);
    c.restore();
  }
  const picture = portraits.get(suit+rank);
  if (picture) { c.drawImage(picture,96,100,308,500); return; }
  if ('KQJ'.includes(rank)) {
    c.fillStyle=ink;c.font='bold 206px serif';c.textAlign='center';c.fillText(rank,250,389);
    pip(c,suit,250,480,98,ink);return;
  }
  if (rank === 'A') {
    pip(c,suit,250,350,suit==='S'?255:200,ink);
    if (suit==='S') {
      c.fillStyle='#efd397'; c.fill(new Path2D('M250 282Q254 344 301 359Q254 366 250 423Q246 366 199 359Q246 344 250 282'));
    }
    return;
  }
  const num = Number(rank), rows = num < 4 ? [128,572] : num>=9 ? [117,272,428,583] : num>=6 ? [116,350,584] : [116,584];
  const size = num >= 9 ? 102 : num > 5 ? 111 : 115;
  for (const y of rows) for (const x of (num<4 ? [250]:[159,341])) pip(c,suit,x,y,size,ink,y>350);
  const center = {3:[350],5:[350],7:[234],8:[234,466],9:[350],10:[194,506]};
  for (const y of center[num] || []) pip(c,suit,250,y,size,ink,y>350);
}
function back(c) {
  c.save();
  c.beginPath(); c.roundRect(14,14,472,672,22); c.clip();
  c.fillStyle = finish.backs?gradient(c,0,0,500,700,'#ffefb4','#b37d31','#875216','#efd487'):gradient(c,0,0,500,700,'#152835','#20384e','#0d1a2a','#1a3547');
  c.fillRect(0,0,500,700);
  const gold = finish.backs?gradient(c,0,0,500,700,'#633f15','#fffcc7','#5e380e','#fff3b3'):gradient(c,0,0,500,650,'#f7d585','#c58c41','#ffdf96','#c58c41','#fce1a2');
  c.lineWidth=1.6;
  c.strokeStyle='#d4b77f95';
  c.beginPath();
  for(let i=-800; i<1300; i+=27) {
    c.moveTo(i,0);c.lineTo(i+700,700);c.moveTo(i,0);c.lineTo(i-700,700);
  }
  c.stroke();
  for(let y=0; y<700; y+=27) for(let x=0; x<500; x+=27) ring(c,x,y,2.5,'#edd49cbb');
  c.strokeStyle=gold;
  for(const [i,w] of [[21,6],[30,2],[41,4],[48,1.5]]) {
    c.lineWidth=w;c.beginPath();c.roundRect(i,i,500-i*2,700-i*2,Math.max(2,26-i/2));c.stroke();
  }
  for(let k=0;k<4;k++) {
    c.save();c.translate(k%2 ? 500:0,k>1 ? 700:0);c.scale(k%2 ? -1:1,k>1 ? -1:1);
    c.lineWidth=3;c.strokeStyle=gold;
    c.fillStyle='#152737';
    const ornament=new Path2D('M40 145Q122 135 145 40L41 41Z');
    c.fill(ornament);c.stroke(ornament);
    c.beginPath();c.moveTo(48,180);c.bezierCurveTo(120,132,146,91,147,51);c.quadraticCurveTo(224,53,250,112);c.stroke();
    pip(c,'S',78,78,51,'#dec28e');
    c.restore();
  }
  c.save(); c.translate(250,350); c.lineWidth=5;
  c.strokeStyle=gold;
  c.fillStyle='#122435';
  const diamond=new Path2D('M0 -249L186 0L0 249L-186 0Z');
  c.fill(diamond); c.stroke(diamond);
  c.scale(.93,.93); c.lineWidth=2; c.stroke(diamond);
  for(let k=0;k<48;k++){
    c.rotate(TAU/48);c.beginPath();c.moveTo(0,-123);c.lineTo(0,k%2===0?-165:-148);c.stroke();
    if (k%2===0) ring(c,0,-169,3,'#f0c47c');
  }
  ring(c,0,0,130,'#102031',gold,6);ring(c,0,0,118,null,gold,2);ring(c,0,0,105,null,gold,2);
  for(let i=0;i<32;i++){c.rotate(TAU/32);ring(c,0,-112,2.6,'#ffdd91')}
  pip(c,'S',0,-2,161,gradient(c,-30,-50,30,50,'#fff0b6','#e8b453','#ffdf9e'));
  c.fillStyle='#172737';c.fill(new Path2D('M0 -45Q4 -5 34 3Q4 9 0 50Q-4 9 -34 3Q-4 -5 0 -45'));
  c.restore();c.restore();
}
export function cardSurface(card) {
  if (!card?.rank) card = null;
  const key = card ? card.rank+card.suit : 'back'+(finish.backs||'');
  if (!surfaces.has(key)) {
    const c = surface(500,700);
    c.fillStyle = gradient(c,0,0,400,700,'#fffef8','#fffefb','#f9f6ed','#ece8df');
    c.fillRect(0,0,500,700);
    if (card) face(c,card.rank,card.suit); else back(c);
    c.strokeStyle = '#bfbab1';c.lineWidth=3;c.beginPath();c.roundRect(1,1,498,698,26);c.stroke();
    c.fillStyle = gradient(c,0,60,400,700,'#fff2','#fff0','#c2a68808');
    c.fillRect(0,0,500,700);
    surfaces.set(key,c.canvas);
  }
  return surfaces.get(key);
}
export const colors={
  2.5:['#ffbbe5','#cc4a97','#8d2167'],
  5:['#f4625c','#ca243a','#8e1221'],
  10:['#459be6','#2062c5','#102d79'],
  25:['#38d3a2','#058961','#005537'],
  100:['#566776','#202934','#080c16'],
  500:['#b690eb','#7540bc','#3a1956'],
  gold:['#ffe5a5','#dda03c','#8b581d']
};
export function chipSurface(value,amount=value) {
  const key = 'chip'+amount+'-'+value+(finish.chips||'');
  if(surfaces.has(key)) return surfaces.get(key);
  const c = surface(320), [hi,base,low] = colors[value];
  c.translate(160,160);
  ring(c,0,0,159,gradient(c,0,-160,0,155,hi,base,low));
  for(let i=0;i<8;i++){
    c.rotate(TAU/8); c.fillStyle='#fff5d9';
    c.fill(new Path2D('M-24 -157Q0 -161 24 -157L18 -117L-18 -117Z'));
    c.fillStyle='#fff5d9b0';c.fillRect(-34,-153,4,30);c.fillRect(30,-153,4,30);
    ring(c,54,-129,5,'#ffefc4');
  }
  ring(c,0,0,117,null,low,8);ring(c,0,0,115,null,'#fff3c3',4);
  ring(c,0,0,105,gradient(c,0,-106,0,106,low,base,base),hi,3);
  ring(c,0,0,92,null,'#fff3d4b0',2.4);
  c.textAlign='center';c.textBaseline='middle';
  c.font='800 '+(String(amount).length>=3?77:98)+'px Manrope,sans-serif';c.fillStyle='#fff9e9';
  c.shadowColor=low;c.shadowBlur=5;c.shadowOffsetY=4;c.fillText(amount,0,-1,169);
  c.shadowBlur=0;c.shadowOffsetY=0;
  for(let i=0;i<2;i++){
    c.rotate(Math.PI);
    c.fillStyle='#ffe5a8';
    c.fill(new Path2D('M0 -85L8 -72L0 -59L-8 -72Z'));ring(c,-20,-70,3.5,'#ffefc4');ring(c,20,-70,3.5,'#ffefc4');
  }
  if(finish.chips){
    for(let i=0;i<12;i++){
      c.rotate(TAU/12);
      c.fillStyle=i%2?'#a9deff':'#fff';
      c.fill(new Path2D('M-15 -138L0 -154L15 -138L0 -121Z'));
      c.fillStyle='#568cbe';c.fill(new Path2D('M-15 -138L0 -121L5 -138Z'));
    }
    ring(c,0,0,116,null,'#e1f6ff',6);ring(c,0,0,103,null,'#7bbcef',3);
  }
  ring(c,0,0,157,null,'#fff8d788',3);
  surfaces.set(key,c.canvas);
  return c.canvas;
}
export function sideSurface(value) {
  const key = 'rim'+value;
  if (surfaces.has(key)) return surfaces.get(key);
  const c = surface(1024,32);
  const [hi,base,low]=colors[value];
  c.fillStyle = base;c.fillRect(0,0,1024,32);
  c.fillStyle = '#fef6d6';
  for(let i=0;i<=8;i++) c.fillRect(i*128-24,0,48,32);
  c.fillStyle = gradient(c,0,0,0,32,'#fff3ceaa','#ffffff08','#0001','#0003','#0009');
  c.fillRect(0,0,1024,32);
  c.fillStyle=low;c.fillRect(0,30,1024,2);
  surfaces.set(key,c.canvas); return c.canvas;
}
