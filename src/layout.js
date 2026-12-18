import {districts,parcel,CORE,FRINGE} from './urban.js'
import {damageKey,scarAt,burning} from './damage.js'
import {TAU,clamp,hash,rand,rng,pick} from './core.js'

// All distances in a settlement, including footpaths and room interiors,
// are expressed in the same local units. Only the globe anchor scales them.
export const TOWN_SCALE=.52
export const streetUnit=index=>index===0?.00108:.000625
export const CORE_LOTS=CORE,MAX_LOTS=CORE+FRINGE
export const finishedLots=s=>s.built+(s.outskirts||0)
export const housingDemand=people=>Math.min(MAX_LOTS,1+Math.floor(Math.log2(Math.max(1,people/2))*1.85+Math.log2(Math.max(1,people/4096))*2.65))
export const projectNames={market:'Market',exchange:'Trading center',park:'Public garden',utility:'Power plant',reactor:'Orbital foundry',clinic:'Clinic',school:'School',home:'House',tent:'Shelter',round:'Roundhouse',field:'Farm',tower:'Watchtower',temple:'Temple',mill:'Factory',reservoir:'Water tower',habitat:'Habitat',highrise:'High-rise',port:'Spaceport',hall:'Clock hall'}
export const residence=kind=>['home','round','tent','habitat'].includes(kind)
export const density=population=>population>=1e7?4:population>=1e6?3:population>=50000?2:population>=3500?1:0
const order=[4,1,3,5,6,2,0]
const walls=[0xf4dfac,0xfada97,0xe4c18a,0xf5dfc7,0xd4b68b]
const roofs=[0xb64a34,0xcd6b33,0xc1462c,0x724737,0x467798]
export function buildingType(j,age) {
  if(age===0)return 'tent'
  if((j===2||j===8||j===12||j>=18&&j%9===0)&&age<10)return 'field'
  if(age<3)return 'round'
  if(age<8)return j%7===0?(age===4?'temple':'tower'):'home'
  if(age<10&&(j===0||j===14))return 'reservoir'
  if(age<10&&[7,10,15,21,31,39].includes(j)||age===10&&j%6===2)return 'mill'
  if(j===1||j===3||j===4||j===5||j===6||age===8||j%3===2||j>=18&&j%4===0)return age>=12?'habitat':'home'
  return 'highrise'
}
export function sitePlan(worldKey,s,age,t) {
  const seed=hash(worldKey,s.serial??s.i,64),r=rng(seed)
  const built=finishedLots(s),ruined=s.ruined>t
  const demand=housingDemand(s.people)
  const tier=density(s.people),working=!ruined&&!s.scars?.length&&built<demand
  // Keep positions stable as the town grows. The first five lots can
  // shelter the first neighborhood. Lost roofs leave their own plots behind.
  const count=Math.min(MAX_LOTS,Math.max(built+(working?1:0),Math.min(5,Math.ceil(s.people/4)),s.loss||0))
  const slots=[],plots=[],homes=[],urban=districts(s,age,count)
  let extent=9
  for(let j=0;j<Math.max(count,7);j++){
    const k=hash(seed,193,j)
    const side=j<6?((j%3)*2+(j>=3?1:0))/6:j<18?((j-6)*5+.5)/12:j<36?((j-18)*7+.25)/18:((j-36)*5+.6)/12
    const angle=-.61+side*TAU+r()*.046
    const radius=(j<6?16:j<18?28.9:j<36?39.8:50.1)+rand(k)*.75
    const x=Math.sin(angle)*radius,z=-Math.cos(angle)*radius
    const zone=urban.lots[j-CORE_LOTS]
    const kind=zone?.kind||buildingType(j,age)
    const roof=age===1?0xedb656:age===8||age===9?0x495561:age>=12?(age>=16?0x685e92:0x336d86):pick(roofs,k>>>3)
    const size=(kind==='field'?7.45:kind==='highrise'?7.98:kind==='temple'?5.48:kind==='tower'?6.57:6.06)*(.963+.075*rand(k,896))
    slots.push({j,k,x,z,a:-angle,radius,size,kind,roof,wall:pick(walls,k),...parcel(j),...zone})
  }
  for(let i=0;i<count;i++){
    const h=slots[order[i]??i]
    h.index=i
    h.floors=h.kind==='highrise'?4+tier+Math.floor(tier*rand(h.k)):h.kind==='home'?1+Math.min(3,Math.floor((tier+.32)*(.46+rand(h.k,741)*.55))):1
    if(h.value&&h.floors>1)h.floors=clamp(Math.round(h.floors*(.47+h.value*.67)),1,13)
    h.underway=working&&i===built
    h.damage=scarAt(s,i)||(i>=built&&i<s.loss&&!h.underway?{i,kind:'lot',at:s.hit,loss:1,initial:1,seed:hash(seed,i,s.hit),fire:s.burnUntil}:null)
    h.finished=i<built&&!ruined&&!h.damage
    if(residence(h.kind)&&(!ruined||i<5)){
      h.home=homes.length
      homes.push(h)
    }
    plots.push(h)
    extent=Math.max(extent,h.radius+4.8)
  }
  const landmark=age<3||ruined||!built?null:{
    x:0,z:-9.8,a:-.18,j:-1,k:seed,wall:0xeac697,roof:0x456884,finished:true,
    kind:age<8?age===4?'temple':'tower':age<10?'hall':age<12?'highrise':'port',
    size:age>=12?4.76:age===4?5.15:age>=8?5.32:6.13
  }
  const obstacles=plots.slice()
  if(landmark)obstacles.push(landmark)
  const damaged=plots.filter(h=>h.damage)
  const repairs=s.scars?.find(d=>!burning(d,t))||s.scars?.[0]
  const project=repairs?plots[repairs.i]:working?plots[built]:null
  return {seed,built,age,urban,ruined,demand,working,project,damaged,landmark,plots,homes,obstacles,extent,
    key:[seed,age,built,count,urban.key,ruined,working,tier,damageKey(s,t),s.loss,s.hit,s.burnUntil>t].join('/')}
}
export function neighborhood(plan,block,count) {
  const n=plan.homes.length
  const base=n>5?(block*5<n?block*5:block*5%n):0
  const homes=Array.from({length:Math.min(5,count)},(_,i)=>plan.homes[(base+i)%n])
  return {homes,project:plan.project,obstacles:plan.obstacles,key:plan.key+'/'+base+'/'+homes.length}
}
export const projectStage=progress=>progress<.2?'Laying foundations':progress<.5?'Raising frames':progress<.8?'Building walls':'Finishing the roof'
export const projectProgress=(s,fraction=0)=>clamp(s.work+(s.rate||0)*fraction,0,.999)
