// Reuse the table's audio context. A decoded track can loop on the audio
// clock without a network request or an HTML media seek at every boundary.
const key='casinoLite.music';
export class Music {
  constructor(){
    this.level=30;
    this.offset=0;
    this.retryAfter=0;
    this.enabled=false;
    this.away=false;
    try {
      const stored=localStorage.getItem(key);
      if(stored!==null&&Number.isFinite(+stored))this.level=Math.min(100,Math.max(0,+stored));
    } catch {}
    document.addEventListener('visibilitychange',()=>this.update());
    window.addEventListener('pagehide',()=>{this.away=true;this.update()});
    window.addEventListener('pageshow',()=>{this.away=false;this.update()});
  }
  volume(value){
    this.level=Math.min(100,Math.max(0,value));
    try {localStorage.setItem(key,String(this.level))} catch {}
    this.update();
  }
  sync(enabled,context){
    this.enabled=enabled;
    if(context)this.ctx=context;
    this.update();
  }
  async load(){
    this.loading=true;
    try {
      const response=await fetch(new URL('./velvet-ace.mp3',import.meta.url));
      if(!response.ok)throw Error('Music unavailable');
      this.buffer=await this.ctx.decodeAudioData(await response.arrayBuffer());
    } catch {
      // Offline or interrupted loads must never delay a hand or retry every frame.
      this.retryAfter=Date.now()+30000;
      return;
    } finally {
      this.loading=false;
    }
    // The player may have muted or backgrounded the game while decoding.
    this.update();
  }
  update(){
    const ctx=this.ctx;
    if(!ctx||!this.enabled||!this.level||document.hidden||this.away){
      if(this.source){
        const now=this.ctx.currentTime;
        this.offset=(this.offset+now-this.started)%this.buffer.duration;
        this.gain.gain.setTargetAtTime(0,now,.005);
        this.source.stop(now+.025);
        this.source=null;
      }
      return;
    }
    if(!this.buffer){
      if(!this.loading&&Date.now()>=this.retryAfter)this.load();
      return;
    }
    if(!this.source){
      const node=ctx.createBufferSource(),mix=ctx.createGain();
      node.buffer=this.buffer;
      node.loop=true;
      mix.gain.value=0;
      node.connect(mix);
      mix.connect(ctx.destination);
      node.onended=()=>{node.disconnect();mix.disconnect()};
      this.started=ctx.currentTime;
      node.start(this.started,this.offset);
      this.gain=mix;
      this.source=node;
    }
    // Keep card and chip effects distinct even at the highest music setting.
    this.gain.gain.setTargetAtTime(.45*this.level/100,ctx.currentTime,.06);
  }
}
