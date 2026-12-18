import {functioning,restoreWork,damagePort,putOut,prioritizeRepair} from './damage.js'
import {orbitalWeather,orbitEffects} from './climate.js'
import {clamp,hash,mix,rand,short,format,worldMeta} from './core.js'

// Decimal extension of the Kardashev scale, with power measured in watts.
// A unit increase represents ten powers of ten (10^16, 10^26, 10^36 W).
export const kardashev=power=>(Math.log10(Math.max(1,power))-6)/10
export const typeName=k=>k>=4?'IV · Universal':k>=3?'III · Galactic':k>=2?'II · Stellar':k>=1?'I · Planetary':'0 · Developing'
export const watts=n=>{
  if(n<1e3)return format(n)+' W'
  const i=Math.floor(Math.log10(n)/3)
  if(i<6)return short(n/1000**i)+' '+['','k','M','G','T','P'][i]+'W'
  const e=Math.floor(Math.log10(n))
  return (n/10**e).toFixed(2)+' × 10'+String(e).split('').map(k=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[+k]).join('')+' W'
}
export const sources=[
  'Hearth fires','Crop biomass','Charcoal kilns','Windmills','Waterwheels','Mill networks','Refined fuels','Steam engines',
  'Industrial boilers','Electric grids','Fission reactors','Renewable grids','Fusion and solar arrays','Planetary grids','Stellar collectors','Dyson swarms','Galactic arrays','Vacuum energy'
]
export const milestones=[
  {type:1,power:1e16,name:'Planetary grid',use:'Powers orbital habitats, climate control and faster orbital assembly.'},
  {type:2,power:1e26,name:'Stellar swarm',use:'Feeds shipyards and interstellar transit. More ships can depart together.'},
  {type:3,power:1e36,name:'Galactic array',use:'Keeps intergalactic gates open and supplies intergalactic colony fleets.'},
  {type:4,power:1e46,name:'Universal network',use:'Links simulated worlds to a network spanning the galaxies once Cosmic Age research and orbital construction are complete.'}
]
export const priorityNames={balanced:'Local control',shelter:'Public works',discovery:'Discovery',transit:'Spaceflight'}
export const moduleTypes=[
  {key:'hub',name:'Command core',color:0xffb968,job:'Coordinates docking, construction and station operations.'},
  {key:'power',name:'Solar wing',color:0x78cfff,job:'Collects starlight for local life support and shipyard tools.'},
  {key:'living',name:'Habitat',color:0xf3bb8c,job:'Houses residents and visiting engineers.'},
  {key:'dock',name:'Docks',color:0x69e3db,job:'Receives shuttles and loads departing cargo ships.'},
  {key:'farm',name:'Orbital garden',color:0x86db91,job:'Grows food and recycles air for the habitat.'},
  {key:'lab',name:'Research lab',color:0xc3a3f4,job:'Studies local conditions and increases research capacity.'},
  {key:'yard',name:'Shipyard',color:0xe4985b,job:'Assembles explorers and maintains the trade fleet.'},
  {key:'relay',name:'Transit relay',color:0x91cbfa,job:'Connects distant stations and supports interstellar flights.'}
]
export const MODULE_LIMIT=61
export const moduleId=i=>!i?0:[1,2,3,4,5,6,2,1,7,2,3,4][(i-1)%12]
export const moduleInfo=i=>moduleTypes[moduleId(i)]
export const moduleCounts=Array.from({length:MODULE_LIMIT+1},(_,n)=>{
  const counts=Array(8).fill(0)
  for(let i=0;i<n;i++)counts[moduleId(i)]++
  return counts
})
export const stationName=(meta)=>meta.name+' · '+['Aurora','Wayfarer','Dawnspire','Horizon','Starlace','Arcadia','Garden Gate','Asterfall'][hash(meta.k,940)%8]
export const createStation=()=>({founded:-1,count:0,work:0,demand:0,delivered:0,crew:0,capacity:0,rate:0,cargo:0,flights:0,fleet:0,scars:[]})
export const createGrid=()=>({power:240,capacity:240,log:Math.log10(240),k:kardashev(240),peak:0,source:sources[0],split:[.72,.24,.04,0],build:1,research:1,travel:1,population:1})
const peopleWatts=[120,450,631,850,970,1220,1500,1830,2270,3160,4020,7100,19500]
const energyGoals=[14.41,16.34,21.33,25.55,31.92,36.37,39.35]
export function powerGrid(u,c,active){
  const {grid:g,gov,station,age}=c
  const priority=gov.priority
  const state=functioning(station,moduleCounts,moduleId)
  const efficiency=station.count?1-station.scars.reduce((n,d)=>n+d.loss,0)/(station.count+station.fleet):1
  const capacity=Math.max(1,c.pop*peopleWatts[Math.min(age,12)])
  const resources=clamp(.72+.18*c.food+.12*gov.treasury+(gov.war?-.13:0),.3,1.18)
  let goal=capacity
  if(age>=12){
    const systems=Math.max(1,c.systems.length),regions=Math.max(1,c.galaxies.length)
    const reach=clamp(Math.log10(systems+regions*.65+station.count*.2)/Math.max(1,(age-11)*.34),.23,1.1)
    const deployment=clamp(.78*c.progress+.22*c.tech/3)
    const exponent=mix(energyGoals[age-12],energyGoals[age-11],deployment)
    const infrastructure=clamp((station.count*efficiency+2)/(4+(age-11)*2.8),.08,1)
    goal=Math.max(capacity,10**exponent*reach*infrastructure)
    // The speculative fourth tier builds on completed Cosmic Age technology.
    // It cannot boost the initial race to settle the galaxies.
    const universal=active&&u.t>u.weatherSince&&u.finalTime&&age===17&&c.progress>=1&&c.tech>=3&&c.simulation&&station.count===MODULE_LIMIT&&!c.available.length
    if(universal){
      g.network=clamp((g.network||0)+1/48)
      goal=Math.max(goal,10**(39.35+7.32*g.network)*infrastructure)
    }else if(g.network)g.network=0
  }
  g.capacity=10**mix(Math.log10(g.capacity),Math.log10(goal),age<12?.32:.23)
  g.source=sources[age]
  const productivity=clamp(.78+.14*resources+.076*gov.clean+.007*state[1],.3,1)
  const strain=age>=9?c.space?.strain||0:0
  g.gridLoss=strain*(age<12?.17:.26)
  g.power=g.capacity*productivity*(1-g.gridLoss)
  g.k=kardashev(g.power)
  g.log=Math.log10(g.power)
  const level=Math.max(0,Math.floor(g.k))
  if(level>g.peak){
    g.peak=level
    if(level>=4)g.linkedAt=u.t
    if(active)u.record(c,14,'Kardashev Type '+['0','I','II','III','IV'][level]+' reached. '+milestones[level-1].name+' comes online.',{energy:true,major:true})
  }
  const shares=age<8?[.61,.26,.13,0]:age<12?[.45,.33,.22,0]:[.27,.29,.2,.24]
  if(gov.party===0)shares[0]+=.053
  if(gov.party===1)shares[1]+=.078
  if(gov.party===2)shares[2]+=.062
  if(gov.party===3&&age>=12)shares[3]+=.083
  if(priority==='shelter'){shares[1]+=.39;shares[0]+=.23}
  if(priority==='discovery')shares[2]+=.37
  if(priority==='transit'&&age>=12)shares[3]+=.53
  const sum=shares.reduce((a,b)=>a+b)
  g.split=shares.map(n=>n/sum)
  g.build=active?clamp(.665+g.split[1]*1.16+level*.077,.68,1.64):1
  g.population=active?clamp(.927+g.split[0]*.145+(level>0?.046:0),.89,1.08):1
  g.research=active?clamp(.968+g.split[2]*.165+Math.min(.026,state[5]*.004),.9,1.126):1
  g.travelBeforeStorm=active&&age>=12?clamp(.62+g.split[3]*1.31+level*.109,.63,1.88)*(.45+.55*efficiency):1
  g.travel=active&&age>=12?g.travelBeforeStorm*(1-.67*strain):1
  g.build*=1-g.gridLoss*.6
  g.research*=1-g.gridLoss*.37
}
// Releasing a weather hold takes effect immediately. Do not simulate an
// additional year of power plant construction when a ward is granted.
export function stabilizeGrid(c){
  const g=c.grid
  if(!g.gridLoss)return
  g.power/=1-g.gridLoss
  g.k=kardashev(g.power)
  g.log=Math.log10(g.power)
  g.build/=1-g.gridLoss*.6
  g.research/=1-g.gridLoss*.37
  if(c.age>=12&&g.travelBeforeStorm!==undefined)g.travel=g.travelBeforeStorm
  g.gridLoss=0
}
export function stats(s,c,pop,effects=c.space){
  const tally=functioning(s,moduleCounts,moduleId),tech=Math.max(0,c.age-12)
  const habitable=Math.min(tally[2],1+tally[4]*2+tech)
  const capacity=Math.floor((8+habitable*86)*(1+tech)**2.21*(.6+.4*tally[0]))
  s.capacity=capacity
  s.crew=Math.max(0,Math.min(Math.floor(pop*.026),Math.ceil(capacity*clamp(.63+.3*c.food,.26,.99))))
  const hulls=moduleCounts[s.count]
  s.fleet=1+hulls[3]+hulls[6]+Math.floor(tech*.8)
  const disabled=s.scars.filter(d=>d.kind==='ship'&&d.loss>.42&&d.i<s.fleet).length
  s.flights=Math.max(0,Math.floor(1+tally[3]+tally[6]+Math.floor(tech*.8))-disabled)
  s.offline=s.scars.filter(d=>d.kind==='module'&&d.loss>.42&&d.i<s.count).length
  s.grounded=!!effects?.grounded
  s.strain=effects?.strain||0
  s.flights=s.grounded?0:Math.max(0,s.flights-Math.floor(s.flights*s.strain))
  s.watts=(.8+tally[1]*3.6)*1e6*10**(tech*1.45)*(1-s.strain*.57)
  return s
}
const demand=(c,pop)=>clamp(3+Math.floor((c.age-12)*9.75+Math.log10(Math.max(1,pop))*.94+c.progress*6+(c.grid.k>=1?3:0)),1,MODULE_LIMIT)
export function updateStation(u,c){
  if(c.age<12)return
  const s=c.station
  if(s.founded<0){
    s.founded=u.t;s.count=1
    u.record(c,14,'The first station opens above '+c.origin.world+'.',{energy:true,station:true})
  }
  const counts=functioning(s,moduleCounts,moduleId)
  s.demand=demand(c,c.basePop)
  const freight=c.space?.grounded?0:Math.max(.19,(1+counts[3]+counts[6])*(c.gov.war?.63:1)*(s.fleet?(.19+.81*s.flights/s.fleet):1))
  s.delivered+=freight
  s.cargo=Math.min(13,s.cargo+.37*freight)
  const budget=(.16+Math.min(.13,.021*(counts[1]+counts[6]))+(c.grid.k>=1?.045:0))*c.grid.travel*c.gov.industry
  const repair=restoreWork(s,u.t,Math.min(s.cargo,budget*(1+counts[6]*.19)*(c.blessed>u.t?1.5:1)))
  s.cargo-=repair
  s.rate=s.count<s.demand?Math.max(0,Math.min(s.cargo,budget-repair,.58,1-s.work)):0
  s.cargo-=s.rate
  s.work+=s.rate
  if(s.work>.999999){
    s.count++;s.work=0;s.rate=0
    if([3,4,7,13,25,37,49,61].includes(s.count))u.record(c,14,c.origin.world+' adds '+moduleInfo(s.count-1).name.toLowerCase()+' facilities in orbit. '+s.count+' modules are online.',{energy:true,station:true})
  }
  stats(s,c,c.basePop)
}
// Colonies are evaluated on demand from their elapsed local time and census,
// so idle worlds need no per-frame meshes or per-tick orbital bookkeeping.
export function stationFor(u,c,w) {
  if(!w||!c||c.age<12)return null
  if(w.home)return c.station.count?c.station:null
  const elapsed=u.t-w.t
  if(elapsed<2||w.pop<500)return null
  const s=createStation()
  s.founded=w.t+2
  s.demand=demand(c,w.pop)
  const work=1+(elapsed-2)*(.18+rand(w.id,w.ix,u.seed)*.09)
  s.count=Math.min(s.demand,Math.floor(work))
  s.work=s.count<s.demand?work-s.count:0
  s.delivered=elapsed*(1+Math.floor(s.count/5))
  s.cargo=Math.min(13,elapsed*.34)
  s.scars=w.orbitalDamage||[]
  s.rate=s.count<s.demand?.2:0
  const sky=orbitalWeather(u,worldMeta(u.seed,w.id,w.ix))
  return stats(s,c,w.pop,orbitEffects(u,c,w,sky))
}

export function disruptOrbit(u,c,w,intensity,k,kind,target){
  const port=stationFor(u,c,w)
  if(!port)return {modules:0,ships:0}
  const hit=damagePort(port,u.t,intensity,k,kind,target)
  if(!w.home){
    w.orbitalDamage=port.scars
    c.recoveries.add(w)
  }
  stats(port,c,w.pop)
  return hit
}
export function relief(u,c,w,units=0,kind='module',i=-1){
  const s=stationFor(u,c,w)
  if(!s)return
  putOut(s,u.t)
  prioritizeRepair(s,kind,i)
  restoreWork(s,u.t,units)
  stats(s,c,w.pop)
}
export function mendColonies(u,c){
  if(!c.recoveries.size)return
  for(const w of c.recoveries){
    const rate=(c.blessed>u.t?.6:.24)*c.gov.industry
    const port={scars:w.orbitalDamage}
    restoreWork(port,u.t,rate)
    let remaining=!!port.scars?.length
    if(w.damage)for(const site of Object.values(w.damage)){
      restoreWork(site,u.t,rate)
      remaining=remaining||!!site.scars.length
    }
    if(!remaining){
      delete w.orbitalDamage
      delete w.damage
      c.recoveries.delete(w)
    }
  }
}
