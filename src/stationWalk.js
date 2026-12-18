import * as T from 'three'
import {Traveler} from './avatar.js'
import {clamp,hash,nameOf,TAU} from './core.js'
import {person,stride} from './people.js'
import {automaton} from './fauna.js'
import {dispose} from './shape.js'
import {damageLevel,burning} from './damage.js'
import {hangarSky,shadowPad} from './spacePaint.js'
import {METRES,layout,locate,passable,walk,route} from './stationLayout.js'
import {drawRoom,exterior,corridor} from './stationArt.js'
import {icon} from './icons.js'
import {$,btn,put,esc} from './hud.js'

const line={
  hub:'The lights on that sphere are our cities. I look for home every time it turns.',
  power:'We turn the collectors away during a flare. The cells can hold a whole night of light.',
  living:'The bunks face the windows. Sometimes we wake up to three sunrises.',
  dock:'Welcome aboard. The gold line on your deck map leads back to your ship.',
  farm:'We carried this tree up in a little jar. It’s taller than the one back home now.',
  lab:'We keep our samples in zero gravity. Crystals grow in every direction up here.',
  yard:'You can spot a new ship by the color of its exhaust. It takes a week to burn blue.',
  relay:'If I listen long enough I can hear a rhythm in the background of space.'
}

function crew(parts,port,n){
  const {room,root}=parts
  const k=hash(port.planet.meta.k,room.i,612)
  const people=[]
  for(let i=0;i<n;i++){
    const seed=hash(k,i)
    const actor=person(i+2,seed,port.planet.civ.id,12)
    actor.scale.setScalar(1.49+(seed%16)/100)
    const shade=shadowPad(root,0,0,1.88,2.21,.82,.118)
    root.add(actor)
    const name=nameOf(seed)
    people.push({actor,shade,i,name,label:'Talk to '+name,kind:'crew',range:3.7})
  }
  const bot=automaton(hash(k,123),true)
  bot.root.scale.setScalar(1.15)
  root.add(bot.root)
  return {bot,people}
}
function shift(parts,t){
  const {room,crew:{people,bot}}=parts
  const n=people.length
  for(const member of people){
    const {actor,shade,i}=member
    const patrol=i%2===0,r=patrol?8.96:10.24
    const a=TAU*(i+.22)/n+(patrol?t*.125:.23)+room.i*.37
    const x=Math.sin(a)*r,z=Math.cos(a)*r
    actor.position.set(x,.038,z);actor.rotation.y=a+(patrol?Math.PI/2:Math.PI)
    member.x=x+room.x;member.z=z+room.z
    shade.position.set(x,.11,z)
    stride(actor,t,patrol?.87:0,.13+.095*Math.cos(t*.6+i))
  }
  const a=t*.27+room.i+1.62
  bot.root.position.set(8.57*Math.sin(a),1+.28*Math.cos(t*1.74),8.57*Math.cos(a))
  bot.root.rotation.y=a+Math.PI/2
  bot.move(t,1)
}

export class StationWalk extends Traveler{
  constructor(visit,state={}){
    const scene=new T.Scene()
    super(visit.view,scene)
    this.scene=scene
    this.visit=visit
    this.port=visit.port
    this.cam=new T.PerspectiveCamera(70,1,.025,680)
    this.outerCam=new T.PerspectiveCamera(70,1,.00034,5.31)
    scene.environment=hangarSky()
    scene.environmentIntensity=.87
    scene.fog=new T.FogExp2(0x182744,.00375)
    const lamp=this.lamp=new T.DirectionalLight(0xffedca,2.12)
    lamp.castShadow=true
    lamp.shadow.mapSize.setScalar(1024)
    Object.assign(lamp.shadow.camera,{near:.4,far:82,left:-22,right:22,top:22,bottom:-22})
    lamp.shadow.camera.updateProjectionMatrix()
    lamp.shadow.bias=-.00022;lamp.shadow.normalBias=.028
    this.cyan=new T.PointLight(0x73ecff,104,28)
    this.amber=new T.PointLight(0xffb273,119,27)
    scene.add(lamp,lamp.target,this.cyan,this.amber,new T.HemisphereLight(0xe0f2ff,0x8c92c7,1.23))
    this.decks=new Map()
    this.links=new Map()
    this.view.keys.clear()
    this.view.nodes=[]
    document.body.classList.add('embodied','aboard')
    this.syncPlan()
    const selected=visit.current
    const id=selected?.kind==='module'&&!selected.building?selected.i:Math.max(visit.dock,0)
    this.moveTo(id)
    if([state.x,state.z,state.pitch,state.yaw,state.lift].every(Number.isFinite)&&locate(this.plan,state.x,state.z)){
      this.phase=state.phase===true
      this.lift=clamp(state.lift,0,5.56)
      this.yaw=state.yaw%TAU;this.pitch=clamp(state.pitch,-1.53,1.53)
      this.eye.set(state.x,1.66+this.lift,state.z)
      this.stream()
      if(!this.canStand())this.reset()
    }
    this.syncHud()
  }
  snapshot(){
    const {eye,yaw,pitch,phase,lift}=this
    return {x:eye.x,z:eye.z,yaw:yaw%TAU,pitch,lift,phase}
  }
  canStand(){return passable(this.plan,this.eye.x,this.eye.z,this.phase,this.lift)}
  toggle(){
    this.phase=!this.phase
    if(!this.canStand())this.reset()
    this.notify(this.phase?'Spirit form · Pass through furnishings':'Walking on deck',2)
  }
  reset(){this.moveTo(this.room.i)}
  moveTo(i){
    this.syncPlan()
    const room=this.plan.rooms[i]||this.plan.rooms[0]
    this.eye.set(room.x+.69,1.66,room.z+Math.min(room.radius-5.67,12.64))
    this.yaw=.046;this.pitch=.078;this.lift=0;this.zoom=70
    this.target=null;this.until=0
    this.stream()
    this.syncHud()
  }
  clearDecks(){
    for(const parts of this.decks.values())dispose(parts.root)
    for(const bridge of this.links.values())dispose(bridge)
    this.decks.clear();this.links.clear()
    dispose(this.shell?.root)
  }
  syncPlan(){
    const {port}=this,{count,scars}=port.state
    const key=count+'-'+scars.filter(d=>d.kind==='module').map(d=>d.i+':'+damageLevel(d)).join(',')
    if(this.shellKey===key)return
    this.shellKey=key
    if(this.plan?.rooms.length!==count){
      this.clearDecks()
      this.plan=layout(count)
    }else dispose(this.shell.root)
    this.shell=exterior(this.scene,this.plan,port)
  }
  stream(){
    const {plan,port,eye,visit}=this
    let place=locate(plan,eye.x,eye.z)
    if(!place){
      eye.set(.69,1.66,12.64)
      place={room:plan.rooms[0]}
    }
    const here=this.room=place.room
    this.link=place.link
    if(visit.selection?.kind!=='module'||visit.selection.i!==here.i){
      visit.selection={kind:'module',i:here.i}
      this.nextUI=0
    }
    // Load both ends of a bridge before the crossing. The extra clearance
    // when leaving a room prevents repeated rebuilds at the threshold.
    for(const room of plan.rooms){
      const {i,x,z}=room,old=this.decks.get(i)
      const active=here===room||place.link?.a===room||place.link?.b===room||
        (eye.x-x)**2+(eye.z-z)**2<(room.radius+(old?18:11))**2
      this.shell.modules[i].visible=!active
      const scar=port.list[i]?.scar
      const n=clamp(Math.ceil((port.state.crew-i)/plan.rooms.length),0,this.view.quality?5:3)
      const key=active?[damageLevel(scar),burning(scar,visit.u.t),scar?.seed,visit.dock===i,!!port.state.fleet,n].join('/'):''
      if(old&&key!==old.key){dispose(old.root);this.decks.delete(i)}
      if(active&&key!==old?.key){
        const parts=drawRoom(this.scene,room,visit)
        parts.key=key
        parts.crew=crew(parts,port,n)
        this.decks.set(i,parts)
      }
    }
    for(let i=0;i<plan.corridors.length;i++){
      const l=plan.corridors[i],old=this.links.get(l)
      const active=this.decks.has(l.a.i)||this.decks.has(l.b.i)
      this.shell.links[i].visible=!active
      if(active&&!old)this.links.set(l,corridor(this.scene,l))
      if(!active&&old){dispose(old);this.links.delete(l)}
    }
    const {x,z}=here
    this.lamp.target.position.set(x,0,z)
    this.lamp.position.set(x-11,26,z+13)
    this.cyan.position.set(x+6.8,4.8,z-6.83)
    this.amber.position.set(x-7,4.8,z+3.93)
  }
  findTarget(){
    this.target=null
    if(this.lift>1.92||this.link)return
    const current=this.decks.get(this.room.i)
    let best=Infinity
    for(const item of [...current.resources,...current.crew.people]){
      const dx=item.x-this.eye.x,dz=item.z-this.eye.z
      const r=Math.hypot(dx,dz)
      const facing=(-dx*Math.sin(this.yaw)-dz*Math.cos(this.yaw))/Math.max(.001,r)
      if(r>(item.range||4.1)||facing<.42||r>=best)continue
      this.target=item;best=r
    }
  }
  interact(game){
    const {target,visit,room,port}=this
    if(target?.kind==='chart')return game.switchScope(2)
    if(target?.kind==='manifest')return game.panels.open('manifest')
    if(target?.kind==='ship'&&visit.dock===room.i)return game.walk()
    if(target?.kind==='crew'){
      const voice=room.level?'That sector lost pressure. We need repair crews here.':port.state.grounded?'All incoming flights are on hold. Look at that sky.':line[room.spec.key]
      return this.notify(target.name+' — “'+voice+'”',5)
    }
    this.notify('Approach a crew member, a terminal or your ship and face it.',3)
  }
  update(t,dt){
    const {view:v,eye}=this
    this.time+=dt
    this.syncPlan()
    const down=k=>Number(!v.inputBlocked&&v.keys.has(k))
    const strafe=down('d')-down('a'),forward=down('w')-down('s')
    const dist=Math.hypot(strafe,forward),run=down('shift')
    const lift=clamp(this.lift+dt*(down('e')-down('q'))*(run?7:3.65),0,this.link?2.41:5.56)
    if(passable(this.plan,eye.x,eye.z,this.phase,lift))this.lift=lift
    if(dist){
      const amount=dt*(run?10.8:4.44)/dist
      const c=Math.cos(this.yaw),s=Math.sin(this.yaw)
      walk(this.plan,eye,(strafe*c-forward*s)*amount,(-strafe*s-forward*c)*amount,this.phase,this.lift)
      this.step+=dt*(run?13:8)
    }
    this.stream()
    if(this.link)this.lift=Math.min(this.lift,2.41)
    if(!this.canStand())this.reset()
    const bob=dist&&v.prefs.motion&&this.lift<.3?Math.sin(this.step)*.029:0
    eye.y=1.66+this.lift+bob
    for(const parts of this.decks.values()){
      if(parts.motion)parts.motion.rotation.y=t*.14
      parts.fire?.update(t)
      if(parts.light)parts.light.intensity=38+10*Math.sin(t*15)
      shift(parts,t)
    }
    this.findTarget()
    this.pose(this.cam,bob)
    if(!this.nextUI||this.time>=this.nextUI){this.nextUI=this.time+.15;this.syncHud()}
    if(!v.cinema)this.drawMap()
  }
  draw(time,dt){
    this.update(time,dt)
    const {view:v,port,outerCam:cam}=this,r=v.renderer
    // The orbital planet and ships use the same position, orientation and
    // clock as the exterior. Separate depth buffers preserve metre detail.
    cam.position.copy(this.eye).divideScalar(METRES).applyMatrix4(port.platform.matrixWorld)
    port.platform.getWorldQuaternion(cam.quaternion)
    cam.quaternion.multiply(this.cam.quaternion)
    cam.fov=this.cam.fov;cam.aspect=this.cam.aspect
    cam.updateProjectionMatrix();cam.updateMatrixWorld(true)
    r.info.reset();r.clear()
    const e=new T.Euler().setFromQuaternion(cam.quaternion,'YXZ')
    v.sky.render(time,e.y,e.x,false,1)
    const visible=port.build.children.filter(obj=>obj.visible&&!port.ships.some(s=>s.obj===obj))
    for(const obj of visible)obj.visible=false
    try{r.render(v.scene,cam)}finally{for(const obj of visible)obj.visible=true}
    r.clearDepth()
    r.render(this.scene,this.cam)
  }
  syncHud(){
    const {room,link,visit}=this
    const hint=this.until>this.time?'<aside>'+esc(this.note)+'</aside>':this.target?'<button data-action="interact"><kbd>F</kbd>'+esc(this.target.label)+'</button>':''
    const title=link?'Skybridge':room.name
    const sub=link?link.a.name+' / '+link.b.name:'Deck '+String(room.i+1).padStart(2,'0')+' · '+this.port.name.split(' · ').at(-1)
    $('walker').classList.toggle('guided',this.time<13&&!hint)
    put('walker','<div class="walkerTitle"><small>'+esc(sub)+'</small><strong>'+esc(title)+'</strong><div>'+
      btn('data-action="walk"','back','Station view','I · Return to orbit','minorBtn')+
      btn('data-action="phase" aria-pressed="'+this.phase+'"','layers','Spirit form','N · Pass through furnishings','minorBtn')+
      btn('data-action="fly"','rocket','Free flight','V · Visit the stars','minorBtn')+
      '<button class="minorBtn" data-panel="divinity">'+icon('spark',16)+'Powers · J</button></div></div>'+
      '<button class="deckMap" data-panel="manifest" aria-label="Station manifest"><canvas id="deckPlan" width="300" height="300"></canvas><span>'+icon('book',15)+'Manifest</span></button>'+
      '<span class="aimDot"></span><div class="walkerPrompt">'+hint+'</div><div class="walkerHelp"><b>WASD</b> Move · <b>Shift</b> Run · <b>E / Q</b> Rise / descend · <b>F</b> Interact · <b>I</b> Station view<br>Drag to look · Click to capture the mouse · Esc to release</div>',true)
  }
  drawMap(){
    const node=$('deckPlan')
    if(!node||!node.offsetWidth)return
    const c=node.getContext('2d'),{plan,eye,room,visit}=this
    const s=132/(plan.rooms.at(-1).r*METRES+25)
    c.clearRect(0,0,300,300)
    c.save();c.translate(150,150)
    const path=route(plan,room.i,visit.dock)
    for(const link of plan.corridors){
      const {a,b}=link
      const active=path.includes(a.i)&&path.includes(b.i)
      c.beginPath();c.moveTo(a.x*s,a.z*s);c.lineTo(b.x*s,b.z*s)
      c.strokeStyle=active?'#ffcc67':'#718ea3';c.lineWidth=active?5:3;c.stroke()
    }
    for(const p of plan.rooms){
      c.fillStyle=visit.port.list[p.i]?.scar?'#ff7143':visit.dock===p.i?'#ffcc67':p===room?'#54f9fa':'#aac6d9'
      c.beginPath();c.arc(p.x*s,p.z*s,Math.min(19,p.radius*s),0,TAU);c.fill()
    }
    c.translate(eye.x*s,eye.z*s);c.rotate(-this.yaw)
    c.strokeStyle='#13263b';c.lineWidth=3;c.fillStyle='#fff'
    c.beginPath();c.moveTo(0,-17);c.lineTo(-11,13);c.lineTo(0,7);c.lineTo(11,13);c.closePath()
    c.fill();c.stroke()
    c.restore()
  }
  destroy(){
    super.destroy()
    this.clearDecks()
    this.lamp.shadow.dispose()
    this.scene.environment.dispose()
    dispose(this.scene)
    document.body.classList.remove('aboard')
  }
}
