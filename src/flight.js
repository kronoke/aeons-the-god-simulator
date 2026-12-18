import * as T from 'three'
import {reachable} from './fate.js'
import {stationFor} from './energy.js'
import {TAU,hash,rand,clamp,mix,STARS,GALAXIES,format,worldMeta,starMeta} from './core.js'
import {LY,AU,EDGE,rates,speedLabels,galactic,solar,offset,sector,field,cellStar,address,compact,knownAddress,labelDistance,keyOf,wide} from './space.js'
import {stellarBody,spherelet,lightStar} from './cosmos.js'
import {PlanetWeather} from './climateArt.js'
import {dispose,glow,halo,shape,haloTexture} from './shape.js'
import {Geography} from './geography.js'
import {terrain,clouds,giant,makeAtmosphere} from './surface.js'
import {icon} from './icons.js'
import {$,esc,btn,put} from './hud.js'

const zAxis=new T.Vector3(0,0,1),temp=new T.Vector3(),pos=new T.Vector3()
const fixed=n=>Math.abs(n)<.001?'0':n.toLocaleString('en-US',{maximumFractionDigits:2})
const bearingLabel=['Local worlds','Stars','Galaxies','Saved']
const guide=[['W S','Forward / back'],['A D','Left / right'],['Q E','Down / up'],['Drag','Look'],['Wheel','Speed'],['Shift','Boost']]
const baseRate=p=>p.kind==='galaxy'?11:p.kind==='star'?4:p.radius>11000?3:2
const kindIcon=p=>p.kind==='star'?'sun':p.kind==='galaxy'?'galaxy':p.kind==='moon'?'orbit':'planet'
const safeVector=(v,max)=>Array.isArray(v)&&v.length===3&&v.every(k=>Number.isFinite(k)&&Math.abs(k)<=max)
const distance=p=>p.radius*(p.kind==='galaxy'?2.95:p.kind==='star'?6.1:5.28)

// Near worlds use the same terrain and clouds as the planet map.
function globe(p,v){
  const geo=new Geography(p.m)
  const group=new T.Group()
  const model={group,geo,surface:group,meta:p.m}
  const weather=model.weather=new PlanetWeather(model)
  if(p.m.gas)giant(geo,group)
  else {
    model.land=terrain(geo,group,v.quality?111:78)
    if(!geo.barren&&weather.climate.pressure>.01)model.cloud=clouds(geo,group)
  }
  if(weather.atmosphere){
    const atmo=makeAtmosphere(group,p.m.biome)
    atmo[0].uniforms.strength.value=.86*weather.atmosphere
    atmo[1].uniforms.strength.value=.42*weather.atmosphere
  }
  return model
}
function dust(group){
  const count=15400,geo=new T.BufferGeometry()
  const points=new T.BufferAttribute(new Float32Array(count*3),3)
  const colors=new T.BufferAttribute(new Float32Array(count*3),3)
  points.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',points)
  geo.setAttribute('color',colors)
  geo.setDrawRange(0,0)
  const mat=new T.PointsMaterial({size:6.3,vertexColors:true,sizeAttenuation:false,map:haloTexture(),transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  const obj=new T.Points(geo,mat)
  obj.frustumCulled=false
  group.add(obj)
  return {geo,points,colors,obj}
}
const objectKey=p=>p.g+'.'+p.s
export class Flight{
  constructor(v,u,state){
    this.v=v;this.u=u;this.seed=u.seed;this.nextUI=0
    const seed=u.seed
    this.scene=new T.Scene()
    this.cam=new T.PerspectiveCamera(52,v.w/v.h,.05,880)
    this.cam.rotation.order='YXZ'
    this.sun=new T.DirectionalLight(0xfff1da,3.45)
    this.light=new T.HemisphereLight(0xacc5ff,0x6484bb,.63)
    this.scene.add(this.light,this.sun)
    this.dust=dust(this.scene)
    this.addresses=[];this.layers=[];this.trail=[]
    this.position=new T.Vector3()
    this.speed=2;this.yaw=0;this.pitch=0;this.boost=1
    this.tab=0;this.page=0
    this.age=0
    this.entries=[]
    this.beacons=[]
    this.pins=v.pins=(v.pins||[]).filter(p=>this.resolve(p))
    this.faintGalaxies=field(seed,null,3970).filter(q=>!u.voids.has(q.index))
    this.focusLight=halo(0xffd790,5,.75)
    this.scene.add(this.focusLight)
    const start=v.remote||v.chart?.origin||knownAddress(v.id,v.ix)
    const restored=this.resolve(state?.anchor)
    this.jump(restored||this.resolve(start)||this.resolve({...start,ix:-1})||this.resolve({g:start.g,s:-1,ix:-1})||address(seed,this.faintGalaxies[0]?.index??field(seed,null,100000).find(q=>!u.voids.has(q.index)).index))
    if(Array.isArray(state?.trail))this.trail=state.trail.slice(-16).filter(t=>this.resolve(t.anchor)&&safeVector(t.position,EDGE*2*LY)&&Number.isFinite(t.pitch)&&Number.isFinite(t.yaw)&&Number.isInteger(t.speed))
    if(restored&&safeVector(state.position,2*EDGE*LY)&&Number.isFinite(state.yaw)&&Number.isFinite(state.pitch)){
      this.position.fromArray(state.position)
      this.yaw=state.yaw%TAU;this.pitch=clamp(state.pitch,-1.563,1.563)
      this.pace(Number.isInteger(state.speed)?state.speed:this.speed)
      this.target=this.resolve(state.target)||this.anchor
      this.tab=clamp(state.tab|0,0,3)
      if(Number.isFinite(state.remaining)&&state.remaining>0&&keyOf(this.target)===keyOf(this.anchor)){
        const dist=this.position.length(),stop=distance(this.target)
        if(dist>stop)this.course={p:this.target,stop,dist,span:clamp(state.remaining,.08,7.6),at:0,dir:this.position.clone().normalize()}
      }
      this.refresh(true)
    }
    document.body.classList.add('flying')
    this.build()
  }
  resolve(p){return reachable(this.u,p)?address(this.seed,p.g,p.s,p.ix):null}
  snapshot(){
    return {anchor:compact(this.anchor),position:this.position.toArray(),target:compact(this.target),yaw:this.yaw,pitch:this.pitch,speed:this.speed,tab:this.tab,trail:this.trail,remaining:this.course?this.course.span-this.course.at:undefined}
  }
  relative(p){
    return new T.Vector3().fromArray(offset(this.seed,this.anchor,p)).sub(this.position)
  }
  rebase(p){
    if(this.anchor)this.position.sub(temp.fromArray(offset(this.seed,this.anchor,p)))
    const changed=this.anchor?.g!==p.g,system=objectKey(p)!==this.systemKey
    this.anchor=p
    this.systemKey=objectKey(p)
    if(changed){
      this.faintStars=field(this.seed,p.g,4840).filter(q=>!this.u.starLost(p.g,q.index))
      this._galaxy=galactic(this.seed,p.g)
      this._coarse=''
    }
    if(system){
      this._solar=p.s<0?[0,0,0]:solar(this.seed,p.g,p.s)
      this.worlds=p.s<0?[]:Array.from({length:p.star.total+1},(_,i)=>address(this.seed,p.g,p.s,i-1)).filter(w=>w.ix<0||!w.mapped||!this.u.lost(w.id,w.ix))
      this._fine=''
      this.models?.forEach(m=>dispose(m.group));this.models=new Map()
      dispose(this.star?.star)
      this.star=p.s<0?null:stellarBody(this.scene,p.star.color,1)
    }
    this.refresh(true)
  }
  refresh(force=false){
    const a=this.anchor
    const local=this._solar.map((x,i)=>x+(this.position.getComponent(i)+a.km[i])/LY)
    const cosmic=this._galaxy.map((x,i)=>x+local[i])
    this.local=local;this.cosmic=cosmic
    const sectorID=cosmic.map(x=>Math.floor(x/2300000)).join(',')
    const stellarID=local.some(x=>Math.abs(x)>73000)?'outside':local.map(x=>Math.floor(x/6)).join(',')
    if(force||this._coarse!==sectorID){
      this._coarse=sectorID
      this.nearGalaxies=sector(this.seed,null,cosmic).filter(q=>!this.u.voids.has(q.index)).slice(0,40)
      this.galaxies=Array.from({length:GALAXIES},(_,i)=>address(this.seed,i)).filter(q=>!this.u.voids.has(q.g))
      for(const p of this.nearGalaxies)this.galaxies.push(address(this.seed,p.index))
      this.galaxies.sort((p,q)=>this.relative(p).lengthSq()-this.relative(q).lengthSq())
      this.dirty=true
    }
    if(force||this._fine!==stellarID){
      this._fine=stellarID
      const near=sector(this.seed,a.g,local).filter(q=>!this.u.starLost(a.g,q.index))
      this.stars=[]
      if(a.g<GALAXIES)for(let i=0;i<STARS;i++)if(!this.u.starLost(a.g,i))this.stars.push(address(this.seed,a.g,i))
      for(const p of near.slice(0,36))this.stars.push(address(this.seed,a.g,p.index))
      if(near.length<12){
        const galaxy=this.faintStars.slice().sort((x,y)=>pos.fromArray(x.xyz).distanceToSquared(temp.fromArray(local))-pos.fromArray(y.xyz).distanceToSquared(temp.fromArray(local)))
        for(const p of galaxy.slice(0,25))this.stars.push(address(this.seed,a.g,p.index))
      }
      this.stars.sort((p,q)=>this.relative(p).lengthSq()-this.relative(q).lengthSq())
      this.dirty=true
    }
  }
  face(p) {
    const dir=this.relative(p).normalize()
    this.yaw=Math.atan2(-dir.x,-dir.z)
    this.pitch=Math.asin(clamp(dir.y,-1,1))
  }
  pace(n){
    this.speed=clamp(Math.round(n),0,rates.length-1)
    this.dirty=true
  }
  orbit(dx,dy,pan){
    this.course=null
    if(pan){
      this.position.add(temp.set(-dx,dy,0).applyQuaternion(this.cam.quaternion).multiplyScalar(rates[this.speed]/190))
      return
    }
    this.yaw-=dx*.0042
    this.pitch=clamp(this.pitch-dy*.0042,-1.562,1.562)
  }
  zoomBy(f){this.pace(this.speed+Math.sign(f-1))}
  select(p){
    if(!p)return
    this.course=null;this.target=p
    this.face(p)
    this.dirty=true
  }
  remember(){
    if(!this.anchor)return
    const {trail,...s}=this.snapshot()
    this.trail.push(s)
    if(this.trail.length>16)this.trail.shift()
  }
  back(){
    const s=this.trail.pop()
    if(!s)return
    this.course=null
    this.rebase(this.resolve(s.anchor))
    this.position.fromArray(s.position)
    this.yaw=s.yaw;this.pitch=s.pitch
    this.target=this.resolve(s.target)||this.anchor
    this.pace(s.speed)
    this.tab=clamp(s.tab|0,0,3);this.page=0
    this.refresh(true)
  }
  jump(p){
    if(!p||!reachable(this.u,p))return
    this.remember()
    this.course=null
    this.rebase(p)
    this.target=p
    const direction=p.ix>=0?new T.Vector3().fromArray(p.km).normalize().negate():new T.Vector3(.27,.19,1).normalize()
    if(p.s<0)direction.set(.22,.68,.71).normalize()
    else if(p.ix>=0){direction.applyAxisAngle(new T.Vector3(0,1,0),-.82);direction.y+=.24;direction.normalize()}
    this.position.copy(direction).multiplyScalar(distance(p))
    this.face(p)
    this.tab=p.s<0?1:0;this.page=0
    this.pace(baseRate(p))
    this.refresh(true)
  }
  startCourse(){
    const p=this.target
    const d=this.relative(p).length(),stop=distance(p)
    if(d<stop*1.08){this.jump(p);return}
    this.remember()
    this.face(p)
    this.rebase(p)
    this.course={p,stop,dist:d,span:clamp(1.8+Math.log10(d/stop)*.28,2.3,7.6),at:0,dir:this.position.clone().normalize()}
    this.pace(baseRate(p))
  }
  move(dt){
    const keys=this.v.keys
    const k=n=>Number(!this.v.inputBlocked&&keys.has(n))
    const x=k('d')-k('a'),z=k('s')-k('w'),y=k('e')-k('q')
    if(x||y||z)this.course=null
    this.boost=k('shift')?4:1
    this.rate=rates[this.speed]*this.boost
    if(this.course){
      const c=this.course
      const f=clamp((c.at+=dt)/c.span)
      const d=c.dist*(c.stop/c.dist)**(f*f*(3-2*f))
      this.rate=Math.abs(this.position.length()-d)/dt
      this.position.copy(c.dir).multiplyScalar(d)
      if(f>=1){this.course=null;this.tab=c.p.s<0?1:0;this.page=0;this.dirty=true}
    }else if(x||y||z){
      const dir=temp.set(x,y,z).normalize().applyQuaternion(this.cam.quaternion)
      this.position.addScaledVector(dir,this.rate*dt)
    }
    this.refresh()
    const outside=pos.fromArray(this.cosmic).length()
    if(outside>EDGE){
      this.position.addScaledVector(pos.normalize(),(EDGE-outside-.0001)*LY)
      this.refresh();this.boundary=true
    }else if(outside<EDGE*.99999)this.boundary=false
    if(!this.course){
      const closestG=this.galaxies[0],closestS=this.stars[0]
      if(closestG&&closestG.g!==this.anchor.g&&this.relative(closestG).length()<this.position.length()*.69){
        this.rebase(closestG)
      }else if(closestS&&closestS.s!==this.anchor.s&&this.relative(closestS).length()<1e5*LY&&this.relative(closestS).length()<this.position.length()*.63){
        this.rebase(closestS)
      }
      for(const p of this.worlds){
        const dir=this.relative(p),d=dir.length()
        if(d<p.radius*1.135)this.position.addScaledVector(dir.lengthSq()?dir.normalize():zAxis,d-p.radius*1.135)
        if(d<100*AU&&d<this.position.length()*.42&&keyOf(p)!==keyOf(this.anchor)){
          this.rebase(p)
          break
        }
      }
    }
    this.cam.rotation.set(this.pitch,this.yaw,0,'YXZ')
    this.cam.aspect=this.v.w/this.v.h
    this.cam.updateProjectionMatrix();this.cam.updateMatrixWorld()
  }


  draw(time,dt){
    this.age+=dt
    this.move(dt)
    const {v,cam,scene}=this,r=v.renderer
    const a=this.anchor
    const {points,colors,geo,obj}=this.dust
    let n=0
    this.beacons=[]
    const targetKey=keyOf(this.target)
    const scale=v.h/(2*Math.tan(26*Math.PI/180))
    const paint=(x,y,z,size,c,star,layer=0)=>{
      if(n>=points.count)return
      temp.set(x,y,z)
      const len=temp.length()
      temp.multiplyScalar(365/(len||1))
      this.addresses[n]=star;this.layers[n]=layer
      points.setXYZ(n,temp.x,temp.y,temp.z)
      const lum=Math.min(2.65,Math.max(.09,size))
      colors.setXYZ(n++,lum*(c===2?.71:1),lum*(c===1?.63:.85),lum*(c===1?.41:1.31))
    }
    const starPlane=pos.fromArray(this.local).length()
    const broad=1/(1+(starPlane/7.2e5)**2)
    this.faintGalaxies.forEach(({xyz:p,index},i)=>{
      const x=p[0]-this.cosmic[0],y=p[1]-this.cosmic[1],z=p[2]-this.cosmic[2]
      paint(x,y,z,.075+6.7e9/Math.sqrt(x*x+y*y+z*z),i%4,index,1)
    })
    if(starPlane<1.25e7)this.faintStars.forEach(({xyz:p,index},i)=>{
      const x=p[0]-this.local[0],y=p[1]-this.local[1],z=p[2]-this.local[2]
      const glow=broad*(.04+52500/(Math.sqrt(x*x+y*y+z*z)+16400))
      paint(x,y,z,glow,(Math.hypot(p[0],p[2])<14200||i%5===0)?1:2,index,2)
    })
    if(starPlane<62000){
      if(!this.shell||this.shellG!==a.g||temp.fromArray(this.local).distanceToSquared(this.shellOrigin)>370**2){
        this.shell=[]
        this.shellG=a.g;this.shellOrigin=new T.Vector3(...this.local)
        for(let i=0;i<5510;i++){
          const angle=rand(i,18155)*TAU,z=2*rand(i,7422)-1,x=Math.sqrt(1-z*z),r=390+rand(i,225)*2900
          const p=cellStar(a.g,[this.local[0]+Math.sin(angle)*x*r,this.local[1]+z*r,this.local[2]+Math.cos(angle)*x*r])
          if(!this.u.starLost(a.g,p.s))this.shell.push({index:p.s,xyz:solar(this.seed,a.g,p.s)})
        }
      }
      for(let i=0;i<this.shell.length;i++){
        const {index,xyz:q}=this.shell[i]
        paint(q[0]-this.local[0],q[1]-this.local[1],q[2]-this.local[2],.09+(i%17)/73,i%4,index,2)
      }
    }
    obj.material.size=6.9*v.renderer.getPixelRatio()
    const touched=new Set()
    const mark=p=>{
      const k=keyOf(p)
      if(touched.has(k))return
      touched.add(k)
      const dir=this.relative(p),d=Math.max(1,dir.length())
      const angle=p.radius/d,rad=angle*scale
      const screen=v.project(dir,cam)
      const isTarget=k===targetKey
      if(screen.visible){
        const near=d<1.3e4*AU||p.s<0&&d<2.1e8*LY
        this.beacons.push({...screen,rad:clamp(rad,2,Math.min(190,v.h*.26)),major:isTarget||near,active:isTarget,kind:'waypoint',p,d,name:p.name})
        if(angle<.0018||p.s<0){
          paint(dir.x,dir.y,dir.z,isTarget?2.72:near?1.74:1.33,p.s<0?1:p.ix<0?2:0,p,3)
        }
        if(isTarget){
          this.focusLight.position.copy(dir).normalize().multiplyScalar(213)
          this.focusLight.visible=angle<.003
        }
      }
    }
    this.focusLight.visible=false
    mark(this.target)
    for(const p of this.worlds)mark(p)
    for(const p of this.stars)mark(p)
    for(const p of this.galaxies)mark(p)
    // Occlude background labels behind nearby planets and stars.
    const discs=this.beacons.filter(t=>t.p&&t.p.s>=0&&t.rad>10)
    if(discs.length)this.beacons=this.beacons.filter(t=>!discs.some(o=>o!==t&&(t.d||Infinity)>o.d&&Math.hypot(o.x-t.x,o.y-t.y)<scale*o.p.radius/o.d+3))
    this.beacons.sort((a,b)=>Number(!!b.active)-Number(!!a.active)||(a.d||Infinity)-(b.d||Infinity))
    this.beacons.forEach((p,i)=>p.i=i)
    geo.setDrawRange(0,n)
    points.needsUpdate=colors.needsUpdate=true
    if(this.star){
      const light=this.relative(this.worlds[0])
      this.sun.position.copy(light).normalize().multiplyScalar(12)
      const angle=this.worlds[0].radius/Math.max(1,light.length())
      this.star.star.visible=angle>.00017
      if(this.star.star.visible){
        this.star.star.position.copy(light).normalize().multiplyScalar(230)
        this.star.star.scale.setScalar(angle*230)
        lightStar(this.star,this.worlds[0].star,this.u,time)
      }
    }
    const near=this.worlds.slice(1).map(p=>({p,dir:this.relative(p)})).filter(e=>e.dir.length()<e.p.radius*2700)
    near.sort((x,y)=>x.dir.length()/x.p.radius-y.dir.length()/y.p.radius)
    const used=new Set()
    this.sun.intensity=3.45
    for(const {p,dir} of near.slice(0,8)){
      const d=Math.max(1,dir.length()),angle=p.radius/d
      const detailed=angle>.024&&near[0].p===p
      let model=this.models.get(p.ix)
      if(!model||detailed!==model.detailed){
        dispose(model?.group)
        model=detailed?globe(p,v):{group:spherelet(p.m,1)}
        model.detailed=detailed
        this.models.set(p.ix,model);scene.add(model.group)
      }
      if(model.cloud){model.cloud.visible=v.prefs.clouds;model.cloud.rotation.y=time*.0033}
      if(model.land)model.land.waves.value=time
      if(model.weather){
        if(model.time!==this.u.t||model.revision!==this.u.changed){
          model.time=this.u.t;model.revision=this.u.changed
          const w=p.mapped?this.u.getWorld(p.id,p.ix):null
          model.w=w&&this.u.canSee(w.owner)?w:null
          model.weather.sync(this.u,p.mapped)
        }
        model.weather.update(time,{zoom:angle*5.28},v.clock?.fraction||0)
        if(model.weather.space?.kind==='eclipse')this.sun.intensity=1.35
      }
      const z=41+Math.log10(d)*6.8
      model.group.position.copy(dir).normalize().multiplyScalar(z)
      model.group.scale.setScalar(angle*z)
      used.add(p.ix)
    }
    for(const [i,m] of this.models)if(!used.has(i)){dispose(m.group);this.models.delete(i)}
    r.info.reset();r.clear()
    v.sky.render(time,this.yaw,this.pitch,false,0,false)
    r.render(scene,cam)
    v.nodes=this.beacons
    if(this.dirty||this.age>this.nextUI){this.build();this.nextUI=this.age+.22}
    this.labels()
  }
  travel(p){
    if(!p||!reachable(this.u,p))return
    const before=compact(this.target)
    this.select(p)
    if(this.v.prefs.motion)this.startCourse()
    else this.jump(p)
    if(this.trail.length)this.trail.at(-1).target=before
  }
  pick(i){this.travel(this.beacons[i]?.p)}
  hit(x,y){
    const v=this.v
    const direction=v.ray(x,y,this.cam).direction
    let index=-1,closest=Math.cos(6/v.h)
    // A nearer moon or planet can transit a star. Pick the first visible
    // surface along the ray, regardless of system catalog order.
    let body=null,depth=Infinity
    for(const p of this.worlds){
      const q=this.relative(p),t=q.dot(direction)
      if(t<=0)continue
      const halfChord=p.radius*p.radius-q.cross(direction).lengthSq()
      if(halfChord<0)continue
      const front=t-Math.sqrt(halfChord)
      if(front<depth){body=p;depth=front}
    }
    if(body)return {kind:'destination',p:body}
    const xyz=this.dust.points.array
    for(let i=0;i<this.dust.geo.drawRange.count;i++){
      const d=(xyz[i*3]*direction.x+xyz[3*i+1]*direction.y+xyz[3*i+2]*direction.z)/365
      if(d>closest){closest=d;index=i}
    }
    if(index<0)return null
    const code=this.addresses[index]
    const p=this.layers[index]===1?address(this.seed,code):this.layers[index]===2?address(this.seed,this.anchor.g,code):code
    return {kind:'destination',p}
  }
  labels(){
    const v=this.v
    const root=$('sights')
    if(!v.prefs.labels||v.cinema){root.hidden=true;return}
    root.hidden=false
    const list=[]
    // Use the actual panels. Compact windows keep the same controls but
    // reserve a different area for the sky. The star itself is still pickable.
    const size=v.w+','+v.h+','+$('drawer').hidden
    if(this.tagSize!==size||this.tagStamp!==this.nextUI){
      this.tagStamp=this.nextUI
      this.tagSize=size
      this.occluders=['pilotInfo','pilotNav','velocity','pilotGuide','time','scopes','drawer'].map(id=>$(id).getBoundingClientRect()).filter(r=>r.width&&r.height)
    }
    for(const b of this.beacons){
      if(!b.p||list.length>10||!b.major&&list.length>5)continue
      let {x,y}=b
      const dy=Math.max(91-y,b.rad>30?-b.rad-31:-34)
      const top=y+dy,half=17+b.name.length*3.85
      if(x-half<4||x+half>v.w-4||top>v.h-44||y<81||y>v.h-30||
        this.occluders.some(r=>r.left<x+half+4&&r.right>x-half-4&&r.top<top+31&&r.bottom>top-4)||
        list.some(t=>Math.abs(x-t.x)<half+t.half+6&&Math.abs(top-t.top)<32))continue
      if(!b.active&&(y<145||y>v.h-152))continue
      const j=list.length
      list.push({x,top,half})
      let tag=root.children[j]
      if(!tag){
        tag=document.createElement('button')
        root.append(tag)
      }
      tag.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0)'
      tag.style.setProperty('--lift',dy+'px')
      tag.className=(b.active?'tracked ':'')+(b.rad>26?'disc':'')
      tag.dataset.beacon=b.i
      tag.setAttribute('aria-label','Look at '+b.name)
      put(tag,'<i></i><span>'+esc(b.name)+'</span>')
    }
    while(root.children.length>list.length)root.lastElementChild.remove()
  }
  build(){
    const p=this.target,a=this.anchor
    const live=p.mapped
    const d=this.relative(p).length()
    const desc=p.kind==='galaxy'?'Galaxy':p.kind==='star'?'Star':p.kind==='giant'?'Gas giant':p.kind==='moon'?'Moon':'Rocky planet'
    const area=(p.s<0?'':p.ix>=0?p.star.sun+' · ':'')+p.galaxy
    const id=keyOf(p),saved=this.pins.some(t=>keyOf(t)===id)
    const speed=this.course?labelDistance(this.rate)+'/s':speedLabels[this.speed]+(this.boost===4?' ×4':'')
    const title='<div class="caps">Free flight</div><h2>'+esc(p.name)+'</h2><div class="caption">'+esc(desc+' · '+area)+'</div>'
    const meta='<div class="range">'+icon('locate',16)+'<span>'+(p.ix>=0&&d<p.radius*300?'Altitude':'Range')+'</span> <b>'+labelDistance(p.ix>=0&&d<p.radius*300?d-p.radius:d)+'</b></div>'
    const course='<div class="flyRow"><button data-pilot="course" class="accent">'+icon(this.course?'pause':'rocket',15)+(this.course?'Stop':'Fly to')+'</button><button data-pilot="jump">'+icon('spark',15)+'Jump</button></div>'
    const visit='<button class="enterMap" data-pilot="map">'+icon(kindIcon(p),16)+(p.s<0?'Open galaxy':p.ix<0?'Open system':'Visit world')+icon('forward',14)+'</button>'
    const star='<button class="savePlace" data-pilot="pin">'+icon(saved?'check':'star',15)+(saved?'Saved location':'Save location')+'</button>'
    const prev=this.trail.length?'<button class="savePlace" data-pilot="prior">'+icon('back',14)+'Previous location</button>':''
    const world=live&&p.ix>=0&&this.u.getWorld(p.id,p.ix)
    const port=world&&stationFor(this.u,this.u.civs[world.owner],world)
    const inbound=port?'<button class="enterMap" data-action="station">'+icon('orbit',16)+'Approach station'+icon('forward',14)+'</button>':''
    const weather=p.s>=0?'<button class="savePlace" data-panel="climate">'+icon('cloud',15)+(p.ix<0?'System climates':'Climate & sky')+'</button>':''
    put('pilotInfo',title+meta+course+visit+inbound+weather+star+prev+'<button data-pilot="back" class="returnMap">'+icon('back',15)+'Leave flight</button>')
    const tip='<div class="drive"><button data-pilot="slower" aria-label="Fly slower">'+icon('minus',17)+'</button><div><small>'+(this.boundary?'Edge of observable space':this.course?'Flying to '+esc(p.name):'Flight speed')+'</small><b>'+speed+'</b></div><button data-pilot="faster" aria-label="Fly faster">'+icon('plus',17)+'</button></div>'
    put('velocity',tip)
    if(!this.dirty&&this.age<this.lastList+.72)return
    this.lastList=this.age;this.dirty=false
    const tabs=bearingLabel.map((n,i)=>'<button aria-label="'+n+'" title="'+n+'" data-bearing="'+i+'" aria-pressed="'+(this.tab===i)+'">'+icon(['planet','sun','galaxy','star'][i],17)+'</button>').join('')
    const list=this.tab===0?this.worlds:this.tab===1?this.stars:this.tab===2?this.galaxies:this.pins.map(t=>this.resolve(t)).filter(Boolean)
    const limit=7,total=Math.max(1,Math.ceil(list.length/limit))
    this.page=clamp(this.page,0,total-1)
    this.entries=list.slice(this.page*limit,(this.page+1)*limit)
    let items=this.entries.map((b,i)=>{
      const k=keyOf(b),r=labelDistance(this.relative(b).length())
      return '<li><button data-look="'+i+'" class="'+(k===id?'lit':'')+'" title="Look toward '+esc(b.name)+'">'+icon(kindIcon(b),15)+'<span>'+esc(b.name)+'<small>'+r+(b.mapped?' · Charted':'')+'</small></span></button><button data-hop="'+i+'" aria-label="Jump to '+esc(b.name)+'" title="Jump to '+esc(b.name)+'">'+icon('arrow',17)+'</button></li>'
    }).join('')
    if(!items)items='<li class="emptyNav">'+(this.tab===3?'Save a location to return here.':'Select a star and jump to see its worlds.')+'</li>'
    const pages=total>1?'<div class="turnPage"><button data-pilot="prev" aria-label="Previous">'+icon('back',16)+'</button><span>'+format(this.page+1)+' of '+format(total)+'</span><button data-pilot="next" aria-label="Next">'+icon('arrow',16)+'</button></div>':''
    const home=this.home
    put('pilotNav','<div class="tabs">'+tabs+'</div><div class="caps">'+bearingLabel[this.tab]+'</div><ul>'+items+'</ul>'+pages+(home?'<button data-pilot="home">'+icon('home',15)+esc(home.name)+'</button>':''))
    put('pilotGuide',guide.map(([key,hint])=>'<span><b>'+key+'</b> '+hint+'</span>').join(''))
  }
  get home(){
    const c=this.u.observer
    if(!c.extinct)return this.resolve(knownAddress(c.home,c.homeIx))
    const other=this.u.civs.find(p=>!p.extinct&&this.u.canSee(p.id))
    return other?this.resolve(knownAddress(other.home,other.homeIx)):this.resolve(knownAddress(c.home,-1))
  }
  click(d){
    if(d.look!==undefined)this.select(this.entries[+d.look])
    if(d.hop!==undefined&&this.entries[+d.hop])this.jump(this.entries[+d.hop])
    if(d.beacon!==undefined)this.pick(+d.beacon)
    if(d.bearing!==undefined){this.tab=+d.bearing;this.page=0}
    const p=this.target
    switch(d.pilot){
      case 'pin':{
        const i=this.pins.findIndex(t=>keyOf(t)===keyOf(p))
        if(i<0){this.pins.unshift(compact(p));this.pins.length=Math.min(this.pins.length,42)}
        else this.pins.splice(i,1)
        break
      }
      case 'prior':this.back();break
      case 'prev':this.page--;break
      case 'next':this.page++;break
      case 'jump':this.jump(p);break
      case 'course':if(this.course)this.course=null;else this.startCourse();break
      case 'slower':this.pace(this.speed-1);this.course=null;break
      case 'faster':this.pace(this.speed+1);this.course=null;break
      case 'home':{const h=this.home;if(h)this.jump(h);break}
    }
    this.dirty=true;this.build()
  }
  destroy(){
    dispose(this.scene)
    document.body.classList.remove('flying')
    $('sights').replaceChildren()
    for(const id of ['pilotInfo','pilotNav','velocity','pilotGuide'])put(id,'')
  }
}
