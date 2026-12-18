import { AGES, CIVS, GALAXIES, STARS, HOME, UNLOCK, cityName, clamp, distance, dot, format, quantity, galaxyMeta, galaxyPos, hash, origins, mix, nameOf, pick, rand, short, starMeta, systemPos, unit, worldMeta, yearAt } from './core.js'
import {listen,validVerdict,verdict,denied} from './authority.js'
import {districts} from './urban.js'
import {FATES,judge,lost,starLost} from './fate.js'
import {scheduleColony,regionalYield,climateDay,colonyWeather,grantWard} from './disasters.js'
import {localRegion,riskLabels} from './climate.js'
import {validStroke,paint} from './sandbox.js'
import {Geography} from './geography.js'
import {ORDERS,makeGovernment,politics,conflicts,decree} from './civic.js'
import {createGrid,createStation,stats,powerGrid,updateStation,mendColonies,stationFor,disruptOrbit,relief} from './energy.js'
import {restoreWork,damageTown,putOut,prioritizeRepair} from './damage.js'
import {CORE_LOTS,finishedLots,housingDemand} from './layout.js'

const thresholds=[.19,.48,.78]
const populationSteps=[10,50,100,500,1000,5000,10000,100000,1000000,10000000,100000000,1e9,5e9,1e10,1e11,1e12,1e13,1e14]
const firstPeople=[['Mira','Oren'],['Ami','Vae'],['Li','Esa'],['Ker','Uth'],['Tir','Atha'],['Nae','Em'],['Aki','Efi'],['Sei','Hae'],['Ora','Nur'],['Cor','Ara'],['Il','Yse'],['Oro','Dae']]
const regionRoles=['Farming','Crafts','Learning','Trade','Fishing','Engineering']
const firstNames='Asha Finn Eli Aiko Emm Sela Ran Ayla Rei Noor Amari Tali Leif Sami Nia Sana Hari Ana Cam Jori Una Ren Ivo Jun Kai Fia Tova Ki Lili Teo'.split(' ')
const bioEvents=[
  ['Built a granary','turned a hillside into terraced gardens.','saved seeds from a drought-resistant crop.','dug a well beside the market.'],
  ['Opened a workshop','fired the first set of painted tiles.','organized a summer craft fair.','rebuilt the town square in stone.'],
  ['Made a discovery','began recording the stars each night.','founded a school open to every child.','started a new library.'],
  ['Opened a trade route','opened a market on the old road.','marked the shortest trail across the hills.','built a hall for visiting traders.'],
  ['Mapped the coast','built a covered fish market.','made a boat from local reeds.','put a beacon on the cliffs.'],
  ['Designed an invention','laid out the streets in a new district.','built an aqueduct from the foothills.','harnessed a river to turn a mill.']
]
const afterIndustry=['built a public observatory.','opened the central station.','built a new concert hall.','founded a research institute.','linked neighboring towns by rail.','opened the city’s first botanical garden.']
const afterOrbit=['cultivated the first orchard in orbit.','welcomed a crew returning from the outer planets.','opened an archive of ancient songs.','launched a solar sail regatta.','invented a way to grow homes from coral.','began building a museum in orbit.']
const cosmicEvents=['grew a forest inside a hollow moon.','assembled a drifting city between galaxies.','held a festival beneath two suns.','charted an ancient dark matter stream.','sent an archive into the void.','moved an ocean to a newborn world.','restored the language of the first settlers.','finished a telescope the size of a solar system.','mapped a passage through folded space.','taught a living library to sing.','lit a new sun in an aging system.','seeded coral reefs on a newly thawed moon.']
const formats=['fire','settlement','people','tech','age','travel','contact','world','culture','grace','wrath','belief','politics','war','energy','weather','spaceWeather']
export const KIND_NAMES=['Origins','Settlements','Population','Discoveries','Ages','Exploration','First contact','Expansion','Culture','Benevolence','Wrath','Beliefs','Politics','Wars','Energy','Natural events','Space weather']
export const POWERS=[
  {id:'rain',name:'Blessing',icon:'rain',color:'#83dfed',hint:'Bring rain, fill food stores and accelerate growth for 55 ticks.'},
  {id:'wisdom',name:'Inspiration',icon:'spark',color:'#ffce77',hint:'Grant knowledge worth 40% of an age and end a dark age.'},
  {id:'guide',name:'Guidance',icon:'flag',color:'#91e4b2',hint:'Choose land to guide a new settlement. Small groups move their camp.'},
  {id:'drought',name:'Blight',icon:'dry',color:'#f4ac6b',hint:'Ruin the harvest and slow growth and research for 65 ticks.'},
  {id:'storm',name:'Tempest',icon:'storm',color:'#fe897b',hint:'Devastate a settlement, destroy buildings and scatter much of its population.'},
  {id:'fall',name:'Dark age',icon:'eclipse',color:'#c9a1ff',hint:'Set the entire civilization back one age and halt research for 24 ticks.'}
]
const EVENTS=[...FATES.map(id=>({id})),{id:'survey'},{id:'verdict'},{id:'paint'},{id:'ward'},{id:'fracture'},{id:'restore'}]
const newTown=(seed,c,i,t)=>({
  name:cityName(seed,c,i), i, t, role:hash(seed,i,c,938)%regionRoles.length,
  weight:i===0?1:0.05, stores:.72, industry:.2+rand(seed,i,c,502)*.4,
  built:0, outskirts:0, work:0, rate:0, materials:0, people:0, shock:0, settled:i===0?0:1
})
function createCiv(seed,id) {
  const k=hash(seed,233,id)
  return {
    id,k,pace:id===0?1:.82+.37*rand(k,0),age:0,progress:0,tech:0,entered:[0],log:[],
    pop:2,basePop:2,high:0,food:.8,effort:0,extinct:false,settlements:[newTown(seed,id,0,0)],
    worlds:[], frontier:[], recoveries:new Set(), colonyPop:0, systems:[], galaxies:[], origin:origins(seed)[id], home:origins(seed)[id].home,homeIx:origins(seed)[id].ix, birth:0, nextTown:24,
    nextEvent:30+hash(k,1)%12, nextLaunch:0, nextShip:0, nextJump:0, nextGalaxy:0,
    available:[], lastCity:0, contacts:{}, people:firstPeople[id], territory:0,
    highest:0,blessed:0,blighted:0,dark:0,sites:null,grace:0,wrath:0,
    disturbed:0,doubt:0,belief:0,simulation:null,signals:[],theoryAt:0
  }
}
// Maps are small enough to simulate every species from the first tick. Only
// contact between star systems makes another civilization's records observable.
export class Universe {
  constructor(seed,since=0,strife='normal',species=CIVS.length,risk='normal',weatherSince=since,allowOverride=true) {
    if(typeof allowOverride!=='boolean')throw new Error('Invalid override rule')
    Object.defineProperty(this,'allowOverride',{value:allowOverride,enumerable:true})
    if(!Object.hasOwn(riskLabels,risk))throw new Error('Invalid natural event setting')
    this.risk=risk
    this.weatherSince=weatherSince
    this.climateWheel=new Map()
    this.expire=new Map()
    if(![9,CIVS.length].includes(species))throw new Error('Invalid founding roster')
    if(!['normal','peaceful','turbulent'].includes(strife))throw new Error('Invalid conflict preference')
    this.strife=strife
    this.since=since
    this.seed=seed>>>0
    this.t=0
    this.civs=CIVS.slice(0,species).map(c=>createCiv(this.seed,c.id))
    this.regions=new Array(GALAXIES)
    this.systems=new Array(GALAXIES*STARS)
    this.known=new Set([0])
    this.observed=new Set()
    this.paint=new Map()
    this.ended=false;this.voids=new Set();this.remnants=new Set();this.deadStars=new Set()
    this.systemLimits=Array(GALAXIES).fill(STARS);this.reachableGalaxies=GALAXIES
    this.changed=0
    this.scope=0
    this.reached=0
    this.onEvent=null
    this.onUnlock=null
    this.signal=0
    this.authority=null
    this.nextContact=0
    this.filled=0
    this.finalTime=0
    this.actions=[]
    this.wards=[]
    for(const c of this.civs) {
      const id=c.home
      c.gov=makeGovernment(c);c.station=createStation();c.grid=createGrid()
      this.foundRegion(c,Math.floor(id/STARS),-1)
      this.foundSystem(c,id,-1)
      this.colonize(c,id,c.homeIx)
      c.settlements[0].people=2
      this.record(c,0,(c.id===0?'Two humans':c.people.join(' and '))+' awaken on '+c.origin.world+'.',{city:0,major:true})
      this.record(c,1,CIVS[c.id].city+' becomes the first settlement.',{city:0,major:true})
    }
  }
  get observer() {return this.civs[0]}
  get year() {return yearAt(this.t)}
  canSee(id){return this.known.has(id)||this.observed.has(id)}
  get seen(){return new Set([...this.known,...this.observed])}
  get total() {return this.civs.filter(c=>this.canSee(c.id)).reduce((s,c)=>s+Math.floor(c.pop),0)}
  get totalWorlds() {return this.civs.filter(c=>this.canSee(c.id)).reduce((s,c)=>s+c.worlds.length,0)}
  visible(sys) {return !!sys && this.canSee(sys.owner)}
  lost(id,ix){return lost(this,id,ix)}
  starLost(g,s){return starLost(this,g,s)}
  getWorld(id,ix) {return this.systems[id]?.planets.find(p=>p.ix===ix)}
  record(c,type,text,extra={}) {
    const event={t:this.t,type:formats[type],text,...extra}
    c.log.unshift(event)
    if(c.log.length>260) {
      // Never discard a foundational event or an age transition.
      for(let i=c.log.length-1;i>=0;i--)if(!c.log[i].major){c.log.splice(i,1);break}
    }
    if(this.onEvent&&this.canSee(c.id))this.onEvent(c,event)
  }
  foundRegion(c,g,from) {
    if(!this.regions[g]) {
      this.regions[g]={g,owner:c.id,t:this.t,from,count:0}
      this.filled++
    }
    if(!c.galaxies.includes(g))c.galaxies.push(g)
  }
  foundSystem(c,id,from) {
    const meta=starMeta(this.seed,id)
    const sys={id,owner:c.id,t:this.t,from,planets:[],max:this.remnants.size?meta.solid.filter(ix=>!this.lost(id,ix)).length:meta.rocks}
    this.systems[id]=sys
    this.regions[meta.g].count++
    c.systems.push(id)
    c.available.push(id)
    this.changed++
    return sys
  }
  colonize(c,id,ix) {
    const system=this.systems[id],isHome=id===c.home&&ix===c.homeIx
    const k=hash(this.seed,id,ix,73)
    const max=isHome?14e9:Math.floor((3+rand(k,1)*11)*(ix>=starMeta(this.seed,id).count?1.5e8:1e9))
    const reserves=Math.floor(c.basePop)-Math.max(2,c.settlements.length)
    if(!isHome&&reserves<2)return null
    const crew=isHome?2:Math.min(reserves,Math.max(2,Math.min(Math.floor(c.basePop*.0002), c.age===13?1200:Math.floor(70000+rand(k,2)*780000))))
    if(!isHome)c.basePop-=crew
    const p={ix,id,t:this.t,home:isHome,max,crew,pop:crew,owner:c.id,mature:false}
    if(!isHome&&c.age<12)p.pioneers=crew
    system.planets.push(p)
    c.worlds.push(p)
    if(!isHome){c.frontier.push(p);c.colonyPop+=crew}
    if(!isHome)scheduleColony(this,p)
    c.territory+=max
    if(system.planets.length===system.max)c.available.splice(c.available.indexOf(id),1)
    this.changed++
    return p
  }
  discover(c) {
    this.known.add(c.id)
    this.observer.contacts[c.id]=this.t
    c.contacts[0]=this.t
    this.changed++
    this.record(this.observer,6,'First contact with the '+CIVS[c.id].name+' of '+c.origin.world+'.',{major:true,other:c.id,id:c.home,ix:c.homeIx})
    this.record(c,6,'A message arrives from the humans of '+this.observer.origin.world+'.',{major:true})
  }
  onAdvance(c) {
    const age=++c.age
    const recovered=age<=c.highest
    if(!recovered)c.entered[age]=this.t
    c.highest=Math.max(c.highest,age)
    c.tech=0
    c.progress=0
    this.record(c,4,recovered?'The '+AGES[age].name+' returns.':'The '+AGES[age].name+' begins.',{major:!recovered,age})
    if(age===12)updateStation(this,c)
    if(age===12&&!recovered)this.record(c,5,'The first crew reaches orbit.',{major:true,id:c.home,ix:c.homeIx})
    if(age===13)c.nextLaunch=this.t+8
    if(age===14)c.nextShip=this.t+5
    if(age===16)c.nextJump=this.t+4
    if(c.id===0 && UNLOCK.indexOf(age)>this.scope) {
      this.scope=UNLOCK.indexOf(age)
      this.reached=this.t
      this.changed++
      if(this.onUnlock)this.onUnlock(this.scope)
    }
    if(c.id===0&&age===17&&!recovered)this.record(c,5,'Civilizations begin to shape new stars.',{major:true})
  }
  updateTowns(c,a) {
    const t=this.t, n=c.settlements.length, v=this.seed, tech=c.age
    const total=Math.floor(c.basePop)
    // Once the cosmic economy is settled, use regular census dates. Keep
    // individual harvests and rebuilding active while any effects remain.
    const quiet=tech===17&&c.progress>=1&&!c.frontier.length&&n===a.sites&&t>c.disturbed
    if(quiet&&!c.gov.war&&t%16&&t<c.nextEvent&&total===c.censusTotal)return
    let stocks=0,weights=0,capacity=0
    const climate=t>this.weatherSince&&c.season!==undefined
    const trade=n>1?(.032+Math.min(.16,n*.004))*c.gov.trade:0
    for(const s of c.settlements) {
      const k=hash(c.k,s.i)
      const local=t>this.since&&s.outskirts?districts(s,tech):null
      this.wards[s.i]=local
      if(s.shock>0)s.shock--
      const harvest=(.72+.24*Math.sin((t+s.i*7)*.108)+.26*(rand(k,t>>3)-.5)+(s.role===0?.08:0)-(s.shock>0?.38:0))
      const stress=s.hazardUntil>t?s.dry:0
      const yieldChange=climate?regionalYield(localRegion(this,c.worlds[0],s.i),c.season,tech):0
      const weather=yieldChange-stress+(c.blessed>t?.72:c.blighted>t?-.78:0)+(s.grove>t?.22:0)-(s.frost>t?.46:0)
      s.stores=clamp(s.stores*.88+(harvest*(local?.supply||1)+trade*(local?.access||1)+weather)*.12,.09,1.16)
      s.weight=mix(s.weight,(s.i? .5+rand(k)*1.24:2.35)*(.76+s.stores*.3)*(local?.appeal||1),s.i?.018:.028)
      weights+=s.weight
      stocks+=s.stores
      capacity+=s.industry*(local ? .84+local.employment*.11+local.access*.07 : 1)
    }
    c.food=stocks/n
    c.effort=capacity/n
    c.censusTotal=total
    let left=total
    for(let j=n-1;j>=0;j--) {
      const s=c.settlements[j]
      s.people=j?Math.min(left-j,Math.max(1,Math.round(total*s.weight/weights))):left
      left-=s.people
      const max=housingDemand(s.people),built=finishedLots(s)
      const local=this.wards[j]
      const crews=Math.min(1,Math.sqrt(s.people/120))
      const output=(s.hazardUntil>t?1-s.stress*.38:1)*(.087+s.industry*.133+crews*.28+trade*.46)*s.stores*c.gov.industry*(local?local.supply*(.46+local.access*.54):1)*(s.rebuild>t?1.42:1)
      s.materials=Math.min(2.5,s.materials+output*(1+Math.min(.35,tech*.044)))
      if(s.scars?.length){
        const work=restoreWork(s,t,Math.min(s.materials,(s.shock?.154:.253)*c.grid.build*(s.rebuild>t?1.62:1)*(c.blessed>t?1.8:1)))
        s.materials-=work
        if(work&&s.scars.length===0&&s.i===0)this.record(c,1,'Reconstruction is complete in '+s.name+'.',{city:s.i})
      }
      const building=!s.scars?.length&&built<max&&!(s.ruined>t)
      s.rate=0
      if(building) {
        const capacity=(.125+.28*crews+.072*s.industry)*c.pace*(s.shock?.56:1)*c.grid.build*(local?.access||1)
        s.rate=Math.min(.68,s.materials,capacity*(built>=18?1.4:1),1-s.work)
        s.materials-=s.rate
        s.work+=s.rate
        if(s.work>=1-1e-8) {
          s.work=0
          s.rate=0
          if(s.built<CORE_LOTS)s.built++
          else s.outskirts++
          if(s.loss&&finishedLots(s)>=s.loss)s.loss=0
          s.completed=t
          if(s.i===0&&s.built===1&&tech===0)this.record(c,1,'A shelter rises beside the fire.',{city:0})
        }
      }
    }
    let maxCities=tech===0?(total<28?1:total<106?2:3):Math.max(n,Math.floor(mix(a.sites,AGES[Math.min(17,tech+1)].sites,c.progress)+.1))
    if(t>=c.nextTown&&n<maxCities&&total>n*10) {
      const s=newTown(v,c.id,n,t)
      if(c.nextSerial){s.serial=c.nextSerial++;s.name=cityName(v,c.id,s.serial)}
      const source=c.settlements.reduce((best,p)=>p.people>best.people?p:best)
      s.people=Math.max(2,Math.min(40000,Math.floor(source.people*.16)))
      source.people-=s.people
      s.weight=Math.max(.06,weights*s.people/total)
      c.settlements.push(s)
      c.nextTown=t+Math.max(1,Math.floor(a.duration/Math.max(2,AGES[Math.min(17,tech+1)].sites-a.sites))-(hash(c.k,t)%3))
      c.lastCity=t
      this.record(c,1,source.name+' settlers found '+s.name+'.',{city:n})
    }
    if(t===3)this.record(c,0,'A campfire lights up '+CIVS[c.id].city+'.',{city:0})
    if(t===c.birth)this.record(c,2,'The first child is born in '+CIVS[c.id].city+'.',{city:0,major:true})
    if(t===19)this.record(c,8,c.people[0]+' finds a grove of fruit trees.',{city:0})
    if(t===27)this.record(c,8,c.people[1]+' marks a trail back to camp.',{city:0})
    if(t>=c.nextEvent) {
      const k=hash(c.k,t,43)
      const s=c.settlements[k%n]
      c.nextEvent=t+13+hash(k,30)%18+(tech>=13?20:0)
      let story
      const by=pick(firstNames,k>>>5)
      if(tech===0)story=pick(['gathered berries for the winter.','made pigment from river clay.','painted animals on a cave wall.','named a constellation.','found a spring beneath the rocks.','wove a basket from reeds.'],k>>>7)
      else if(tech>15)story=pick(cosmicEvents,k>>>8)
      else if(tech>=12)story=pick(afterOrbit,k>>>7)
      else if(tech>=8)story=pick(afterIndustry,k>>>7)
      else story=bioEvents[s.role][1+(k>>>7)%3]
      if(tech>=1&&tech<=8&&k%6===3) {
        s.shock=18
        this.record(c,8,'A dry season thins the harvest in '+s.name+'.',{city:s.i})
      } else this.record(c,8,by+' of '+s.name+' '+story,{city:s.i})
    }
  }
  grow(c,a) {
    const t=this.t,age=c.age
    const target=age>=12?14e9:a.cap
    if(!c.birth&&t>=Math.ceil((c.blessed>t?3:c.blighted>t?28:10)/c.pace)) {
      c.birth=t
      c.basePop=Math.max(c.basePop+1,2)
    } else if(c.birth) {
      const old=age>0?AGES[age-1].cap*.7:3
      const r=age===0?.058:age>12?.025:Math.log(Math.max(2,(target/old-1)*3.4))/a.duration
      const climate=(.91+c.food*.17)*c.grid.population*c.gov.welfare
      const change=c.blessed>t?2.05:c.blighted>t?.12:1
      const rate=c.basePop<target?Math.expm1(r*c.pace*climate*change)*(1-c.basePop/target):-.005
      c.basePop=Math.max(2,c.settlements.length,Math.min(Math.max(c.basePop,target),c.basePop*(1+rate)))
    }
    c.worlds[0].pop=Math.floor(c.basePop)
    // Mature worlds keep their last census. Only new colonies and recovering
    // worlds require per-tick calculations, even with 70,000 worlds settled.
    let activeCount=0
    for(const w of c.frontier) {
      const prior=w.pop
      if(w.pioneers!==undefined&&age<12){
        // Hand-carried pioneers still need farming, towns and industry.
        // The space-age migration curve starts when ships can actually fly.
        const limit=Math.min(a.cap,w.max)
        const growth=c.blighted>t?.15:c.blessed>t?1.7:1
        w.pioneers+=Math.max(0,1-w.pioneers/limit)*w.pioneers*.05*c.pace*growth
        w.pop=Math.floor(w.pioneers)
      }else if(!w.mature){
        if(w.pioneers!==undefined){w.traffic=t;w.crew=Math.max(1,w.pop);delete w.pioneers}
        const active=t-(w.traffic??w.t)
        const speed=age===13?.124:age<16?.2:.36
        w.pop=Math.floor(w.max/(1+(w.max/w.crew-1)*Math.exp(-speed*active)))
        if(active>210) {w.mature=true;w.pop=w.max}
      }
      if(w.recover>t)w.pop=Math.max(2,Math.floor(mix(w.recoveryFrom??w.original*.36,w.original,1-(w.recover-t)/(w.recoverySpan||80))))
      else if(w.recover===t&&w.mature)w.pop=w.max
      c.colonyPop+=w.pop-prior
      if(!w.mature||w.recover>t)c.frontier[activeCount++]=w
    }
    c.frontier.length=activeCount
    const total=c.worlds[0].pop+c.colonyPop
    c.pop=total
    const bar=populationSteps[c.high]
    if(bar&&total>=bar) {
      this.record(c,2,'Population reaches '+(bar>=1e6?short(bar):format(bar))+'.',{milestone:bar})
      c.high++
    }
  }
  floatFleet(c) {
    const t=this.t,age=c.age
    const reserve=Math.max(2,c.settlements.length)+2
    if(c.basePop<reserve)return
    if(age>=16&&t>=c.nextJump) {
      c.nextJump=t+Math.ceil((age===16?19:9)/(c.grid.k>=3&&t>this.since?1.33:1))+hash(c.k,t)%5
      let best=Infinity,from=-1,to=-1
      if(this.filled<this.reachableGalaxies) for(let g=0;g<GALAXIES;g++){
        if(this.regions[g]||!this.systemLimits[g]) continue
        for(const h of c.galaxies) {
          const d=distance(galaxyPos(this.seed,h),galaxyPos(this.seed,g))*(1+rand(c.k,g,h)*.3)
          if(d<best){best=d;from=h;to=g}
        }
      }
      if(to>=0){
        let id=to*STARS+hash(c.k,to,33)%STARS
        if(this.systemLimits[to]<STARS){
          let attempts=0
          while(!starMeta(this.seed,id).solid.some(j=>!this.lost(id,j))){
            if(++attempts>=STARS)return
            id=to*STARS+(id+1)%STARS
          }
        }
        this.foundRegion(c,to,from)
        this.foundSystem(c,id,-1)
        const star=starMeta(this.seed,id)
        const ix=this.lost(id,star.kind)?star.solid.find(i=>!this.lost(id,i)):star.kind
        if(ix===undefined)return
        this.colonize(c,id,ix)
        this.record(c,7,'An ark reaches '+galaxyMeta(this.seed,to).name+'.',{id,ix,major:c.galaxies.length===2})
      }
    }
    if(age>=14&&t>=c.nextShip&&c.basePop>=reserve) {
      c.nextShip=t+(age===14?17:age===15?6:age===16?3:1)
      let open=c.galaxies.filter(g=>this.regions[g].count<this.systemLimits[g])
      const fleets=(age===17?4:age===16?2:1)+(c.grid.k>=2&&t>this.since&&t%3===0?1:0)
      for(let f=0;f<fleets&&open.length&&c.basePop>=reserve;f++){
        const g=pick(open,hash(c.k,t,f))
        let best=Infinity,from=-1,to=-1
        for(let y=g*STARS;y<(g+1)*STARS;y++) {
          if(this.systems[y])continue
          if(this.systemLimits[g]<STARS&&!starMeta(this.seed,y).solid.some(j=>!this.lost(y,j)))continue
          const p=systemPos(this.seed,y)
          for(let x=g*STARS;x<(g+1)*STARS;x++) {
            if(this.systems[x]?.owner!==c.id)continue
            const d=distance(systemPos(this.seed,x),p)*(1+rand(c.k,x,y)*.46)
            if(d<best){best=d;from=x;to=y}
          }
        }
        if(to<0)continue
        this.foundSystem(c,to,from)
        if(this.regions[g].count===this.systemLimits[g])open=open.filter(h=>h!==g)
        const meta=starMeta(this.seed,to)
        const target=this.lost(to,meta.kind)?meta.solid.find(i=>!this.lost(to,i)):meta.kind
        if(target===undefined)continue
        this.colonize(c,to,target)
        if(age<16)this.record(c,7,'A colony ship reaches '+meta.sun+'.',{id:to,ix:target,major:c.systems.length===2})
      }
    }
    if(t>=c.nextLaunch&&c.available.length) {
      c.nextLaunch=t+(age===13?26:age===14?6:age===15?2:1)
      const launches=Math.max(1,Math.round((age>=17?60:age>=16?8:age>=15?3:1)*c.grid.travel))
      for(let i=0;i<launches&&c.available.length&&c.basePop>=reserve;i++) {
        const id=pick(c.available,hash(c.k,t,i))
        const sys=this.systems[id]
        let ix=-1,d=99
        for(const j of starMeta(this.seed,id).solid){
          if(this.remnants.size&&this.lost(id,j))continue
          const score=Math.abs(j-2)+rand(c.k,j,id)*.55
          if(score<d&&!sys.planets.some(w=>w.ix===j)){d=score;ix=j}
        }
        if(ix<0){c.available.splice(c.available.indexOf(id),1);continue}
        this.colonize(c,id,ix)
        if(age===13)this.record(c,7,'Settlers land on '+worldMeta(this.seed,id,ix).name+'.',{id,ix,major:c.worlds.length===2})
      }
    }
  }
  tick() {
    this.t++
    if(this.ended)return
    // Pre-update saves replay their original history through the save
    // date. Society, power and conflict affect only subsequent decisions.
    const active=this.t>this.since
    if(this.t>this.weatherSince)colonyWeather(this,colonyTowns)
    for(const c of this.civs) {
      if(c.extinct)continue
      politics(this,c,active)
      if(this.t>this.weatherSince)climateDay(this,c)
      powerGrid(this,c,active)
      updateStation(this,c)
      mendColonies(this,c)
      const a=AGES[c.age]
      if(c.age>=13&&!c.station.grounded)this.floatFleet(c)
      this.grow(c,a)
      this.updateTowns(c,a)
      const available=(.78+c.food*.145+c.effort*.135+Math.min(.05,c.settlements.length*.006))
      const insight=1+.11*Math.cos(this.t*.074+c.k%32)+.12*(rand(c.k,this.t>>3)-.5)
      const response=c.belief<2?1:c.grace>c.wrath?1.065:c.wrath>c.grace?.957:1.025
      const research=(c.dark>this.t?0:c.blighted>this.t?.36:c.blessed>this.t?1.25:1)*response
      c.progress=Math.min(1,c.progress+c.pace*available*insight*research*c.gov.research*c.grid.research/a.duration)
      if(c.tech<3&&c.progress>=thresholds[c.tech]) {
        this.record(c,3,a.tech[c.tech]+' discovered.',{tech:a.tech[c.tech]})
        c.tech++
      }
      if(c.progress>=1&&c.age<AGES.length-1)this.onAdvance(c)
      this.consider(c)
    }
    if(active)conflicts(this)
    // Reconcile the manifest against the same population and food census
    // that the player sees after harvest, migration and disaster response.
    for(const c of this.civs)if(!c.extinct&&c.age>=12)stats(c.station,c,c.basePop)
    if(!this.observer.extinct&&this.scope>=2&&this.t>=this.nextContact) {
      const others=this.civs.filter(c=>!c.extinct&&!this.known.has(c.id)&&c.age>=12&&(this.scope>=3||c.origin.g===this.observer.origin.g))
      if(others.length) {
        const other=others.sort((a,b)=>b.age+b.progress-a.age-a.progress)[0]
        this.discover(other)
        this.nextContact=this.t+13+hash(this.seed,this.t)%11
      }
    }
    if(!this.finalTime&&this.filled>0&&this.filled===this.reachableGalaxies&&this.civs.every(c=>c.extinct||this.known.has(c.id)||this.observer.extinct&&c.age>=14)) {
      this.finalTime=this.t
      for(const c of this.civs)if(!c.extinct)this.record(c,7,'All '+this.filled+' charted galaxies are connected.',{major:true})
    }
    listen(this)
  }
  consider(c) {
    const actor=CIVS[c.id]
    const count=c.grace+c.wrath
    const progress=c.age+c.progress
    c.doubt=Math.min(100,Math.max(c.doubt,Math.floor((progress<4?0:progress<10?(progress-4)*4:24+(progress-10)*18)+count*23+(c.simulation?12:0))))
    const level=c.doubt>=90?3:c.doubt>=45?2:c.doubt>=18?1:0
    while(c.belief<level){
      c.belief++
      c.theoryAt=this.t
      let text
      if(c.belief===1)text=count?'Witnesses tell stories of an unseen hand.':'Philosophers ask who wrote the laws of nature.'
      if(c.belief===2)text=count?'The '+actor.name+' suspect a god is steering their lives.':'Researchers suspect their world is a simulation.'
      if(c.belief===3)text=c.wrath>c.grace?'The '+actor.name+' fear the power above their world.':c.grace>c.wrath?'The '+actor.name+' give thanks to their unseen guardian.':'The '+actor.name+' seek a signal beyond their reality.'
      c.signals.unshift({t:this.t,text})
      this.record(c,11,text,{major:true,theory:true})
      this.changed++
    }
    if(!c.simulation&&c.belief>=2&&progress>=11+(count?.07:.43)&&c.dark<=this.t){
      const seed=hash(this.seed,c.id,7091)
      c.simulation={seed,t:this.t,name:actor.city+' Model'}
      const text='The '+actor.name+' create a living simulation of their own.'
      this.record(c,11,text,{major:true,model:true,theory:true})
      c.signals.unshift({t:this.t,text})
      this.changed++
    }
  }
  step(seconds=1) {for(let j=0;j<seconds;j++)this.tick()}
  intervene(power,{id=this.observer.home,ix=this.observer.homeIx,city=0,point=null,by=0,target=null}={}) {
    if(power==='verdict')return verdict(this,target)
    const restriction=denied(this,power,target)
    if(restriction)return {ok:false,reason:restriction}
    if(power==='paint')return paint(this,id,ix,target,colonyTowns)
    if(FATES.includes(power))return judge(this,power,{id,ix,city,target},colonyTowns)
    if(this.lost(id,ix))return {ok:false,reason:'That location has ceased to exist.'}
    const t=this.t, pidx=POWERS.findIndex(x=>x.id===power),order=ORDERS.find(x=>x.id===power)
    const fail=reason=>({ok:false,reason})
    const event=EVENTS.some(e=>e.id===power)
    if((pidx<0&&!order&&!event)||![id,ix,city,by].every(Number.isInteger)||id<0||id>=GALAXIES*STARS||city<0||city>=216||ix<0||ix>=starMeta(this.seed,id).total||!this.canSee(by))return fail('Choose an inhabited world.')
    const meta=worldMeta(this.seed,id,ix)
    const system=this.systems[id]
    if(power==='survey'){
      const site=this.getWorld(id,ix)
      if(!site)return fail('No settlement has been observed.')
      if(!this.canSee(site.owner)){
        this.observed.add(site.owner)
        this.actions.push({power,id,ix,t})
        this.changed++
      }
      return {ok:true,c:site.owner}
    }
    if(system&&!this.visible(system))return fail('Another civilization lives in this system. Visit its inhabited world first.')
    const w=this.getWorld(id,ix)
    const c=w?this.civs[w.owner]:system?this.civs[system.owner]:this.civs[by]
    const g=meta.star.g
    if(c.extinct)return fail('This species has no survivors.')
    if(!w&&power!=='guide')return fail('Choose a settlement or an inhabited world.')
    if(point&&(!Array.isArray(point)||point.length!==3||!point.every(x=>Number.isFinite(x)&&Math.abs(x)<=1.01)||Math.hypot(...point)<.98))return fail('Choose a location on the surface.')
    const info={id,ix}
    const s=c.settlements[city]||c.settlements[0]
    let description
    if(power==='ward')description=grantWard(this,c,w,colonyTowns)
    else if(event){
      if(!target||!['module','ship','lot'].includes(target.kind)||!Number.isInteger(target.i)||target.i< -1||target.i>89||!Number.isFinite(target.scale)||target.scale<.1||target.scale>1)return fail('Select a valid site.')
      const {kind,i,scale}=target
      const k=hash(this.seed,t,this.actions.length,city,i)
      if(kind==='lot'){
        const place=w.home?c.settlements[city]:colonyTowns(this.seed,w,t)[city]
        if(!place)return fail('Choose a settlement.')
        info.city=place.i
        if(power==='fracture'){
          if(!finishedLots(place))return fail('There are no completed buildings here.')
          const damage=damageTown(place,t,scale,k,i)
          if(!w.home){
            if(!w.damage)w.damage={}
            w.damage[place.serial??city]={scars:place.scars}
            c.recoveries.add(w)
          }
          description='Fire sweeps through '+place.name+'. '+damage+(damage===1?' lot is':' lots are')+' damaged.'
        }else{
          putOut(place,t)
          prioritizeRepair(place,kind,i)
          restoreWork(place,t,.54+scale*5)
          if(w.home){
            place.ruined=0
            place.rebuild=t+22;place.shock=0
            place.stores=1.16;place.materials=2.5
          }
          description=place.name+' receives relief and building supplies.'
        }
      }else{
        const port=stationFor(this,c,w)
        if(!port||i>=(kind==='module'?port.count:port.fleet))return fail('Choose a working orbital station.')
        info.station=true
        if(power==='fracture'){
          const hit=disruptOrbit(this,c,w,scale,k,kind,i)
          description='A solar storm damages '+quantity(hit.modules,'module')+' and '+quantity(hit.ships,'ship')+' above '+meta.name+'.'
        }else{
          relief(this,c,w,1+scale*7,kind,i)
          description='Rescue ships reach the station above '+meta.name+'.'
        }
      }
    }
    if(order){
      description=decree(this,c,power)
      if(!description)return fail('The first assembly needs at least 24 people.')
      info.society=true
    }
    if(power==='rain') {
      c.blessed=t+55
      c.blighted=0
      for(const town of c.settlements){putOut(town,t);town.stores=1.16;town.shock=0;town.work=Math.min(.99,town.work+.58)}
      c.food=1.16
      description='A blessing brings rain to '+meta.name+'.'
    }
    if(power==='wisdom') {
      if(c.age===17&&c.progress>=1)return fail('This civilization has discovered every technology.')
      c.dark=0
      c.progress=Math.min(1,c.progress+.4)
      while(c.tech<3&&c.progress>=thresholds[c.tech]) {
        this.record(c,3,AGES[c.age].tech[c.tech]+' discovered.')
        c.tech++
      }
      if(c.progress>=1&&c.age<17)this.onAdvance(c)
      description='Inspiration spreads among the '+CIVS[c.id].name+'.'
    }
    if(power==='guide') {
      if(!w) {
        if(meta.gas)return fail('Choose a rocky planet. Gas giants have no solid surface.')
        if(c.basePop<Math.max(2,c.settlements.length)+2)return fail('At least two people must be available for an ark.')
        const region=this.regions[g]
        // The player may transport willing pioneers long before they can
        // build an ark themselves. Independent crews still require research.
        if(!system) {
          const here=c.systems.find(v=>Math.floor(v/STARS)===g)
          if(!region)this.foundRegion(c,g,c.origin.g)
          else if(!c.galaxies.includes(g))c.galaxies.push(g)
          this.foundSystem(c,id,here??-1)
        }
        const previous=c.worlds[0].pop
        this.colonize(c,id,ix)
        c.worlds[0].pop=Math.floor(c.basePop)
        c.pop=c.worlds[0].pop+c.colonyPop
        let spent=previous-c.worlds[0].pop
        for(const home of c.settlements) {
          const drawn=Math.min(home.people-1,spent)
          home.people-=drawn;spent-=drawn
          if(!spent)break
        }
        description='A guided ark settles '+meta.name+'.'
      } else {
        if(!point)return fail('Choose a clear patch of land on the planet.')
        if(!w.home)return fail('Guide settlers on a homeworld, or choose a new planet.')
        const terrain=new Geography(meta)
        const pos=unit(...point)
        const sample=terrain.sample(...pos)
        if(sample.f<.035)return fail('Choose dry land a little inland.')
        if(sample.h>.046||Math.abs(pos[1])>.92)return fail('Choose gentler terrain away from the peaks or ice.')
        const sites=c.sites||terrain.sites.slice()
        const size=c.settlements.length
        const move=c.basePop<Math.max(8,size*3)||size>=208
        const idx=move?s.i:size
        if(sites.slice(0,size).some((q,i)=>i!==idx&&dot(q,pos)>.996))return fail('Choose a location farther from existing settlements.')
        sites[idx]=pos
        for(let j=Math.max(size,idx+1);j<sites.length;j++)if(dot(sites[j],pos)>.996){
          const spare=terrain.sites.find(q=>sites.every((r,k)=>k===j||dot(q,r)<.997))
          if(spare)sites[j]=spare
        }
        c.sites=sites.slice()
        info.city=idx
        if(!move){
          const town=newTown(this.seed,c.id,idx,t)
          if(c.nextSerial){town.serial=c.nextSerial++;town.name=cityName(this.seed,c.id,town.serial)}
          const source=c.settlements.reduce((x,y)=>x.people>y.people?x:y)
          town.people=Math.max(1,Math.min(8000,Math.floor(source.people*.2)))
          source.people-=town.people
          c.settlements.push(town)
          c.nextTown=t+14
          description='Guided settlers found '+town.name+'.'
        } else description=s.name+' moves to new land.'
      }
    }
    if(power==='drought') {
      c.blessed=0
      c.blighted=t+65
      for(const town of c.settlements){town.stores=.09;town.shock=24}
      c.food=.09
      description='Blight spreads through the fields of '+meta.name+'.'
    }
    if(power==='storm') {
      if(w.home) {
        const before=Math.floor(c.basePop)
        const lost=Math.max(0,Math.min(Math.floor(s.people*.68),before-Math.max(2,c.settlements.length)))
        c.basePop-=lost
        w.pop=Math.floor(c.basePop)
        s.people-=lost
        s.weight*=.4
        s.shock=30
        s.loss=Math.max(s.loss||0,finishedLots(s))
        s.hit=t;s.burnUntil=t+6;s.scars=[]
        s.built=0
        s.outskirts=0
        s.materials=0
        s.work=0
        s.rate=0
        s.stores=.1
        s.ruined=t+14
        c.pop-=lost
        info.city=s.i
        description='A tempest strikes '+s.name+(lost?', scattering '+quantity(lost,'person','people')+'.':'.')
      } else {
        if(w.mature&&!(w.recover>t))c.frontier.push(w)
        w.hit=t;w.burnUntil=t+6
        w.original=w.pop
        w.pop=Math.min(w.original,Math.max(2,Math.floor(w.original*.36)))
        c.pop-=w.original-w.pop
        c.colonyPop-=w.original-w.pop
        w.recoveryFrom=w.pop;w.recoverySpan=80
        w.recover=t+80
        description='A tempest devastates the colonies of '+meta.name+'.'
      }
    }
    if(power==='fall') {
      const was=c.age
      c.age=Math.max(0,c.age-1)
      c.progress=0
      c.tech=0
      c.dark=t+24
      for(const town of c.settlements){
        const left=Math.floor(finishedLots(town)*.55)
        town.built=Math.min(CORE_LOTS,left)
        town.outskirts=left-town.built
        if(town.scars?.length)town.scars=town.scars.filter(d=>d.i<left)
        town.work=town.rate=0
        town.materials*=.55
      }
      description=was?'The '+CIVS[c.id].name+' fall back to the '+AGES[c.age].name+'.':'A dark age erases the knowledge of the '+CIVS[c.id].name+'.'
    }
    c.disturbed=t+96
    const good=event?power==='restore'||power==='ward':order?order.good:pidx<3
    c[good?'grace':'wrath']++
    this.actions.push({t,power,id,ix,city,point,by,...(event&&power!=='ward'?{target:{kind:target.kind,i:target.i,scale:target.scale}}:{})})
    this.record(c,good?9:10,description,info)
    this.consider(c)
    this.changed++
    return {ok:true,description,c:c.id,city:info.city}
  }
  snapshot() {return {seed:this.seed,species:this.civs.length,t:this.t,since:this.since,strife:this.strife,weatherSince:this.weatherSince,risk:this.risk,allowOverride:this.allowOverride,actions:this.actions.slice()}}
  // Only commands validated by the simulation can appear in a replay.
  static validateActions(actions,t) {
    if(!Array.isArray(actions)||actions.length>25000)throw new Error('Invalid history')
    let last=0
    for(const a of actions){
      if(!a||!Number.isSafeInteger(a.t)||a.t<last||a.t>t||![...POWERS,...ORDERS,...EVENTS].some(p=>p.id===a.power))throw new Error('Invalid intervention')
      last=a.t
      if(a.power==='verdict'&&!validVerdict(a.target))throw new Error('Invalid challenge record')
      if(a.power==='paint'&&!validStroke(a.target))throw new Error('Invalid brush stroke')
      if(a.point&&(!Array.isArray(a.point)||a.point.length!==3||!a.point.every(Number.isFinite)))throw new Error('Invalid location')
    }
  }
  static restore(...args){
    const history=this.replay(...args)
    let step=history.next()
    while(!step.done)step=history.next()
    return step.value
  }
  static *replay(seed,t,actions=[],since=0,strife,species,cached=null,risk='normal',weatherSince=since,allowOverride=true) {
    if(!Number.isSafeInteger(weatherSince)||weatherSince<0||weatherSince>t)throw new Error('Invalid weather epoch')
    if(!Number.isSafeInteger(since)||since<0||since>t)throw new Error('Invalid rules date')
    if(!Number.isInteger(seed)||seed<0||seed>4294967295||!Number.isSafeInteger(t)||t<0||t>100000000)throw new Error('Invalid universe')
    this.validateActions(actions,t)
    const u=cached||new Universe(seed,since,strife,species,risk,weatherSince,allowOverride)
    let index=u.actions.length
    // Both the synchronous API and the interactive loader consume this loop.
    // Yield between chunks only. Player commands retain their original order
    // even when several commands arrive at exactly the same moment.
    while(index<actions.length||u.t<t){
      const action=actions[index],dest=action?.t??t
      if(dest<u.t)throw new Error('Invalid history')
      if(dest>u.t)u.step(Math.min(6,dest-u.t))
      if(action&&u.t===dest){
        if(!u.intervene(action.power,action).ok)throw new Error('Unknown intervention')
        index++
      }
      yield {t:u.t,end:t,index}
    }
    return u
  }
}
export function townRole(s) {return regionRoles[s.role]}
export function colonyTowns(seed,w,t,capitalOnly=false) {
  if(!w)return []
  const intended=Math.min(24,w.pop,1+Math.max(0,Math.floor((t-w.t)/6)),Math.max(1,Math.ceil(Math.log10(w.pop+1)*2.5)))
  const indices=Array.from({length:intended},(_,i)=>i).filter(i=>!w.erased?.includes(i))
  if(!indices.length&&w.pop)indices.push(Math.max(...(w.erased||[]),0)+1)
  const count=indices.length,arr=[]
  let remain=w.pop
  for(let i=0;i<count;i++){
    if(i&&capitalOnly)break
    const serial=indices[i],k=hash(seed,w.id,w.ix,serial)
    const n=i===count-1?remain:clamp(Math.floor(remain/(count-i)*(.7+.58*rand(k))),1,remain-count+i+1)
    const started=Math.min(t,w.t+serial*6),duration=t-started
    const lost=w.recover>t?Math.min(.68,(w.recover-t)/80):0
    const total=Math.min(housingDemand(n),Math.floor(2+duration/3))
    const burnt=w.burnt?.[serial]
    const done=Math.min(Math.floor(total*(1-lost)),burnt?Math.max(0,Math.floor((t-burnt.ruined)/3)):Infinity)
    const scar=w.damage?.[serial]
    const damaged=lost>0?{loss:total,hit:w.hit,burnUntil:w.burnUntil}:null
    const working=done<housingDemand(n)
    arr.push({...damaged,...scar,...(burnt&&done<total?burnt:null),serial,seats:w.addresses?.[serial]?.seats,name:nameOf(k),t:started,i,before:w.pop-remain,count,people:n,built:Math.min(CORE_LOTS,done),outskirts:Math.max(0,done-CORE_LOTS),work:working?duration%3/3:0,rate:working?1/3:0,materials:1-lost,stores:.97-lost,role:k%regionRoles.length,industry:.75,shock:0})
    remain-=n
  }
  return arr
}
