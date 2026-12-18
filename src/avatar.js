import * as T from 'three'
import {clamp,mix,TAU,hash,rand,pick,format} from './core.js'
import {local,blocked} from './residents.js'
import {Sculpt} from './people.js'
import {shape,pbr,Batch,sub,halo,dispose} from './shape.js'
import {residence} from './layout.js'
import {icon} from './icons.js'
import {$,btn,put,esc} from './hud.js'

const up=new T.Vector3(0,1,0),p=new T.Vector3()
const vector=(h,x,z)=>[(x-h.x)*Math.cos(h.a)-(z-h.z)*Math.sin(h.a),(x-h.x)*Math.sin(h.a)+(z-h.z)*Math.cos(h.a)]
const good=value=>Number.isFinite(value)&&Math.abs(value)<1000
const gold=0xe6ad5f,leather=0x322d44,blue=0x144d69,gem=0x86fffc
// An independently animated, physical glove with a floating star dial.
// It is attached to the observer and is never a member of a census.
function gauntlet(scene){
  const group=new T.Group(),s=new Sculpt()
  scene.add(group)
  // In a palm-up right hand, the thumb is on the +X (outer) edge
  // and the little finger is nearest the center of the viewport.
  const skin=0xd89569,tip=0xe2a678,stitch=0xf6bb70
  s.oval(blue,0,-.023,.148,.057,.054,.132,[.061,0,0],24)
  s.oval(leather,0,-.008,.047,.039,.028,.058,[.148,0,0],20)
  s.oval(0x504159,0,0,-.023,.046,.021,.065,[.026,0,-.056],24)
  s.oval(0x453449,.023,.008,-.009,.022,.014,.041,[.072,-.377,.173],16)
  s.oval(0x4a3950,-.026,.003,-.033,.021,.015,.043,[.13,-.078,.19],18)
  for(let j=0;j<2;j++){
    s.stroke(j?0xf5cf95:0x9e704a,[[-.033,.012,-.051+j*.005],[0,.019,-.052+j*.005],[.028,.014,-.046+j*.005]],.0014)
  }
  for(let i=0;i<4;i++){
    const x=[-.034,-.013,.009,.031][i],z=-[.056,.065,.067,.063][i],l=[.058,.076,.084,.079][i]
    const r=[.0086,.0096,.0102,.0101][i],splay=x*.52
    const path=[[x,-.001,z+.017],[x,.002,z],[x+splay*.39,.009,z-l*.34],[x+splay*.84,.022,z-l*.71],[x+splay,.044-.005*(i===0),z-l*.94],[x+splay,.047,z-l*.96]]
    s.tuft(skin,path,[r,r*1.12,r*1.05,r*.98,r*.835,r*.22],1,14)
    s.tuft(leather,path.slice(0,3),[r*1.17,r*1.31,r*1.09],1,14)
    s.oval(tip,...path[4],r*.84,r*.91,r*.81,[.61,0,0],16)
    s.oval(i===2?gold:0x835d55,...path[2],r*1.09,.0028,r*1.09,[1.253,0,0])
  }
  s.tuft(skin,[[.028,.002,.016],[.045,.016,-.005],[.061,.038,-.025],[.069,.058,-.044],[.072,.065,-.061]],[.021,.019,.014,.012,.0084],1,15)
  s.tuft(leather,[[.026,.002,.018],[.044,.015,-.005],[.056,.028,-.017]],[.022,.021,.018],1,16)
  s.oval(tip,.072,.065,-.061,.011,.011,.013,[.67,0,0],16)
  const cuff=s.finish(group)
  cuff.castShadow=false
  const b=new Batch(),root=new T.Matrix4()
  for(let i=0;i<3;i++){
    b.add('cyl:18',i===1?blue:gold,root,0,-.011-i*.003,.043+i*.016,.103,.016,.082,[1.445,0,0],'metal')
  }
  b.add('gem',gem,root,-.016,.026,.062,.026,.013,.024,0,'shine')
  b.finish(group,false)
  const dial=new T.Group();group.add(dial)
  const q=new Batch()
  dial.position.set(-.003,.107,-.042)
  q.add('gem',gem,root,0,0,0,.024,.052,.024,0,'shine')
  q.add('torus:30:0.016',gold,root,0,0,0,.098,.098,.098,[.32,0,.34],'metal')
  q.add('torus:30:0.014',0xffdc8f,root,0,0,0,.081,.081,.081,[-.67,0,.083],'shine')
  for(let i=0;i<8;i++){
    const f=sub(root,0,0,0,i*TAU/8)
    q.add('gem',0xffde92,f,0,.001,.056,.008,i%2?.012:.029,.009,0,'shine')
  }
  q.finish(dial,false)
  dial.add(halo(0x6cfaf8,.211,.7))
  return {group,dial}
}
function mood(d,who){
  const s=d.town,c=d.civ
  if(d.plan.damaged.length)return 'The square is sheltering families. We need supplies to rebuild.'
  if(c.gov.war)return 'There’s talk of a truce. I hope our people can come home.'
  if(c.blighted>d.u.t||s.stores<.4)return 'Could you bring some rain? Our stores are nearly empty.'
  if(c.blessed>d.u.t)return 'The rain came just in time. We can share the harvest now.'
  if(c.belief>=2)return c.simulation?'What if we’re someone else’s simulation, too?':'When you look at the sky, do you feel someone looking back?'
  if(who.child)return 'When I grow up, I want to see what’s beyond those hills.'
  return pick(['See that roof? My family helped put it up.','The best place to meet everyone is the square.','Come rest by the hearth for a while.','Do you travel far? I dream about visiting another world.'],who.k)
}
export class Traveler{
  constructor(view,scene){
    this.view=view
    this.eye=new T.Vector3()
    this.yaw=0;this.pitch=-.09;this.lift=0
    this.step=0;this.phase=false;this.zoom=70;this.fall=0
    this.hand=gauntlet(scene)
    this.time=0;this.until=0;this.note=''
  }
  look(dx,dy){
    this.yaw-=dx*.0035*(this.zoom/69)
    this.pitch=clamp(this.pitch-dy*.0034*(this.zoom/69),-1.539,1.539)
  }
  lens(factor){this.zoom=clamp(this.zoom/Math.sqrt(factor),34,94)}
  get cursor(){return this.view.canvas}
  capture(){
    if(this.view.inputBlocked||document.pointerLockElement||!this.cursor.requestPointerLock||this.requesting)return
    this.cursor.focus({preventScroll:true})
    // A lock request may finish after another panel opened or a trip began.
    this.requesting=true
    try{
      const result=this.cursor.requestPointerLock()
      if(result)result.catch(()=>{}).finally(()=>{this.requesting=false})
      else this.requesting=false
    }catch{this.requesting=false}
  }
  suspendLook(){
    // Drag-only players must never get locked into the game by closing a menu.
    if(this.requesting||document.pointerLockElement===this.cursor)this.returnLook=true
    if(document.pointerLockElement===this.cursor)document.exitPointerLock()
  }
  resumeLook(){
    if(!this.returnLook)return
    this.returnLook=false
    if(!document.hidden&&document.hasFocus())this.capture()
  }
  release(){
    this.returnLook=false
    if(document.pointerLockElement===this.cursor)document.exitPointerLock()
  }
  notify(msg,span=4.7){this.note=msg;this.until=this.time+span;this.syncHud()}
  pose(cam,bob=0){
    const v=this.view,eye=this.eye
    cam.position.copy(eye);cam.rotation.set(this.pitch,this.yaw,0,'YXZ')
    cam.fov=this.zoom;cam.aspect=v.w/v.h
    cam.clearViewOffset();cam.near=.025
    cam.updateProjectionMatrix();cam.updateMatrixWorld(true)
    const {group,dial}=this.hand
    const lens=Math.tan(this.zoom*Math.PI/360)
    group.position.set(Math.min(.315,.266*lens*cam.aspect),-.367*lens+bob*.29+.003*Math.sin(this.time*2),-.457)
    group.position.applyQuaternion(cam.quaternion).add(eye)
    group.quaternion.copy(cam.quaternion)
    group.rotateY(.564);group.rotateX(.183);group.rotateZ(.143)
    group.scale.setScalar(.956*lens/.71)
    group.visible=!v.cinema
    dial.rotation.y=this.time*.65;dial.position.y=.104+.009*Math.sin(this.time*2.14)
  }
  destroy(){
    this.release()
    this.view.keys.clear()
    dispose(this.hand.group)
    put('walker','')
    document.body.classList.remove('embodied')
  }
}

export class Avatar extends Traveler{
  constructor(village,state){
    const {view}=village
    super(view,village.scene)
    this.d=village
    this.eye.set(.72,1.59,9.46)
    this.room=null
    if(state&&[state.x,state.z,state.yaw,state.pitch,state.lift].every(good)){
      this.eye.x=state.x;this.eye.z=state.z
      this.yaw=state.yaw%TAU;this.pitch=clamp(state.pitch,-1.53,1.53)
      this.lift=clamp(state.lift,0,320);this.phase=!!state.phase
    }else if(village.indoor!==null){
      const h=village.homes[village.indoor]?.h
      if(h){
        const [x,z]=local(h,0,1.52)
        this.eye.set(x,1.59,z);this.yaw=h.a
      }
    }else if(village.watched?.state){
      const {x,z}=village.watched.state
      this.eye.set(x,1.59,z+2.34)
    }
    village.reset()
    view.keys.clear()
    document.body.classList.add('embodied')
    this.update(.001)
  }
  snapshot(){
    return {x:this.eye.x,z:this.eye.z,yaw:this.yaw%TAU,pitch:this.pitch,lift:this.lift,phase:this.phase}
  }
  get radius(){return this.phase||this.lift>1?Math.min(131,Math.max(73,this.d.plan.extent+62)):Math.max(46,this.d.plan.extent+3)}
  nearHome(x,z){
    for(const h of this.d.plan.homes){
      if(!h.finished||h.damage||Math.abs(h.x-x)>5.62||Math.abs(h.z-z)>5.62)continue
      const [u,v]=vector(h,x,z)
      if(Math.abs(u)<3.78&&Math.abs(v)<5.46)return {h,u,v}
    }
  }
  can(x,z){
    if(x*x+z*z>this.radius**2)return false
    if(this.phase||this.lift>.45)return true
    const near=this.nearHome(x,z)
    if(near){
      const {u,v,h}=near
      if(h.home*4<this.d.population){
        if(Math.abs(u)<.56&&v>1.21)return true
        if(Math.abs(u)<2.54&&Math.abs(v)<2.23&&(h.kind==='home'||u*u+v*v<4.74))return true
      }
    }
    return !blocked(x,z,this.d.plan)
  }
  warp(h,inside){
    if(!h)return
    const [x,z]=local(h,0,inside?1.27:4.44)
    this.eye.set(x,1.59,z);this.lift=0
    this.yaw=inside?h.a:h.a+Math.PI;this.pitch=-.121
    if(inside)this.activate(h)
  }
  activate(h){
    const d=this.d
    if(!d.homes.some(p=>p.h.index===h.index)&&h.home*4<d.population)d.changeBlock(Math.floor(h.home/5))
  }
  interact(){
    if(this.room)return this.warp(this.room,false)
    if(this.door)return this.warp(this.door,true)
    if(this.neighbor){
      const r=this.neighbor.citizen
      this.notify(r.name+' — '+mood(this.d,r))
      return
    }
    this.notify('Approach a doorway or meet someone in the square.',3)
  }
  toggle(){
    this.phase=!this.phase
    if(!this.phase&&!this.can(this.eye.x,this.eye.z))this.eye.set(.72,1.59,9.46)
    this.notify(this.phase?'Spirit form · Move through buildings':'Walking · Doorways are open',2.1)
  }
  reset(){
    this.eye.set(.72,1.59,9.46)
    this.lift=this.yaw=0;this.pitch=-.09;this.zoom=70
  }
  update(dt){
    const d=this.d,v=d.view,keys=v.keys
    const enabled=!v.inputBlocked
    const down=k=>Number(enabled&&keys.has(k))
    this.time+=dt
    const strafe=down('d')-down('a'),forward=down('w')-down('s'),vertical=down('e')-down('q')
    const dist=Math.hypot(strafe,forward)
    const run=down('shift')
    const speed=(run?6.84:2.86)*(this.lift>2?2.68:1)
    this.lift=clamp(this.lift+vertical*dt*(run?18:4.76),0,320)
    if(this.lift>0&&this.lift<.14&&!vertical)this.lift=0
    const eye=this.eye
    if(dist){
      const amount=dt*speed/dist,dx=(Math.cos(this.yaw)*strafe-Math.sin(this.yaw)*forward)*amount,dz=(-Math.sin(this.yaw)*strafe-Math.cos(this.yaw)*forward)*amount
      const n=Math.ceil(dt*speed/.093)
      for(let j=0;j<n;j++){
        if(this.can(eye.x+dx/n,eye.z))eye.x+=dx/n
        if(this.can(eye.x,eye.z+dz/n))eye.z+=dz/n
      }
      this.step+=dt*(run?13:8)
    }
    const far=Math.hypot(eye.x,eye.z)
    if(far>this.radius){eye.x*=this.radius/far;eye.z*=this.radius/far}
    let ground=0
    if(far>48){
      const point=p.set(eye.x,0,eye.z).applyMatrix4(d.plan.frame).normalize()
      ground=point.multiplyScalar(d.planet.geo.snap(point.toArray())).applyMatrix4(d.toTown).y
      ground*=clamp((far-48)/8)
    }
    const near=this.nearHome(eye.x,eye.z)
    if(near&&near.h.home*4<d.population&&this.lift<1.6)this.activate(near.h)
    this.door=near&&near.h.home*4<d.population&&near.v>2.14&&Math.abs(near.u)<1.84&&this.lift<1.37?near.h:null
    this.room=near&&Math.abs(near.u)<2.85&&Math.abs(near.v)<2.67&&this.lift<1.43?near.h:null
    this.neighbor=null
    let best=3.37
    if(!this.room&&!this.door&&this.lift<1.91)for(const rig of d.rigs){
      const pos=rig.actor.position,dx=pos.x-eye.x,dz=pos.z-eye.z,r=Math.hypot(dx,dz)
      if(r<best&&(-dx*Math.sin(this.yaw)-dz*Math.cos(this.yaw))>r*.33){
        this.neighbor=rig;best=r
      }
    }
    const bob=dist&&v.prefs.motion&&this.lift<.3?Math.sin(this.step)*.027:0
    eye.y=ground+1.58+this.lift+bob+(this.room?.096:0)
    d.center.copy(eye)
    d.cam.far=3200
    this.pose(d.cam,bob)
    if(!this.nextUI||this.time>this.nextUI){this.nextUI=this.time+.19;this.syncHud()}
  }
  syncHud(){
    const d=this.d,r=this.neighbor?.citizen
    const v=d.view
    const target=this.pitch>.13&&d.weather.firmament.hit(d,v.w/2,v.h/2)
    const label=this.room?'Leave home':this.door?'Enter home':r?'Talk to '+r.name:target?target.ix<0?'Travel to star':'Travel to planet':''
    const title=esc(this.room?'Home '+format(this.room.home+1):d.town.name)
    const text=this.until>this.time?'<aside>'+esc(this.note)+'</aside>':label?'<button data-action="interact"><kbd>F</kbd>'+esc(label)+'</button>':''
    $('walker').classList.toggle('guided',this.time<13&&!text)
    put('walker','<div class="walkerTitle"><small>Divine traveler</small><strong>'+title+'</strong><div>'+
      btn('data-action="walk"','back','God view','I · Return to the overhead camera','minorBtn')+
      btn('data-action="phase" aria-pressed="'+this.phase+'"','layers','Spirit form','N · Pass through obstacles','minorBtn')+
      btn('data-action="fly"','rocket','Free flight','V · Visit the stars','minorBtn')+
      '<button class="minorBtn" data-action="localPowers">'+icon('spark',16)+'Powers · J</button></div></div><span class="aimDot"></span><div class="walkerPrompt">'+text+'</div><div class="walkerHelp"><b>WASD</b> Move · <b>Shift</b> Run · <b>E / Q</b> Rise / descend · <b>N</b> Spirit · <b>F</b> Interact · <b>I</b> Exit<br>Drag to look · Click to capture the mouse · Esc to release</div>')
  }

}
