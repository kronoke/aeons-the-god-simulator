import {hash,rand,clamp,mix,TAU,pick,yearAt,nameOf} from './core.js'
import {census} from './chronology.js'

export const HOUSE_SIZE=4
import {sitePlan} from './layout.js'
export const HOUSES=sitePlan(0,{i:0,built:5,people:20},0,0).homes.slice(0,5)
export const BLOCK=HOUSE_SIZE*HOUSES.length
export function local(h,x,z) {
  return [h.x+x*Math.cos(h.a)+z*Math.sin(h.a),h.z-x*Math.sin(h.a)+z*Math.cos(h.a)]
}
export const residentCount=(u,w,town,frac)=>{
  const c=u.civs[w.owner],n=census(c,u.t,frac,w)
  if(n===w.pop)return town.people
  // Round the cumulative quota, keeping one seat in every settlement. This
  // makes the directory totals equal the planet census between simulation ticks.
  const towns=w.home?c.settlements.length:town.count
  const seats=w.pop-towns
  let before=town.before??0
  if(w.home)for(let i=0;i<town.i;i++)before+=c.settlements[i].people
  const share=(p,i)=>Math.round((n-towns)*(seats>0?(p-i)/seats:i/towns))
  return 1+share(before+town.people,town.i+1)-share(before,town.i)
}
const namesA='Anara Mira Asha Daria Soraya Faye Linna Hala Yuna Kira Maia Zora Nila Rhea Maeva Nyla Lila Yara Tala Nori Mila Orla Esme Sera Ysa Terra Iona Vivi Hana Mei Rani Isa Alba Pia Luna Ada Talia Briar'.split(' ')
const namesB='Rowan Oren Asa Finn Kai Amir Sami Beau Rian Lio Niko Cai Davi Elio Ash Luca Liam Alden Rune Ari Ira Teo Ravi Eri Jan Noel Elian Roan Ivo Robin Leon Adi Cato Eli Jiro Jude Cedric Arlo Mateo'.split(' ')
const families='Vale Reed Flint Moss Alder River Wren Fox Lark Dawn Brook Sage Stone Rye Ember Ash Linden Thorn Oak Hill Grove Rain Gale Bay Leaf Peak Snow Spring Briar Sun Sky Field Shore Cloud Mist Cedar Birch Sol Finch Star'.split(' ')
// A seat is a household address across generations. In the distant future
// one census tick can span thousands of years. Keep each census visible
// until the next tick so residents can be observed through a daily routine.
export const rosterYear=(u,clock)=>u.t>970?yearAt(u.t):clock.year
export function resident(c,w,town,ordinal,year,offices=[]) {
  const home=Math.floor(ordinal/HOUSE_SIZE),seat=ordinal%HOUSE_SIZE
  const leader=offices.find(l=>l.ordinal===ordinal)
  if(leader){
    const [name,...family]=leader.given.split(' '),k=leader.k
    return {ordinal,home,index:ordinal%BLOCK,house:home%HOUSES.length,seat,k,model:2+k%12,name,family:family.join(' '),
      role:leader.role,years:28+(k>>>12)%39,job:5,child:false,origin:false,generation:0,leader}
  }
  const seatId=town.seats?.[ordinal]??ordinal
  const address=hash(c.k,w.id,w.ix,town.serial??town.i,seatId,93)
  const founders=w.home&&(town.serial??town.i)===0&&seatId>=0&&seatId<3
  const firstYear=founders&&seatId===2?yearAt(c.birth):yearAt(town.t)
  const firstAge=founders?(seatId===2?0:18+seatId*3):seat<2?18+address%31:(address>>>9)%26
  const time=Math.max(0,year-firstYear+firstAge)
  const life=72+(address>>>15)%21
  const generation=Math.floor(time/life)
  const years=time%life
  const familyKey=hash(c.k,w.id,w.ix,town.i,home)
  const personKey=hash(address,generation)
  const origin=founders&&generation===0
  const k=origin?address:personKey
  const model=origin?seatId:2+(personKey%12)
  const family=c.id?nameOf(familyKey):pick(families,familyKey)
  const name=origin&&seatId<2?c.people[seatId]:c.id?nameOf(personKey):pick(model%2?namesB:namesA,personKey>>>5)
  const child=years<15
  const workplace=founders||w.home&&town.i===0&&ordinal<BLOCK?0:hash(c.k,w.id,w.ix,town.i,Math.floor(ordinal/BLOCK),716)%6
  const job=child?6:(ordinal%BLOCK+workplace)%6
  const roles=[
    ['Forager','Orchard keeper','Botanist','Biologist'],
    ['Builder','Carpenter','Engineer','Fabricator'],
    ['Hearth keeper','Cook','Chef','Habitat cook'],
    ['Gatherer','Farmer','Grower','Ecologist'],
    ['Water carrier','Water keeper','Technician','Hydrologist'],
    ['Weaver','Artisan','Designer','Researcher'],
    ['Child','Child','Child','Child']
  ]
  const role=c.age>=8&&job===2?(c.age>=12?'Astronomer':'Clock keeper'):c.age>=8&&job===5?(c.age<10?'Printer':'Researcher'):roles[job][c.age>=12?3:c.age>=8?2:c.age>=1?1:0]
  return {ordinal,home,index:ordinal%BLOCK,house:home%HOUSES.length,seat,k,model,name,family,role,years,job,child,origin,generation}
}

const work=[
  {point:[-3.12,1.7],goal:[-4.35,2.26],action:'Picking berries',future:'Tending fruit trees',pose:'pick',prop:'basket'},
  {point:[3.14,1.34],goal:[4.35,1.85],action:'Shaping timber',future:'Assembling parts',pose:'craft',prop:'timber'},
  {point:[1.18,.63],goal:[0,0],action:'Cooking over the fire',future:'Cooking for neighbors',pose:'cook',prop:'bowl'},
  {point:[-2.98,4.97],goal:[-4.17,5.15],action:'Gathering herbs',future:'Tending the harvest',pose:'pick',prop:'basket'},
  {point:[3.47,5.67],goal:[4.34,6.66],action:'Drawing water',future:'Testing the water',pose:'dip',prop:'pail'},
  {point:[.52,-2.86],goal:[.16,-3.79],action:'Weaving cloth',future:'Reading a display',pose:'weave',prop:'cloth'},
  {point:[-.4,3.53],goal:[.45,3.68],action:'Playing in the grass',future:'Playing in the grass',pose:'play',prop:'toy'}
]

// Each neighborhood has a small navigation grid. Its public paths avoid
// homes, fire, crops and work benches. Doors lead into furnished private rooms.
const blocks=[
  [0,0,.91],[-4.53,2.31,1.01],[4.47,1.84,.99],[.16,-3.87,.76],[4.38,6.7,.84],
  [-4.98,5.18,1.42],[-4.49,.88,.62],[1.74,-.71,.25]
]
// Only test the few buildings that overlap the current eight-metre cell.
// Street plans are immutable. A changed footprint gets a new obstacle array.
const routes=new WeakMap()
const cell=(x,z)=>Math.floor(x/8)+32*Math.floor(z/8)
function navigation(plan) {
  const key=plan.obstacles||HOUSES[plan-1]
  const found=routes.get(key)
  if(found)return found
  const groups=new Map(),lots=plan.obstacles||HOUSES
  for(let i=0;i<(plan.obstacles?lots.length:plan);i++){
    const h=lots[i],{x,z,kind}=h
    const radius=kind==='tower'?.58*h.size+.32:kind==='port'?.91*h.size+.33:['round','tent','reservoir','habitat'].includes(kind)?3.65:0
    const width=kind==='field'||kind==='mill'?5.29:kind==='temple'?4.63:kind==='home'?3.38:3.98
    const depth=kind==='home'?3.12:kind==='hall'?3.06:3.75
    const box={x,z,cos:Math.cos(h.a),sin:Math.sin(h.a),rr:radius*radius,width,depth}
    for(let u=Math.floor((x-6.7)/8);u<=Math.floor((x+6.7)/8);u++){
      for(let v=Math.floor((z-6.7)/8);v<=Math.floor((z+6.7)/8);v++){
        const id=u+32*v
        if(!groups.has(id))groups.set(id,[])
        groups.get(id).push(box)
      }
    }
  }
  const nav={groups,cache:new Map()}
  routes.set(key,nav)
  return nav
}
function occupied(x,z,nav){
  const group=nav.groups.get(cell(x,z))
  if(group)for(const h of group){
    const dx=x-h.x,dz=z-h.z
    if(Math.abs(dx)>6.7||Math.abs(dz)>6.7)continue
    if(h.rr){
      if(dx*dx+dz*dz<h.rr)return true
    }else if(Math.abs(dx*h.cos-dz*h.sin)<h.width&&Math.abs(dx*h.sin+dz*h.cos)<h.depth)return true
  }
  if(x>=-6.4&&x<=5.5&&z>=-4.7&&z<=7.6)for(const b of blocks){
    if((b[0]-x)**2+(b[1]-z)**2<b[2]*b[2])return true
  }
  return false
}
export function blocked(x,z,plan){return occupied(x,z,navigation(plan))}
const dxz=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
function clear(p,q,nav) {
  const steps=Math.ceil(.01+dxz(p,q)*5)
  for(let j=1;j<steps;j++)if(occupied(mix(p[0],q[0],j/steps),mix(p[1],q[1],j/steps),nav))return false
  return true
}

// A* favours progress toward the door instead of flooding the entire town.
// One scratch heap is shared by all synchronous queries. Each cell has at
// most one heap entry, with a generation stamp to avoid clearing 88k slots.
const half=148,w=half*2+1,size=w*w
const offsets=[1,w,-1,-w,w+1,w-1,1-w,-1-w]
const toId=([x,z])=>Math.round(x*2+half)+w*Math.round(z*2+half)
const toPoint=id=>[(id%w-half)*.5,(Math.floor(id/w)-half)*.5]
let scratch
function search(begin,end,nav) {
  const field=()=>new Int32Array(size)
  scratch??={tag:0,seen:field(),from:field(),cost:field(),score:field(),heap:field(),slot:field()}
  const {seen,from,cost,score,heap,slot}=scratch
  const wall=nav.wall??=new Uint8Array(size)
  if(scratch.tag===2147483647){seen.fill(0);scratch.tag=0}
  const tag=++scratch.tag,tx=end%w,tz=Math.floor(end/w)
  let length=1
  cost[begin]=0;seen[begin]=tag;heap[0]=begin
  while(length){
    const k=heap[0]
    if(k===end)return from
    slot[k]=-1
    const last=heap[--length]
    let a=0
    while(2*a+1<length){
      let b=2*a+1
      if(b+1<length&&score[heap[b+1]]<score[heap[b]])b++
      if(score[last]<=score[heap[b]])break
      heap[a]=heap[b];slot[heap[a]]=a
      a=b
    }
    if(length){heap[a]=last;slot[last]=a}
    for(let i=0;i<8;i++){
      const j=k+offsets[i]
      if(j<0||j>=size||Math.abs(j%w-k%w)>1)continue
      const next=cost[k]+(i<4?10:14),visited=seen[j]===tag
      if(visited&&(slot[j]<0||cost[j]<=next))continue
      const x=j%w,z=Math.floor(j/w)
      if(!wall[j])wall[j]=occupied((x-half)*.5,(z-half)*.5,nav)?2:1
      if(j!==end&&wall[j]===2)continue
      const dx=Math.abs(x-tx),dz=Math.abs(z-tz)
      const h=10*Math.max(dx,dz)+4*Math.min(dx,dz)
      const rank=(next+h)*8192+h
      seen[j]=tag;from[j]=k;cost[j]=next;score[j]=rank
      let at=visited?slot[j]:length++
      while(at){
        const parent=(at-1)>>1
        if(score[heap[parent]]<=rank)break
        heap[at]=heap[parent];slot[heap[at]]=at
        at=parent
      }
      heap[at]=j;slot[j]=at
    }
  }
}
export function route(p,q,n) {
  const nav=navigation(n)
  const key=p.join(',')+'/'+q.join(',')
  const cached=nav.cache.get(key)
  if(cached)return cached
  const begin=toId(p),end=toId(q)
  const result=[p]
  if(begin!==end&&!clear(p,q,nav)){
    const from=search(begin,end,nav)
    if(from){
      const path=[q]
      for(let k=from[end];k!==begin;k=from[k])path.push(toPoint(k))
      path.push(p);path.reverse()
      let i=0
      while(i<path.length-1){
        let j=path.length-1
        while(j>i+1&&!clear(path[i],path[j],nav))j--
        if(j<path.length-1)result.push(path[j])
        i=j
      }
    }
  }
  result.push(q)
  if(nav.cache.size>=1024)nav.cache.clear()
  nav.cache.set(key,result)
  return result
}
const extraStations=[
  [[-3.31,3.03],[-5.65,1.06],[-5.94,2.58]],
  [[3.54,2.79],[4.34,.51],[4.81,3.21]],
  [[-1.26,.32],[-1.09,-.78],[.878,-.89]],
  [[-3.57,6.33],[-3.79,3.67],[-6.54,5.08]],
  [[3.12,6.72],[4.48,5.26],[4.45,8.08]],
  [[-.53,-2.94],[.57,-4.96],[-.56,-4.91]]
]
function station(r) {
  const place=work[r.job],slot=Math.floor(r.index/6)
  if(r.job===6) {
    const angle=r.index*2.39998
    return {...place,point:[Math.cos(angle)*1.56,4.733+Math.sin(angle)*1.68],goal:[0,4.733]}
  }
  return {...place,point:slot?extraStations[r.job][slot-1]:place.point}
}
export function emergencyPlan(w,s,t){
  const alert=w?.incident
  if(!alert||alert.protected||alert.until<=t||!alert.towns.includes(s.serial??s.i))return ''
  return alert.kind
}
export function schedule(r,n,age,hazard='') {
  const tasks=[],h=(n.homes||HOUSES)[r.house],job=station(r)
  const door=local(h,0,3.91),inside=local(h,0,1.6)
  const spot=local(h,r.seat%2?.51:-.51,r.seat<2?.65:-.38)
  const cot=local(h,r.seat%2?1.79:-1.79,r.seat<2?-.074:-1.58)
  const target=local(h,0,-.83)
  const campAngle=.29+(r.index+6)*TAU/20
  let camp=[Math.cos(campAngle)*1.95,Math.sin(campAngle)*1.95]
  if(r.index===0)camp=[-1.17,1.33]
  if(r.index===1)camp=[1.18,1.31]
  if(r.index===2)camp=[-1.79,.994]
  if(r.index===16)camp=[1.972,1.394]
  const speed=1.27+rand(r.k,4)*.28
  const wait=(at,duration,pose,label,look,prop,indoor=false)=>{
    tasks.push({at,duration,pose,label,look,prop,indoor})
  }
  const walk=(points,label,prop,indoor=false)=>{
    for(let j=1;j<points.length;j++) {
      const d=dxz(points[j-1],points[j])
      if(d>.01)tasks.push({at:points[j-1],end:points[j],duration:d/speed,pose:'walk',label,look:points[j],prop,indoor})
    }
  }
  const space=age>=12
  if(space&&[1,2,4,5].includes(r.job))job.prop='module'
  else if(age>=8){
    if(r.job===1||r.job===2)job.prop='module'
    if(r.job===5)job.prop='book'
  }
  const duty=space?['Tending an orchard','Building a survey drone','Studying a model planet','Tending a hydroponic garden','Testing the water supply','Reading a stellar map','Playing in the garden'][r.job]:age>=8?({1:age>=10?'Testing a new device':'Running a steam press',2:'Winding the town clock',5:age>=10?'Checking weather data':'Printing the news'})[r.job]||job.future:job.action
  const leave=r.child?'Running outside':'Walking to work'
  const home=r.child?'Heading home':'Taking supplies home'
  const path=route(camp,job.point,n),commute=route(job.point,door,n),outdoor=route(door,camp,n)
  wait(camp,3.5+rand(r.k,7)*2,'idle',space?'Watching a model world':age>=8?'Meeting at the clock':r.child?'Watching the fire':'Talking by the hearth',[camp[0]*.55,3.62])
  walk(path,leave)
  wait(job.point,8+rand(r.k,3)*5,job.pose,r.leader?'Hearing petitions':duty,job.goal)
  const site=n.project
  if(site&&r.job===1) {
    const edge=local(site,(r.index%3-1)*1.4,4.33)
    walk(route(job.point,edge,n),'Delivering materials',job.prop)
    wait(edge,9+rand(r.k)*3,'craft',site.damage?'Helping with repairs':'Working on the new building',[site.x,site.z])
    walk(route(edge,door,n),home)
  }else walk(commute,home,job.prop)
  walk([door,inside,spot],home,job.prop,true)
  wait(spot,5+rand(r.k,2)*3,'craft',r.child?'Sorting pebbles':'Storing supplies',target,job.prop,true)
  walk([spot,inside,door],'Leaving home',null,true)
  walk(outdoor,'Meeting neighbors')
  wait(camp,7+rand(r.k,4)*3,'sit',r.child?'Hearing a story':'Sharing a meal',[0,0],'bowl')
  walk(path,leave)
  wait(job.point,7+rand(r.k,18)*4,job.pose,r.leader?'Reviewing council plans':duty,job.goal)
  walk(commute,'Returning home')
  walk([door,inside,spot],'Stepping inside',null,true)
  wait(spot,5+rand(r.k,17)*3,'sit',age>3?'Reading at home':'Resting at home',target,age>3?'book':null,true)
  walk([spot,cot],'Settling in',null,true)
  wait(cot,8+rand(r.k,27)*4,'sleep','Sleeping',local(h,0,0),null,true)
  walk([cot,spot,inside,door],'Heading out',null,true)
  walk(outdoor,space?'Walking to the observatory':age>=8?'Visiting the square':'Visiting the hearth')
  if(h.damage){
    tasks.length=0
    wait(camp,9,'sit','Taking shelter at the square',[0,0],'bowl')
    if(!r.child){
      walk(path,'Heading to the relief station')
      wait(job.point,6,'craft','Sorting relief supplies',job.goal)
      const safe=local(h,0,5.91)
      walk(route(job.point,safe,n),'Carrying supplies',job.prop||'bowl')
      wait(safe,7,'craft','Helping the recovery',[h.x,h.z])
      walk(route(safe,camp,n),'Meeting neighbors')
    }
  }else if(hazard&&r.years>=3&&h.finished){
    tasks.length=0
    const water=hazard==='drought'||hazard==='heat',fire=hazard==='wildfire'||hazard==='eruption'
    const insideLabel=water?'Conserving water':fire?'Sheltering from ash':hazard==='quake'?'Checking for damage':'Taking shelter'
    const responder=!r.child&&(r.job===4||r.job===1||r.job===2)
    const supplies=water||fire?'pail':'basket'
    // Families remain indoors. A relief crew uses normal roads and doors.
    wait(spot,14+rand(r.k)*9,'sit',insideLabel,target,r.child?'toy':null,true)
    if(responder){
      walk([spot,inside,door],'Joining a relief crew',null,true)
      walk(route(door,job.point,n),'Checking on neighbors')
      wait(job.point,7,'craft',water?'Rationing water':fire?'Filling water pails':'Preparing relief supplies',job.goal,supplies)
      walk(commute,'Distributing supplies',supplies)
      walk([door,inside,spot],'Bringing supplies inside',supplies,true)
    }else if(!r.child&&water){
      walk([spot,inside,door],'Checking the water supply',null,true)
      walk([door,inside,spot],'Returning to the shade','pail',true)
    }
    wait(spot,9+rand(r.k,38)*4,'craft',r.child?'Playing quietly':'Sorting supplies',target,r.child?'toy':'bowl',true)
    walk([spot,cot],'Settling in',null,true)
    wait(cot,6+rand(r.k,4)*8,'sleep','Resting at home',local(h,0,0),null,true)
    walk([cot,spot],'Waking up',null,true)
  }else if(r.years<3) {
    tasks.length=0
    wait(cot,17,'sleep','Napping',local(h,0,0),null,true)
    wait(spot,9,'sit','Playing with a wooden toy',target,'toy',true)
    wait(spot,6,'play','Playing at home',target,null,true)
    walk([spot,cot],'Settling in',null,true)
  }
  const duration=tasks.reduce((t,p)=>t+p.duration,0)
  const offset=r.origin&&r.ordinal===0?0:r.origin&&r.ordinal===1?1.6:rand(r.k,52)*duration
  return {tasks,duration,offset}
}
export function motion(plan,seconds) {
  let v=((seconds+plan.offset)%plan.duration+plan.duration)%plan.duration
  let i=0
  while(i<plan.tasks.length-1&&v>=plan.tasks[i].duration)v-=plan.tasks[i++].duration
  const k=plan.tasks[i],f=v/k.duration
  const x=k.end?mix(k.at[0],k.end[0],f):k.at[0],z=k.end?mix(k.at[1],k.end[1],f):k.at[1]
  const yaw=Math.atan2(k.look[0]-k.at[0],k.look[1]-k.at[1])
  return {...k,x,z,yaw,f,remaining:k.duration-v,next:plan.tasks[(i+1)%plan.tasks.length]}
}


// A local, deterministic separation pass. Nobody has to leave their workbench
// to make room for a passing neighbor. Doorways and fixed obstacles stay clear.
export function neighborhoodMotion(rigs,seconds,n) {
  const states=rigs.map(r=>motion(r.plan,seconds))
  const shift=(s,x,z)=>{
    if(s.indoor||!blocked(s.x+x,s.z+z,n)){s.x+=x;s.z+=z}
    else if(!blocked(s.x+x,s.z,n))s.x+=x
    else if(!blocked(s.x,s.z+z,n))s.z+=z
    else if(!blocked(s.x+z,s.z-x,n)){s.x+=z;s.z-=x}
    else if(!blocked(s.x-z,s.z+x,n)){s.x-=z;s.z+=x}
  }
  for(let step=0;step<3;step++){
    for(let i=0;i<states.length;i++){
      const a=states[i]
      for(let j=i+1;j<states.length;j++) {
        const b=states[j]
        if(a.indoor&&b.indoor&&rigs[i].citizen.house!==rigs[j].citizen.house)continue
        if(a.pose==='sleep'||b.pose==='sleep')continue
        const r=.195*(rigs[i].size+rigs[j].size)
        let x=b.x-a.x,z=b.z-a.z
        if(Math.abs(x)>=r||Math.abs(z)>=r)continue
        let d=Math.hypot(x,z)
        if(d>=r)continue
        if(d<.00001){x=.001;z=0;d=.001}
        const m=.97*(r-d)/d
        const weight=a.pose===b.pose?.5:a.pose==='walk'?.91:b.pose==='walk'?.09:.5
        shift(a,-x*m*weight,-z*m*weight)
        shift(b,x*m*(1-weight),z*m*(1-weight))
      }
    }
  }
  return states
}
