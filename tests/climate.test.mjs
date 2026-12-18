import test from 'node:test'
import assert from 'node:assert/strict'
import {FIRST_SEED,worldMeta,origins,hash,starMeta} from '../src/core.js'
import {Universe,colonyTowns} from '../src/sim.js'
import {Multiverse} from '../src/multiverse.js'
import {Geography} from '../src/geography.js'
import {climateOf,weatherAt,regionAt,seasonAt,localIncident,localRegion,exposure,spaceEvent,orbitalWeather,orbitEffects} from '../src/climate.js'
import {stationFor} from '../src/energy.js'
import {regionalYield} from '../src/disasters.js'
import {emergencyPlan} from '../src/residents.js'
import {verifyCheckpoint} from '../src/history.js'

const reload=sim=>Multiverse.load({version:1,path:[],branches:[],...sim.snapshot()}).root
const terra=worldMeta(FIRST_SEED,0,2)
const close=(a,b,e=.000001)=>assert.ok(Math.abs(a-b)<e,a+' should be close to '+b)
const site=(lat,geo,b)=>regionAt(b,[Math.cos(lat*Math.PI/180),Math.sin(lat*Math.PI/180),0],geo)
const flat={sample:()=>({h:.01,f:.28,humid:0,med:.15})}

test('Temperature, precipitation and seasons depend on atmosphere, tilt, latitude, altitude and the sea',()=>{
  const c=climateOf(terra)
  close(c.mean,14.4,.5)
  close(c.tilt,23.44)
  assert.ok(c.vapour&&c.water>.65)
  const north=site(50,flat,c),south=site(-50,flat,c)
  const equator=site(0,flat,c),pole=site(89,flat,c)
  assert.ok(equator.baseline>pole.baseline+35)
  assert.ok(equator.rain>site(29,flat,c).rain)
  const hill=site(50,{sample:()=>({...flat.sample(),h:.051})},c)
  assert.ok(hill.elevation>3&&hill.baseline<north.baseline-15)
  const shadow=site(50,{sample:(x,y,z)=>({...flat.sample(),h:z<-.01?.061:.01})},c)
  assert.ok(shadow.lee>.24&&shadow.rain<north.rain)
  const coast=site(50,{sample:()=>({...flat.sample(),f:.001})},c)
  assert.ok(coast.variation<north.variation&&coast.moisture>north.moisture)
  assert.equal(seasonAt(c,c.year/4,north.lat),'Summer')
  assert.equal(seasonAt(c,c.year/4,south.lat),'Winter')
  close(weatherAt(north,c.year/4).annual,weatherAt(south,3*c.year/4).annual)
  assert.ok(weatherAt(north,c.year/4).annual>weatherAt(north,3*c.year/4).annual+18)
  assert.ok(regionalYield(north,1,1)>regionalYield(north,-1,1))
  assert.ok(Math.abs(regionalYield(hill,-1,13))<Math.abs(regionalYield(hill,-1,1)))
})
test('Airless rocks, hot inner planets, gas giants and ice worlds cannot generate terrestrial rain',()=>{
  for(const ix of [0,1,3,4,6,8,12]){
    const m=worldMeta(FIRST_SEED,0,ix),b=climateOf(m)
    const geo=new Geography(m,false),r=regionAt(b,geo.camp,geo)
    assert.equal(b.vapour,false,m.name)
    for(let t=0;t<250;t+=5){
      const q=weatherAt(r,t)
      assert.ok(Number.isFinite(q.temp)&&q.temp>=-273.15,m.name)
      assert.equal(q.rain+q.snow,0)
      const risks=Object.keys(exposure(r,t))
      assert.ok(!risks.some(k=>['cyclone','flood','wildfire','drought','blizzard'].includes(k)))
      if(!b.pressure&&!b.gas)assert.equal(q.wind,0)
    }
  }
  assert.equal(climateOf(worldMeta(FIRST_SEED,0,12)).pressure,0)
  assert.ok(climateOf(worldMeta(FIRST_SEED,0,1)).mean>400)
  assert.ok(climateOf(worldMeta(FIRST_SEED,0,8)).mean< -180)
  assert.ok(exposure(site(10,flat,climateOf(worldMeta(FIRST_SEED,0,3))),8).dust)
})
test('Founders start on viable worlds while nearby worlds and co-orbiting moons have distinct climates',()=>{
  const regimes=new Set()
  for(let n=0;n<50;n++){
    const seed=hash(89,n)
    for(const p of origins(seed)){
      const m=worldMeta(seed,p.home,p.ix),b=climateOf(m)
      regimes.add(b.regime)
      assert.ok(b.mean> -24&&b.mean<45&&b.pressure>.36&&b.water>0,p.world+' '+JSON.stringify(b))
      const geo=new Geography(m,false)
      assert.ok(Number.isFinite(weatherAt(regionAt(b,geo.camp,geo),64).temp))
      for(const ix of m.star.moons[m.ix])close(climateOf(worldMeta(seed,p.home,ix)).flux,b.flux)
    }
    const sun=starMeta(seed,n)
    for(let ix=0;ix<sun.total;ix++){
      const m=worldMeta(seed,n,ix),g=new Geography(m,false),b=climateOf(m)
      const r=regionAt(b,g.camp,g)
      const q=weatherAt(r,33)
      assert.ok([q.temp,q.wind,b.mean,b.day,b.tilt,b.flux,r.rain].every(Number.isFinite))
      assert.ok(q.temp>=-273.15&&r.moisture<=1&&r.moisture>=0)
    }
  }
  assert.ok(regimes.size>=4)
})
test('Cyclones require warm coasts away from the equator and water availability affects floods and wildfire spread',()=>{
  const c=climateOf(terra)
  const coastal={sample:()=>({...flat.sample(),f:.016})}
  const candidate=site(12,coastal,c)
  assert.ok(exposure(candidate,7).cyclone)
  for(const r of [site(0,coastal,c),site(56,coastal,c),site(12,flat,c),{...candidate,baseline:16}])assert.equal(exposure(r,7).cyclone,undefined)
  assert.equal(exposure({...candidate,moisture:.11},7).flood,undefined)
  assert.equal(exposure({...candidate,moisture:.95},7).wildfire,undefined)
  assert.ok(exposure({...candidate,baseline:-25},8).blizzard)
  assert.equal(exposure({...candidate,vegetation:false},7).wildfire,undefined)
})
test('A live flood displaces people, keeps fires out, sends crews and responds to a ward without rewriting history',()=>{
  const u=new Universe(FIRST_SEED),c=u.observer,w=c.worlds[0]
  u.step(475)
  const e=w.incident,s=c.settlements[e.city]
  assert.equal(e.kind,'flood')
  assert.ok(e.loss>=1&&e.displaced>0)
  assert.equal(emergencyPlan(w,s,u.t),'flood')
  assert.ok(localIncident(w,s,u.t))
  assert.equal(localIncident(w,c.settlements.find(t=>!e.towns.includes(t.serial??t.i)),u.t),null)
  assert.ok(s.hazardUntil>u.t)
  assert.ok(weatherAt(localRegion(u,w,s),u.t,e).rain>.8)
  assert.ok(c.settlements.filter(s=>e.towns.includes(s.serial??s.i)).flatMap(s=>s.scars||[]).every(d=>d.at!==u.t||d.fire<=u.t))
  assert.equal(c.settlements.reduce((n,s)=>n+s.people,0),w.pop)
  const grace=c.grace
  assert.ok(u.intervene('ward').ok)
  assert.equal(e.relieved,true)
  assert.equal(s.hazardUntil,u.t)
  assert.equal(emergencyPlan(w,s,u.t),'')
  assert.equal(w.protect,523)
  assert.ok(s.stores>=.94&&c.grace===grace+1)
  u.step(11)
  assert.equal(w.incident,undefined)
  const copy=reload(u)
  assert.deepEqual(copy.observer.settlements,c.settlements)
  assert.deepEqual(copy.observer.log,c.log)
  assert.equal(copy.getWorld(0,2).protect,w.protect)
})
test('Prior protection prevents natural damage without blocking divine destruction or changing the event draw',()=>{
  const u=new Universe(FIRST_SEED),w=u.getWorld(0,2)
  u.step(84)
  assert.ok(u.intervene('ward').ok)
  u.tick()
  assert.equal(w.incident.kind,'wildfire')
  assert.ok(w.incident.protected&&!w.incident.loss)
  assert.ok(u.intervene('fracture',{city:0,target:{i:0,kind:'lot',scale:.8}}).ok)
  assert.ok(u.observer.settlements[0].scars?.length)
  assert.equal(u.intervene('ward',{id:0,ix:12}).ok,false)
  assert.ok(u.intervene('shatter',{id:0,ix:12}).ok)
  assert.equal(spaceEvent(terra,225).kind,'eclipse')
  u.step(140)
  assert.equal(orbitalWeather(u,terra),null)
  assert.ok(!u.observer.log.some(e=>e.incident==='eclipse'))
})
test('Stellar weather crosses the system. Active stations ground arrivals and recover without aging the colony twice',()=>{
  const u=new Universe(FIRST_SEED)
  const c=u.civs[3],w=c.worlds[0],m=worldMeta(u.seed,w.id,w.ix)
  u.step(782)
  const warning=orbitalWeather(u,m,5)
  assert.equal(warning.kind,'cme')
  assert.equal(warning.at,787)
  assert.equal(c.station.grounded,false)
  u.step(5)
  const e=c.space.event
  assert.equal(e.kind,'cme')
  assert.equal(c.station.grounded,true)
  assert.equal(c.station.flights,0)
  assert.ok(c.grid.gridLoss>.1&&c.grid.travel<1)
  const edge=worldMeta(u.seed,w.id,m.star.count-1)
  const outer=spaceEvent(edge,u.t+6)
  assert.equal(outer.k,e.k)
  assert.ok(outer.at>e.at&&outer.level<e.level)
  assert.ok(u.intervene('survey',{id:w.id,ix:w.ix}).ok)
  const before=c.grid.power,capacity=c.grid.capacity
  assert.ok(u.intervene('ward',{id:w.id,ix:w.ix}).ok)
  assert.ok(c.station.flights>0&&!c.station.grounded)
  assert.equal(c.grid.gridLoss,0)
  assert.equal(c.grid.capacity,capacity)
  assert.ok(c.grid.power>before)
  assert.equal(orbitEffects(u,c,w,e).strain,0)
})
test('Risk is set at creation and replayed. Independent observations, nested universes and cache reads preserve events',()=>{
  const m=new Multiverse(FIRST_SEED,'normal','wild')
  const u=m.root
  u.step(450)
  const log=u.observer.log.filter(e=>e.weather)
  assert.ok(log.some(e=>e.type==='spaceWeather')&&log.some(e=>e.type==='weather'))
  const gentle=new Universe(FIRST_SEED,0,'normal',12,'gentle')
  gentle.step(450)
  assert.ok(log.length>gentle.observer.log.filter(e=>e.weather).length)
  assert.throws(()=>new Universe(123,0,'normal',12,'none'))
  assert.throws(()=>Universe.restore(123,4,[],0,undefined,undefined,null,'normal',5))
  const save=u.snapshot(),object=structuredClone(u)
  const checkpoint=verifyCheckpoint(save,object)
  assert.ok(checkpoint)
  assert.equal(verifyCheckpoint({...save,risk:'gentle'},object),null)
  assert.equal(Multiverse.load(m.save()).root.risk,'wild')
  for(let j=0;j<100;j++){
    const w=u.observer.worlds[0]
    const s=u.observer.settlements[j%u.observer.settlements.length]
    const r=localRegion(u,w,s)
    weatherAt(r,u.t,localIncident(w,s,u.t))
    orbitalWeather(u,terra)
    u.tick()
    checkpoint.tick()
  }
  assert.deepEqual(u.observer.log,checkpoint.observer.log)
  assert.deepEqual(u.observer.settlements,checkpoint.observer.settlements)
  u.step(310)
  assert.ok(m.enter(0))
  assert.equal(m.active.risk,'wild')
  assert.equal(Multiverse.load(m.save()).active.risk,'wild')
})
test('Existing saves enable new weather after their recorded history. Scheduled colony incidents survive replay',()=>{
  const u=new Universe(FIRST_SEED,0,'normal',12,'normal',160)
  u.step(160)
  assert.equal(u.observer.log.some(e=>e.weather),false)
  assert.ok(u.intervene('guide',{id:0,ix:12}).ok)
  const colony=u.getWorld(0,12)
  const at=Array.from(u.climateWheel).find(([t,entries])=>entries.includes(colony))[0]
  u.step(at-u.t)
  const e=colony.incident
  assert.ok(e&&['impact','quake'].includes(e.kind))
  const c=u.observer,copy=reload(u)
  assert.deepEqual(copy.getWorld(0,12).incident,e)
  assert.equal(colonyTowns(u.seed,colony,u.t)[0].name,e.name)
  assert.equal(stationFor(u,c,colony)?.count,stationFor(copy,copy.observer,copy.getWorld(0,12))?.count)
  u.step(22)
  assert.equal(colony.incident,undefined)
})
