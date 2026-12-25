import * as THREE from './vendor/three.module.min.js';
import { chipSurface, sideSurface, surface } from './art.js';

const pi=Math.PI;
function shadowStamp(){
  const c=surface(128);
  const fill=c.createRadialGradient(64,64,0,64,64,64);
  for(const [stop,color] of [[0,'#00120ff0'],[.62,'#000906b0'],[.83,'#00110d38'],[1,'#0000']])
    fill.addColorStop(stop,color);
  c.fillStyle=fill;c.fillRect(0,0,128,128);
  return c.canvas;
}

// An independent transparent pass lets chips cross the rail into the balance,
// without repainting the entire card table during a bet or collection.
export class ChipRenderer {
  constructor(canvas){
    this.canvas=canvas;
    this.faces=new Map();
    this.pool=[];
    this.shadow=shadowStamp();
    const ctx=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
    if(!ctx){
      this.flat=canvas.getContext('2d');
      return;
    }
    this.renderer=new THREE.WebGLRenderer({canvas,context:ctx,alpha:true,antialias:true});
    this.renderer.setClearColor(0,0);
    this.camera=new THREE.OrthographicCamera(0,1,1,0,1,5500);
    this.camera.position.z=2600;
    this.scene=new THREE.Scene();
    this.scene.add(new THREE.AmbientLight(0xffffff,1.85));
    const light=new THREE.DirectionalLight(0xfff5db,2.35);
    light.position.set(-3,2,6);this.scene.add(light);
    this.disk=new THREE.CircleGeometry(.5,56);
    this.wall=new THREE.CylinderGeometry(.5,.5,.104,56,1,true);
    this.plane=new THREE.PlaneGeometry(1,1);
    this.shade=new THREE.MeshBasicMaterial({map:this.map(this.shadow),transparent:true,depthWrite:false,opacity:.82});
  }
  map(canvas){
    const tex=new THREE.CanvasTexture(canvas);
    tex.colorSpace=THREE.SRGBColorSpace;
    tex.anisotropy=Math.min(4,this.renderer.capabilities.getMaxAnisotropy());
    return tex;
  }
  materials(value){
    if(!this.faces.has(value)){
      this.faces.set(value,{
        face:new THREE.MeshBasicMaterial({map:this.map(chipSurface(value))}),
        rim:new THREE.MeshLambertMaterial({map:this.map(sideSurface(value))})
      });
    }
    return this.faces.get(value);
  }
  addChip(){
    const group=new THREE.Group();
    const mat=this.materials(25);
    const face=new THREE.Mesh(this.disk,mat.face);
    face.position.z=.052;
    const rim=new THREE.Mesh(this.wall,mat.rim);rim.rotation.x=pi/2;
    const shade=new THREE.Mesh(this.plane,this.shade);
    group.add(rim,face);
    this.scene.add(group,shade);
    const chip={group,rim,face,shade};
    this.pool.push(chip);
    return chip;
  }
  restyle(){
    for(const {face,rim} of this.faces.values()){
      for(const m of [face,rim]){m.map.dispose();m.dispose()}
    }
    this.faces.clear();
  }
  resize(w,h){
    const dpi=Math.min(document.documentElement.classList.contains("lite")?1:2,devicePixelRatio||1,Math.sqrt(3400000/(w*h)));
    this.w=w;this.h=h;
    if(this.flat){
      this.canvas.width=w*dpi;this.canvas.height=h*dpi;
      this.flat.setTransform(dpi,0,0,dpi,0,0);
    }else{
      this.renderer.setDrawingBufferSize(w,h,dpi);
      this.camera.right=w;this.camera.top=h;
      this.camera.updateProjectionMatrix();
    }
  }
  draw(frame){
    this.canvas.hidden=frame.size===0;
    if(!frame.size)return;
    if(this.flat){
      this.flat.clearRect(0,0,this.w,this.h);
      const list=[...frame.values()].sort((a,b)=>a.z-b.z);
      for(const p of list)this.project(p,true);
      for(const p of list)this.project(p,false);
      return;
    }
    let index=0;
    for(const p of frame.values()){
      const object=this.pool[index++]??this.addChip();
      const {group,rim,face,shade}=object;
      const d=p.size, mat=this.materials(p.value);
      group.visible=true;
      group.position.set(p.x,this.h-p.y,p.z);
      group.rotation.set(-p.tilt,0,-p.roll,'XYZ');
      group.scale.setScalar(d);
      rim.material=mat.rim;face.material=mat.face;
      shade.visible=!p.level || p.height>1;
      if(shade.visible){
        const s=d*1.42;
        shade.position.set(p.x+2,this.h-p.y-p.height-d*.085,-500);
        shade.scale.set(s,s*.78,1);
      }
    }
    for(;index<this.pool.length;index++){
      this.pool[index].group.visible=this.pool[index].shade.visible=false;
    }
    this.renderer.render(this.scene,this.camera);
  }
  project(p,shadow){
    const c=this.flat,d=p.size;
    if(shadow){
      if(!p.level||p.height>1)c.drawImage(this.shadow,p.x-.68*d,p.y+p.height-.46*d,1.42*d,1.1*d);
      return;
    }
    c.save();c.translate(p.x,p.y);
    const texture=chipSurface(p.value);
    const depth=d*.104*Math.sin(p.tilt);
    c.scale(1,Math.cos(p.tilt));
    for(const offset of [1,.45,0,-.5]){
      c.save();c.translate(0,offset*depth);c.rotate(p.roll);
      c.drawImage(texture,-d/2,-d/2,d,d);
      if(offset>=0){
        c.beginPath();c.arc(0,0,d/2,0,2*pi);c.fillStyle='#100d2277';c.fill();
      }
      c.restore();
    }
    c.restore();
  }
}
