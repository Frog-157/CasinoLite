import { regions, stakePlan, spots } from './chips.js';
import { ChipRenderer } from './chip-renderer.js';
import { countUp } from './win.js';

const $=id=>document.getElementById(id);
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>x*x*(3-2*x);
const mix=(a,b,t)=>a+(b-a)*t;
const center=element=>{
  const r=element.getBoundingClientRect();
  return {x:r.left+r.width/2,y:r.top+r.height/2};
};

function travel(from,to,t,lift,bend=0){
  if(t<=0)return from;
  if(t>=1)return to;
  const s=ease(t),arc=4*s*(1-s);
  const height=mix(from.height,to.height,s)+lift*arc;
  const size=mix(from.size,to.size,s);
  const settle=t>.78?Math.sin((t-.78)/.22*Math.PI)*size*.042:0;
  return {...to,
    x:mix(from.x,to.x,s)+bend*arc,
    y:mix(from.y+from.height,to.y+to.height,s)-height-settle,
    z:mix(from.z,to.z,s)+arc*650,
    roll:mix(from.roll,to.roll,s)+.19*arc,
    tilt:mix(from.tilt,to.tilt,s)-.21*arc+settle/Math.max(1,size),
    size:size*(1+.09*arc),height};
}

export class Wagers {
  constructor(table,format,clack){
    this.table=table;this.money=format;this.clack=clack;
    this.layer=new ChipRenderer($('wagers'));
    this.frame=new Map();this.piles=[];
    this.resize();
    this.observer=new ResizeObserver(()=>this.resize());
    this.observer.observe($('table'));
    $('wagers').addEventListener('webglcontextrestored',()=>this.resize());
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.finish()});
    motion.addEventListener?.('change',()=>this.finish());
  }
  resize(){
    this.finish();
    const {width,height,top}=$('table').getBoundingClientRect();
    this.top=top;
    this.area=regions(width,height);
    this.layer.resize(innerWidth,innerHeight);
    this.labels(this.piles);
    this.draw(spots(this.piles,this.area,top));
  }
  labels(piles){
    const a=this.area;
    const show=!!piles.length;
    $('table').classList.toggle('has-stakes',show);
    if(!show)return;
    const el=$('spots');
    el.style.setProperty('--d',a.diameter+'px');
    el.classList.toggle('compact',a.tight);
    for(const side of ['dealer','player']){
      const list=piles.filter(p=>p.side===side);
      const spot=$(side+'Spot');
      spot.style.left=a[side]+'px';
      spot.style.top=a.y+'px';
      const wide=list.length===2||new Set(list[0].chips.map(c=>c.value)).size>1;
      spot.classList.toggle('wide',wide);
      const value=spot.querySelector('strong');
      value.replaceChildren(...list.map(p=>{
        const amount=document.createElement('b');
        amount.textContent=this.money(p.amount);return amount;
      }));
      spot.classList.toggle('two',list.length===2);
    }
    this.fit();
  }
  fit(){
    const v=$('verdict');
    if(v.hidden||!this.area)return;
    const scale=Math.min(1,this.area.centerSpace/Math.max(1,v.offsetWidth));
    v.style.setProperty('--fit',String(scale));
  }
  draw(frame){
    this.frame=frame;
    this.layer.draw(frame);
  }
  finish(){
    this.animation?.stop(true);
  }
  // An additional tap can retarget chips already moving. Resolve every
  // interrupted animation so input never becomes stuck behind a stale promise.
  animate(ms,draw,end){
    if(motion.matches||document.hidden||!ms){
      end();return Promise.resolve();
    }
    return new Promise(resolve=>{
      const started=performance.now();
      let raf;
      const stop=finish=>{
        cancelAnimationFrame(raf);
        this.animation=null;
        if(finish)end();
        resolve();
      };
      this.animation={stop};
      const tick=now=>{
        if(now-started>=ms){stop(true);return;}
        try {draw(Math.max(0,now-started));}
        catch(error){stop(true);console.error('Unable to animate chips.',error);return;}
        raf=requestAnimationFrame(tick);
      };
      tick(started);
    });
  }
  bank(p){
    const stack=this.table.stacks.find(s=>s.val===p.value) || this.table.stacks[0];
    return {x:stack.x,y:this.top+stack.y-stack.gain*(stack.n-.5)};
  }
  source(p,button){
    const from=p.side==='dealer'?this.bank(p):center(button||$('stake'));
    return {...p,...from,size:p.size*(button?.88:.67),height:0,tilt:.32,roll:-.41,z:100};
  }
  incoming(target,start,button){
    const moves=[];
    let added=0;
    for(const [id,to] of target){
      const old=start.get(id);
      const from=old||this.source(to,button);
      const moved=!old||Math.abs(from.x-to.x)+Math.abs(from.y-to.y)+Math.abs(from.size-to.size)>.3;
      const delay=old?0:Math.min(118,added++*21)+(to.side==='dealer'?60:0);
      moves.push({id,from,to,delay,moved});
    }
    return moves;
  }
  place(hands,base,selection,{button,instant=false}={}){
    if(this.collecting)this.finish();
    this.animation?.stop(false);
    const old=this.frame;
    const piles=stakePlan(hands,base,selection);
    this.piles=piles;
    this.labels(piles);
    const target=spots(piles,this.area,this.top);
    const moves=this.incoming(target,old,button);
    const changed=moves.some(m=>m.moved);
    const duration=instant||!changed?0:Math.max(...moves.map(m=>m.delay))+355;
    let clicked=false;
    return this.animate(duration,time=>{
      const frame=new Map();
      for(const {id,from,to,delay,moved} of moves){
        const t=clamp((time-delay)/355);
        if(time<delay)continue;
        const f=moved?travel(from,to,t,to.size*.64,to.side==='dealer'?-to.size*.4:to.size*.44):to;
        frame.set(id,f);
      }
      if(!clicked&&time>=305){this.clack();clicked=true;}
      this.draw(frame);
    },()=>this.draw(target));
  }
  clear(instant=false){
    this.finish();
    const starts=this.frame;
    this.piles=[];
    this.labels([]);
    const tray=center($('stake'));
    this.animate(instant||!starts.size?0:320,time=>{
      const t=clamp(time/320),frame=new Map();
      for(const [id,p] of starts){
        const end=p.side==='player'?tray:this.bank(p);
        frame.set(id,travel(p,{...p,...end,size:0},t,p.size*.42));
      }
      this.draw(frame);
    },()=>this.draw(new Map()));
  }
  // Every lane is settled against its own result. A push never crosses the
  // table. A natural receives extra dealer chips before either pile is moved.
  collect(result,final,base,selection){
    this.finish();
    this.collecting=true;
    const piles=stakePlan(result.results,base,selection,true);
    this.piles=piles;
    this.labels(piles);
    const ready=spots(piles,this.area,this.top);
    const entry=this.incoming(ready,this.frame);
    const extra=entry.some(m=>m.moved);
    const pause=extra?705:285;
    const bank=$('balance'),ledger=bank.closest('.ledger');
    const returned=result.stake+result.net;
    const before=final-returned;
    bank.textContent=this.money(before);
    const target=center(bank);
    const flights=[...ready.values()].map((p,i)=>{
      const player=p.destination==='player';
      const own=p.side===p.destination;
      const dest=player?target:this.bank(p);
      const end={...p,...dest,roll:p.roll+(player?1.32:-1.17),tilt:.29,size:0};
      const delay=105*p.hand+(own?94:0)+Math.min(102,i*13);
      return {p,end,delay,player};
    });
    const pickup=flights.find(f=>!f.player&&f.p.side==='player');
    const duration=635,allDone=duration+Math.max(...flights.map(f=>f.delay));
    let released=false,landed=false,bonusSound=false;
    return this.animate(pause+allDone,time=>{
      const frame=new Map(),elapsed=time-pause;
      if(elapsed<0){
        for(const {id,from,to,delay,moved} of entry){
          if(moved&&time<delay)continue;
          const t=clamp((time-delay)/345);
          frame.set(id,moved?travel(from,to,t,to.size*.7):to);
        }
        if(extra&&!bonusSound&&time>350){bonusSound=true;this.clack();}
      }else{
        if(!released){this.labels([]);released=true;}
        for(const {p,end,delay,player} of flights){
          const t=clamp((elapsed-delay)/duration);
          if(t>=1)continue;
          const arc=Math.min(this.table.g.h*.27,Math.abs(end.x-p.x)*.25);
          const at=travel(p,end,t,p.size*.53,Math.sin(delay)*p.size*.25);
          // Curve the long trips around the central verdict.
          at.y+=(player?1:-1)*arc*Math.sin(Math.PI*t);
          at.size=p.size*(1+.11*Math.sin(t*Math.PI))*Math.min(1,(1-t)*3.4);
          frame.set(p.id,at);
        }
        if(elapsed>duration*.76){
          if(!landed){
            this.clack();landed=true;
            if(returned>0)ledger.classList.add('collect');
          }
          bank.textContent=this.money(countUp(final,returned,(elapsed-duration*.76)/(allDone-duration*.76)));
        }
      }
      if(pickup){
        const at=frame.get(pickup.p.id);
        this.table.sweep(at?{...at,y:at.y-this.top}:null,clamp((elapsed-pickup.delay+pause*.75)/(duration+pause*.75)));
      }
      this.draw(frame);
    },()=>{
      this.table.sweep(null,1);
      this.collecting=false;this.piles=[];
      this.labels([]);this.draw(new Map());
      ledger.classList.remove('collect');
      bank.textContent=this.money(final);
    });
  }
}
