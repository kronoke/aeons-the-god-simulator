import * as T from 'three'
import {TAU,hash,rng,clamp,mix,pick,smooth,worldMeta} from './core.js'
import {Batch,sub,dispose,pbr,shape,glow,halo,ellipse,line} from './shape.js'
const f=new T.Matrix4(),obj=new T.Object3D()
export function fragments(seed,amount=217,radius=1){
  const r=rng(hash(seed,832))
  const b=new Batch(),g=new T.Group()
  for(let j=0;j<amount;j++){
    const t=r()*TAU,d=radius*(.56+.91*r()),v=Math.pow(r(),4)*.25+.019
    const c=pick([0x55444d,0x5d3f37,0x90736a,0x718798,0x89543b,0x573338],j)
    b.add(j%3?'rock':'ico',c,f,Math.sin(t)*d,(r()-.5)*.52*radius,Math.cos(t)*d,v*radius,v*radius*r()+.01,v*radius*.74,[t,d,2*t])
    if(j%5===0)b.add('gem',0xffb062,f,Math.sin(t)*d,(r()-.5)*.31*radius,Math.cos(t)*d,.018*radius,.062*radius,.022*radius,[t,d,t],'shine')
  }
  b.finish(g,false)
  const h=halo(0xff7037,radius*2,.64)
  g.add(h)
  return g
}
export class Wreckage{
  constructor(stage,u,id,ix){
    this.meta=worldMeta(u.seed,id,ix)
    this.group=fragments(this.meta.k)
    this.view=stage;this.vacant=true
    this.settlements=[];this.sites=[];this.focus=0;this.effects=[]
    this.group.rotation.z=.31;this.age=0
    stage.scene.add(this.group)
  }
  sync(){}
  update(time,nav){
    this.group.rotation.y=nav.yaw+time*.061
    this.group.rotation.x=nav.pitch+.48
  }
  placeCamera(cam,nav){
    cam.position.set(0,0,5.63/Math.min(6,nav.zoom))
    cam.lookAt(0,0,0);cam.updateMatrixWorld()
    this.view.key.target.position.set(0,0,0)
    this.view.key.position.set(-5,3,5);this.view.key.intensity=3
  }
  labels(){return []}
  surfacePoint(){return null}
  destroy(){dispose(this.group)}
}
// A short transient scene. Fragments separate radially, carry their own
// angular velocity and cool, leaving the permanent debris on the chart.
export class Rupture{
  constructor(scale,seed){
    const cosmos=scale==='unmake'||scale==='eclipseGalaxy'
    this.time=0;this.duration=cosmos?4.2:2.86
    this.scene=new T.Scene()
    this.cam=new T.PerspectiveCamera(42,1,.05,200);this.cam.position.z=6.2
    const r=rng(hash(seed,37))
    this.items=[]
    const n=cosmos?3000:440
    const mesh=this.debris=new T.InstancedMesh(shape(cosmos?'gem':'rock'),cosmos?glow(0xffffff):pbr({metalness:.16,roughness:.77}),n)
    const tint=cosmos?[0xffde8b,0xa7c7fd,0xb588ff,0xffa86b,0x2dcefd]:[0xba6836,0x49727a,0x5c7953,0x7d605a,0xfbb16c,0x50332a]
    mesh.frustumCulled=false
    const c=new T.Color()
    for(let i=0;i<n;i++){
      const a=r()*TAU,b=Math.acos(2*r()-1)
      const dir=new T.Vector3(Math.cos(a)*Math.sin(b),Math.sin(a)*Math.sin(b),Math.cos(b))
      if(cosmos)dir.y*=.34
      const speed=r()**2*5+1.2
      const size=cosmos?.008+r()**4*.04:.08+r()**3*.47
      this.items.push({dir,speed,size,w:r()*TAU,angle:r()*TAU,delay:r()*.2,twist:r()-.5})
      mesh.setColorAt(i,c.set(pick(tint,i)))
    }
    this.scene.add(mesh,new T.AmbientLight(0xbecfff,.88))
    this.fire=new T.PointLight(0xffa04d,23,100)
    this.fire.position.z=1.86;this.scene.add(this.fire)
    this.flare=halo(cosmos?0xe9bfff:0xffae58,8,1)
    this.core=halo(0xfffbdf,6,1)
    this.shock=new T.Mesh(new T.RingGeometry(.965,1,144),new T.MeshBasicMaterial({color:cosmos?0xad9dff:0xffb05e,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide}))
    this.shock.rotation.set(.97,.43,.11)
    this.scene.add(this.flare,this.core,this.shock)
  }
  draw(v,dt){
    const t=this.time+=dt,f=clamp(t/this.duration)
    this.cam.aspect=v.w/v.h
    this.cam.updateProjectionMatrix()
    const opacity=1-smooth(.54,.994,f)
    const flash=smooth(0,.12,f)*(1-smooth(.21,.95,f))
    this.fire.intensity=50*(1-f)**2
    this.flare.material.opacity=flash;this.flare.scale.setScalar(2+flash*12)
    this.core.scale.setScalar(.21+flash*8.6);this.core.material.opacity=opacity
    this.shock.scale.setScalar(.03+11*f**1.29)
    this.shock.material.opacity=.86*(1-f)**3
    this.items.forEach(({dir,speed,size,w,angle,delay,twist},i)=>{
      const q=Math.max(0,f-delay)
      obj.position.copy(dir).multiplyScalar(.41+size*.8+(1-Math.exp(-q*2.6))*speed*1.83)
      obj.position.applyAxisAngle(new T.Vector3(0,0,1),.19+twist*q)
      obj.rotation.set(w+twist*t*4,angle+twist*t*3,twist+t)
      obj.scale.set(size,size*.63,size*.85).multiplyScalar(opacity)
      obj.updateMatrix()
      this.debris.setMatrixAt(i,obj.matrix)
    })
    this.debris.instanceMatrix.needsUpdate=true
    v.renderer.clearDepth()
    v.renderer.render(this.scene,this.cam)
    return f<1
  }
  destroy(){dispose(this.scene)}
}
export class Sparkle{
  constructor(d,point,smite,k){
    const g=this.group=new T.Group(),r=rng(k)
    d.layer.add(g)
    this.t=0;g.position.copy(point)
    this.paths=[]
    if(smite){
      for(let i=0;i<5;i++){
        const pts=[]
        for(let j=0;j<26;j++){
          const w=.13+j*.059
          pts.push(new T.Vector3((r()-.5)*w,j*.72,(r()-.5)*w))
        }
        const l=line(pts,i===1?0xffd591:0xe5f9ff)
        this.paths.push(l);g.add(l)
      }
    }
    this.light=halo(smite?0xffde82:0x82caff,4,.9)
    this.light.position.y=1.1;g.add(this.light)
    this.particles=new T.InstancedMesh(shape('gem'),glow(smite?0xffde81:0xaeeeff),101)
    this.particles.frustumCulled=false
    g.add(this.particles)
  }
  draw(dt){
    const q=(this.t+=dt)*.62
    for(const path of this.paths)path.material.opacity=q<.42?Math.max(0,Math.sin(q*52))*(1-q):0
    this.light.scale.setScalar(4+q*2);this.light.material.opacity=clamp(1-q*1.4)
    for(let j=0;j<101;j++){
      const a=j*2.4+q*2,r=.11+q*(1+j%3*.51)
      obj.position.set(r*Math.sin(a),.26+j%7*.21+q*(1+j%6*.67),r*Math.cos(a))
      obj.rotation.set(0,a,0)
      obj.scale.set(.04,.121,.046).multiplyScalar(1-clamp(q))
      obj.updateMatrix();this.particles.setMatrixAt(j,obj.matrix)
    }
    this.particles.instanceMatrix.needsUpdate=true
    if(q<1)return true
    dispose(this.group);return false
  }
}
