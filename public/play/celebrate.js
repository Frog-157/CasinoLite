import { surface } from './art.js';

const unit = v => Math.min(1,Math.max(0,v));
const pick = (low,high) => low+Math.random()*(high-low);
const media = window.matchMedia('(prefers-reduced-motion: reduce)');
const confetti = ['#ffe49d','#f6ad31','#ffffcd','#5fe6b5','#ffc451','#fff1ba','#d6973e'];
let dust;

function dustStamp(){
  if(dust)return dust;
  const c=surface(48);
  const g=c.createRadialGradient(24,24,0,24,24,24);
  g.addColorStop(0,'#ffffe5');g.addColorStop(.18,'#ffe89c');g.addColorStop(.42,'#ffb43566');g.addColorStop(1,'#f6921600');
  c.fillStyle=g;c.fillRect(0,0,48,48);dust=c.canvas;return dust;
}

function spray(w,h,top,special,effect){
  const palette=effect==='pair'?['#91ffde','#3abcb4','#f5fff0','#d8bb75']:effect==='natural'?['#fff0b8','#ffd24d','#ed9b29','#fffde9']:confetti;
  const lite=document.documentElement.classList.contains('lite');
  const scale=Math.min(1.45,Math.max(.58,Math.min(w/670,h/680)));
  const count=(lite?24:special?135:66)*(w<550?.67:1);
  return Array.from({length:Math.ceil(count)},(_,i)=>{
    const side=i%2?1:-1;
    return {
      color:palette[i%palette.length],mote:i%3===0,
      x:w*(.5+side*(effect==='pair'?.19:pick(.22,.36))),y:top+h*(effect==='pair'?.75:pick(.48,.63)),
      dx:side*pick(-.105,.44)*w,dy:-h*pick(.84,special?1.95:1.75),
      phase:pick(0,Math.PI*2),wobble:pick(7,15),
      delay:pick(0,special?.28:.14),radius:scale*pick(3,7.6),
      life:pick(1.04,special?1.95:1.6),side
    };
  });
}
function drawSpray(c,pieces,t,width,height) {
  const light=dustStamp();
  for(const p of pieces){
    const a=t-p.delay;
    if(a<0 || a>p.life)continue;
    const flutter=p.phase+p.wobble*a;
    const x=p.x+p.dx*(1-Math.exp(-2.1*a))+Math.sin(flutter)*a*24;
    const y=p.y+p.dy*a+height*1.45*a*a;
    if (x<-20||x>width+20||y<-30)continue;
    const opacity=unit(a*24)*unit((p.life-a)*3.2);
    const r=p.radius;
    c.save();c.globalAlpha=opacity;
    if(p.mote){
      const rad=r*(.95+Math.sin(flutter)*.36);
      c.drawImage(light,x-rad*2,y-rad*2,rad*4,rad*4);
    }else{
      c.translate(x,y);c.rotate(flutter*p.side*.68);
      c.scale(.19+.81*Math.abs(Math.cos(flutter)),1);
      c.fillStyle=Math.sin(flutter)>.85?'#fff8d2':p.color;
      c.fillRect(-r*.57,-r,r*1.14,r*2);
    }
    c.restore();
  }
}
// A single bus lets mute or an early deal also silence scheduled notes.
function fanfare(ctx,special,reduced) {
  if(!ctx)return null;
  const bus=ctx.createGain();bus.gain.value=.68;bus.connect(ctx.destination);
  const base=ctx.currentTime;
  function note(type,hz,at,length,volume,release=hz){
    const start=base+at, o=ctx.createOscillator(), env=ctx.createGain();
    o.type=type;o.frequency.setValueAtTime(hz,start);
    o.frequency.exponentialRampToValueAtTime(release,start+length);
    env.gain.setValueAtTime(.00001,start);
    env.gain.exponentialRampToValueAtTime(volume,start+.009);
    env.gain.exponentialRampToValueAtTime(.00001,start+length);
    o.connect(env).connect(bus);o.start(start);o.stop(start+length+.02);
  }
  const melody=special?[523.25,659.25,784,1046.5,1318.5,1568,2093]:[523.25,659.25,784,1046.5];
  const tempo=special?.077:.084;
  note('sine',175,0,.26,.17,52);
  for(const [i,n] of melody.entries()){
    const at=.012+tempo*i;
    note('triangle',n/2,at,.36,.071);
    note('sine',n,at,.56,.074);
    note('sine',n*2.002,at,.21,.015);
  }
  const chord=special?[130.81,261.63,392,493.88,659.25]:[130.81,261.63,392,659.25];
  for(const pitch of chord)note('sine',pitch,tempo*(melody.length-1),.97,.054);
  if(!reduced)for(let i=0;i<(special?9:6);i++){
    const at=.78+i*(special?.088:.086),hz=1000+((i*310)%550);
    note('sine',hz,at,.094,.042,hz*.8);
    note('sine',hz*1.99,at+.011,.066,.019,hz*1.8);
  }
  return ()=>bus.disconnect();
}

export class Celebration {
  constructor({canvas,region}){
    this.canvas=canvas;this.region=region;
    const stop=()=>this.finish();
    window.addEventListener('resize',stop);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
    media.addEventListener?.('change',stop);
  }
  mute(){
    this.disconnect?.();
    this.disconnect=null;
  }
  finish(){
    if(!this.running)return;
    cancelAnimationFrame(this.raf);
    this.running=false;
    this.mute();
    this.region.classList.remove('celebrating');
    this.canvas.hidden=true;
    this.canvas.width=1;this.canvas.height=1;
  }
  play({special,effect},ctx){
    this.finish();
    this.running=true;
    const reduced=media.matches, c=this.canvas.getContext('2d');
    const {width:w,top,height:h}=this.region.getBoundingClientRect();
    this.disconnect=fanfare(ctx,special,reduced);
    if(!reduced){
      const dpr=Math.min(1.65,devicePixelRatio,Math.sqrt(2700000/(innerWidth*innerHeight)));
      this.canvas.width=innerWidth*dpr;this.canvas.height=innerHeight*dpr;
      this.canvas.hidden=false;
      c.setTransform(dpr,0,0,dpr,0,0);
      this.region.dataset.prize=effect||'win';
      this.region.classList.add('celebrating');
    }
    const pieces=reduced?[]:spray(w,h,top,special,effect);
    const start=performance.now(),duration=special?2.05:1.72;
    const tick=now=>{
      try { advance(now); }
      catch (error) {
        this.finish();
        console.error('Unable to render the win animation.',error);
      }
    };
    const advance=now=>{
      if(!this.running)return;
      const t=(now-start)/1000;
      if(t>=duration){this.finish();return}
      if(!reduced){
        c.clearRect(0,0,innerWidth,innerHeight);
        c.save();
        c.beginPath();c.rect(0,top,w,h);c.clip();
        if(effect&&t<1.22){
          // Two teal bursts over split hands. A single gold halo marks a natural.
          const pair=effect==='pair';
          const radius=Math.min(h*.29,w*(pair?.21:.37));
          for(const sign of pair?[-1,1]:[0]){
            c.save();c.translate(w/2+sign*Math.min(w*.235,h*.3),top+h*.732);
            c.globalAlpha=Math.sin(t/1.22*Math.PI)*.94;
            const r=radius*(.7+.45*(1-(1-t/1.22)**3));
            c.strokeStyle=pair?'#aaffdf':'#ffeb8c';c.shadowColor=c.strokeStyle;c.shadowBlur=9;
            c.lineCap='round';c.lineWidth=2;
            c.beginPath();
            for(let i=0;i<36;i++){
              const a=Math.PI*i/18+.15*t*(sign||1);
              const f=i%3?1.045:1.15;
              c.moveTo(r*Math.cos(a),r*Math.sin(a)*.81);
              c.lineTo(f*r*Math.cos(a),f*r*Math.sin(a)*.81);
            }
            c.stroke();c.restore();
          }
        }
        drawSpray(c,pieces,t,w,h);
        c.restore();
      }
      this.raf=requestAnimationFrame(tick);
    };
    this.raf=requestAnimationFrame(tick);
  }
}
