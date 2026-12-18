import * as T from 'three'
import {StationWalk} from './stationWalk.js'
import {starling} from './starling.js'
import {berth,anchors,dockName} from './stationLayout.js'
export {berth,dockName}
import {TAU,clamp,hash,rand,mix,smooth,pick,format} from './core.js'
import {Batch,sub,shape,halo,pbr,glow,line,ellipse,dispose} from './shape.js'
import {moduleInfo,moduleId,stationName,stationFor,MODULE_LIMIT} from './energy.js'

const shell=0xebe4d4,glass=0x315c82,steel=0x495770,trim=0xe9a958,blue=0x80f9fe,dark=0x242f4a,mint=0x88f9bd,red=0xff744a
const origin=new T.Matrix4(),up=new T.Vector3(0,1,0)
const panel=(b,f,c,x,y,z,w,h,d,angle=0,m='metal')=>b.add('box',c,f,x,y,z,w,h,d,angle,m)
const disc=(b,f,c,y,r,h,m='metal')=>b.add('cyl:24',c,f,0,y,0,r,h,r,0,m)
const ring=(b,f,c,y,diam,t=.033,m='metal')=>b.add('torus:36:'+t,c,f,0,y,0,diam,diam,diam,0,m)
const lamp=(b,f,c,x,y,z,r)=>b.add('sphere:8',c,f,x,y,z,r,r,r,0,'shine')
const beam=(b,f,a,d,width,c,m='metal')=>{
  const start=new T.Vector3(...a),diff=new T.Vector3(...d).sub(start)
  const middle=start.clone().addScaledVector(diff,.5)
  const q=new T.Quaternion().setFromUnitVectors(up,diff.clone().normalize())
  const tr=new T.Matrix4().makeRotationFromQuaternion(q).setPosition(middle).premultiply(f)
  b.add('cyl:6',c,tr,0,0,0,width,diff.length(),width,0,m)
}
function connector(b,start,end,frame=origin) {
  const dx=end.x-start.x,dz=end.z-start.z,d=Math.hypot(dx,dz)
  const f=sub(frame,(start.x+end.x)*.5,-.321,(start.z+end.z)*.5,Math.atan2(dx,dz))
  b.add('cyl:8',steel,f,0,0,0,1.72,d,1.72,[Math.PI/2,0,0],'metal')
  panel(b,f,shell,0,.636,0,1.259,.358,d)
  for(let s of [-1,1]){
    panel(b,f,trim,.88*s,0,0,.164,.122,d)
    panel(b,f,blue,.51*s,.835,0,.064,.052,d,0,'shine')
  }
  for(let j=1;j<d;j+=2.29){
    b.add('cyl:8',shell,f,0,0,j-d/2,1.943,.237,1.943,[Math.PI/2,0,0],'metal')
    panel(b,f,glass,0,.843,j-d/2,.67,.082,.287)
  }
}
function truss(b,p){
  for(const i of anchors(p))connector(b,p,berth(i))
}

function beacon(b,f,age){
  for(const [y,r,h,c] of [[-2.54,4.21,1.33,steel],[-1.91,7.9,.76,shell],[-1.4,8.58,.52,trim],[-.61,9.16,1.43,dark],[.18,9.25,.24,blue],[.72,8.84,.94,shell],[1.39,7.2,.62,glass],[1.79,7.53,.18,trim],[2.08,6.42,.49,shell],[2.55,5.46,.73,dark],[3.12,4.48,.48,trim],[3.36,4.69,.14,blue]]){
    disc(b,f,c,y,r,h,c===blue?'shine':c===shell?'matte':'metal')
  }
  b.add('sphere:20',glass,f,0,3.51,0,4.42,2.9,4.42,0,'metal')
  for(let j=0;j<12;j++){
    const side=sub(f,0,0,0,j*TAU/12)
    panel(b,side,shell,0,-.53,4.536,.663,1.35,.323,[.012,0,0],'matte')
    panel(b,side,trim,0,.88,3.713,.628,.245,1.08,[.25,0,0])
    panel(b,side,blue,0,-.41,4.704,.21,.76,.038,0,'shine')
    if(j%2===0){
      beam(b,side,[0,1.49,3.01],[0,4.91,1.89],.263,shell)
      lamp(b,side,blue,0,4.94,1.89,.266)
      b.add('cone:6',trim,side,0,4.42,1.946,.46,3.45,.46,[.23,0,0],'metal')
    }
    for(let i=0;i<3;i++)panel(b,side,0xffedb2,(i-1)*.33,1.45,3.578,.236,.239,.17,0,'shine')
  }
  ring(b,f,trim,4.79,4.126,.026)
  disc(b,f,steel,4.87,1.11,1.27)
  b.add('gem',age>=16?0xffd295:blue,f,0,6.84,0,1.81,3.67,1.81,0,'shine')
  ring(b,f,shell,-1.48,10.81,.018)
  ring(b,f,blue,-1.33,10.96,.008,'shine')
}
function solarWing(b,f,s) {
  const wing=sub(f,3.17*s,1.61,0,0)
  panel(b,wing,steel,0,0,0,3.76,.15,7.67)
  for(let i=0;i<3;i++)for(let j=0;j<6;j++){
    panel(b,wing,[0x33549e,0x365fb7,0x3f5b9e,0x38498a][(i+2*j)%4],(i-1)*1.224,.114,(j-2.5)*1.219,1.17,.121,1.166,0,'matte')
  }
  for(const a of [-1,1]){
    panel(b,wing,trim,a*1.87,.09,0,.075,.232,7.75)
    panel(b,wing,trim,0,.12,a*3.76,3.82,.216,.099)
    lamp(b,wing,blue,a*1.85,.3,3.73,.19)
  }
  panel(b,wing,0x7eaaf2,0,.187,0,.033,.011,7.24,0,'shine')
}


import {scarAt,burning,damageKey,damageLevel} from './damage.js'
import {FireField} from './ruins.js'

function spire(b,f,c){
  for(const [y,r,h,col] of [[0,3.15,2,shell],[1.23,2.92,.65,glass],[1.65,3.11,.19,c],[2.15,2.62,.8,shell],[2.71,2.32,.36,trim],[3.51,1.92,1.24,glass],[4.17,2.16,.18,c]]){
    disc(b,f,col,y,r,h,col===c?'shine':'metal')
  }
  b.add('cone:12',shell,f,0,4.62,0,2.16,.84,2.16,0,'matte')
  disc(b,f,trim,5.13,.13,1.77)
  lamp(b,f,c,0,6.02,0,.26)
}
function garden(b,f,seed){
  disc(b,f,0x56816a,1.04,7.25,.28,'matte')
  disc(b,f,0x87bd64,1.19,6.89,.16,'matte')
  ring(b,f,mint,1.29,6.71,.011,'shine')
  for(let i=0;i<11;i++){
    const branch=sub(f,0,1.23,0,i*2.39996)
    const d=.58+2.09*Math.sqrt(i/11),h=(2.62-d*.34)*(.64+rand(i,seed)*.53)
    b.add('cyl:5',0x876855,branch,0,h*.31,d,.15,h*.63,.15)
    b.add('ico:1',[0xcdd780,0xf397ad,0x8fd475,0x3fc78f][i%4],branch,0,h*.71,d,1.12,h*.76,1.2)
    lamp(b,branch,0xffeb85,.2,.31,d+.4,.19)
  }
  b.add('sphere:20',0x8bd9f2,f,0,1.14,0,7.36,7.36,7.36,0,'canopy')
  for(let i=0;i<4;i++)b.add('torus:36:0.009',shell,f,0,1.13,0,7.38,7.38,7.38,[Math.PI/2,Math.PI*i/4,0],'metal')
  lamp(b,f,mint,0,4.97,0,.4)
}
function pier(b,f,yard,partial){
  for(const side of [-1,1]){
    if(side===1&&partial)continue
    panel(b,f,steel,3.3*side,1.2,0,.98,1.06,6.65)
    panel(b,f,shell,3.3*side,1.93,0,.86,.46,6.42,0,'matte')
    for(let i=0;i<4;i++){
      const v=sub(f,3.25*side,2.01,(i-1.5)*1.78)
      panel(b,v,trim,0,0,0,1.22,.44,.69)
      if(yard){
        beam(b,v,[0,0,0],[0,2.13,0],.27,steel)
        beam(b,v,[0,2.13,0],[-1.06*side,3,0],.36,shell)
      }
      lamp(b,v,blue,yard?-1.06*side:0,yard?3:.35,0,.26)
    }
    panel(b,f,blue,2.58*side,1.098,0,.14,.08,6.32,0,'shine')
  }
  if(yard&&!partial)shipModel(b,sub(f,0,1.89,-.18,0,.68),2,0)
  else for(let i=-1;i<=1;i++){
    for(let side of [-1,1])panel(b,f,0xffcb6e,.47*side,1.07,i*1.62,.21,.064,1.17,.92*side,'shine')
  }
}
function moduleModel(b,f,i,age,level){
  const spec=moduleInfo(i),key=spec.key,c=spec.color
  if(level===3){
    disc(b,f,steel,-1.31,6.14,.89)
    disc(b,f,dark,-.69,5.22,.58)
    for(let j=0;j<5;j++){
      const side=sub(f,0,-1,0,1.123*j)
      beam(b,side,[0,0,2],[.28,1.06+1.7*rand(i,j),2.28],.4,steel)
    }
  }else if(!i&&!level)beacon(b,f,age)
  else{
    for(const [y,r,h,col] of [[-1.93,4.92,.38,steel],[-1.38,6.43,.81,shell],[-.87,7.13,.17,trim],[-.32,7.69,.97,dark],[.27,7.33,.37,steel],[.62,7.48,.25,level?red:c],[.864,7.51,.3,shell]]){
      disc(b,f,col,y,r,h,col===c||col===red?'shine':col===shell?'matte':'metal')
    }
    for(let j=0;j<12;j++){
      const side=sub(f,0,0,0,j*TAU/12)
      if(level&&j<=level*2)continue
      panel(b,side,trim,0,-.42,3.784,.285,1.132,.33)
      for(let n=1;n<=3;n++)panel(b,side,0xffebad,n*.41,-.41,3.82-n*n*.015,.286,.26,.153,0,'shine')
    }
    const half=level>=2
    if(key==='dock'||key==='yard')pier(b,f,key==='yard',half)
    else if(key==='power'){
      solarWing(b,f,-1)
      if(!level)solarWing(b,f,1)
      if(!half)spire(b,sub(f,0,1,0,0,.74),c)
    }else if(key==='farm'&&!level)garden(b,f,i)
    else if(key==='relay'&&!half){
      for(const [r,col] of [[7.8,steel],[7.12,trim],[6.83,c],[6.45,blue]]){
        const w=r>7.4?.06:.021
        b.add('torus:36:'+w,col,f,0,4.5,0,r,r,r,[Math.PI/2,0,0],r>7?'metal':'shine')
      }
      for(let j=0;j<8;j++){
        const a=TAU*j/8
        b.add('gem',shell,f,Math.sin(a)*3.87,4.5+Math.cos(a)*3.87,0,.73,1.76,1.59,[0,0,-a],'metal')
      }
      lamp(b,f,c,0,4.5,0,1.47)
    }else if(key==='lab'&&!half){
      spire(b,sub(f,-1.12,.93,0,0,.87),c)
      const arm=sub(f,1.52,1.7,0)
      beam(b,arm,[0,-.65,0],[0,1.25,0],.42,steel)
      const dish=new T.Matrix4().makeRotationZ(-.59).setPosition(0,1.39,0).premultiply(arm)
      b.add('cyl:16:0.91',shell,dish,0,0,0,2.15,.84,2.15,0,'matte')
      disc(b,dish,glass,.44,3.73,.11)
      disc(b,dish,trim,.86,.17,.91)
      lamp(b,dish,c,0,1.42,0,.34)
    }else{
      for(let j=0;j<(half?1:level?2:3);j++){
        const stem=sub(f,0,1.01,0,j*TAU/3-.36)
        spire(b,sub(stem,0,0,1.72,0,j===0?1:.72),level?red:c)
      }
      if(!level)ring(b,f,trim,3.52,7.04,.016)
    }
  }
  if(level){
    const seed=hash(i,141)
    for(let j=0;j<level*13;j++){
      const a=j*2.4,r=rand(seed,j)*2.29
      const y=level===3?-.45+rand(seed,j,1)*.93:1.26+rand(seed,j,1)
      b.add('rock',j%6===0?red:j%3===0?0x543538:dark,f,Math.cos(a)*r+(level===3?0:1.54),y,Math.sin(a)*r,.61+rand(seed,j),.92,1.32,[a,a*.57,0],j%6===0?'shine':'metal')
    }
  }
}

function assembly(b,f,w){
  disc(b,f,steel,-1,4.43+w*2,.38)
  for(const side of [-1,1]){
    for(let j=-1;j<=1;j++){
      const u=sub(f,side*2.66,-.84,j*2.24)
      panel(b,u,trim,0,1.24,0,.185,2.59,.18)
      beam(b,u,[0,0,0],[-side*1.1,2.39,0],.144,steel)
      lamp(b,u,0xffbe5d,0,2.6,0,.27)
    }
    panel(b,f,trim,side*2.66,1.55,0,.2,.15,4.51)
  }
  for(let j=0;j<1+Math.floor(w*3);j++)disc(b,f,j%2?glass:shell,-.58+j*.54,4.8,.47)
  ring(b,f,0xffbd78,.47,7.41,.013,'shine')
}

export function shipName(i){
  return ['Lumen','Kestrel','Sunpetal','Auriga','Clover','Wisp'][i%6]+' '+String(i+1).padStart(2,'0')
}
export const shipRole=i=>['Survey cutter','Garden ferry','Freight hauler'][i%3]
export function shipModel(b,f,i,level=0,simple=false){
  const type=i%3,paint=[0x45bdcb,0xff8351,0xe8b15e][type],thrust=level?red:blue
  const body=level===3?steel:shell
  b.add('sphere:12',body,f,0,0,level===3?-.92:.01,2.12,1.48,level===3?3.88:6.29,0,'matte')
  if(level<3){
    b.add('sphere:12',glass,f,0,.48,1.09,1.43,1.17,2.82,0,'metal')
    panel(b,f,paint,0,.01,2.62,.38,.54,1.12)
    lamp(b,f,0xffedd1,0,.06,3.16,.18)
  }
  panel(b,f,dark,0,-.09,-1.24,2.18,.93,2.45)
  for(const s of [-1,1]){
    if(level>=2&&s>0)continue
    if(level<3){
      const wing=sub(f,1.44*s,0,-.35,-s*.59)
      panel(b,wing,shell,0,0,0,1.23,.37,3.31,0,'matte')
      panel(b,wing,paint,.57*s,0,0,.22,.41,3.41)
      if(type===2){
        for(let j=0;j<3;j++){
          panel(b,f,j===1?0xc37345:paint,s*1.41,.34,.6-1.115*j,.95,.86,1.01)
          if(!simple)panel(b,f,steel,s*1.41,.77,.6-1.115*j,.96,.08,.21)
        }
      }else if(!simple&&!(level&&s>0)){
        panel(b,f,shell,2.39*s,.32,-1.14,.34,1.34,1.42,[-.51,0,-s*.29],'matte')
        lamp(b,f,s===1?0xff7b6c:mint,2.53*s,.93,-1.33,.167)
      }
    }
    if(level&&s>0)continue
    b.add('cyl:8',steel,f,.81*s,0,-2.38,.94,1.54,.94,[Math.PI/2,0,0],'metal')
    b.add('cyl:8',trim,f,.81*s,0,-2.82,.99,.23,.99,[Math.PI/2,0,0],'metal')
    b.add('cyl:8',thrust,f,.81*s,0,-3.16,.715,.25,.715,[Math.PI/2,0,0],'shine')
    if(!level)b.add('cone:8',0x84f1fe,f,.81*s,0,-3.88,.54,1.62,.54,[-Math.PI/2,0,0],'shine')
  }
  if(level)for(let j=0;j<3*level;j++)b.add('rock',j%3?dark:red,f,rand(i,j),.36,rand(j,i)*3.58-1.86,.65,.68,.83,j,j%3?'metal':'shine')
}


const intactBay=(s,i)=>!!s&&Number.isInteger(i)&&i>=0&&i<s.count&&moduleId(i)===3&&damageLevel(scarAt(s,i,'module'))<2
export const canDock=(s,i)=>intactBay(s,i)&&!s.grounded
export const availableDock=(s,preferred=-1)=>{
  if(canDock(s,preferred))return preferred
  for(let i=0;i<(s?.count||0);i++)if(canDock(s,i))return i
  return -1
}
const portUnit=.00165,radial=new T.Vector3(),rear=new T.Vector3()
function playerShip(parent){
  const craft=starling(parent,{detail:false})
  craft.scale.setScalar(.32)
  return craft
}
export class OrbitalPort{
  constructor(planet){
    this.planet=planet
    this.name=stationName(planet.meta)
    this.root=new T.Group()
    this.root.rotation.z=.36
    this.root.rotation.x=.19
    planet.group.add(this.root)
    this.orbit=new T.Group()
    this.root.add(this.orbit)
    this.platform=new T.Group()
    this.orbit.add(this.platform)
    this.platform.position.z=1.31
    this.platform.rotation.x=.54
    this.platform.scale.setScalar(portUnit)
    this.path=ellipse(1.31,1.31,0,0xffce83,.32,210)
    this.root.add(this.path)
    this.glint=halo(0x7feffe,59,.92)
    this.platform.add(this.glint)
    this.focus=false
    this.ships=[]
    this.list=[]
  }
  sync(u){
    const {civ,w,age}=this.planet
    const s=this.state=stationFor(u,civ,w)
    this.root.visible=!!s
    if(!s)return
    const working=s.count<s.demand&&s.count<MODULE_LIMIT
    const stage=working?Math.floor(s.work*4):-1
    const key=[s.count,s.fleet,stage,damageKey(s,u.t),age,this.focus].join('/')
    if(this.key===key)return
    this.key=key
    dispose(this.build)
    const g=this.build=new T.Group(),b=new Batch(),fires=[]
    this.platform.add(g)
    this.list=[]
    this.ships=[]
    this.effects=[]
    this.radius=berth(s.count-1+Number(working)).r+7.35
    for(let i=0;i<s.count+Number(working);i++){
      const p=berth(i),f=sub(origin,p.x,0,p.z,p.a)
      const scar=scarAt(s,i,'module'),lv=damageLevel(scar)
      const spec=moduleInfo(i)
      if(this.focus){
        truss(b,p)
        if(i===s.count)assembly(b,f,s.work)
        else moduleModel(b,f,i,age,lv)
        if(burning(scar,u.t))fires.push({frame:sub(f,lv===3?0:1.86,lv===3?.07:2.3,0),size:1.88,seed:scar.seed})
      }else{
        if(i>0)beam(b,origin,[0,0,0],[p.x,0,p.z],1.22,steel)
        if(!lv&&i!==s.count)disc(b,f,spec.color,0,i?7.24:11,i?3.7:7.5,'matte')
        if(i===0||i%3===0)lamp(b,f,lv?red:blue,0,2.09,0,i?2.54:4.4)
      }
      this.list.push({...p,kind:'module',frame:f,name:(i===s.count?'Building · ':'')+(spec.key==='dock'?dockName(i):spec.name),pos:new T.Vector3(p.x,1.35,p.z),scar,building:i===s.count})
    }
    this.hull=b.finish(g,this.focus)
    if(fires.length)this.effects.push(new FireField(g,fires,true))
    this.sigil=halo(scarAt(s,0,'module')?red:0x85ffff,14,.82)
    this.sigil.position.y=6.68;g.add(this.sigil)
    for(let i=0;i<s.fleet;i++){
      const scar=scarAt(s,i,'ship'),level=damageLevel(scar)
      const ship=new Batch()
      if(this.focus)shipModel(ship,origin,i,level)
      else {
        ship.add('gem',level?red:blue,origin,0,0,0,3.62,3.12,9,0,'shine')
      }
      const obj=ship.finish(g,this.focus)
      if(this.focus&&burning(scar,u.t)){
        this.effects.push(new FireField(obj,[{frame:sub(origin,.82,.14,-1),size:1.06,seed:scar.seed}],true))
      }
      const shard=halo(level?red:0x8ceaff,this.focus?6:19,.75)
      shard.position.z=-3.29;obj.add(shard)
      this.ships.push({kind:'ship',i,obj,name:shipName(i),pos:obj.position,scar,level})
    }
    this.glint.visible=!this.focus
    this.path.visible=!this.focus
    if(this.focus)this.craft=playerShip(g)
    else this.craft=null
  }
  update(time){
    if(!this.state)return
    this.orbit.rotation.y=time*.029+.75
    const r=this.radius
    const available=this.list.filter(d=>!d.building&&moduleId(d.i)===3&&damageLevel(d.scar)<2&&(!this.focus||d.i!==this.reserved))
    let airworthy=0
    for(const {i,obj,level} of this.ships){
      const waiting=level<2&&airworthy++>=this.state.flights
      const a=time*(.166+.014*(i%5))+i*2.399
      const scale=1+(i%3)*.14
      const dist=r+4.5+2.65*(i%3)
      let x=Math.sin(a)*dist,y=(i%3-1)*3.91+3.85+1.96*Math.sin(a*2),z=Math.cos(a)*dist
      const dock=available[i]
      const join=level<2&&dock?waiting?1:smooth(.38,.98,Math.cos(a)):0
      if(join){
        const f=dock.frame
        x=mix(x,dock.x,join)
        z=mix(z,dock.z,join)
        y=mix(y,2.02,join)+14*Math.sin(Math.PI*join)
        obj.rotation.set(0,a+Math.PI/2+join*(dock.a-a%TAU-Math.PI/2),0)
      }else if(waiting){
        const phi=i*2.399
        x=Math.sin(phi)*(r+6);z=Math.cos(phi)*(r+6)
        y=6+(i%3)*2.1+.38*Math.sin(time*.34+i)
        obj.rotation.set(.021,phi+Math.PI,0)
      }else if(level>=2){
        const phi=i*2.399+.28
        x=Math.sin(phi)*(r+4);z=Math.cos(phi)*(r+4)
        y=3+(i%3)*3+.61*Math.sin(time*.24+i)
        obj.rotation.set(i+time*.13,phi+time*.19,.92)
      }else obj.rotation.set(.098*Math.cos(a),a+Math.PI/2,.139*Math.sin(a))
      obj.position.set(x,y,z)
      obj.scale.setScalar((this.focus?.67:1.2)*scale)
    }
    for(const v of this.effects)v.update(time)
  }
  label(view){
    if(!this.state||view.nav.zoom>4.4)return null
    const p=this.platform.getWorldPosition(new T.Vector3())
    const ray=new T.Ray(view.cam.position,p.clone().sub(view.cam.position).normalize())
    if(p.dot(view.cam.position)<1&&ray.distanceToPoint(new T.Vector3())<1.02)return null
    const q=view.project(p)
    if(!q.visible)return null
    return {kind:'station',...q,name:this.name.split(' · ').at(-1),i:0,rad:Math.max(9,view.pixelRadius(portUnit*this.radius,q.depth)),active:true,major:true,owner:this.planet.civ.id}
  }
}

const safe=(n,lo,hi,fallback)=>Number.isFinite(n)?clamp(n,lo,hi):fallback
export class StationVisit{
  constructor(view,u,state={}){
    this.view=view;this.u=u
    const port=this.port=view.object.port
    port.focus=true;port.sync(u)
    this.aim=new T.Vector3()
    this.distance=port.radius*3.96
    this.yaw=safe(state.yaw,-TAU,TAU,.74)
    this.pitch=safe(state.pitch,.066,1.56,.67)
    this.zoom=safe(state.zoom,.35,9,1)
    this.dock=-1
    this.berthing=0
    if(intactBay(port.state,state.dock)){
      this.dock=state.dock
      this.berthing=1
      port.reserved=this.dock
    }
    if(this.asset(state.kind,state.i))this.selection={kind:state.kind,i:state.i}
    this.snap=true
    this.avatar=null
    if(state.avatar)this.startWalk(state.avatar)
  }
  startWalk(state){
    if(!this.port.state||this.avatar)return
    if(this.dock>=0)this.berthing=1
    this.avatar=new StationWalk(this,state)
  }
  endWalk(){
    if(!this.avatar)return
    this.avatar.destroy();this.avatar=null;this.snap=true
  }
  snapshot(){
    return {...this.selection,yaw:this.yaw%TAU,pitch:this.pitch,zoom:this.zoom,dock:this.dock,avatar:this.avatar?.snapshot()}
  }
  asset(kind,i){
    if(!Number.isInteger(i)||i<0)return null
    return (kind==='module'?this.port.list:kind==='ship'?this.port.ships:[])[i]
  }
  get current(){return this.asset(this.selection?.kind,this.selection?.i)}
  get nextBay(){return availableDock(this.port.state,this.selection?.kind==='module'?this.selection.i:-1)}
  get docked(){return this.dock>=0&&this.berthing>=.999}
  select(kind,i){
    const asset=this.asset(kind,i)
    if(!asset)return
    if(this.avatar){
      if(kind==='module'&&!asset.building)return this.avatar.moveTo(i)
      this.endWalk()
    }
    this.selection={kind,i};this.zoom=1
  }
  toggleDock(emergency=false){
    if(!emergency)this.endWalk()
    if(this.dock>=0){
      const bay=this.dock
      this.dock=-1;this.depart=bay
      if(!this.avatar)this.reset()
      if(emergency){this.berthing=0;this.port.reserved=-1}
      return 'Launching from '+dockName(bay)+'.'
    }
    const i=this.nextBay
    if(i<0)return this.port.state.grounded?'Space weather has paused new arrivals. Wait or cast a ward.':this.port.state.count<4?'Docks open with the fourth module.':'All bays are out of service. Send relief or wait for repairs.'
    this.port.reserved=this.dock=i
    this.select('module',i)
    this.pitch=.41
    this.yaw=berth(i).a+.76
    return 'Starling is approaching '+dockName(i)+'.'
  }
  check(){
    const s=this.port.state
    if(!s){this.view.endStation();this.view.alert?.('The station has gone offline. You returned to orbit.');return false}
    if(this.dock>=0&&!intactBay(s,this.dock)){
      this.toggleDock(true)
      this.view.alert?.('This bay lost power. Starling launched safely.')
    }
    if(this.selection&&!this.current)this.reset()
    return true
  }
  reset(){this.selection=null;this.zoom=1;this.pitch=.67;this.yaw=.74}
  orbit(dx,dy){if(this.avatar)return this.avatar.look(dx,dy);this.yaw-=dx*.006;this.pitch=clamp(this.pitch+dy*.005,.066,1.56)}
  zoomBy(factor){if(this.avatar)return this.avatar.lens(factor);this.zoom=clamp(this.zoom*factor,.35,9)}
  update(cam,time,dt){
    const {view,port}=this
    const selected=this.current,anchor=port.platform,s=port.state
    const step=view.prefs.motion?dt*.44:1
    this.berthing=clamp(this.berthing+(this.dock>=0?step:-step))
    if(!this.berthing&&this.dock<0)port.reserved=-1
    const bay=port.list[this.dock>=0?this.dock:this.depart]
    const approach=smooth(0,1,this.berthing)
    const ship=port.craft
    if(bay&&this.berthing){
      const rem=1-approach
      ship.position.set(0,2+Math.min(1,rem*2)*8.6,rem*21).applyMatrix4(bay.frame)
      ship.rotation.set(-rem*.29,bay.a+Math.PI,0)
    }else{
      const a=time*.086+.67
      ship.position.set(Math.sin(a)*(port.radius+5),8,Math.cos(a)*(port.radius+5))
      ship.rotation.set(.09,a+Math.PI/2,.14)
    }
    const k=this.snap||!view.prefs.motion?1:1-Math.exp(-dt*6)
    this.snap=false
    const target=this.dock>=0&&this.berthing<1&&selected?.i===this.dock?ship.position:selected?.pos||radial.set(0,1.31,0)
    this.aim.lerp(target,k)
    const distance=selected?(selected.kind==='ship'?13.2:24.68):port.radius*3.96
    this.distance=mix(this.distance,Math.max(selected?7.6:11,distance/this.zoom)*Math.max(1,1.08/view.nav.aspect),k)
    const off=rear.set(Math.sin(this.yaw)*Math.cos(this.pitch),Math.sin(this.pitch),Math.cos(this.yaw)*Math.cos(this.pitch)).multiplyScalar(this.distance)
    const mat=anchor.matrixWorld,center=this.aim.clone().applyMatrix4(mat)
    cam.position.copy(this.aim).add(off).applyMatrix4(mat)
    cam.up.copy(up).transformDirection(mat)
    cam.near=.00032;cam.far=5
    cam.lookAt(center)
    cam.updateProjectionMatrix();cam.updateMatrixWorld(true)
    const light=view.key,shade=Math.max(.027,portUnit*this.distance*.92)
    light.target.position.copy(center)
    light.position.set(-3.8,5.25,3.84).transformDirection(mat).multiplyScalar(6.7).add(center)
    light.intensity=3.06;view.fill.intensity=1.5
    view.bounce.position.set(2.2,2,-3.2).transformDirection(mat)
    view.bounce.intensity=.88
    light.target.updateMatrixWorld()
    Object.assign(light.shadow.camera,{left:-shade,right:shade,top:shade,bottom:-shade})
    light.shadow.camera.updateProjectionMatrix()
    light.shadow.normalBias=shade*.0008;light.shadow.bias=-shade*.000031
    const nodes=[]
    for(const m of [...port.list,...port.ships]){
      const {kind,i}=m
      const q=view.project(m.pos.clone().applyMatrix4(mat))
      if(!q.visible)continue
      const rad=view.pixelRadius((kind==='module'?3.67:2.18)*portUnit,q.depth)
      const isDock=kind==='module'&&moduleId(i)===3
      const active=selected===m,important=active||!!m.scar||m.building||!selected&&(kind==='module'&&(i===0||isDock||s.count<8))
      nodes.push({...q,kind,i,rad,name:m.name+(m.scar?' · '+Math.round(100*m.scar.loss)+'% lost':''),active,major:important,owner:port.planet.civ.id,fire:burning(m.scar,this.u.t)})
    }
    return nodes.sort((a,b)=>Number(b.active)-Number(a.active)||Number(b.fire)-Number(a.fire)||a.depth-b.depth)
  }
  destroy(){
    const {view,port}=this
    this.endWalk()
    port.focus=false;port.reserved=-1
    if(port.state)port.sync(this.u)
    view.cam.up.copy(up);view.cam.near=.002;view.cam.far=650;view.cam.updateProjectionMatrix()
    view.bounce.position.set(.31,-2,2.3)
  }
}
