import * as T from 'three'
import {TAU,rand,hash,rng,clamp,pick} from './core.js'
import {Batch,sub,pbr,shape,halo,glow,line,dispose} from './shape.js'
import {starling} from './starling.js'
import {spherelet} from './cosmos.js'
import {damageLevel,burning} from './damage.js'
import {FireField} from './ruins.js'
import {METRES,HALF_SPAN,doorDepth,deckName,dockName} from './stationLayout.js'
import {deckSurface,shadowPad,sign} from './spacePaint.js'

const E=new T.Matrix4(),pi=Math.PI
const hull=0xece7da,ink=0x142136,onyx=0x091221,rim=0x455a73,ice=0xc5d4e1,brass=0xe9a852
const teal=0x197681,red=0xe8613e,sea=0x96fbff,gold=0xffc671,warm=0xffefd2,sky=0x59c8fc
const paint=[teal,0x2876b9,0xca653c,0x116976,0x267e50,0x533a92,0xb84731,0x335191]
const colors=room=>[room.spec.color,paint[['hub','power','living','dock','farm','lab','yard','relay'].indexOf(room.spec.key)]]
const box=(b,f,c,x,y,z,w,h,d,a=0,m='metal')=>b.add('box',c,f,x,y,z,w,h,d,a,m)
const lit=(b,f,c,x,y,z,w,h,d,a=0)=>box(b,f,c,x,y,z,w,h,d,a,'shine')
const globe=(b,f,c,x,y,z,w,h=w,d=w,m='metal',a=0)=>b.add('sphere:14',c,f,x,y,z,w,h,d,a,m)
const disc=(b,f,c,y,w,h,m='metal')=>b.add('cyl:32',c,f,0,y,0,w,h,w,0,m)
const ring=(b,f,c,y,r,t=.026,m='metal',a=0)=>b.add('torus:48:'+t,c,f,0,y,0,r*2,r*2,r*2,a,m)
const edge=(b,f,c,from,to,w,m='metal')=>{
  const a=new T.Vector3(...from),d=new T.Vector3(...to).sub(a)
  const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize())
  const tr=new T.Matrix4().makeRotationFromQuaternion(q).setPosition(a.addScaledVector(d,.5)).premultiply(f)
  b.add('cyl:8',c,tr,0,0,0,w,d.length(),w,0,m)
}
const at=(root,x,y,z)=>{
  const g=new T.Group()
  g.position.set(x,y,z);root.add(g);return g
}
const flare=(root,f,x,y,z,color,size,alpha)=>{
  const s=halo(color,size,alpha)
  s.position.set(x,y,z).applyMatrix4(f);root.add(s);return s
}
function moduleDoor(b,root,room,door,scar){
  const f=sub(E,0,0,0,door.angle),r=doorDepth(room),c=door.to.spec.color
  const width=HALF_SPAN,metal=colors(room)[1]
  for(const s of [-1,1]){
    box(b,f,rim,s*(width+.17),3.3,r,.84,6.73,1.16)
    box(b,f,hull,s*(width+.17),2.86,r-.32,.64,5.6,1.09)
    box(b,f,metal,s*(width+.17),.82,r-.49,.67,1.65,.95)
    lit(b,f,c,s*(width+.04),2.58,r-.88,.137,3.92,.051)
    // Chamfer the upper corners while keeping a full-width walking lane.
    box(b,f,ink,s*(width-.19),4.18,r,.68,1.97,1.27,[0,0,s*pi*.25])
    lit(b,f,c,s*(width-.62),4.076,r-.65,.093,1.8,.053,[0,0,s*pi*.25])
    box(b,f,rim,s*2.55,.028,r*.5+2,.33,.023,r-3.4)
    lit(b,f,c,s*2.55,.051,r*.5+2,.087,.015,r-3.4)
    for(let j=0;j<3;j++)lit(b,f,c,s*.45,.062,r-2.3-j*.64,1.08,.018,.129,s*.48)
  }
  box(b,f,ink,0,5.17,r,6.37,1.39,1.53)
  box(b,f,metal,0,6.32,r,7.9,1.14,1.8)
  lit(b,f,c,0,5.89,r-.93,6.82,.116,.08)
  sign(root,sub(f,0,5.19,r-.802,pi),door.to.name,'Module '+String(door.to.i+1).padStart(2,'0')+'   /   '+Math.round(door.link.d)+' m',c,5.68,1.07,!!scar)
  box(b,f,ink,0,7.64,r,8.49,1.5,2.51)
  lit(b,f,warm,0,6.89,r-.32,4.65,.068,.74)
}
function windows(b,root,room,from,to,damage=0){
  const interval=to-from,n=Math.max(1,Math.ceil(room.radius*interval/5.35)),da=interval/n
  const radius=room.radius,r=radius*Math.cos(da*.5),w=2*radius*Math.sin(da*.5)+.038
  for(let j=0;j<n;j++){
    const a=from+(j+.5)*da,f=sub(E,0,0,0,a)
    const [c,tone]=colors(room)
    const scorched=damage>0&&Math.cos(a*5+room.i)>.88-damage*.265
    if(j){
      const q=sub(E,0,0,0,from+j*da)
      box(b,q,hull,0,3.55,radius,.392,7.77,.56)
      box(b,q,ink,0,3.55,radius-.312,.244,6.43,.12)
      box(b,q,rim,0,.66,radius-.34,.646,1.54,.69,[.21,0,0])
      lit(b,q,scorched?red:c,0,1.1,radius-.61,.332,.08,.18)
    }
    box(b,f,ink,0,.41,r,w,.87,.59)
    box(b,f,tone,0,.45,r-.28,w,.411,.15)
    box(b,f,hull,0,.86,r-.059,w,.145,.823)
    lit(b,f,scorched?red:c,0,.725,r-.41,w-.11,.039,.064)
    box(b,f,brass,0,1.04,r-.4,w,.081,.094)
    box(b,f,scorched?0xa86e54:0x7ebfe2,0,3.58,r+.033,w,5.36,.048,0,'portGlass')
    if(scorched){
      // Protective shutters and blackened plating surround the damaged wall.
      for(let k=0;k<3+damage;k++){
        const angle=(k%2-.5)*.08
        box(b,f,k%2?rim:ink,0,5.53-.54*k,r-.15,w*.97,.532,.212,[0,0,angle])
        if(!k||k===3)lit(b,f,red,0,5.42-.54*k,r-.269,w*.84,.073,.047,[0,0,angle])
      }
    }
    box(b,f,hull,0,6.37,r-.53,w,.52,1.671,[-.59,0,0])
    box(b,f,ink,0,7.32,r-.68,w,1.57,2.67)
    box(b,f,tone,0,7.23,r-1.844,w*.952,1.03,.66)
    lit(b,f,scorched?red:warm,0,6.578,r-1.79,w*.84,.094,.292)
    box(b,f,rim,0,8.01,r-1.1,w,1.261,3.86)
    box(b,f,scorched?rim:hull,0,8.662,r-2.18,w,.67,4.88)
  }
}
function ceiling(b,root,room){
  const r=room.radius,[c,tone]=colors(room)
  // Slotted central skylight above an annular ceiling.
  disc(b,E,rim,9.404,2*r,.69)
  for(const [distance,y,w,m] of [[r-.9,7.96,.014,'metal'],[r-2.2,8.38,.007,'shine'],[r-4.18,8.88,.024,'metal'],[r-4.52,8.79,.005,'shine'],[6.79,8.671,.044,'metal'],[6.297,8.669,.012,'shine'],[4.14,8.54,.036,'metal']]){
    ring(b,E,m==='shine'?c:ink,y,distance,w,m)
  }
  disc(b,E,ink,8.976,13.226,.39)
  disc(b,E,tone,8.693,11.593,.57)
  disc(b,E,0xe4faff,8.39,9.2,.102,'shine')
  disc(b,E,ink,8.21,5.8,.287)
  disc(b,E,brass,8.045,4.15,.177)
  disc(b,E,hull,7.84,3.222,.365)
  disc(b,E,c,7.602,2.451,.124,'shine')
  for(let i=0;i<16;i++){
    const f=sub(E,0,0,0,i*TAU/16)
    box(b,f,ink,0,8.8,(r+4)*.5,.931,.768,r-5.39)
    box(b,f,hull,0,8.58,(r+4)*.5,.572,.73,r-5.46)
    box(b,f,tone,0,8.093,r-3.27,.667,.626,3.36,[-.047,0,0])
    lit(b,f,warm,0,8.166,(r+4.21)*.5,.214,.144,r-9.642)
    for(const x of [-.681,.681]){
      box(b,f,brass,x,8.657,(r+4.3)*.5,.164,.149,r-6.61)
    }
  }
}
function surface(b,root,room){
  const [c,tone]=colors(room),r=room.radius
  const deck=new T.Mesh(shape('disk:72'),deckSurface())
  deck.scale.set(r*2,1,r*2);root.add(deck)
  deck.receiveShadow=true
  for(const [y,d,m,k] of [[.001,r-.58,'metal',ink],[.022,r-.704,'shine',c],[.018,8.72,'metal',brass],[.019,8.94,'metal',ink],[.021,6.28,'metal',hull]]){
    ring(b,E,k,y,d,.003,m)
  }
  for(let j=0;j<48;j++){
    const f=sub(E,0,0,0,j*TAU/48)
    box(b,f,j%4?ice:c,0,.048,8.332,j%4?.056:.145,.015,j%4?.22:.561,0,j%4?'metal':'shine')
    if(j%4===0)box(b,f,tone,0,.036,6.79,.531,.031,.698)
  }
  const doors=room.doors,gap=Math.asin(HALF_SPAN/r)
  if(!doors.length)windows(b,root,room,0,TAU,room.level)
  for(let i=0;i<doors.length;i++){
    const door=doors[i],next=doors[(i+1)%doors.length]
    moduleDoor(b,root,room,door,room.level)
    const from=door.angle+gap,to=next.angle-gap+(i===doors.length-1?TAU:0)
    windows(b,root,room,from,to,room.level)
  }
  ceiling(b,root,room)
}
export function corridor(parent,l){
  const root=at(parent,l.a.x+(l.start+l.end)*.5*l.dx,0,l.a.z+(l.start+l.end)*.5*l.dz)
  root.rotation.y=l.angle
  const b=new Batch(),length=l.end-l.start+1.2,n=Math.ceil(length/4.15)
  const W=HALF_SPAN
  box(b,E,ink,0,-.36,0,2*W+.75,.674,length)
  box(b,E,rim,0,.004,0,2*W,.035,length-.94)
  box(b,E,rim,0,5.068,0,2*W,.363,length)
  box(b,E,hull,0,4.808,0,2.48,.283,length)
  for(const s of [-1,1]){
    const light=s<0?l.a.spec.color:l.b.spec.color
    box(b,E,ink,s*W,.452,0,.48,.931,length)
    box(b,E,hull,s*W,.96,0,.65,.214,length)
    box(b,E,brass,s*(W-.26),1.19,0,.09,.09,length)
    lit(b,E,light,s*(W-.249),.687,0,.089,.06,length)
    box(b,E,0x8dcee9,s*W,2.723,0,.07,3.35,length,0,'portGlass')
    box(b,E,ink,s*(W-.48),4.397,0,1.658,.42,length,[0,0,-s*.766])
    lit(b,E,light,s*1.78,.033,0,.188,.019,length)
    box(b,E,hull,s*1.925,.033,0,.056,.018,length)
  }
  for(let j=0;j<=n;j++){
    const z=(j/n-.5)*length,f=sub(E,0,0,z)
    box(b,f,ink,0,4.797,0,5.68,.414,.294)
    lit(b,f,0xf7fffd,0,4.394,0,3.27,.096,.258)
    box(b,f,rim,0,4.516,0,4.179,.181,.464)
    box(b,f,ink,0,.028,0,2*W,.026,.062)
    for(const s of [-1,1]){
      box(b,f,hull,s*W,2.18,0,.53,4.384,.42)
      box(b,f,ice,s*(W-.54),4.201,0,1.762,.536,.417,[0,0,-s*.785])
      lit(b,f,s<0?l.a.spec.color:l.b.spec.color,s*(W-.28),2.266,0,.031,1.728,.128)
      if(j<n)box(b,f,hull,s*.26,.048,length/n/2,.667,.022,.146,[0,s*(j<n/2?-.57:.57),0])
    }
  }
  b.finish(root,false)
  return root
}


// A living deck has an uninterrupted walking ring. Equipment sits in the
// middle or between two portals so a new connection never ends in a wall.
function crate(b,f,c,x,y,z,s=1){
  const base=sub(f,x,y,z,0,s)
  box(b,base,c,0,.472,0,1.28,.928,.93)
  for(const i of [-1,1]){
    box(b,base,ink,.432*i,.478,0,.112,1.014,.97)
    box(b,base,brass,.432*i,.488,.501,.127,.163,.066)
  }
  box(b,base,rim,0,.939,0,1.371,.137,1.02)
  box(b,base,ink,0,.512,.486,.536,.278,.04)
  lit(b,base,sea,0,.51,.516,.322,.086,.027)
}
function consoleDesk(b,f,tone){
  box(b,f,ink,0,.095,0,2.67,.19,1.18)
  box(b,f,hull,0,.602,0,2.48,.901,.841)
  box(b,f,tone,0,.518,.412,2.511,.553,.132)
  box(b,f,ink,0,1.093,0,2.78,.311,1.21)
  lit(b,f,sea,0,.873,.497,2.029,.057,.041)
  const q=new T.Matrix4().makeRotationX(-.84).setPosition(0,1.412,-.065).premultiply(f)
  box(b,q,ink,0,0,0,2.733,1.201,.236)
  box(b,q,0x124164,0,0,.137,2.544,1.042,.072,0,'shine')
  for(let i=0;i<13;i++){
    const h=.084+.331*rand(i,151)
    lit(b,q,i===8?gold:0x7ce3eb,-1.12+i*.084,-.321+h/2,.185,.045,h,.021)
  }
  lit(b,q,sea,-.612,.356,.185,1.041,.093,.02)
  for(let i=0;i<5;i++)lit(b,q,i===0?gold:0x87dff1,.517,.327-i*.141,.185,.63+rand(i,71)*.533,.034,.021)
  for(let i=0;i<11;i++)lit(b,f,i%4===0?gold:ice,-1.18+.219*i,1.258,.461,.162,.041,.094)
}
function stool(b,f,tone){
  disc(b,f,ink,.094,.79,.157)
  disc(b,f,rim,.347,.199,.512)
  disc(b,f,tone,.64,.82,.197,'matte')
  disc(b,f,hull,.52,.863,.087)
  box(b,f,rim,0,.857,.322,.569,.532,.167,[-.144,0,0])
  box(b,f,tone,0,.996,.312,.708,.388,.22,[-.144,0,0],'matte')
}
function grow(b,f,r,tall,hue){
  const atall=tall>2
  disc(b,f,hull,.37,atall?2.48:1.736,.661)
  disc(b,f,ink,.683,atall?2.56:1.772,.179)
  disc(b,f,0x342d3d,.776,atall?2.34:1.55,.054,'matte')
  disc(b,f,hue,.235,atall?2.524:1.75,.047,'shine')
  const leaves=[0x256566,0x238070,0x47a579,0x6cbf85,0x166a6b]
  for(let i=0;i<14;i++){
    const q=sub(f,0,0,0,i*2.4)
    const s=.53+.5*r(),height=tall*(atall?.26:.78)
    globe(b,q,leaves[i%5],0,.932+height*s*.43,.46,.217,height*s,.308,'matte',[.32+.71*r(),0,0])
    if(i%3===0)globe(b,q,i%2?hue:gold,0,.882+height*s,.701,.21,.32,.212,'shine',[.51,0,0])
  }
  if(atall){
    for(let j=0;j<10;j++){
      const q=sub(f,0,0,0,j*2.4)
      const h=tall*(.59+.047*j),x=1.67-j*.107
      edge(b,q,0x7c5141,[0,.74,0],[0,h,x],.129)
      for(let k=0;k<6;k++){
        globe(b,q,k===5?hue:leaves[(k+j)%5],r()-.5,h+r()*.53,x+r()-.5,.526+r()*.56,.61+r()*.44,1.32,'matte',[r(),r(),0])
      }
      if(j%2===0)globe(b,q,hue,0,h-.54,x,.23,.284,.221,'shine')
    }
  }
}
function furnishWall(b,root,room,k,resources){
  const [accent,tone]=colors(room)
  const radius=room.radius,doors=room.doors
  const intervals=doors.length?doors.map((d,i)=>[d.angle,doors[(i+1)%doors.length].angle+(i===doors.length-1?TAU:0)]):[[0,TAU]]
  const r=rng(k)
  const segs=[]
  for(const [from,to] of intervals){
    const n=Math.max(1,Math.floor(((to-from)*radius-6.8)/6))
    for(let j=0;j<n;j++)segs.push(from+(to-from)*(j+1)/(n+1))
  }
  const key=room.spec.key
  const arc=segs[0]
  for(const [j,a] of segs.entries()){
    const f=sub(E,0,0,0,a)
    const dist=radius-2.69
    const q=sub(f,0,0,dist,pi)
    const pos=new T.Vector3().setFromMatrixPosition(q)
    const ref={x:room.x+pos.x,z:room.z+pos.z}
    if(!j){
      consoleDesk(b,q,tone)
      box(b,q,ink,0,2.65,-.71,3.447,1.53,.252)
      box(b,q,tone,0,2.702,-.73,3.761,1.14,.187)
      lit(b,q,accent,0,3.379,-.5,3.171,.086,.135)
      sign(root,sub(q,0,2.72,-.547),room.name,'Station manifest  /  F',accent,3.31,.691)
      for(const s of [-1,1])box(b,q,rim,1.36*s,1.507,-.62,.11,2.973,.289)
      resources.push({...ref,kind:'manifest',label:'Open manifest'})
    }else if(j%3===1&&key!=='dock'&&key!=='yard'||key==='farm'&&j%2===0){
      grow(b,q,r,key==='farm'?3.91:1.91,accent)
    }else if(key==='living'||key==='hub'||key==='farm'){
      box(b,q,ink,0,.194,0,2.99,.334,1.14)
      box(b,q,hull,0,.403,0,3.021,.162,1.193)
      for(let i=-1;i<=1;i++){
        box(b,q,tone,i*.962,.605,0,.916,.24,1.063,0,'matte')
        box(b,q,tone,i*.962,.951,-.44,.923,.743,.295,[-.15,0,0],'matte')
      }
      for(const s of [-1,1])box(b,q,brass,s*1.465,.667,0,.101,.581,1.165)
    }else if(j%3===0){
      consoleDesk(b,q,tone)
      stool(b,sub(q,.1,0,1.16),accent)
    }else{
      crate(b,q,j%2?red:tone,-.59,0,0)
      crate(b,q,hull,.7,0,.1,.84)
      if(j%3)crate(b,q,brass,-.6,1.05,0,.784)
    }
    shadowPad(root,pos.x,pos.z,6.13,4.8,.72)
    room.blocks.push({...ref,r:1.548,height:j?1.45:3.3})
  }
  const frame=sub(E,0,0,0,arc)
  sign(root,sub(frame,0,4.24,radius-1.069,pi),'Deck '+String(room.i+1).padStart(2,'0'),room.name,accent,4.247,.914)
}
function landingPad(b,root,room,state,port,extras){
  const dock=state.dock===room.i
  const [tone,paint]=colors(room)
  const id=room.spec.key==='yard'?2:room.i%3+1
  for(const [d,y,c] of [[15.35,.04,ink],[14.9,.054,rim],[13.91,.075,onyx],[13.628,.091,0x334960]]){
    disc(b,E,c,y,d,.039)
  }
  ring(b,E,tone,.134,6.823,.005,'shine')
  for(let j=0;j<24;j++){
    const f=sub(E,0,0,0,j*TAU/24)
    box(b,f,j%3?hull:tone,0,.128,7.214,j%3?.234:.732,.033,.448,0,j%3?'metal':'shine')
    if(j%4===0){
      box(b,f,ink,0,.164,7.009,1.34,.117,.445)
      lit(b,f,gold,0,.236,7.009,1.23,.038,.291)
    }
  }
  for(const side of [-1,1]){
    const f=sub(E,side*5.444,0,-2.872)
    box(b,f,ink,0,.53,0,.771,1,.94)
    box(b,f,paint,0,2.282,0,.592,4.272,.74)
    box(b,f,hull,0,3.915,0,1.05,1.947,1.197)
    box(b,f,ink,0,4.815,0,1.079,.317,1.232)
    lit(b,f,tone,0,4.067,.609,.663,1.001,.085)
    box(b,f,hull,-side*1.048,4.99,0,2.84,.375,.727,[0,0,-.08*side])
    lit(b,f,warm,-side*1.33,4.728,0,2.219,.076,.539)
    edge(b,f,rim,[0,1.93,0],[-side*.73,4.976,0],.209)
    edge(b,f,brass,[0,1.078,0],[-side*1.673,1.952,0],.177)
    room.blocks.push({x:room.x+side*5.444,z:room.z-2.872,r:.59,height:5.18})
  }
  const actual=dock||room.spec.key==='yard'||port.state.fleet>0&&room.level<2
  if(actual){
    const ship=starling(root,{parked:true,variant:dock?0:id})
    ship.rotation.y=-.57;ship.position.y=2.267
    shadowPad(root,0,.16,20.32,20.32,.96,.131)
    for(const [x,z,r,h] of [[0,0,2.076,4.53],[0,3.416,1.183,3.12],[0,5.16,.616,2.88],[0,-3.611,1.442,3.7],[-3.12,-2,1.364,4.1],[3.12,-2,1.364,4.1],[-5.11,-2,1.29,2.72],[5.11,-2,1.29,2.72]]){
      room.blocks.push({x:room.x+Math.cos(-.57)*x+Math.sin(-.57)*z,z:room.z+Math.cos(-.57)*z-Math.sin(-.57)*x,r,height:h})
    }
    extras.ship=ship
    if(dock)extras.resources.push({x:room.x,z:room.z,kind:'ship',range:7.5,label:'Board Starling'})
  }else{
    for(let i=0;i<3;i++)crate(b,E,[hull,red,paint][i],(i-1)*1.52,0,.12,1.14)
    room.blocks.push({x:room.x,z:room.z,r:2.36,height:1.11})
  }
  sign(root,sub(E,0,5.954,-5.316),dock?'Starling':room.level>=2?'Bay offline':room.spec.key==='dock'?dockName(room.i):'Assembly',dock?'Docked   /   Private berth':room.spec.name,tone,6.74,1.31,room.level>=2)
}

function centerpiece(b,root,room,port,extras){
  const [c,tone]=colors(room)
  const kind=room.spec.key
  const moving=extras.motion=at(root,0,0,0),m=new Batch()
  disc(b,E,ink,.139,7.55,.289);disc(b,E,hull,.362,7.19,.244)
  disc(b,E,tone,.552,6.778,.204)
  disc(b,E,ink,.746,6.468,.214)
  disc(b,E,rim,.863,6.12,.094)
  ring(b,E,c,.523,3.571,.013,'shine')
  shadowPad(root,0,0,16,16)
  room.blocks.push({x:room.x,z:room.z,r:3.72,height:5.97})
  if(kind==='hub'){
    const globe=spherelet(port.planet.meta,1.91)
    globe.position.y=3.716
    moving.add(globe)
    for(let i=0;i<4;i++){
      const cloud=at(moving,0,3.716,0)
      cloud.rotation.set(.382+i*.561,i*1.661,.252+i*.718)
      const track=new T.Mesh(new T.TorusGeometry(2.57+i*.193,i===1?.062:.019,7,90),i===1?pbr({color:brass,metalness:.54,roughness:.23}):glow(i%2?gold:sea))
      cloud.add(track)
      const bulb=halo(i%2?gold:sea,1.89,.99)
      bulb.position.x=2.57+i*.193
      cloud.add(bulb)
    }
    flare(root,E,0,3.66,0,sky,11.36,.42)
    disc(b,E,0x7ffbff,.959,4.438,.117,'shine')
    ring(b,E,hull,.989,2.55,.026)
    for(let i=0;i<3;i++)ring(m,E,sea,1.145+i*.19,1.699-i*.22,.007,'shine')
    for(let i=0;i<3;i++){
      const f=sub(E,0,0,0,i*TAU/3+.71)
      consoleDesk(b,sub(f,0,0,4.06),tone)
      const p=new T.Vector3(0,0,4.1).applyMatrix4(f)
      room.blocks.push({x:room.x+p.x,z:room.z+p.z,r:1.33,height:1.77})
      extras.resources.push({kind:'chart',label:'Open the star map',x:room.x+p.x,z:room.z+p.z})
    }
  }else if(kind==='farm'||kind==='living'){
    const r=rng(hash(room.i,port.planet.meta.k,938))
    const tree=sub(E,0,.923,0)
    grow(b,tree,r,5.235,kind==='living'?0xffacac:0xd1ff88)
    for(let i=0;i<7;i++){
      const f=sub(E,0,0,0,TAU*i/7)
      grow(b,sub(f,0,.915,2.034,0,.81),r,1.681,r()>.5?0xff996e:0xa7efc4)
      if(kind==='living')stool(b,sub(f,0,0,4.13),teal)
    }
    for(let i=0;i<38;i++){
      const a=r()*TAU,radius=1.81+r()*1.31
      globe(m,E,r()>.6?gold:sea,Math.sin(a)*radius,1.864+r()*4,Math.cos(a)*radius,.063,.086,.061,'shine')
    }
  }else if(kind==='power'||kind==='relay'){
    disc(b,E,rim,1.107,5.654,.396)
    ring(b,E,brass,1.432,2.382,.042)
    if(kind==='power'){
      for(let i=0;i<12;i++){
        const f=sub(E,0,0,0,i*TAU/12)
        box(m,f,i%2?hull:tone,0,3.477,1.959,.849,3.296,.721,[.065,0,-.135])
        lit(m,f,sea,0,3.486,2.372,.215,2.31,.085,[.065,0,-.135])
        edge(b,f,brass,[0,1.02,2.789],[0,2.415,2.568],.128)
      }
      disc(b,E,c,3.855,2.402,5.321,'shine')
      for(const y of [1.78,5.525,5.973,6.355])ring(b,E,y===5.973?c:ink,y,2.02,.061,y===5.973?'shine':'metal')
      disc(b,E,hull,6.74,4.061,.577)
      disc(b,E,ink,7.448,3.281,1.16)
      flare(root,E,0,3.68,0,sky,12,.77)
    }else{
      for(let i=0;i<3;i++){
        ring(m,E,[c,brass,hull][i],4.102,2.875-i*.4,.027+i*.008,i?'metal':'shine',[1.39,i*1.11,.36])
        globe(m,E,gold,0,4.11,2.989-i*.28,.263,.471,.261,'shine')
      }
      m.add('gem',c,E,0,4.058,0,1.98,3.56,1.98,0,'shine')
      flare(moving,E,0,4.17,0,c,11.66,.61)
      extras.resources.push({x:room.x,z:room.z,kind:'chart',label:'Plot a route',range:6.67})
    }
  }else{
    for(let i=0;i<3;i++){
      const f=sub(E,0,0,0,i*TAU/3),q=sub(f,0,.92,1.431)
      b.add('cyl:20',0x75d5ff,q,0,1.93,0,2.134,3.943,2.134,0,'canopy')
      for(const y of [.23,3.75]){
        disc(b,q,hull,y,2.398,.458)
        disc(b,q,ink,y+.092,2.42,.218)
        disc(b,q,c,y-.061,2.46,.104,'shine')
      }
      for(let j=0;j<9;j++)b.add('rock',j%3===1?c:0x5b5575,q,rand(i,j,142)-.5,.799+j*.292,rand(i,j,93)-.5,.471,.43,.492,j*.413,j%3===1?'shine':'metal')
      edge(b,q,rim,[1,0,0],[1,4.21,0],.265)
      edge(b,q,brass,[-1,0,0],[-1,4.21,0],.249)
    }
    ring(m,E,c,5.3,2.42,.024,'shine')
    ring(b,E,ink,5.427,2.758,.038)
  }
  m.finish(moving,false)
}
function distress(b,root,room,port,extras,t){
  const scar=port.list[room.i]?.scar
  if(!scar||!room.level)return
  const r=rng(scar.seed),sources=[]
  for(let j=0;j<room.level*2;j++){
    const a=r()*TAU,f=sub(E,0,0,0,a)
    const p=sub(f,0,.151,room.radius-3-r()*3.8)
    for(let i=0;i<8;i++){
      const s=.173+r()*.735
      box(b,p,i%3?rim:ink,r()*3-1.5,0,r()*2-1,s,r()*.45,s*2,[r()*.45,r()*3,r()*.17])
      if(i%3===1)lit(b,p,red,r()*1.44,.29,r(),.089,.132,.314,r())
    }
    if(j%2===0&&burning(scar,t))sources.push({frame:p,size:1.04+r()*.362,seed:hash(scar.seed,j)})
  }
  if(sources.length){
    extras.fire=new FireField(root,sources)
    extras.light=new T.PointLight(0xff6620,38,15)
    extras.light.position.set(0,1.09,0).applyMatrix4(sources[0].frame)
    root.add(extras.light)
  }
}
export function drawRoom(parent,room,visit){
  const port=visit.port
  const root=at(parent,room.x,0,room.z),b=new Batch()
  room.level=damageLevel(port.list[room.i]?.scar)
  room.blocks=[]
  const parts={root,room,resources:[]}
  surface(b,root,room)
  b.finish(root,false)
  furnishWall(b,root,room,hash(port.planet.meta.k,room.i,7),parts.resources)
  if(['dock','yard'].includes(room.spec.key))landingPad(b,root,room,visit,port,parts)
  else centerpiece(b,root,room,port,parts)
  distress(b,root,room,port,parts,visit.u.t)
  b.finish(root,true)
  return parts
}
// Far modules stay visible outside the glass while the connected decks
// stream within walking distance. Hide their proxies as interiors arrive.
export function exterior(parent,plan,port){
  const b=new Batch()
  const modules=plan.rooms.map(room=>{
    const subset=b.subset(),[c,tone]=colors(room),f=sub(E,room.x,0,room.z,room.a)
    const d=room.radius*2,lv=damageLevel(port.list[room.i]?.scar)
    for(const [y,w,h,col] of [[-3,.84,2.33,rim],[-1,.97,1.72,hull],[.6,1,.99,tone],[1.55,.98,.63,c],[3.8,.96,4,ink],[6.24,1.027,.421,c],[7.18,1.05,1.528,hull],[9,.93,2.77,tone],[10.56,.78,.438,brass]]){
      if(lv>1&&y>5)continue
      disc(b,f,lv&&col===c?red:col,y,w*d,h,col===c?'shine':'metal')
    }
    if(!lv){
      globe(b,f,0x246783,0,10.85,0,d*.631,6,d*.63)
      for(let j=0;j<8;j++){
        const q=sub(f,0,0,0,j*TAU/8)
        box(b,q,hull,0,3.52,d*.48,1.351,5.783,1.39)
        lit(b,q,c,0,4.323,d*.511,.392,2.237,.114)
        if(room.spec.key==='power'&&j%2){
          box(b,q,ink,0,14.96,d*.432,12.35,8.89,.68,[.29,0,0])
          for(let k=0;k<5;k++)box(b,q,0x166ca3,2.432*k-4.88,15.09,d*.433+.21,2.195,8.78,.78,[.29,0,0])
        }
      }
    }
    return subset
  })
  const links=plan.corridors.map(l=>{
    const subset=b.subset(),f=sub(E,(l.a.x+l.b.x)*.5,2.52,(l.a.z+l.b.z)*.5,l.angle)
    const distance=l.end-l.start
    b.add('cyl:8',rim,f,0,0,(l.start+l.end-l.d)*.5,6.93,distance+.31,6.93,[pi/2,0,0],'metal')
    lit(b,f,sea,0,3.4,0,.52,.18,distance)
    return subset
  })
  const root=b.finish(parent,false)
  return {root,modules,links}
}
