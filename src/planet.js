import * as T from 'three'
import {CIVS, HOME, TAU, clamp, dot, hash, mix, rand, rng, smooth, worldMeta, unit} from './core.js'
import {colonyTowns,POWERS} from './sim.js'
import {Geography} from './geography.js'
import {Batch, dispose, ellipse, glow, halo, line, pbr, shape, sub, tangent} from './shape.js'
import {terrain, makeAtmosphere, vegetation, clouds, giant} from './surface.js'
import {towns, Villagers, connections, rivers, meadow, stageIndex} from './settlements.js'
import {damageKey} from './damage.js'
import {PlanetWeather} from './climateArt.js'
import {BrushArt} from './brushArt.js'
import {density,finishedLots,housingDemand} from './layout.js'
import {outfit} from './people.js'

const eye=new T.Vector3(),aim=new T.Vector3(),temp=new T.Vector3()
const v0=new T.Vector3(0,0,0)
export const coords=p=>({yaw:-Math.atan2(p[0],p[2]),pitch:Math.asin(p[1])})
import {OrbitalPort} from './orbit.js'

function birds(geo,group,frame) {
  const flock=new T.Group(),list=[]
  group.add(flock)
  for(let i=0;i<8;i++){
    const obj=new T.Group()
    const wing=new T.Mesh(shape('ico'),pbr({color:0x392e2a}))
    wing.scale.set(.0031,.00062,.0012)
    const left=wing.clone()
    obj.add(wing,left)
    wing.position.x=.0014;left.position.x=-.0014
    const body=new T.Mesh(shape('ico'),pbr({color:0xf1dca6}))
    body.scale.set(.0011,.001,.0035)
    obj.add(body)
    flock.add(obj)
    list.push({obj,wing,left})
  }
  flock.matrix.copy(frame);flock.matrixAutoUpdate=false
  return {flock,list}
}

export class Planet {
  constructor(stage,u,id,ix) {
    this.view=stage
    this.meta=worldMeta(u.seed,id,ix)
    this.group=new T.Group()
    this.group.name=this.meta.name
    stage.scene.add(this.group)
    this.geo=new Geography(this.meta)
    this.surface=new T.Group()
    this.group.add(this.surface)
    this.weather=new PlanetWeather(this)
    if(this.meta.gas)giant(this.geo,this.surface)
    else {
      this.land=terrain(this.geo,this.surface,stage.quality?138:92)

      if(!this.geo.barren&&this.weather.climate.pressure>.01)this.cloud=clouds(this.geo,this.surface)
    }
    this.atmos=makeAtmosphere(this.surface,this.meta.biome)
    this.sites=this.geo.sites
    this.port=new OrbitalPort(this)
    this.paint=new BrushArt()
    this.effects=[]
    this.detail=-1
    this.time=-1
    this.sync(u,0)
  }
  sync(u,focus=0) {
    const {id,ix}=this.meta
    const w=u.getWorld(id,ix)
    this.w=w
    const c=w?u.civs[w.owner]:null
    this.civ=c
    this.age=c?.age||0
    this.port.sync(u)
    this.settlements=w?.home?c.settlements:colonyTowns(u.seed,w,u.t)
    const list=this.settlements
    let sites=w?.home&&c.sites?c.sites:this.geo.sites
    if(!w?.home&&w?.erased?.length){
      const indices=list.map(s=>s.serial)
      const key=indices.join(',')
      if(this.siteOrder!==key){
        const used=new Set(indices)
        this.reorderedSites=indices.map(i=>sites[i]).concat(sites.filter((s,i)=>!used.has(i)))
        this.siteOrder=key
      }
      sites=this.reorderedSites
    }
    this.time=u.t
    this.weather.sync(u)
    if(this.meta.gas)return
    const newMap=this.sites!==sites||this.lastGuide!==c?.sites?.[0]
    const geographyChanged=newMap||this.forestsCount!==list.length
    this.sites=sites
    this.lastGuide=c?.sites?.[0]
    if(geographyChanged||!this.forest) {
      this.land.level(sites,list.length)
      dispose(this.riverbed)
      this.riverbed=new T.Group();this.surface.add(this.riverbed)
      rivers(this.geo,this.riverbed)
      if(!newMap&&this.forest&&this.forestsCount&&list.length>this.forestsCount){
        this.forest.clearSites(this.forestsCount,list.length)
      }else{
        dispose(this.forest)
        this.forest=vegetation(this.geo,this.surface,sites,list.length)
      }
      this.forestsCount=list.length
    }
    this.paint.sync(this,u,geographyChanged)
    if(!c||!list.length){
      if(this.towns){
        this.walkers?.destroy()
        for(const node of [this.flowers,this.birds?.flock,this.towns.mesh,this.transport?.mesh,this.night])dispose(node)
        this.walkers=this.towns=this.transport=this.night=this.key=this.routeKey=this.closeKey=null
      }
      return
    }
    focus=clamp(focus,0,list.length-1)
    const drought=c.blighted>u.t
    const routeKey=[list.length,this.age,this.siteOrder,c.sites?c.grace:0].join('|')
    const keys=list.map((s,i)=>[s.serial??i,sites[i][0],sites[i][1],sites[i][2],finishedLots(s),density(s.people),s.loss,s.hit,s.burnUntil>u.t,damageKey(s,u.t),s.ruined>u.t?1:0,Math.min(5,Math.ceil(s.people/4)),finishedLots(s)<housingDemand(s.people)?(i===focus?stageIndex(s):0):-1].join(','))
    const key=[routeKey,focus,drought,u.t>=3,keys.join('/')].join('|')
    if(this.land)this.land.dry.value=drought?1:0
    if(key!==this.key){
      this.towns=towns(this.geo,this.group,sites,list,this.age,c.id,u.t,drought,focus,keys,this.towns)
      if(routeKey!==this.routeKey){
        dispose(this.transport?.mesh)
        this.transport=connections(this.geo,this.group,sites,list.length,this.age)
        this.routeKey=routeKey
      }
      this.key=key
      if(this.towns.skylights.length){
        dispose(this.night)
        const g=new T.BufferGeometry().setFromPoints(this.towns.skylights.map(s=>s.dir))
        this.night=new T.Points(g,new T.PointsMaterial({color:0xffcd75,size:.009,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.9}))
        this.group.add(this.night)
      }else{dispose(this.night);this.night=null}
    }
    this.focus=Math.min(focus,list.length-1)
    const local=list[this.focus]
    const chimney=this.towns.chimneys[this.focus]
    const closeKey=[this.focus,outfit(this.age),this.age<3,!!chimney,Math.min(10,local.people),sites[this.focus].join(',')].join('|')
    if(this.closeKey!==closeKey) {
      this.walkers?.destroy()
      dispose(this.flowers)
      dispose(this.birds?.flock)
      const frame=this.towns.frames[this.focus]
      this.walkers=new Villagers(this.group,this.geo,c.id,this.age,local,frame,this.focus,chimney)
      this.flowers=meadow(this.geo,frame,this.group,this.focus)
      this.birds=birds(this.geo,this.group,frame)
      this.closeKey=closeKey
    }
  }
  placeCamera(cam,nav,time) {
    const view=this.view,{aspect,zoom}=nav
    let dist=nav.baseDistance/zoom
    const inclination=(nav.tilt??1.08)*smooth(1.9,23,zoom)
    const drift=nav.drift
    this.group.rotation.set(nav.pitch+Math.sin(time*.035)*.013*drift,nav.yaw+Math.sin(time*.044)*.055*drift,0,'XYZ')
    this.group.updateMatrixWorld(true)
    const center=temp.set(0,0,1).applyQuaternion(this.group.quaternion.clone().invert()).toArray()
    const altitude=this.meta.gas?1:this.geo.snap(center)
    this.height=mix(this.meta.biome==='rings'?1.76:1.017,altitude,smooth(3,10,zoom))
    const target=this.height+.0033*smooth(7,22,zoom)
    const guard=Math.max(0,(altitude-1.014))*.33
    if(zoom>12)dist+=guard*smooth(12,30,zoom)
    cam.position.set(0,-Math.sin(inclination)*dist,target+Math.cos(inclination)*dist)
    this.aim=target
    cam.lookAt(0,0,target)
    cam.updateMatrixWorld(true)
    this.surface.updateMatrixWorld(true)
    if(this.cloud)this.cloud.visible=!this.weather.layer&&nav.clouds&&zoom<5.7
    this.atmos[0].uniforms.strength.value=(1-smooth(2,8,zoom))*1.18*this.weather.atmosphere
    this.atmos[1].uniforms.strength.value=(1-smooth(1,6,zoom))*.61*this.weather.atmosphere
    const nightAmount=nav.dayNight?.5-.5*Math.cos(time*.015):0
    const lowlight=smooth(.52,1,nightAmount)
    view.key.intensity=(3.08-2.83*lowlight)*(this.weather.space?.kind==='eclipse'?.39:1)
    view.fill.intensity=1.42-1.04*lowlight
    view.bounce.intensity=.13+smooth(4,20,zoom)*1.28
    view.bounce.intensity*=1-.7*lowlight
    const shade=zoom<4?1.22:Math.max(.088,dist*1.6)
    const shadow=view.key.shadow
    const lightCam=shadow.camera
    if(Math.abs(lightCam.right-shade)>.004){
      Object.assign(lightCam,{left:-shade,right:shade,top:shade,bottom:-shade})
      lightCam.updateProjectionMatrix()
    }
    shadow.normalBias=.00091*Math.min(shade,1)
    shadow.bias=-.000125*Math.min(shade,1)
    view.key.target.position.set(0,0,smooth(3,6,zoom)*this.height)
    view.key.position.set(-4,5.5,4)
    view.key.target.updateMatrixWorld()
    if(this.night)this.night.material.opacity=.46+.54*lowlight
    if(this.walkers){
      this.flowers.visible=zoom>4
      this.walkers.mesh.visible=zoom>=2.1||this.settlements.length<4
    }
  }
  update(time,nav,u,dt) {
    if(this.time!==u.t)this.sync(u,this.focus||0)
    if(this.land)this.land.waves.value=time
    if(this.cloud)this.cloud.rotation.y=time*.0033
    if(this.walkers){
      const village=this.settlements[this.focus]
      if(this.walkers.mesh.visible)this.walkers.update(time,u.t,village?.ruined>u.t)
      this.transport.update(time)

      this.birds.flock.visible=nav.zoom>2&&nav.zoom<31&&!this.geo.barren
      if(this.birds.flock.visible)this.birds.list.forEach(({obj,wing,left},i)=>{
        const a=time*.16+i*.036
        obj.position.set(.18*Math.sin(a)+.015*(i%2),.08+.021*Math.sin(a*1.7),.21*Math.cos(a)+.012*(i%4))
        obj.rotation.y=Math.PI*.5+a
        wing.rotation.z=.54*Math.sin(time*8.6+i);left.rotation.z=-wing.rotation.z
      })
    }
    this.port.update(time)
    this.weather.update(time,nav,this.view.clock?.fraction||0)
    this.paint.fire?.update(time)
    this.towns?.fires?.update(time)
    this.animatePowers(dt)
  }
  surfacePoint(x,y) {
    const ray=this.view.ray(x,y)
    const hit=new T.Vector3()
    const sphere=new T.Sphere(v0,1)
    const inv=this.group.quaternion.clone().invert()
    let result=null
    for(let i=0;i<4;i++) {
      if(!ray.intersectSphere(sphere,hit)) {
        if(i===0){sphere.radius=1.04;continue}
        break
      }
      hit.normalize().applyQuaternion(inv)
      result=hit.toArray()
      if(this.meta.gas)break
      sphere.radius=this.geo.snap(result)
    }
    return result
  }
  nearest(point) {
    let best=-1,idx=0
    if(!point)return 0
    for(let i=0;i<this.settlements.length;i++){
      const d=dot(this.sites[i],point)
      if(d>best){idx=i;best=d}
    }
    return idx
  }
  labels(nav) {
    const entries=[],max=nav.zoom>2?17:8
    const cam=this.view.cam
    const focus=this.focus
    const station=this.port.label(this.view)
    if(station)entries.push(station)
    for(let j=0;j<this.settlements.length;j++){
      const i=j===0?focus:j===focus?0:j
      const f=this.towns.frames[i]
      eye.setFromMatrixPosition(f).applyMatrix4(this.group.matrix)
      if(eye.dot(cam.position)<eye.lengthSq()+.0012)continue
      const p=this.view.project(eye)
      if(!p.visible)continue
      if(nav.zoom>=17&&i===focus)continue
      const s=this.settlements[i]
      const priority=i===focus||i===0||nav.zoom>2.5
      const damage=this.towns.plans[i].damaged
      entries.push({kind:'city',...p,i,damaged:damage.length,fire:damage.some(h=>h.damage.fire>this.time),name:s.name,pop:s.people,major:priority&&j<max,active:i===focus,owner:this.civ.id})
    }
    return entries
  }
  power(id,point) {
    if(!point||this.meta.gas)return
    const g=new T.Group(),r=rng(hash(point[0]*10000,point[1]*10000))
    const frame=tangent(point,this.geo.snap(point)+.0011)
    const scale=clamp(.33/Math.sqrt(this.view.nav.zoom),.017,.19)
    g.matrix.copy(frame).scale(new T.Vector3(scale,scale,scale));g.matrixAutoUpdate=false
    const col=id==='smite'?0xffdb82:id==='vanish'?0xa8c4ff:POWERS.find(x=>x.id===id).color
    this.group.add(g)
    const ring=new T.Mesh(new T.RingGeometry(.89,.93,64),new T.MeshBasicMaterial({color:col,side:T.DoubleSide,transparent:true,opacity:.9,depthWrite:false}))
    ring.rotation.x=-Math.PI*.5
    g.add(ring)
    const flash=halo(col,1.62,1)
    flash.position.y=.17
    g.add(flash)
    const particles=new T.BufferGeometry()
    const points=new Float32Array(220*3)
    const starts=[]
    for(let j=0;j<220;j++) {
      const a=r()*TAU,d=Math.sqrt(r())*.75
      starts.push([Math.cos(a)*d,r(),Math.sin(a)*d])
    }
    particles.setAttribute('position',new T.BufferAttribute(points,3))
    const mesh=new T.Points(particles,new T.PointsMaterial({color:col,size:scale*.03,transparent:true,opacity:.8,blending:T.AdditiveBlending,depthWrite:false}))
    g.add(mesh)
    let bolt
    if(id==='storm'||id==='smite'){
      const pts=[]
      for(let j=0;j<15;j++)pts.push(new T.Vector3((r()-.5)*.23,j*.11,(r()-.5)*.21))
      bolt=line(pts,0xfff3ed)
      g.add(bolt)
    }
    this.effects.push({g,id,ring,flash,bolt,starts,mesh,life:0})
  }
  animatePowers(dt) {
    for(let i=this.effects.length-1;i>=0;i--){
      const e=this.effects[i],t=e.life+=dt
      const phase=clamp(t/3.4)
      if(phase>=1){dispose(e.g);this.effects.splice(i,1);continue}
      e.ring.scale.setScalar(.1+Math.sqrt(phase))
      e.ring.material.opacity=1-phase
      e.flash.material.opacity=.84*(1-phase)**2
      if(e.bolt)e.bolt.material.opacity=Math.sin(30*t)>.1&&t<1.3?1:.03
      const attr=e.mesh.geometry.attributes.position
      const down=e.id==='rain'||e.id==='storm'||e.id==='fall'
      e.starts.forEach(([x,y,z],j)=>{
        let v=(y+t*.72)%1
        attr.setXYZ(j,x*(down?1:v),down?(1-v)*1.12:v*.94,z*(down?1:v))
      })
      e.mesh.material.opacity=.86*(1-phase*phase)
      attr.needsUpdate=true
    }
  }
  destroy(){dispose(this.group)}
}
