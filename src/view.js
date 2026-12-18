import * as T from 'three'
import {Wreckage,Rupture} from './ruinSpace.js'
import {Flight} from './flight.js'
import {address,compact} from './space.js'
import {reachable} from './fate.js'
import { Sky } from './sky.js'
import { Planet,coords } from './planet.js'
import {StationVisit} from './orbit.js'
import { Village } from './village.js'
import {prepareStreetLighting} from './preload.js'
import { SystemMap } from './cosmos.js'
import {StarChart} from './starMap.js'
import { clamp, mix, smooth, TAU, HOME, STARS, worldMeta } from './core.js'

export class View {
  constructor(host,options) {
    this.host=host
    this.quality=options.quality!==false
    this.renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'})
    this.renderer.autoClear=false
    this.renderer.shadowMap.enabled=this.quality
    this.renderer.shadowMap.type=T.PCFSoftShadowMap
    this.renderer.info.autoReset=false
    this.canvas=this.renderer.domElement
    this.canvas.tabIndex=-1
    host.appendChild(this.canvas)
    this.canvas.setAttribute('aria-label','3D universe. Drag to rotate and scroll to zoom.')
    this.sky=new Sky(this.renderer)
    this.scene=new T.Scene()
    this.cam=new T.PerspectiveCamera(38,1,.002,650)
    this.key=new T.DirectionalLight(0xfff2d9,3.08)
    this.key.castShadow=true;this.key.shadow.mapSize.setScalar(2048)
    Object.assign(this.key.shadow.camera,{near:3,far:13,left:-1.22,right:1.22,bottom:-1.22,top:1.22})
    this.key.shadow.camera.updateProjectionMatrix()
    this.fill=new T.HemisphereLight(0xe0f2ff,0xadc3e4,1.42)
    this.bounce=new T.DirectionalLight(0xffdeb8,.13)
    this.bounce.position.set(.31,-2,2.3)
    this.scene.add(this.key,this.key.target,this.fill,this.bounce)
    this.raycaster=new T.Raycaster()
    this.panel=0
    this.pan=0
    this.pointer=null
    this.mode=0
    this.nodes=[]
    this.pointers=new Map()
    this.prefs=options
    this.prepared=false
    this.nav={aspect:1,zoom:1,yaw:0,pitch:0,center:new T.Vector3()}
    this.resize()
    this.bind()
    this.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.lost=true;this.onLost?.()})
    this.canvas.addEventListener('webglcontextrestored',()=>{this.lost=false;this.sky.repaint();this.onRestore?.()})
  }
  resize(){
    const w=this.host.clientWidth||innerWidth,h=this.host.clientHeight||innerHeight
    const dpr=this.quality?Math.min(1.7,window.devicePixelRatio||1,Math.sqrt(3800000/(w*h))):Math.min(1,Math.sqrt(1550000/(w*h)))
    this.w=w;this.h=h
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w,h,false)
    this.nav.aspect=w/h
    this.cam.aspect=w/h
    const usable=clamp((h-202)/h,.58,.774)
    const rate=Math.max(.21,Math.min(usable*.453,((w-305)/h)*.427,(w/h)*.379))
    const span=w<760||w/h<.95?Math.min(.321,Math.max(.123,w/h*.402)):rate
    this.nav.baseDistance=Math.sqrt(1+(1/(2*span*Math.tan(19*Math.PI/180)))**2)-1.017
    this.cam.updateProjectionMatrix()
    this.sky.resize(w,h,dpr)
  }
  setQuality(high){
    this.quality=high
    this.renderer.shadowMap.enabled=high
    this.resize()
  }
  open(u,mode,id=0,ix=HOME,state=null,preview=null) {
    // Only a matching creation preview can supply the terrain and sky.
    // The simulation and run key always come from the new game.
    const reuse=preview instanceof Planet&&preview===this.object&&preview.time===0&&u.t===0&&
      mode===0&&this.pinsSeed===u.seed&&this.id===id&&this.ix===ix
    this.rupture?.destroy()
    this.rupture=null
    this.endFlight()
    this.endStation()
    if(this.pinsSeed!==u.seed){this.pins=[];this.pinsSeed=u.seed}
    if(Array.isArray(state?.pins))this.pins=state.pins.slice(0,42).map(p=>p&&compact(p))
    if(this.pins?.length)this.pins=this.pins.filter(p=>reachable(u,p))
    this.endVisit()
    this.dropStreet()
    this.mode=mode
    this.id=id
    this.ix=ix
    const p=mode<2&&state?.remote
    this.remote=p&&reachable(u,p)&&p.s>=0&&(mode===0)===(p.ix>=0)?address(u.seed,p.g,p.s,p.ix):null
    if(this.remote?.mapped)this.remote=null
    // The generator reuses a small model index. Keep an empty, read-only
    // population view for survey scenery so local colonies cannot leak in.
    this.survey=this.remote?{seed:this.remote.sysSeed,get t(){return u.t},risk:u.risk,
      weatherSince:u.weatherSince,changed:0,getWorld:()=>null,visible:()=>false,lost:()=>false,
      paint:new Map(),systems:[],civs:[],remnants:new Set(),wards:[]}:null
    document.body.classList.toggle('surveying',!!this.remote)
    if(!reuse)this.object?.destroy()
    this.renderer.renderLists.dispose()
    this.scene.background=null
    this.key.castShadow=mode===0
    if(!reuse)this.sky.setLocation(this.survey?.seed??u.seed,this.remote?this.remote.m||worldMeta(this.remote.sysSeed,this.remote.id,this.remote.star.kind):worldMeta(u.seed,id,ix))
    if(reuse)this.object.sync(u,0)
    else if(this.remote)this.object=mode?new SystemMap(this,this.survey,this.remote.id):new Planet(this,this.survey,this.remote.id,this.remote.ix)
    else if(mode===0)this.object=u.lost?.(id,ix)?new Wreckage(this,u,id,ix):new Planet(this,u,id,ix)
    else if(mode===1)this.object=new SystemMap(this,u,id)
    else this.object=new StarChart(this,u,Math.floor(id/STARS),mode===3,state?.chart)
    this.pointers.clear()
    this.nodes=[]
    this.reset(true)
    if(state) {
      const nav=this.nav
      nav.drift=0
      if(Number.isFinite(state.yaw))nav.yaw=nav.targetYaw=state.yaw%TAU
      if(Number.isFinite(state.pitch))nav.pitch=nav.targetPitch=clamp(state.pitch,-1.56,1.56)
      if(Number.isFinite(state.zoom))nav.zoom=nav.targetZoom=clamp(state.zoom,...this.limits())
      if(Number.isFinite(state.tilt))nav.tilt=clamp(state.tilt,.03,1.22)
      if(Array.isArray(state.center)&&state.center.length===3&&state.center.every(v=>Number.isFinite(v)&&Math.abs(v)<1024))nav.center.fromArray(state.center)
      if(!mode&&Number.isInteger(state.focus)&&this.object.settlements[state.focus])this.object.sync(u,state.focus)
      if(mode&&Number.isInteger(state.track))nav.track=state.track
      if(!mode&&state.station&&this.object.port?.state)this.enterStation(u,state.station)
    }
  }
  shatter(power,seed){
    this.rupture?.destroy()
    this.rupture=new Rupture(power,seed)
  }
  launch(u,state){
    this.endFlight()
    this.flight=new Flight(this,u,state)
    this.nodes=[]
    this.pointer=null
  }
  endFlight(){
    if(!this.flight)return
    this.flight.destroy()
    this.flight=null
    this.keys.clear()
    this.nodes=[]
  }
  snapshot() {
    const {targetYaw:yaw,targetPitch:pitch,targetZoom:zoom,tilt,center,track}=this.nav
    return {station:this.station?.snapshot(),flight:this.flight?.snapshot(),chart:this.mode>=2?this.object.snapshot():undefined,remote:this.remote?compact(this.remote):undefined,pins:this.pins,mode:this.mode,id:this.id,ix:this.ix,yaw,pitch,zoom,tilt,center:center.toArray(),track,focus:this.object?.focus||0,visit:this.detail?.snapshot()||null}
  }
  get avatar(){return this.station?.avatar||this.detail?.avatar}
  get chart(){return this.mode>=2&&!this.flight&&this.object?.chosen?this.object:null}
  enterStation(u,state){
    if(!this.object.port?.state)return
    this.endFlight()
    this.endVisit()
    this.dropStreet()
    this.station??=new StationVisit(this,u,state)
    this.nodes=[]
    document.body.classList.add('inOrbit')
  }
  endStation(){
    if(!this.station)return
    this.station.destroy()
    this.station=null
    this.nodes=[]
    document.body.classList.remove('inOrbit')
  }
  dropStreet() {
    if(!this.street)return
    this.street.destroy()
    this.street=null
  }
  prepareStreet(u,i){
    if(this.street?.townIndex===i)return this.street
    this.dropStreet()
    this.object.weather.layer=0
    if(this.object.focus!==i)this.object.sync(u,i)
    this.street=new Village(this,u,this.clock,i)
    return this.street
  }
  visit(u,clock,i,state=null,wheel=null) {
    this.endStation()
    this.endVisit()
    this.clock=clock
    if(this.nav.zoom<8||this.street?.townIndex!==i&&!wheel)this.focusSurface(this.object.sites[i],26,true)
    this.detail=this.prepareStreet(u,i)
    this.detail.start(state,wheel)
    this.nodes=[]
    document.body.classList.add('visiting')
  }
  endVisit(animate=false) {
    if(!this.detail)return
    if(animate)this.detail.returnToMap()
    else this.dropStreet()
    this.detail=null
    this.nodes=[]
    document.body.classList.remove('visiting')
  }
  limits() {return this.mode===0?[.82,Math.max(63,this.nav.baseDistance/.049)]:this.mode===1?[.052,14]:[.64,this.mode===3?16384:8192]}
  reset(snap=false) {
    if(this.station){this.station.reset();return}
    if(this.detail){this.detail.reset();return}
    if(this.chart)this.chart.centerTo=null
    const n=this.nav
    n.targetZoom=this.mode===0&&this.object.meta?.biome==='rings'?.85:1
    n.targetYaw=0
    n.targetPitch=[0,.698,.8,.989][this.mode]
    n.tilt=1.055
    n.track=null
    n.center.set(0,0,0)
    n.drift=this.mode===0&&this.prefs.motion?1:0
    if(snap){n.zoom=n.targetZoom;n.pitch=n.targetPitch;n.yaw=0}
  }
  focusSurface(p,zoom=26,snap=false) {
    if(this.mode||!p)return
    const {yaw,pitch}=coords(p),n=this.nav
    n.targetYaw=n.yaw+Math.atan2(Math.sin(yaw-n.yaw),Math.cos(yaw-n.yaw))
    n.targetPitch=pitch
    n.targetZoom=clamp(zoom,...this.limits())
    n.drift=0
    if(snap)Object.assign(n,{yaw:n.targetYaw,pitch:n.targetPitch,zoom:n.targetZoom})
  }
  orbit(dx,dy,pan=false) {
    if(this.chart)this.chart.following=false
    if(this.flight)return this.flight.orbit(dx,dy,pan)
    if(this.station)return this.station.orbit(dx,dy)
    if(this.detail){this.detail.orbit(dx,dy,pan);return}
    const n=this.nav
    n.drift=0
    if(pan&&this.mode===0) {
      n.tilt=clamp(n.tilt+dy*.008,0,1.25)
      n.targetYaw+=dx/(this.h*n.zoom)*2
    }else if(pan) {
      if(this.chart)this.chart.centerTo=null
      n.track=null
      const delta=new T.Vector3(-dx,dy,0).multiplyScalar(2*this.cam.position.z*Math.tan(19*Math.PI/180)/this.h)
      delta.applyQuaternion(this.object.group.quaternion.clone().invert())
      n.center.add(delta)
    }else {
      const speed=(this.mode?3.65:2.18)/(this.h*(this.mode?1:n.zoom))
      n.targetYaw+=dx*speed
      n.targetPitch=clamp(n.targetPitch+dy*speed,this.mode===1?-.12:-1.565,1.565)
    }
    this.onMove?.()
  }
  zoomBy(factor,target) {
    if(this.flight)return this.flight.zoomBy(factor)
    if(this.chart){this.chart.following=false;return this.chart.zoomAt(factor,target)}
    if(this.station)return this.station.zoomBy(factor)
    if(this.detail){this.detail.zoomBy(factor,target);return}
    const n=this.nav
    if(this.mode===0&&factor>1&&n.targetZoom*factor>46&&this.object.settlements.length){
      // Resolve the surface direction at the camera target. A side panel
      // shifts the viewport and a fast scroll can lead the rendered camera.
      const p=[-Math.sin(n.targetYaw)*Math.cos(n.targetPitch),Math.sin(n.targetPitch),Math.cos(n.targetYaw)*Math.cos(n.targetPitch)]
      const i=this.object.nearest(p)
      if(p&&this.object.sites[i].reduce((d,x,k)=>d+(x-p[k])**2,0)<.0014){
        this.enterDetail?.(i,{yaw:n.targetYaw,pitch:n.targetPitch,zoom:n.targetZoom*factor})
        return
      }
    }
    if(!this.mode&&factor>1&&target&&n.zoom<24) {
      const pos=this.object.surfacePoint(...target)
      if(pos) {
        const {yaw,pitch}=coords(pos),amount=clamp(1-1/factor,.03,.62)
        n.targetYaw+=Math.atan2(Math.sin(yaw-n.targetYaw),Math.cos(yaw-n.targetYaw))*amount
        n.targetPitch=mix(n.targetPitch,pitch,amount)
      }
    }
    if(this.mode&&factor>1&&target&&n.track===null) {
      const hit=this.hit(...target)
      if(hit) {
        let p=this.mode===1?this.object.points.find(k=>k.n.ix===hit.i)?.pos:this.object.nodes.find(k=>k.id===hit.i)?.point
        if(p)n.center.lerp(p,clamp(1-1/factor,0,.7))
      }
    }
    n.targetZoom=clamp(n.targetZoom*factor,...this.limits())
    if(n.targetZoom<1.08&&this.mode){n.track=null;n.center.multiplyScalar(.6)}
    n.drift=0
    this.onMove?.()
  }
  project(v,cam=this.cam) {
    const q=v.clone().applyMatrix4(cam.matrixWorldInverse)
    const depth=-q.z
    q.applyMatrix4(cam.projectionMatrix)
    return {x:(q.x*.5+.5)*this.w,y:(.5-q.y*.5)*this.h,depth,visible:depth>cam.near&&Math.abs(q.x)<1.04&&Math.abs(q.y)<1.04}
  }
  pixelRadius(r,depth) {return .5*r*this.h/Math.tan(19*Math.PI/180)/depth}
  ray(x,y,cam=this.cam){
    this.raycaster.setFromCamera({x:x/this.w*2-1,y:1-y/this.h*2},cam)
    return this.raycaster.ray
  }
  hit(x,y) {
    if(this.flight)return this.flight.hit(x,y)
    if(this.chart)return this.chart.hit(x,y)
    if(this.detail)return this.detail.hit(x,y)
    if(this.avatar)return null
    let best=Infinity,result
    for(const n of this.nodes) {
      const d=Math.hypot(x-n.x,y-n.y)
      if(d<Math.max(14,(n.rad||0)+4)&&d<best) {best=d;result=n}
    }
    return result
  }
  starAt(x,y){
    if(this.street||this.flight)return
    if(this.station){
      const ray=this.ray(x,y)
      if(ray.distanceToPoint(this.object.group.position)<=1.06)return
      if(this.raycaster.intersectObject(this.object.port.platform,true).length)return
      return this.sky.hit(x,y,this.w,this.h)
    }
    if(this.mode===1){
      const center=this.project(new T.Vector3().setFromMatrixPosition(this.object.group.matrixWorld))
      if(center.visible&&Math.hypot(x-center.x,y-center.y)<this.pixelRadius(.94,center.depth))return this.remote?compact(this.remote):{g:Math.floor(this.id/STARS),s:this.id%STARS,ix:-1}
    }
    const ref=this.object.starAt?.(x,y)||(!this.chart&&this.sky.hit(x,y,this.w,this.h))
    if(this.remote&&ref)ref.g=this.remote.g
    return ref
  }
  bind() {
    const c=this.canvas
    c.addEventListener('contextmenu',e=>e.preventDefault())
    document.addEventListener('wheel',e=>{
      if(!e.target.closest('#stage,#markers,#sights'))return
      e.preventDefault()
      const amount=(e.deltaMode===1?18:1)*e.deltaY
      const pin=e.target.closest('[data-node="city"]')
      const center=pin&&amount<0?this.nodes.find(n=>n.i===Number(pin.dataset.id)):null
      this.zoomBy(Math.exp(-clamp(amount,-155,155)*.00205),center?[center.x,center.y]:[e.clientX,e.clientY])
    },{passive:false})
    c.addEventListener('pointerdown',e=>{
      this.pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
      // Locked mouse events already go to this canvas. Capturing them again
      // is invalid in Chromium and can leave a stuck drag after a menu.
      if(document.pointerLockElement!==c)c.setPointerCapture(e.pointerId)
      this.dragged=this.pointers.size>1
      this.dragOrigin={x:e.clientX,y:e.clientY}
    })
    c.addEventListener('pointermove',e=>{
      if(document.pointerLockElement===c)return
      const last=this.pointers.get(e.pointerId)
      const x=e.clientX,y=e.clientY
      this.pointer=[x,y]
      if(!last){this.onHover?.(x,y);return}
      if(!this.dragged&&Math.hypot(this.dragOrigin.x-x,this.dragOrigin.y-y)>4)this.dragged=true
      if(this.pointers.size===2) {
        const other=Array.from(this.pointers.values()).find(p=>p!==last)
        const before=Math.hypot(last.x-other.x,last.y-other.y),after=Math.hypot(x-other.x,y-other.y)
        if(before>6&&after>6)this.zoomBy(after/before,[(x+other.x)*.5,(y+other.y)*.5])
      }else if(this.dragged){
        this.orbit(x-last.x,y-last.y,e.shiftKey||e.buttons===2)
        c.classList.add('dragging')
      }
      last.x=x;last.y=y
    })
    c.addEventListener('pointerleave',()=>{this.pointer=null;this.onHover?.(-1,-1)})
    document.addEventListener('pointerlockchange',()=>{
      this.pointers.clear()
      this.dragged=false
      c.classList.remove('dragging')
      if(document.pointerLockElement!==c)return
      if(!this.avatar||this.flight||!document.hasFocus())document.exitPointerLock()
      else if(this.inputBlocked)this.avatar.suspendLook()
    })
    for(const type of ['pointerup','pointercancel','lostpointercapture'])c.addEventListener(type,e=>{
      if(!this.pointers.has(e.pointerId))return
      this.pointers.delete(e.pointerId)
      if(!this.pointers.size) {
        c.classList.remove('dragging')
        if(!this.dragged&&type==='pointerup'&&e.button===0)this.onTap?.(e.clientX,e.clientY,this.hit(e.clientX,e.clientY))
      }
    })
  }
  draw(time,u,dt) {
    if(this.lost)return
    if(this.flight)return this.flight.draw(time,dt)
    const n=this.nav
    const speed=this.prefs.motion?1-Math.exp(-dt*10):1
    n.zoom=Math.exp(mix(Math.log(n.zoom),Math.log(n.targetZoom),speed))
    n.pitch=mix(n.pitch,n.targetPitch,speed)
    n.yaw=mix(n.yaw,n.targetYaw,speed)
    n.dayNight=this.prefs.night
    n.clouds=this.prefs.clouds
    if(this.prefs.spin&&!this.detail&&!this.station&&this.mode===0&&n.zoom<1.65&&this.pointers.size===0)n.targetYaw+=dt*.036
    this.pan=mix(this.pan,this.panel,speed)
    const narrow=this.w<800
    const x=narrow?0:(this.mode===0?-this.w*.017:0)+this.pan*.43
    const y=narrow?(this.h<640?14:0):this.h*(this.composing?.064:.017)
    this.cam.setViewOffset(this.w,this.h,x,y,this.w,this.h)
    this.object.update(time,n,this.survey||u,dt)
    this.object.placeCamera(this.cam,n,time)
    if(this.station?.check()){
      if(this.station.avatar)return this.station.avatar.draw(time,dt)
      this.nodes=this.station.update(this.cam,time,dt)
      this.renderer.info.reset()
      this.renderer.clear()
      this.sky.render(time,this.station.yaw,this.station.pitch,false,1)
      this.renderer.render(this.scene,this.cam)
      return
    }
    if(!this.detail&&this.mode===0&&this.clock&&this.object.settlements.length) {
      const p=[-Math.sin(n.yaw)*Math.cos(n.pitch),Math.sin(n.pitch),Math.cos(n.yaw)*Math.cos(n.pitch)]
      const i=this.object.nearest(p)
      const near=this.object.sites[i].reduce((d,x,k)=>d+(x-p[k])**2,0)
      if(n.zoom>=10&&near<.0078)this.prepareStreet(u,i)
      else if(n.zoom<8||near>.013||this.street?.townIndex!==this.object.focus)this.dropStreet()
    }
    this.renderer.info.reset()
    this.renderer.clear()
    if(this.street) {
      const entries=this.street.update(time,dt)
      this.renderer.render(this.street.scene,this.street.cam)
      this.prepared=true
      if(this.releaseLighting&&u.t>=3){
        this.releaseLighting()
        this.releaseLighting=null
      }
      this.nodes=this.detail?entries:this.object.labels(n)
      return
    }
    if(!u.ended)this.sky.render(time,n.yaw,n.pitch,this.mode===0&&!this.object.vacant,n.zoom,this.mode<2)
    this.renderer.render(this.scene,this.cam)
    this.nodes=this.object.labels(n)
    if(!this.prepared&&this.mode===0&&this.object.land){
      this.prepared=true
      this.releaseLighting=prepareStreetLighting(this.renderer,this.cam)
    }
    if(this.rupture&&!this.rupture.draw(this,dt)){this.rupture.destroy();this.rupture=null}
  }
}
