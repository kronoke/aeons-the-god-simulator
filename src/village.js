import * as T from 'three'
import { clamp,mix,TAU,hash,rand,smooth,format } from './core.js'
import { BLOCK,HOUSE_SIZE,HOUSES,residentCount,resident,rosterYear,local,schedule,emergencyPlan,neighborhoodMotion } from './residents.js'
import {Avatar} from './avatar.js'
import {localOffices} from './leadership.js'
import {wildlife} from './sandbox.js'
import {Weather} from './weather.js'
import {TownLife} from './fauna.js'
import {Traffic} from './traffic.js'
import {person,stride,outfit} from './people.js'
import {garden,homeModel,plaza,firepit,carried,orrery,villageClock} from './villageArt.js'
import {dispose,Batch,shape,haloTexture} from './shape.js'
import {streetUnit,neighborhood,residence} from './layout.js'
import {streets} from './districtArt.js'
import {lotModel,rubble,scaffold,stageIndex} from './settlements.js'
const UP=new T.Vector3(0,1,0)
const baseAim=new T.Vector3(0,1.35,.16)
const zero=new T.Vector3()
const p=new T.Vector3()
const lerpAngle=(a,b,f)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*f

function pose(actor,state,r,time,rig) {
  const {body,arms,legs,shins,hands,face,torso}=actor.userData
  const t=time+r.index*1.745,beat=Math.sin(t*3.73),breath=Math.sin(t*2.62)
  const active=state.pose==='walk'
  stride(actor,time,active?1:0,0)
  body.position.setX(0)
  body.position.z=0
  body.rotation.set(0,0,0)
  arms[0].rotation.z=-.16;arms[1].rotation.z=.16
  if(state.pose==='sleep'){
    body.rotation.z=r.seat%2===0?Math.PI/2:-Math.PI/2
    body.position.x=(r.seat%2===0?1:-1)*.51
    body.position.y=.236+breath*.009
    face.rotation.x=-.048
    face.rotation.y=.021
    face.userData.openEyes.visible=false
    face.userData.closedEyes.visible=true
  }else if(!active){
    body.position.y=.006*breath
    face.rotation.x=.037+.07*Math.sin(t*1.24)
    if(state.pose==='sit'){
      body.position.y=-.264
      for(let i=0;i<2;i++){legs[i].rotation.x=-1.43;shins[i].rotation.x=.61}
      arms[0].rotation.x=-.7;arms[1].rotation.x=-.71
      hands[0].rotation.x=-.38;hands[1].rotation.x=-.4
    }
    if(state.pose==='pick'||state.pose==='dip'){
      const lean=.55+.5*beat
      torso.rotation.x=.32+.42*lean
      face.rotation.y=0
      arms[0].rotation.x=-1.29+beat*.43
      arms[1].rotation.x=-.79-.42*beat
      hands[0].rotation.x=-.33+.16*breath
      hands[1].rotation.x=-.46
      body.position.y=-.086*lean
      legs[0].rotation.x=legs[1].rotation.x=-.41*lean
      shins[0].rotation.x=shins[1].rotation.x=.916*lean
    }
    if(state.pose==='cook'||state.pose==='craft'||state.pose==='weave'){
      torso.rotation.x=.18+.071*beat
      face.rotation.x=.213
      arms[0].rotation.x=-1.11-.34*beat
      arms[1].rotation.x=-1.02+.39*beat
      hands[0].rotation.x=-.48-.26*beat
      hands[1].rotation.x=-.39+.25*beat
    }
    if(state.pose==='play') {
      const h=Math.abs(beat)
      body.position.y=.18*h
      arms[0].rotation.z=-.25-1.54*h;arms[1].rotation.z=.25+1.54*h
      face.rotation.y=Math.sin(t)*.54
    }
    if(state.pose==='idle'){
      arms[0].rotation.x=-.06+breath*.096
      arms[1].rotation.x=-.075-breath*.098
      if(Math.sin(t*.71)>.66){arms[0].rotation.z=-.76;hands[0].rotation.x=-1.09+.23*beat}
    }
    torso.position.z=-Math.sin(torso.rotation.x)*.41
    torso.position.y=.044+(1-Math.cos(torso.rotation.x))*.41
  }
  if(rig.held!==state.prop) {
    if(rig.item)dispose(rig.item)
    rig.held=state.prop
    rig.item=state.prop?carried(body,state.prop):null
  }
  if(state.prop) {
    arms[0].rotation.x=arms[1].rotation.x=-.46
    hands[0].rotation.x=hands[1].rotation.x=-1.03
    arms[0].rotation.z=.07;arms[1].rotation.z=-.07
    rig.item.position.y=.462+.007*beat
  }
}
export class Village {
  constructor(view,u,clock,townIndex) {
    this.view=view;this.u=u;this.clock=clock
    this.planet=view.object
    this.world=this.planet.w;this.civ=this.planet.civ
    this.meta=this.planet.meta
    this.townIndex=townIndex
    this.unit=streetUnit(townIndex)
    this.block=0
    this.hold=false
    this.scene=new T.Scene()
    // Keep the real planet in the shot. A floating origin here lets rooms,
    // feet and furniture keep their precision even on the far side of a world.
    this.context=new T.Group()
    this.context.matrixAutoUpdate=false
    this.context.add(this.planet.group)
    this.scene.add(this.context)
    this.cam=new T.PerspectiveCamera()
    this.weather=new Weather(this.scene,this.meta.k)
    this.layer=new T.Group();this.scene.add(this.layer)
    this.sky=new T.Color(0xfde9b9)
    this.scene.background=this.sky
    this.scene.fog=new T.FogExp2(0xfce1af,0)
    this.ambient=new T.HemisphereLight(0xfff7e2,0xd7a78a,1.8)
    this.sun=new T.DirectionalLight(0xffe8bb,2.48)
    this.sun.position.set(-10,17,8)
    this.sun.castShadow=true
    this.sun.shadow.mapSize.setScalar(2048)
    this.sun.shadow.bias=-.000076;this.sun.shadow.normalBias=.022
    this.rim=new T.DirectionalLight(0xc9f2ff,1.28)
    this.rim.position.set(4,4,-6)
    this.scene.add(this.ambient,this.sun,this.sun.target,this.rim)
    this.rigs=[];this.homes=[];this.lots=[]
    this.personId=null;this.indoor=null;this.hover=null
    this.center=baseAim.clone()
    this.wantCenter=baseAim.clone()
    this.pitch=.52;this.yaw=0
    this.goalPitch=this.pitch;this.goalYaw=this.yaw
    this.distance=36;this.goalDistance=this.distance
    this.labels=[]
    this.selectedRing=new T.Mesh(new T.RingGeometry(.444,.468,48),new T.MeshBasicMaterial({color:0xffed9b,transparent:true,opacity:.97,side:T.DoubleSide,depthWrite:false}))
    this.selectedRing.rotation.x=-Math.PI*.5
    this.selectedRing.visible=false
    this.scene.add(this.selectedRing)
    this.sync(true)
  }
  get fit(){return Math.max(1,1.04/this.view.nav.aspect)}
  get guard(){return Math.max(0,this.planet.geo.snap(this.planet.sites[this.townIndex])-1.014)*.33}
  distanceFor(zoom){return (this.view.nav.baseDistance/zoom+this.guard)/this.unit/this.fit}
  get maxDistance(){return this.distanceFor(43)}
  start(restore,wheel) {
    this.endWalk()
    this.hold=restore?.hold===true
    this.departing=null
    this.indoor=this.personId=null
    this.block=Number.isSafeInteger(restore?.block)?restore.block:0
    this.sync()
    this.reset()
    this.arriving=!restore
    if(wheel){
      const {yaw,pitch,zoom}=wheel
      const site=p.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
      site.multiplyScalar(this.planet.geo.snap(site.toArray())+.0033)
      this.wantCenter.copy(site.applyMatrix4(this.toTown))
      this.wantCenter.y=clamp(this.wantCenter.y,1,3.3)
      this.goalDistance=clamp(this.distanceFor(zoom),1.83,this.maxDistance)
      this.goalPitch=clamp(Math.PI/2-this.view.nav.tilt,.084,1.56)
      this.goalYaw=0
    }
    if(restore){
      this.overlay=restore.overlay===true
      if(Number.isInteger(restore.lot)&&this.plan.plots[restore.lot])this.showLot(restore.lot)
      if(restore.tracking)this.trackWork()
      if(Number.isInteger(restore.visitor))this.followVisitor(restore.visitor)
      if(Number.isInteger(restore.personId)&&restore.personId>=0&&restore.personId<this.population)this.follow(restore.personId)
      if(Number.isInteger(restore.inside)&&this.homes[restore.inside])this.enterHouse(restore.inside)
      if(Number.isFinite(restore.distance))this.goalDistance=clamp(restore.distance,1.83,this.maxDistance)
      if(Number.isFinite(restore.pitch))this.goalPitch=clamp(restore.pitch,.084,1.56)
      if(Number.isFinite(restore.yaw))this.goalYaw=restore.yaw
      if(restore.layout===2&&Array.isArray(restore.center)&&restore.center.length===3&&restore.center.every(n=>Number.isFinite(n)&&Math.abs(n)<108))this.wantCenter.fromArray(restore.center)
      this.distance=this.goalDistance;this.pitch=this.goalPitch;this.yaw=this.goalYaw;this.center.copy(this.wantCenter)
      if(restore.avatar)this.startWalk(restore.avatar)
    }
  }
  startWalk(state){
    if(this.avatar)return
    this.avatar=new Avatar(this,state)
    this.arriving=false
    this.showPowers=false
    this.center.copy(this.avatar.eye)
  }
  endWalk(){
    if(!this.avatar)return
    const {eye,yaw}=this.avatar
    this.avatar.destroy()
    this.avatar=null
    this.showPowers=false
    this.reset()
    if(eye.length()<this.plan.extent+13){
      this.wantCenter.set(eye.x,1.36,eye.z)
      this.goalDistance=21;this.goalYaw=yaw
    }
  }
  returnToMap() {
    this.endWalk()
    this.hold=false
    this.arriving=false
    this.tracking=false
    this.visitor=null
    this.departing={center:this.center.clone(),yaw:this.yaw,pitch:this.pitch,distance:this.distance,elapsed:0}
    this.indoor=this.personId=null
    this.showPowers=false
  }
  snapshot() {
    return {avatar:this.avatar?.snapshot(),layout:2,lot:this.lot,overlay:!!this.overlay,visitor:this.visitor,tracking:!!this.tracking,block:this.block,hold:this.hold,personId:this.personId,inside:this.indoor,distance:this.goalDistance,pitch:this.goalPitch,yaw:this.goalYaw,center:this.wantCenter.toArray(),town:this.townIndex}
  }
  get town(){return this.view.object.settlements[this.townIndex]||this.view.object.settlements[0]}
  get population(){return residentCount(this.u,this.world,this.town,this.clock.fraction)}
  get blocks(){return Math.max(1,Math.ceil(this.population/BLOCK))}
  get companion(){return this.life?.members[this.visitor]}
  get watched(){return this.personId===null?null:this.rigs[this.personId%BLOCK]}
  manifest(power){this.weather.cast(power)}
  sync(refreshRoster=false) {
    const {u,civ:c,meta,planet}=this
    if(!planet.settlements[this.townIndex])this.townIndex=0
    const s=this.town,plan=planet.towns.plans[this.townIndex]
    if(this.plan!==plan)this.toTown=plan.frame.clone().invert()
    this.plan=plan
    if(this.tracking&&this.workIndex!==(plan.project?.index??-1))this.frameWork()
    this.block=clamp(this.block,0,this.blocks-1)
    const start=BLOCK*this.block,count=Math.min(this.population-start,BLOCK)
    const homes=Math.ceil(count/HOUSE_SIZE)
    const age=c.age,blight=c.blighted>u.t,ruin=plan.ruined
    const year=rosterYear(u,this.clock)
    const guests=wildlife(u,planet.w,s)
    const groundKey=[plan.seed,age>=12?12:age>=8?8:age?1:0,Math.min(18,plan.plots.length),plan.built>6,!!plan.landmark,Math.ceil(plan.extent),blight].join('|')
    const lifeKey=[plan.seed,age,Math.min(6,plan.plots.length),age>=11?plan.project?.index:null,!!plan.landmark,guests.map(m=>m.k).join(',')].join('|')
    const key=[plan.key,blight,count,this.block,plan.working?stageIndex(s):-1].join('|')
    const hazard=this.hazard=emergencyPlan(this.world,s,u.t)
    const livingKey=[plan.key,this.block,count,year,c.birth,hazard,u.t,c.gov.terms].join('|')
    const k=plan.seed
    if(this.streetPlan!==plan.key){
      this.traffic?.destroy()
      this.traffic=new Traffic(this.layer,plan)
      this.streetPlan=plan.key
    }
    if(this.personId!==null&&this.personId>=this.population)this.personId=null
    if(this.indoor!==null&&this.indoor>=homes)this.indoor=null
    if(groundKey!==this.groundKey){
      dispose(this.garden)
      this.garden=garden(this.layer,k,planet.weather.climate.shelter&&meta.biome!=='volcanic'?'basalt':meta.biome,plan,age,blight)
      this.groundKey=groundKey
    }
    if(lifeKey!==this.lifeKey){
      const selected=this.companion
      this.life?.destroy()
      this.life=new TownLife(this.layer,meta,plan,guests)
      if(selected)this.visitor=this.life.members.findIndex(m=>m.guest===selected.guest&&m.name===selected.name)
      if(!this.companion)this.visitor=null
      this.lifeKey=lifeKey
    }
    const plazaKey=[k,age,blight,ruin,u.t>=3].join('|')
    if(this.plazaKey!==plazaKey){
      dispose(this.plaza);dispose(this.fire?.group)
      this.plaza=plaza(this.layer,k,age,blight)
      this.fire=age>=12&&!ruin?orrery(this.layer,k,age):age>=8&&!ruin?villageClock(this.layer,age):firepit(this.layer,u.t>=3&&!ruin,ruin)
      this.plazaKey=plazaKey
    }
    const roadKey=[k,age,plan.plots.length>6,plan.urban.key].join('|')
    if(this.roadKey!==roadKey){
      dispose(this.roadMesh)
      const roads=new Batch()
      streets(roads,new T.Matrix4(),plan)
      this.roadMesh=roads.finish(this.layer)
      this.roadKey=roadKey
    }
    if(key!==this.key){
      this.neighborhood=neighborhood(plan,this.block,homes)
      if(this.indoor!==null&&this.neighborhood.homes[this.indoor]?.damage)this.reset()
      dispose(this.structures)
      const previous=this.homes
      this.homes=[];this.lots=[]
      const active=new Set(this.neighborhood.homes)
      for(let i=0;i<homes;i++){
        const h=this.neighborhood.homes[i]
        const headcount=Math.min(HOUSE_SIZE,count-i*HOUSE_SIZE)
        const homeKey=[age,h.k,h.floors,h.finished,!!h.damage,headcount].join('|')
        let home=previous[i]
        if(home?.key!==homeKey){
          dispose(home?.node)
          home=homeModel(this.layer,i,h,age,headcount)
          home.key=homeKey
        }else home.h=h
        this.homes.push(home)
      }
      for(let i=homes;i<previous.length;i++)dispose(previous[i].node)
      const b=new Batch(),f=new T.Matrix4()
      for(const h of plan.obstacles){
        if(active.has(h)&&h.finished)continue
        const node=b.subset()
        if(ruin||h.damage)rubble(b,f,h)
        else if(h.underway)scaffold(b,f,h,stageIndex(s))
        else if(h.finished)lotModel(b,f,h,age,c.id,blight)
        else continue
        this.lots.push({h,node})
      }
      this.structures=b.finish(this.layer)
      this.key=key
    }
    if(refreshRoster||livingKey!==this.livingKey){
      const offices=this.offices=localOffices(c,this.world,s,u.t)
      const old=this.rigs
      this.rigs=[]
      for(let i=0;i<count;i++){
        const citizen=resident(c,this.world,s,start+i,year,offices)
        const size=(citizen.child?(citizen.years<3?.81:1.08+.025*citizen.years):1.76)*(.969+.052*rand(citizen.k,3))
        const prior=old[i]
        if(prior&&outfit(prior.age)===outfit(age)&&prior.citizen.k===citizen.k&&prior.citizen.model===citizen.model&&prior.citizen.child===citizen.child){
          if(prior.age!==age||prior.hazard!==hazard||prior.address!==this.neighborhood.key||prior.citizen.job!==citizen.job||(prior.citizen.years<3)!==(citizen.years<3)){
            prior.age=age
            prior.hazard=hazard
            prior.plan=schedule(citizen,this.neighborhood,age,hazard)
            prior.address=this.neighborhood.key
          }
          prior.citizen=citizen
          prior.size=size
          prior.actor.scale.setScalar(size)
          this.rigs.push(prior)
          continue
        }
        if(prior){dispose(prior.actor);dispose(prior.shadow)}
        const actor=person(citizen.model,citizen.k,c.id,age,citizen.child)
        actor.scale.setScalar(size)
        this.layer.add(actor)
        const shadow=new T.Mesh(shape('plane'),new T.MeshBasicMaterial({color:0x281a0e,transparent:true,opacity:.58,map:haloTexture(),depthWrite:false}))
        shadow.scale.set(1.26,1,1.01)
        this.layer.add(shadow)
        this.rigs.push({i,citizen,actor,size,shadow,hazard,plan:schedule(citizen,this.neighborhood,age,hazard),held:undefined,age,address:this.neighborhood.key})
      }
      for(let i=count;i<old.length;i++){dispose(old[i].actor);dispose(old[i].shadow)}
      this.livingKey=livingKey
    }
  }
  frameWork(){
    const site=this.plan.project
    this.workIndex=site?.index??-1
    this.wantCenter.set(site?.x||0,site?1.7:2.9,site?.z||0)
    this.goalPitch=site?.79:1.16
    this.goalYaw=(site?.a||0)+.26
    this.goalDistance=site?site.kind==='highrise'?34:22:Math.min(this.maxDistance,Math.max(46,this.plan.extent*2.71))
  }
  showLot(i){
    const h=this.plan.plots[i]
    if(!h)return
    this.endWalk()
    this.reset()
    this.lot=i
    this.wantCenter.set(h.x,h.kind==='highrise'?5:1.38,h.z)
    this.goalDistance=h.kind==='highrise'?32:21
    this.goalPitch=.66;this.goalYaw=h.a+.3
  }
  trackWork(){
    if(this.tracking)return this.reset()
    this.lot=null
    this.personId=this.indoor=null
    this.visitor=null
    this.tracking=true
    this.frameWork()
  }
  reset() {
    this.lot=null
    this.visitor=null
    this.tracking=false
    this.indoor=null;this.personId=null
    this.goalPitch=this.plan.built>2?.645:.429;this.goalYaw=0
    this.goalDistance=this.plan.built>2?Math.min(this.maxDistance,36.8):18.65
    this.wantCenter.copy(baseAim)
  }
  changeBlock(block) {
    this.block=clamp(block,0,this.blocks-1)
    this.reset()
    this.sync()
  }
  followVisitor(i){
    if(!this.life?.members[i])return
    this.reset()
    this.visitor=i
    this.goalDistance=3.75
    this.goalPitch=.256
  }
  follow(ordinal) {
    this.lot=null
    this.visitor=null
    this.tracking=false
    ordinal=clamp(ordinal,0,this.population-1)
    const block=Math.floor(ordinal/BLOCK)
    if(this.block!==block)this.changeBlock(block)
    this.indoor=null
    this.personId=ordinal
    this.goalDistance=5.84
    this.goalPitch=.294;this.goalYaw=-.1
  }
  enterHouse(i) {
    this.lot=null
    this.visitor=null
    this.tracking=false
    if(i>=5){
      const address=i-5
      if(address*HOUSE_SIZE>=this.population)return
      this.changeBlock(Math.floor(address/5))
      i=address%5
    }
    const home=this.homes[i]
    if(!home||home.h.damage)return
    this.personId=null
    this.indoor=i
    this.goalPitch=.825
    this.goalYaw=home.h.a
    this.goalDistance=9.08
    this.wantCenter.set(home.h.x,.53,home.h.z)
  }
  orbit(dx,dy,pan) {
    if(this.avatar)return this.avatar.look(dx,dy)
    this.tracking=false
    const factor=550/Math.max(380,this.view.h)
    if(!pan){
      this.goalYaw-=dx*.0066*factor
      this.goalPitch=clamp(this.goalPitch+dy*.0056*factor,.084,1.48)
      if(this.indoor!==null) {
        const a=this.homes[this.indoor].h.a
        this.goalYaw=clamp(this.goalYaw,a-1.3,a+1.3)
      }
    }else{
      this.visitor=this.personId=this.indoor=null
      const scale=this.distance/this.view.h*.698
      this.wantCenter.x-=scale*(dx*Math.cos(this.yaw)+dy*Math.sin(this.yaw))
      this.wantCenter.z+=scale*(dx*Math.sin(this.yaw)-dy*Math.cos(this.yaw))
      const limit=Math.max(36,this.plan.extent+6)
      this.wantCenter.x=clamp(this.wantCenter.x,-limit,limit);this.wantCenter.z=clamp(this.wantCenter.z,-limit,limit)
      this.wantCenter.y=1
    }
  }
  zoomBy(factor,target) {
    if(this.avatar)return this.avatar.lens(factor)
    this.tracking=false
    const next=this.goalDistance/factor
    if(factor<1&&next>this.maxDistance){
      const zoom=this.view.nav.baseDistance/Math.max(.01,next*this.unit*this.fit-this.guard)
      this.view.leaveDetail?.(zoom)
      return
    }
    if(target&&!this.companion&&this.personId===null&&this.indoor===null&&!this.arriving&&factor>1){
      const ray=this.view.ray(...target,this.cam)
      const height=1.18
      if(ray.direction.y<-.04){
        const hit=ray.at((height-ray.origin.y)/ray.direction.y,p)
        const limit=Math.max(36,this.plan.extent+6)
        this.wantCenter.lerp(hit,clamp(1-1/factor,.01,.64))
        this.wantCenter.x=clamp(this.wantCenter.x,-limit,limit)
        this.wantCenter.z=clamp(this.wantCenter.z,-limit,limit)
      }
    }
    this.goalDistance=clamp(next,1.83,this.maxDistance)
    if(this.personId===null&&this.indoor===null&&next<30)this.wantCenter.y=1.2
  }
  mapCamera() {
    const {planet,view,cam,context}=this
    // The inverse of the rendered, rotated globe maps both the terrain
    // and the eye into the same tangent frame. This also works at the poles.
    context.matrix.copy(planet.group.matrix).invert().premultiply(this.toTown)
    context.matrixWorldNeedsUpdate=true
    cam.copy(view.cam,false)
    cam.applyMatrix4(context.matrix)
    cam.scale.setScalar(1)
    const aim=new T.Vector3(0,0,planet.aim).applyMatrix4(context.matrix)
    const offset=cam.position.clone().sub(aim)
    const length=offset.length()
    const pitch=Math.asin(clamp(offset.y/length,-1,1)),yaw=Math.atan2(offset.x,offset.z)
    const distance=length/this.fit
    if(this.departing){
      const d=this.departing,t=smooth(0,.48,d.elapsed)
      this.center.lerpVectors(d.center,aim,t)
      this.yaw=lerpAngle(d.yaw,yaw,t);this.pitch=mix(d.pitch,pitch,t)
      this.distance=Math.exp(mix(Math.log(d.distance),Math.log(distance),t))
      if(t>=1)this.departing=null
    }else if(view.detail!==this||this.arriving){
      this.center.copy(aim);this.pitch=pitch;this.yaw=yaw;this.distance=distance
      this.arriving=false
    }
  }
  light(time,dt,distance) {
    const {view,sun,ambient,rim}=this
    const depth=smooth(76,16,distance)
    const night=view.prefs.night?smooth(.52,1,.5-.5*Math.cos(time*.015)):0
    this.weather.update(this,time,dt,night)
    const storm=this.weather.pulse?1:0
    const amount=Math.max(depth,storm)
    this.scene.fog.density*=amount*.575
    sun.intensity=mix(view.key.intensity,sun.intensity,amount)
    ambient.intensity=mix(view.fill.intensity,ambient.intensity,amount)
    rim.intensity=mix(view.bounce.intensity,rim.intensity,amount)
    sun.color.lerp(view.key.color,1-amount)
    ambient.color.lerp(view.fill.color,1-amount)
    ambient.groundColor.set(0xd7a78a).lerp(view.fill.groundColor,1-amount)
    rim.color.set(0xc9f2ff).lerp(view.bounce.color,1-amount)
    rim.position.copy(view.bounce.position).transformDirection(this.context.matrix).lerp(p.set(4,4,-6).normalize(),depth)
    const size=clamp(distance*.7+1,4.6,350)
    const range=size*2.4+28
    sun.target.position.copy(this.center)
    sun.position.copy(view.key.position).sub(view.key.target.position).transformDirection(this.context.matrix)
    sun.position.lerp(p.set(-9,17,8).normalize(),depth).normalize().multiplyScalar(range).add(this.center)
    const sc=sun.shadow.camera
    if(Math.abs(size-sc.right)>.03){
      Object.assign(sc,{left:-size,right:size,bottom:-size,top:size,near:1,far:range*2})
      sun.shadow.normalBias=.009+size*.00096
      sc.updateProjectionMatrix()
    }
  }
  update(time,dt) {
    this.sync()
    const {view,planet,cam}=this
    const street=view.detail===this
    if(this.departing)this.departing.elapsed+=view.prefs.motion?dt:1
    this.mapCamera()
    const v=street?(view.prefs.motion?1-Math.exp(-dt*9):1):0
    const indoors=this.indoor
    planet.towns.focusMesh.visible=false
    planet.walkers.mesh.visible=false
    planet.flowers.visible=false
    this.fire.animate(time)
    if(this.flashes?.length)this.flashes=this.flashes.filter(a=>a.draw(dt))
    let autoInside=-1
    this.selectedRing.visible=false
    const positions=neighborhoodMotion(this.rigs,time,this.neighborhood)
    for(const rig of this.rigs){
      const r=rig.citizen,t=positions[rig.i]
      const h=this.homes[r.house].h
      const floor=t.pose==='sleep'?.52:t.indoor?.105:0
      const angle=t.pose==='sleep'?h.a:t.yaw
      rig.actor.position.set(t.x,floor,t.z)
      rig.actor.rotation.y=rig.state?lerpAngle(rig.actor.rotation.y,angle,1-Math.exp(-dt*12)):angle
      pose(rig.actor,t,r,time,rig)
      rig.shadow.position.set(t.x,floor+.016,t.z)
      rig.state=t
      rig.hidden=h.finished&&t.indoor&&Math.hypot(t.x-h.x,t.z-h.z)<2.74
      if(r.ordinal===this.personId) {
        if(t.indoor)autoInside=r.house
        this.wantCenter.set(t.x,floor+rig.size*(t.pose==='sleep'?.22:t.pose==='sit'?.38:mix(.565,.766,smooth(5.8,1.83,this.goalDistance))),t.z)
        this.selectedRing.visible=t.pose!=='sleep'
        this.selectedRing.position.set(t.x,floor+.021,t.z)
      }
    }
    this.life.update(time,dt,indoors===null)
    const closed=this.hazard==='flood'||this.hazard==='blizzard'||this.hazard==='cyclone'
    this.traffic.update(time,indoors===null&&(!closed||this.overlay),!!this.overlay)
    if(this.lot!=null){
      const h=this.plan.plots[this.lot]
      if(!h)this.lot=null
      else{
        this.selectedRing.visible=true
        this.selectedRing.position.set(h.x,.25,h.z)
      }
    }
    this.selectedRing.scale.setScalar(this.lot!=null?10.16:1)
    if(this.companion){
      this.wantCenter.copy(this.companion.root.position)
      this.wantCenter.y=this.companion.height
      this.selectedRing.position.copy(this.companion.root.position)
      this.selectedRing.position.y=.024
      this.selectedRing.visible=true
    }
    this.center.lerp(this.wantCenter,v)
    this.yaw=lerpAngle(this.yaw,this.goalYaw,v)
    this.pitch=mix(this.pitch,Math.max(this.goalPitch,autoInside>=0?.68:0),v)
    this.distance=Math.exp(mix(Math.log(this.distance),Math.log(this.goalDistance),v))
    const distance=this.distance*this.fit
    if(street||this.departing){
      const a=distance*Math.cos(this.pitch)
      cam.position.set(a*Math.sin(this.yaw),Math.sin(this.pitch)*distance,a*Math.cos(this.yaw)).add(this.center)
      cam.lookAt(this.center)
    }
    cam.near=clamp(distance*.0018,.022,.61);cam.far=3100
    cam.updateProjectionMatrix();cam.updateMatrixWorld(true)
    if(this.avatar)this.avatar.update(dt)
    this.light(time,dt,this.avatar?Math.max(20,this.avatar.lift):distance)
    const isolating=street&&!this.departing&&((this.avatar?this.avatar.lift<6:distance<37&&this.pitch>.29)||indoors!==null)
    planet.transport.mesh.visible=!isolating
    planet.port.root.visible=!isolating&&!!planet.port.state
    for(const [id,pool] of planet.towns.chunks)pool.node.visible=id!=='focus'&&!isolating
    this.labels=[]
    const hideAll=indoors!==null
    const obstructs=(q,r,height)=>{
      if(!street||this.avatar||this.pitch>1.19)return false
      const eye=cam.position,dx=eye.x-this.center.x,dz=eye.z-this.center.z
      const t=clamp(((q.x-this.center.x)*dx+(q.z-this.center.z)*dz)/Math.max(.01,dx*dx+dz*dz))
      if(t<.012||mix(this.center.y,eye.y,t)>height)return false
      return Math.hypot(q.x-this.center.x-t*dx,q.z-this.center.z-t*dz)<r
    }
    for(const {h,node} of this.lots){
      const height=h.kind==='field'?1:h.kind==='highrise'?Math.max(19,h.size*3.4*((h.floors||4)*.145+.42)):['port','tower','hall','mill','reservoir','exchange','temple'].includes(h.kind)?24:8+((h.floors||1)-1)*2.59
      const hidden=obstructs(h,4.83,height)
      node.visible=!hidden&&(!hideAll||Math.hypot(this.center.x-h.x,this.center.z-h.z)>5)
      if(street&&node.visible&&!hideAll&&!this.watched&&h.finished&&residence(h.kind)&&h.home*HOUSE_SIZE<this.population){
        const pil=view.project(p.set(h.x,3.1,h.z),cam)
        if(pil.visible)this.labels.push({...pil,kind:'house',i:5+h.home,name:'Home '+format(h.home+1),rad:view.pixelRadius(2.1,pil.depth),major:false})
      }
    }
    for(const h of this.homes){
      const q=h.h
      const active=!this.avatar&&(indoors===h.index||autoInside===h.index)
      const behind=obstructs(q,4.04,5.6+((q.floors||1)-1)*2.59)
      h.node.visible=active||!hideAll&&!behind
      h.lid.visible=!active&&!behind
      h.light.visible=active||this.avatar?.room?.index===q.index
      if(!street||q.damage||!h.node.visible)continue
      const pil=view.project(p.set(q.x,2.72+((q.floors||1)-1)*2.59,q.z),cam)
      if(!hideAll&&!this.watched&&pil.visible)this.labels.push({...pil,kind:'house',i:h.index,name:'Home '+format(this.block*HOUSES.length+h.index+1),rad:view.pixelRadius(2.1,pil.depth),major:true})
    }
    this.plaza.visible=!hideAll;this.fire.group.visible=!hideAll&&(this.u.t>=3||this.town.ruined>this.u.t)&&(!this.weather.ground.flood||this.civ.age>=8)
    for(const rig of this.rigs) {
      const {citizen:r,actor,state}=rig
      const visible=hideAll?(indoors===r.house&&state.indoor):!rig.hidden||autoInside===r.house
      actor.visible=rig.shadow.visible=this.avatar?(!rig.hidden||this.avatar.room?.index===this.homes[r.house].h.index)&&Math.hypot(actor.position.x-cam.position.x,actor.position.z-cam.position.z)>.37:visible
      if(!visible||!street)continue
      const head=actor.userData.face
      actor.updateMatrixWorld(true)
      head.getWorldPosition(p)
      const pil=view.project(p,cam)
      if(!pil.visible)continue
      const radius=view.pixelRadius(.38*rig.size,pil.depth)
      this.labels.push({...pil,kind:'resident',i:r.ordinal,name:r.name,leader:r.leader,activity:state.label,rad:radius,major:!!r.leader||r.ordinal===this.personId||this.rigs.length<5||this.distance<12.5,active:r.ordinal===this.personId})
    }
    if(street&&!hideAll)for(const obj of this.life.members){
      const pil=view.project(p.copy(obj.root.position).setY(obj.height),cam)
      if(pil.visible)this.labels.push({...pil,kind:'visitor',i:obj.index,name:obj.name,activity:obj.activity,rad:view.pixelRadius(.45,pil.depth),major:!this.watched&&this.distance<18.2,active:obj===this.companion})
    }
    return this.avatar?[]:this.labels
  }
  hit(x,y) {
    const ray=this.view.ray(x,y,this.cam)
    const hits=[]
    if(this.indoor===null)for(const obj of this.life.members){
      const target=p.copy(obj.root.position).setY(obj.height)
      if(ray.distanceToPoint(target)<.59)hits.push({d:ray.origin.distanceTo(target),i:obj.index,kind:'visitor'})
    }
    for(const rig of this.rigs) {
      if(!rig.actor.visible)continue
      const point=rig.actor.position.clone();point.y+=.57*rig.size
      if(ray.distanceToPoint(point)<rig.size*.53)hits.push({d:ray.origin.distanceTo(point),i:rig.citizen.ordinal,kind:'resident'})
    }
    if(hits.length)return hits.sort((a,b)=>a.d-b.d)[0]
    for(const h of this.homes){
      if(this.indoor!==null||h.h.damage||!h.node.visible)continue
      const home=new T.Vector3(h.h.x,1.59,h.h.z)
      if(ray.distanceToPoint(home)<2.59)hits.push({d:ray.origin.distanceTo(home),i:h.index,kind:'house'})
    }
    for(const {h,node} of this.lots){
      if(this.indoor!==null||!node.visible||!h.finished||!residence(h.kind)||h.home*HOUSE_SIZE>=this.population)continue
      const home=new T.Vector3(h.x,1.64,h.z)
      if(ray.distanceToPoint(home)<3.01)hits.push({d:ray.origin.distanceTo(home),i:5+h.home,kind:'house'})
    }
    return hits.sort((a,b)=>a.d-b.d)[0]
  }
  destroy(){
    this.endWalk()
    this.view.scene.add(this.planet.group)
    this.planet.transport.mesh.visible=true
    this.planet.port.root.visible=!!this.planet.port.state
    for(const pool of this.planet.towns.chunks.values())pool.node.visible=true
    this.planet.walkers.mesh.visible=true
    this.planet.flowers.visible=true
    this.weather.destroy()
    dispose(this.layer);dispose(this.selectedRing)
    this.sun.shadow.dispose()
    this.scene.clear()
  }
}
