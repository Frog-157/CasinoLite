// Only play the recorded room after a table interaction. The existing master
// mute remains authoritative. Suspend when the window is in the background.
export class Room {
  constructor(){
    this.level=40;
    try{
      const saved=localStorage.getItem('casinoLite.room');
      if(saved!==null&&Number.isFinite(+saved))this.level=Math.min(100,Math.max(0,+saved));
    }catch{}
    this.enabled=false;
    document.addEventListener('visibilitychange',()=>this.sync());
    window.addEventListener('pagehide',()=>this.track?.pause());
    window.addEventListener('pageshow',()=>this.sync());
  }
  sync(enabled=this.enabled){
    this.enabled=enabled;
    if(!enabled||this.level===0||document.hidden){
      this.track?.pause();
      return;
    }
    if(!this.track){
      this.track=new Audio(new URL('./card-room.mp3',import.meta.url).href);
      this.track.loop=true;
    }
    this.track.volume=this.level/100;
    if(this.track.paused)this.track.play().catch(()=>{});
  }
  volume(value,enabled){
    this.level=value;
    try{localStorage.setItem('casinoLite.room',String(value))}catch{}
    this.sync(enabled);
  }
}
