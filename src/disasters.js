import {clamp,hash,rand,dot,worldMeta,quantity} from './core.js'
import {damageTown,putOut,restoreWork} from './damage.js'
import {disruptOrbit,relief,stabilizeGrid} from './energy.js'
import {dropClimateContext,climateContext,localRegion,declination,orbitalWeather,eventChoice,intensityFor,orbitEffects,hazardNames,activeIncident} from './climate.js'

// The simulation, never a camera or an animation clock, starts an incident.
// At cosmic scale use a sparse calendar for colony-wide emergencies, with
// weather sampled from the same functions on every inhabited planet.
const disasterScale={cyclone:.85,eruption:.96,quake:.88,wildfire:.74,impact:.94,flood:.51,landslide:.63,blizzard:.28,dust:.27,heat:0,drought:0}
const hunger={cyclone:.31,eruption:.41,quake:.21,wildfire:.58,impact:.39,flood:.48,landslide:.32,blizzard:.34,dust:.29,heat:.31,drought:.64}
const fiery=new Set(['eruption','impact','wildfire'])
const dry=new Set(['drought','heat','wildfire'])
export function scheduleColony(u,w){
  if(w.home)return
  const k=hash(u.seed,w.id,w.ix,w.t,u.t,992)
  const n=u.risk==='wild'?490:u.risk==='gentle'?1550:955
  const at=Math.max(u.weatherSince,u.t)+Math.floor(n*(u.t===w.t?.18:.64))+k%n
  if(!u.climateWheel.has(at))u.climateWheel.set(at,[])
  u.climateWheel.get(at).push(w)
}
function incidentAt(u,c,w,towns,k,forced=null,scale=null){
  if(!towns.length)return
  const t=u.t,idx=w.home?hash(k,41)%towns.length:0
  const town=towns[idx]
  const r=localRegion(u,w,town)
  const kind=forced||eventChoice(r,t,k)
  if(!kind)return
  const level=scale??clamp((.22+.82*rand(k,81))*intensityFor(u.risk),.11,1)
  const radius=(.13+.37*level)*(kind==='impact'||kind==='quake'||kind==='landslide'?.44:1)
  const length=kind==='drought'?21:kind==='heat'?13:kind==='quake'||kind==='impact'?5:10
  const e={at:t,until:t+length,id:w.id,ix:w.ix,city:idx,anchor:town.serial??idx,
    kind,level,radius,k,point:r.p,towns:[],name:town.name,impacted:0,displaced:0,loss:0,protected:w.protect>t}
  // Governance, building codes and public works all affect resilience.
  const services=clamp(.079+c.age*.017+c.gov.trust*.089+(c.gov.priority==='shelter'?.21:0)+(c.blessed>t?.16:0),.05,.71)
  for(const s of towns){
    if(s!==town&&!w.home)break
    const center=s===town?r.p:localRegion(u,w,s).p
    const distance=Math.sqrt(Math.max(0,2-2*dot(r.p,center)))
    if(distance>radius)continue
    if(s!==town){
      const q=localRegion(u,w,s)
      if(kind==='flood'&&q.elevation>1.45||kind==='wildfire'&&(!q.vegetation||q.moisture>.71)||kind==='blizzard'&&q.baseline-q.variation>3)continue
    }
    const serial=s.serial??s.i
    const mitigation=e.protected?1:clamp(services+(s.outskirts>6?.07:0),0,.8)
    const effect=level*(1-.74*distance/radius)*(1-mitigation)
    e.towns.push(serial)
    e.impacted+=s.people
    if(effect<=0)continue
    let damage=0
    const strength=effect*disasterScale[kind]
    if(strength>.061&&s.built){
      damage=damageTown(s,t,strength,hash(k,serial))
      // A flooded basement or a cracked wall must not catch fire from water.
      if(!fiery.has(kind))for(const scar of s.scars||[])if(scar.at===t)scar.fire=t
    }
    e.loss+=damage
    if(w.home){
      s.stores=clamp(s.stores*(1-effect*hunger[kind]),.05,1.16)
      s.stress=effect;s.dry=effect*hunger[kind];s.hazardUntil=e.until
      if(damage&&s.people>5&&towns.length>1){
        const next=towns[(s.i+1+hash(k,serial,181)%(towns.length-1))%towns.length]
        const displaced=Math.min(s.people-1,Math.floor(s.people*strength*.052))
        s.people-=displaced;next.people+=displaced
        const shift=s.weight*strength*.07
        s.weight-=shift;next.weight+=shift
        e.displaced+=displaced
      }
    }else if(damage){
      w.damage??={};w.damage[serial]={scars:s.scars||[]}
      c.recoveries.add(w)
    }
  }
  // Meteorite encounters can strike both the surface and the local port.
  if(kind==='impact'&&!e.protected&&level>.55&&c.age>=12){
    const hit=disruptOrbit(u,c,w,.45*level,k,'ship',-1)
    e.debris=hit.ships+hit.modules
  }
  w.incident=e
  if(w.home){
    c.disturbed=Math.max(c.disturbed||0,t+length+46)
    const message=hazardNames[kind]+' near '+town.name+'. '+(e.protected?'A divine ward protects the region.':
      (e.loss?e.loss+(e.loss===1?' lot needs':' lots need')+' repairs. ':'')+(e.displaced?quantity(e.displaced,'resident seeks shelter.','residents seek shelter.'):dry.has(kind)?'Harvests are at risk.':'Emergency crews respond.'))
    u.record(c,15,message,{id:w.id,ix:w.ix,city:idx,name:town.name,weather:true,incident:kind})
    u.changed++
  }else{
    // Release old colony incident details after they pass. Physical damage
    // has its own address and repair queue and lasts independently.
    const end=e.until
    if(!u.expire.has(end))u.expire.set(end,[])
    u.expire.get(end).push(w)
  }
  return e
}
export function colonyWeather(u,listFor){
  const t=u.t
  const expired=u.expire.get(t)
  if(expired){
    for(const w of expired)if(!w.home&&w.incident?.until<=t)delete w.incident
    u.expire.delete(t)
  }
  const pending=u.climateWheel.get(t)
  if(!pending)return
  u.climateWheel.delete(t)
  for(const w of pending){
    if(w.home||u.getWorld(w.id,w.ix)!==w)continue
    const c=u.civs[w.owner],k=hash(u.seed,w.id,w.ix,t,65)
    if(w.pop>=4&&!(w.recover>t)){
      incidentAt(u,c,w,listFor(u.seed,w,t,true),k)
      dropClimateContext(w)
    }
    scheduleColony(u,w)
  }
}
export function regionalYield(r,phase,age){
  const temp=r.baseline+r.variation*phase*Math.sign(r.lat)
  const growing=clamp(1-Math.abs(temp-21)/41,.07,1)
  const water=clamp(1-Math.abs(r.rain-1050)/1950,.16,1)
  const adaptation=age>=12?.17:age>=9?.44:age>=5?.72:1
  return ((growing*.59+water*.41)-.73)*.177*adaptation
}
export function climateDay(u,c){
  const t=u.t,w=c.worlds[0]
  const ctx=climateContext(u,w,false)
  c.season=declination(ctx.base,t)
  if(w.incident?.until===t){
    if(!w.incident.protected)u.record(c,15,hazardNames[w.incident.kind]+' passes near '+w.incident.name+'.',{id:w.id,ix:w.ix,weather:true})
    delete w.incident
    u.changed++
  }
  const frequency=u.risk==='wild'?39:u.risk==='gentle'?138:78
  const phase=hash(ctx.meta.k,46)%(frequency-19)+16
  if(t>=40&&(t+phase)%frequency===0&&c.settlements.length){
    incidentAt(u,c,w,c.settlements,hash(ctx.meta.k,448,t))
  }
  const sky=orbitalWeather(u,ctx.meta)
  const prev=c.space
  const effects=orbitEffects(u,c,w,sky)
  c.space=effects
  if(sky?.at===t){
    const orbital=c.age>=12&&!effects.shield
    let impacted=0
    if(orbital&&sky.kind==='shower'&&sky.level>.72){
      const hit=disruptOrbit(u,c,w,clamp(.49*sky.level-.023*(c.age-12),.13,.54),sky.k,'ship',-1)
      impacted=hit.modules+hit.ships
    }
    const note=effects.shield?'The ward holds.':impacted?'Debris damages '+impacted+' orbital assets.':
      orbital&&effects.grounded?'Shuttles are grounded.':sky.kind==='cme'?'Charged particles light up the sky.':
      sky.kind==='eclipse'?'Sunlight dims.':sky.kind==='comet'?'A long tail crosses the sky.':
      sky.kind==='burst'?'A distant star brightens.':sky.kind==='flare'?'Radiation increases.':'Meteors streak overhead.'
    u.record(c,16,hazardNames[sky.kind]+' above '+ctx.meta.name+'. '+note,{id:w.id,ix:w.ix,weather:true,sky:true,incident:sky.kind})
    u.changed++
  }
  if(prev?.grounded&&!effects.grounded&&c.age>=12)u.record(c,16,'The skies clear. Crews can resume orbital flights.',{id:w.id,ix:w.ix,weather:true,sky:true})
}
export function grantWard(u,c,w,listFor){
  const t=u.t
  w.protect=t+48
  const e=activeIncident(w,t)
  if(e){e.protected=true;e.relieved=true}
  const towns=w.home?c.settlements:listFor(u.seed,w,t)
  for(const s of towns){
    putOut(s,t);restoreWork(s,t,2.1)
    if(w.home){s.hazardUntil=t;s.rebuild=t+18;s.stores=Math.max(.94,s.stores);s.frost=0;s.shock=0}
  }
  if(w.home){
    c.space=orbitEffects(u,c,w,orbitalWeather(u,worldMeta(u.seed,w.id,w.ix)))
    stabilizeGrid(c)
    c.disturbed=t+66
  }
  relief(u,c,w,2.3)
  return 'A ward shields '+worldMeta(u.seed,w.id,w.ix).name+' and its orbit for 48 turns.'
}
