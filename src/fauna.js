import * as T from 'three'
import {Sculpt} from './people.js'
import {Batch,shape,pbr,glow,halo,haloTexture,sub,dispose} from './shape.js'
import {TAU,rand,pick,hash,mix,smooth,clamp} from './core.js'
import {local,route} from './residents.js'

function fox(seed,biome,antlers) {
  const root=new T.Group(),b=new Sculpt()
  const cold=['glacial','alpine'].includes(biome)
  const coat=antlers?0xa05b37:cold?0xe1efff:biome==='amethyst'?0x9c80d5:biome==='rose'?0xd35176:0xcb5021
  const pale=cold&&!antlers?0xa1cdec:0xffdeac,ink=0x241e2c
  const legs=[],feet=[],ears=[],tails=[]
  const height=antlers?.74:.405
  b.oval(coat,0,0,-.031,.154,.174,.398,undefined,18)
  b.oval(coat,0,.013,-.26,.154,.176,.189)
  b.oval(coat,0,.031,.239,.162,.206,.189)
  b.oval(pale,0,-.093,.067,.133,.103,.272)
  b.oval(pale,0,.02,.315,.136,.239,.117,[.26,0,0])
  if(antlers){
    b.oval(coat,0,.24,.297,.113,.335,.131,[.36,0,0])
    for(const s of [-1,1])for(let i=0;i<9;i++){
      const a=rand(seed,i)
      b.oval(pale,s*(.126+.016*a),.086-.066*a,i*.049-.297,.016,.026,.022)
    }
  }else for(let i=0;i<5;i++){
    const x=(i-2)*.042
    b.tuft(pale,[[x,.216,.301],[x,.095,.387],[x,-.094+.026*Math.abs(i-2),.436]],[.036,.059,.002])
  }
  const body=b.finish(root,0,height,0)
  const head=new Sculpt()
  const muzzle=antlers?.196:.182
  head.oval(coat,0,.002,0,.169,.154,.157,undefined,18)
  head.oval(pale,0,-.037,muzzle*.62,.115,.073,.114)
  head.oval(ink,0,-.009,muzzle*1.195,.038,.026,.023)
  head.stroke(ink,[[0,-.022,muzzle*1.16],[0,-.053,muzzle*1.192],[-.05,-.055,muzzle*1.065]],.003)
  for(const s of [-1,1]){
    head.oval(pale,s*.099,-.029,.066,.089,.064,.092)
    head.tuft(pale,[[s*.085,.012,.046],[s*.142,-.031,.043],[s*.221,-.013,.023]],[.048,.049,.002])
    head.oval(ink,s*.087,.032,.132,.031,.043,.021,[0,s*.42,-s*.22])
    head.oval(antlers?0xbd7445:0x38a398,s*.088,.03,.147,.019,.031,.01,[0,s*.42,-s*.22])
    head.oval(ink,s*.085,.035,.154,.009,.022,.007)
    head.oval(0xfffbea,s*.082,.046,.16,.006,.009,.004)
    if(antlers){
      const wood=0xdab37a
      head.tuft(wood,[[s*.076,.101,-.02],[s*.093,.299,-.07],[s*.218,.394,-.1],[s*.268,.496,-.031]],[.029,.022,.019,.001])
      for(let i=0;i<2;i++)head.tuft(wood,[[s*(.097+i*.083),.278+.074*i,-.064],[s*(.082+i*.112),.382+.057*i,-.008],[s*(.061+i*.152),.443+.057*i,.024]],[.016,.014,.001])
    }
  }
  const face=head.finish(body,0,antlers?.543:.221,antlers?.415:.347)
  for(const s of [-1,1]){
    const ear=new Sculpt(),length=antlers?.174:.219
    ear.tuft(coat,[[0,0,0],[s*.025,.08,-.011],[s*.083,length,-.037]],[.067,.071,.001],.86,9)
    ear.tuft(0xe88b84,[[0,.025,.043],[s*.026,.082,.045],[s*.067,length*.798,-.012]],[.036,.039,.001])
    ears.push(ear.finish(face,s*.089,.093,-.021))
    for(const fore of [true,false]){
      const thigh=new Sculpt(),shin=new Sculpt()
      const upper=height*.51,lower=height*.49
      thigh.oval(coat,0,-upper*.33,0,fore?.056:.069,upper*.784,fore?.071:.109)
      thigh.oval(coat,0,-upper*.74,fore?-.014:.028,.045,upper*.418,.049)
      const leg=thigh.finish(body,s*.093,0,fore?.249:-.262)
      legs.push(leg)
      shin.oval(0x5d3529,0,-lower*.48,-.016,.036,lower*.549,.041,[.065,0,0])
      shin.oval(antlers?ink:pale,0,-lower+.032,.014,.051,.039,.078)
      feet.push(shin.finish(leg,0,-upper,fore?-.012:.013))
    }
  }
  if(antlers)bTail(.23,.68)
  else for(let i=0;i<2;i++)bTail(.82,1-i*.15)
  function bTail(l,scale){
    const brush=new Sculpt()
    const curve=[[0,0,0],[.048,.02,-l*.32],[.024,.11,-l*.6],[0,.233,-l*.8],[.03,.261,-l]]
    brush.tuft(coat,curve.slice(0,4),[.069,.133,.159,.088],1,10)
    brush.tuft(pale,[[.014,.167,-l*.69],...curve.slice(3)],[.127,.099,.001],1,10)
    const tail=brush.finish(body,0,.081,-.322)
    tail.scale.setScalar(scale);tails.push(tail)
  }
  return {root,name:antlers?'Star hart':cold?'Snow fox':'Ember fox',species:antlers?'Woodland grazer':'Twin-tailed fox',height:height+(antlers?.34:.14),
    move(t,walk){
      const a=t*(antlers?5.1:8.33)
      body.position.y=height+Math.abs(Math.sin(a))*.021*walk
      face.rotation.x=Math.sin(t*2.8)*.076+(1-walk)*(.41+.34*Math.sin(t*2.1))
      face.rotation.y=.37*Math.sin(t*1.69)*(.84-walk*.59)
      for(let j=0;j<4;j++){
        const phase=a+(j===0||j===3?0:Math.PI)
        const bend=.57*Math.max(0,Math.sin(phase))*walk
        legs[j].rotation.x=.33*Math.cos(phase)*walk+(j%2?.21:-.25)*bend
        feet[j].rotation.x=bend*(j%2?-1:1)
      }
      ears[0].rotation.z=.085+Math.sin(t*1.8)*.095
      ears[1].rotation.z=-.085+Math.sin(t*3.1)*.095
      tails.forEach((tail,j)=>{
        tail.rotation.y=Math.sin(t*2.92+j*.35)*.32+(j?-.26:.26)
        tail.rotation.x=.126+.138*Math.sin(t*2.57+j*1.56)
      })
    }}
}


export function automaton(k,flying) {
  const root=new T.Group(),body=new T.Group(),limbs=[],rotors=[]
  root.add(body)
  const f=new T.Matrix4(),hull=0xefe5cc,alloy=0x35495d,brass=0xf1ac46,light=0x72ffea
  const central=new Batch()
  central.add('sphere:18',hull,f,0,0,0,.531,.604,.453)
  central.add('cyl:12',alloy,f,0,-.093,0,.49,.187,.478,0,'metal')
  central.add('cyl:12',brass,f,0,-.027,0,.52,.041,.479,0,'metal')
  central.add('cyl:12',alloy,f,0,.297,0,.194,.201,.181,0,'metal')
  central.add('cyl:12',light,f,0,.297,0,.199,.055,.19,0,'shine')
  central.add('sphere:12',alloy,f,0,.053,.212,.142,.14,.056,0,'metal')
  central.add('sphere:10',light,f,0,.053,.24,.082,.082,.035,0,'shine')
  central.add('box',0x667389,f,0,.013,-.23,.393,.37,.22,0,'metal')
  for(let i=0;i<4;i++)central.add('box',brass,f,0,.128-i*.078,-.346,.331,.038,.023)
  central.finish(body)
  const b=new Batch()
  b.add('sphere:24',hull,f,0,0,0,.646,.478,.55)
  b.add('sphere:24',0x12243d,f,0,-.013,.122,.552,.354,.37,0,'metal')
  for(const s of [-1,1]){
    b.add('sphere:12',light,f,s*.104,-.011,.288,.058,.122,.031,[0,s*.28,0],'shine')
    b.add('cyl:12',brass,f,s*.307,.019,0,.226,.103,.226,[0,0,Math.PI/2],'metal')
    b.add('cyl:12',alloy,f,s*.362,.019,0,.143,.039,.143,[0,0,Math.PI/2],'metal')
    b.add('box',alloy,f,s*.276,.181,-.077,.018,.296,.023,[.14,0,-s*.27])
    b.add('sphere:8',light,f,s*.319,.313,-.055,.063,.063,.063,0,'shine')
  }
  const head=b.finish(body)
  head.position.y=.46
  for(const s of [-1,1]){
    const limb=new Batch()
    limb.add('sphere:12',brass,f,0,0,0,.181,.183,.174,0,'metal')
    limb.add('cyl:10',alloy,f,0,-.113,0,.077,.241,.078,0,'metal')
    limb.add('sphere:10',hull,f,0,-.094,0,.14,.184,.142)
    limb.add('sphere:10',alloy,f,0,-.216,0,.117,.105,.11,0,'metal')
    const arm=limb.finish(body);arm.position.set(s*.295,.092,0);arm.rotation.z=s*.136
    limb.add('cyl:10',hull,f,0,-.113,0,.137,.232,.139)
    limb.add('cyl:10',brass,f,0,-.2,0,.153,.041,.153,0,'metal')
    for(const j of [-1,1])limb.add('box',alloy,f,j*.04,-.27,0,.047,.125,.082,[0,0,j*.22],'metal')
    const palm=limb.finish(arm);palm.position.y=-.209
    if(flying){
      const blade=new T.Group();body.add(blade);blade.position.set(s*.55,.18,0)
      const props=new Batch()
      props.add('box',brass,f,s*.39,.139,0,.316,.038,.105,[0,0,s*.26],'metal')
      props.add('torus:28:0.06',alloy,f,s*.55,.18,0,.454,.489,.45,0,'metal')
      props.add('torus:24:0.02',light,f,s*.55,.158,0,.434,.45,.44,0,'shine')
      props.finish(body)
      props.add('sphere:8',0xa4bcd0,f,0,0,0,.39,.026,.077,0,'metal')
      props.add('sphere:8',0xa4bcd0,f,0,0,0,.077,.026,.39,0,'metal')
      props.finish(blade)
      rotors.push(blade)
    }
    limb.add('cyl:10',alloy,f,0,-.134,0,.081,.284,.08,0,'metal')
    limb.add('sphere:12',hull,f,0,-.124,0,.157,.224,.169)
    limb.add('sphere:10',brass,f,0,-.266,0,.148,.148,.15,0,'metal')
    const leg=limb.finish(body);leg.position.set(s*.123,-.174,0)
    limb.add('cyl:10',alloy,f,0,-.092,0,.095,.21,.095,0,'metal')
    limb.add('sphere:10',hull,f,0,-.12,0,.166,.195,.174)
    limb.add('sphere:12',alloy,f,0,-.208,.034,.195,.12,.285,0,'metal')
    const foot=limb.finish(leg);foot.position.y=-.266
    limbs.push({arm,palm,leg,foot,s})
  }
  return {root,height:flying?2.38:.88,name:(flying?'Pip':'Aster')+'–'+String(k%99+1).padStart(2,'0'),species:flying?'Courier drone':'Service automaton',
    move(t,walk){
      const phase=t*6.51
      body.position.y=flying?2.27+.197*Math.sin(t*2.4):.712+.021*walk*Math.abs(Math.sin(phase))
      head.rotation.y=Math.sin(t*1.74)*.35
      head.rotation.z=Math.sin(t*1.37)*.094
      rotors.forEach((p,i)=>p.rotation.y=t*(i?33:-33))
      limbs.forEach(({arm,palm,leg,foot,s})=>{
        arm.rotation.x=flying?-.71:-.29+s*Math.sin(phase)*.375*walk-.62*(1-walk)
        palm.rotation.x=-.51-.331*(1-walk)*Math.sin(4.2*t)
        leg.rotation.x=flying?-.64+.14*Math.cos(t):-.5*s*Math.sin(phase)*walk
        foot.rotation.x=flying?1.48:.713*Math.max(0,-s*Math.cos(phase))*walk
      })
    }}
}


// Route terrestrial visitors along the same streets the residents use.
function journey(points,plan,speed,air=false){
  const keys=[]
  let total=0
  for(let i=0;i<points.length;i++){
    const point=points[i],next=points[(i+1)%points.length]
    const path=air?[point,next]:route(point,next,plan)
    const a=path[0],b=path[1]||next
    keys.push({at:total,duration:3,a,b:a,walk:0,angle:Math.atan2(b[0]-a[0],b[1]-a[1])})
    total+=3
    for(let j=1;j<path.length;j++){
      const a=path[j-1],b=path[j],x=b[0]-a[0],z=b[1]-a[1],duration=Math.hypot(x,z)/speed
      if(duration<.01)continue
      keys.push({at:total,duration,a,b,walk:1,angle:Math.atan2(x,z)})
      total+=duration
    }
  }
  return seconds=>{
    const t=seconds%total
    const step=keys.findLast(k=>k.at<=t)||keys[0]
    const f=(t-step.at)/step.duration
    return {x:mix(step.a[0],step.b[0],f),z:mix(step.a[1],step.b[1],f),yaw:step.angle,walk:step.walk}
  }
}
const patrol=[[1.77,4.49],[6.01,3.56],[4.56,-2.34],[-1.51,-1.66],[-2.51,2.94],[-.55,6.88]]
const graze=[[-9.1,3.21],[-7.71,7.44],[.46,11.14],[-2.12,6.68],[-7.81,5.73]]
export class TownLife{
  constructor(parent,meta,plan,guests=[]){
    this.root=new T.Group();parent.add(this.root)
    const {seed:k,age}=plan
    const machine=age>=11
    this.members=[]
    const add=(obj,points,speed,walk,rest,air=false)=>{
      const index=this.members.length
      const shadow=new T.Mesh(shape('plane'),new T.MeshBasicMaterial({color:0x2c170a,transparent:true,opacity:air?.27:.57,map:haloTexture(),depthWrite:false}))
      shadow.scale.set(1.03,1,air?1.05:1.69)
      obj.root.scale.setScalar(air?.86:1.1)
      this.root.add(obj.root,shadow)
      this.members.push({...obj,shadow,index,travel:journey(points,plan,speed,air),walk,rest})
    }
    if(!['basalt','volcanic'].includes(meta.biome)){
      add(fox(k,meta.biome,false),patrol,1.67,'Exploring the square','Sniffing the air')
      if(age<=9||k%3===1)add(fox(k,meta.biome,true),graze,1.23,'Following the footpath','Grazing beside the path')
    }
    for(const guest of guests){
      const hart=guest.id==='stag'
      const circuit=hart?graze:patrol
      const start=guest.k%circuit.length
      const obj=fox(guest.k,meta.biome,hart)
      obj.guest=guest.k
      obj.name+=' ✧'
      add(obj,circuit.slice(start).concat(circuit.slice(0,start)),(hart?1.11:1.41)+.04*(guest.k%11),hart?'Following the footpath':'Exploring the square',hart?'Grazing beside the path':'Sniffing the air')
    }
    if(machine){
      const project=plan.project?local(plan.project,1.5,4.5):[7.13,-4.34]
      add(automaton(k,false),[[5.43,3.32],project,[-2.21,1.59],[-1.84,6.34],[2.82,4.38]],1.04,'Moving supplies','Inspecting equipment')
      if(age>=12)add(automaton(hash(k,87),true),[[-6.61,3.11],[0,9.12],[6.55,5.74],[2.56,-4.38],[-7.73,-1.82]],2.44,'Delivering a parcel','Scanning a landing pad',true)
    }
  }
  update(time,dt,visible){
    this.root.visible=visible
    for(const member of this.members){
      const {root,shadow,index,travel}=member
      const t=time+index*13
      const state=travel(t)
      root.position.set(state.x,0,state.z)
      const diff=state.yaw-root.rotation.y
      root.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*(member.activity?1-Math.exp(-dt*12):1)
      shadow.position.set(state.x,.015,state.z);shadow.rotation.y=root.rotation.y
      member.activity=state.walk?member.walk:member.rest
      member.move(t,state.walk)
    }
  }
  destroy(){dispose(this.root)}
}
