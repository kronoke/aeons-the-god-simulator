import {TAU,rand,hash,clamp,mix,smooth,unit,worldMeta} from './core.js'
import {Geography} from './geography.js'

// This is a game model, not a forecast. Distances are AU, pressure bar,
// incident flux relative to Earth, air temperatures Celsius and wind km/h.
// Values for non-solar systems are seeded design parameters.
// Albedo, greenhouse warming, pressure, surface water and tectonic activity.
const worlds={
  garden:[.3,33,1,.68,.55],tidal:[.28,33,1.18,.87,.47],
  rose:[.285,34,1.09,.65,.39],autumn:[.335,32,1.04,.53,.53],
  amethyst:[.32,35,1.01,.54,.56],alpine:[.36,32,.88,.48,.72],
  ochre:[.31,39,.78,.145,.3],glacial:[.49,28,.84,.48,.36],
  basalt:[.14,0,0,0,.29],volcanic:[.39,138,4.3,.008,.93]
}
const solar=[
  [.09,0,0,0,.15,.034],[.75,502,92,0,.69,2.64],[.3,33,1,.71,.61,23.44],
  [.25,5,.006,.01,.3,25.2],[.34,0,0,0,0,3.13],[.34,0,0,0,0,26.7],
  [.3,0,0,0,0,82.2],[.29,0,0,0,0,28.32],[.61,0,.00001,0,.19,57],
  [.54,0,0,0,.11,21],[.62,0,0,0,.12,23],[.78,0,0,0,.09,44],
  [.12,0,0,0,.14,1.54]
]
const profiles=new WeakMap()
export const climateOf=m=>{
  let c=profiles.get(m)
  if(c)return c
  const {star,k,gas,moon}=m
  const flux=star.luminosity/(m.au*m.au)
  const rock=m.biome==='basalt',ice=m.biome==='glacial'
  const template=star.sol&&solar[m.ix]
  const base=template||worlds[m.biome]||[.34,0,0,0,0]
  const bare=moon&&!template&&m.radius<2350&&m.name!=='Titan'
  const albedo=clamp(base[0]+(template?0:(rand(k,531)-.5)*.056),.06,.84)
  const pressure=gas?null:template?base[2]:m.name==='Titan'&&star.sol?1.47:bare?0:
    base[2]*(.77+rand(k,543)*.46)*(flux<.07?.024:1)
  const tilt=template?base[5]:4+rand(k,812)**1.57*47
  const axis=tilt*TAU/360
  const greenhouse=gas||!pressure?0:template?base[1]:base[1]*(.9+rand(k,449)*.2)*clamp(pressure/.43,.04,1)
  const equilibrium=278.3*Math.max(.000001,flux*(1-albedo))**.25
  const cloudHeat=gas?(star.sol?[0,0,0,0,100,80,29,52][m.ix]:48+rand(k,858)*75):0
  const tide=moon&&m.biome==='volcanic'?16+rand(k,636)*26:0
  const mean=(gas?(equilibrium**4+cloudHeat**4)**.25:equilibrium+greenhouse+tide)-273.15
  const water=gas||pressure<.0062||mean< -55||mean>79?0:clamp(base[3]*(template?1:.84+rand(k,116)*.3))
  const vapour=water>0&&pressure>.035
  const frozen=!gas&&(ice||mean< -9)
  const tiltWave=clamp(25*Math.sin(axis)*(.77+.46*(1-water))/Math.sqrt(clamp(pressure,.25,2)),0,37)
  const poleDrop=gas?11:!pressure?68:clamp(49-9*water-6*Math.log(Math.max(.05,pressure)),9,62)
  const gravity=gas?null:m.radius/6371*(template?m.ix===12?.6:1:.74+.46*rand(k,219))
  const lapse=gas||pressure<.06?0:clamp(6.25*gravity,.5,10)
  const tectonics=gas?0:clamp((template?base[4]:base[4]*(.43+rand(k,511)*.92))+(moon&&m.biome==='volcanic'?.28:0))
  const field=gas?.87:pressure===0?.016:m.star.sol&&m.ix===2?.73:clamp(rand(k,432)*.66+tectonics*.39)
  const shelter=!gas&&(pressure<.39||pressure>2.6||mean< -29||mean>48||rock)
  const day=star.sol&&m.ix===2?0:rand(k,691)
  const orbital=Math.sqrt(m.au**3/star.luminosity**(1/3.5))
  const year=clamp(Math.round(30*orbital**.36),16,94)
  const regime=gas?'Giant cloud bands':!pressure?'Airless':mean>105?'Scorching':mean< -54?'Deep freeze':
    pressure<.045?'Thin atmosphere':mean< -7?'Icebound':water<.2?'Drylands':water>.77?'Oceanic':mean>23?'Tropical':mean<8?'Cool temperate':'Temperate'
  c={mean,tilt,axis,pressure,water,vapour,tectonics,field,shelter,year,day,orbital,flux,albedo,greenhouse,lapse,gravity,tiltWave,poleDrop,regime,frozen,gas,k}
  profiles.set(m,c)
  return c
}
const seasons=['Spring','Summer','Autumn','Winter']
export const declination=(c,t)=>Math.sin((c.day+t/c.year)*TAU)
export function seasonAt(c,t,lat){
  if(!c.pressure&&!c.gas)return 'Solar cycle'
  if(c.tilt<2)return 'Little seasonality'
  return seasons[(Math.floor((c.day+t/c.year+.125)*4)+(lat<0?2:0))%4]
}
// A planted field, an alpine ridge and a sheltered inlet on the same globe
// do not share a weather report. Land heights are exaggerated in the mesh.
export function regionAt(c,p,geo){
  const y=clamp(p[1],-1,1),lat=Math.asin(y)*360/TAU,abs=Math.abs(lat)
  const sample=c.gas?{h:0,f:0,humid:0,med:0}:geo.sample(...p)
  const elevation=clamp((sample.h-.01)*78,0,8.2)
  const coast=c.water?1-smooth(.012,.196,sample.f):0
  const ocean=sample.f<0&&c.vapour
  const heightLoss=elevation*c.lapse
  const baseline=c.mean+c.poleDrop*(1/3-y*y)-heightLoss
  const variation=c.tiltWave*(.12+1.82*Math.abs(y)**.89)*(1-.53*coast)
  const rainBelt=.25*Math.exp(-((abs/14)**2))+.105*Math.exp(-(((abs-51)/17)**2))-.183*Math.exp(-(((abs-29)/11)**2))
  const upwind=c.vapour?geo.sample(...unit(p[0]+p[2]*.031,y,p[2]-p[0]*.031)).h:0
  const lee=c.vapour?clamp((upwind-sample.h)*15,0,.35):0
  const moisture=c.vapour?clamp(c.water*.76+coast*.18+sample.humid*.32+sample.med*.19+rainBelt-lee,.038,.99):0
  const rain=c.vapour?Math.round(56+2580*moisture**1.95*clamp((baseline+20)/34,.15,1.23)):0
  const fault=clamp(c.tectonics*(.6+.4*Math.abs(sample.med)+.41*elevation))
  const vegetation=c.vapour&&baseline> -18&&baseline<46
  const zone=c.gas?abs>65?'Polar vortex':'Cloud belt':!c.pressure?'Airless rock':baseline< -37?'Frozen waste':
    !c.vapour?c.regime:ocean?'Open ocean':elevation>2.4?'Alpine':baseline+variation<1?'Permanent ice':
    baseline+variation<9?'Tundra':rain<220?'Desert':rain<485?'Steppe':baseline-variation>18?rain>1420?'Rainforest':'Savanna':
    baseline<6?'Boreal forest':coast>.52?'Maritime':variation>14?'Continental':'Temperate'
  return {c,p,y,lat,abs,elevation,baseline,variation,moisture,rain,coast,ocean,fault,vegetation,zone,lee,
    key:hash(c.k,Math.round(p[0]*1e4),Math.round(p[1]*1e4),Math.round(p[2]*1e4))}
}
export function weatherAt(r,t,incident=null){
  const {c,lat,abs,baseline,variation,key}=r
  const phase=declination(c,t)
  const season=abs<9&&c.vapour&&c.tilt<32?(r.moisture+.13*phase*Math.sign(lat)>.61?'Wet season':'Dry season'):seasonAt(c,t,lat)
  const annual=baseline+variation*phase*(lat<0?-1:1)
  const frame=Math.floor(t/3),s=smooth(0,1,t/3-frame)
  const noise=n=>mix(rand(key,n,frame),rand(key,n,frame+1),s)
  const damp=c.vapour?clamp(r.moisture+.13*phase*Math.sign(lat)+.45*(noise(32)-.5)):0
  const wet=c.vapour&&noise(12)<.04+.67*damp**1.26
  let temp=annual+(noise(14)-.5)*(c.gas?4:!c.pressure?0:8+5*(1-damp))
  let rain=wet?clamp(.2+1.69*damp-.83*noise(5)):0
  let wind=!c.pressure&&!c.gas?0:(c.gas?160+noise(123)*680:3+Math.max(0,1-c.pressure)*15+noise(25)**1.81*31+rain*18)
  let dust=0,smoke=0
  const kind=incident?.kind,level=incident?.level||0
  if(kind==='blizzard'){temp=Math.min(-3,temp-7);rain=1;wind=51+level*67}
  if(kind==='cyclone'||kind==='flood'||kind==='landslide'){rain=.81+.19*level;wind=kind==='cyclone'?104+139*level:32+34*level}
  if(kind==='drought'||kind==='wildfire'||kind==='heat'){rain=0;temp+=6+9*level}
  if(kind==='dust'){dust=level;wind=49+level*79;rain=0}
  if(kind==='eruption'||kind==='wildfire')smoke=level
  const snow=temp<=0?rain:0
  if(snow)rain=0
  const condition=kind?hazardNames[kind]:c.gas?wind>486?'Cyclonic winds':'Jet streams':!c.pressure?'Vacuum':
    snow>.65?'Heavy snow':snow?'Snowfall':rain>.68?'Heavy rain':rain?'Rain showers':wind>38?'Gusty':damp>.74?'Cloudy':temp>38?'Hot':temp<-8?'Frost':'Clear'
  return {temp,wind:Math.round(wind),rain,snow,dust,smoke,damp,season,condition,annual,kind,level}
}
export const hazardNames={
  cyclone:'Tropical cyclone',flood:'Flood',landslide:'Landslide',blizzard:'Blizzard',heat:'Heat wave',
  drought:'Drought',wildfire:'Wildfire',dust:'Dust storm',quake:'Earthquake',eruption:'Volcanic eruption',impact:'Meteorite impact',
  flare:'Stellar flare',cme:'Magnetic storm',shower:'Meteor shower',eclipse:'Solar eclipse',comet:'Comet passage',burst:'Stellar outburst'
}
export const hazardIcons={cyclone:'cyclone',flood:'rain',landslide:'layers',blizzard:'snow',heat:'sun',drought:'dry',wildfire:'flame',dust:'wind',quake:'quake',eruption:'flame',impact:'meteor',flare:'sun',cme:'zap',shower:'meteor',eclipse:'eclipse',comet:'meteor',burst:'spark'}
const contexts=new WeakMap()
export const dropClimateContext=w=>contexts.delete(w)
export function climateContext(u,w,full=w.home){
  let ctx=contexts.get(w)
  if(ctx&&(!full||ctx.geo.sites.length))return ctx
  const meta=worldMeta(u.seed,w.id,w.ix)
  const geo=new Geography(meta,full)
  ctx={meta,base:climateOf(meta),geo,regions:new Map()}
  contexts.set(w,ctx)
  return ctx
}
export function localRegion(u,w,i=0,viewGeo=null,viewPoint=null){
  const idx=typeof i==='number'?i:i.i
  const serial=w.home?idx:typeof i==='number'?i:i.serial??i.i
  const city=w.home?u.civs[w.owner].sites?.[idx]:null
  if(viewGeo&&viewPoint)return regionAt(climateOf(viewGeo.meta),viewPoint,viewGeo)
  const ctx=climateContext(u,w,serial!==0&&!city)
  const point=city||(serial===0?ctx.geo.camp:ctx.geo.sites[serial])
  let r=ctx.regions.get(serial)
  if(!r||r.p!==point){r=regionAt(ctx.base,point,ctx.geo);ctx.regions.set(serial,r)}
  return r
}
export const activeIncident=(w,t)=>w?.incident?.until>t?w.incident:null
export function localIncident(w,s,t){
  const e=activeIncident(w,t)
  return s&&e?.towns.includes(s.serial??s.i)?e:null
}


export const riskLabels={gentle:'Gentle',normal:'Natural',wild:'Volatile'}
export const intensityFor=value=>({gentle:.42,normal:1,wild:1.43}[value]||1)
export const exposure=(region,t)=>{
  const w=weatherAt(region,t)
  const {c,coast,moisture,abs,elevation,vegetation,fault}=region
  const warmSea=w.annual+c.lapse*elevation
  const risk={}
  // A severe event needs both the right terrain and plausible weather.
  if(c.gas)return risk
  if(c.vapour){
    if(c.water>.23&&warmSea>=26.5&&abs>=5&&abs<=34&&coast>.13&&moisture>.32)risk.cyclone=coast*(warmSea>28?1.15:.71)
    if(w.annual>3&&moisture>.42&&elevation<1.35)risk.flood=.19+moisture*.45+coast*.46
    if(w.annual>1&&moisture>.39&&elevation>.98)risk.landslide=.24+moisture*.44
    if(w.annual<=1.5&&moisture>.1)risk.blizzard=.46+moisture*.43
    if(vegetation&&w.annual>13&&moisture<.66)risk.drought=.82-.54*moisture
    if(vegetation&&w.annual>14&&moisture<.7&&w.damp<.56&&w.wind>=8)risk.wildfire=.33+(1-w.damp)*.57
    if(w.annual>22)risk.heat=.21+clamp((w.annual-22)/24)*.43
  }
  if(c.pressure>.002&&c.pressure<3&&(c.water<.18||moisture<.24)&&c.mean> -82)risk.dust=.73
  if(c.tectonics>.055)risk.quake=.09+fault*.6
  if(c.tectonics>.54&&fault>.38)risk.eruption=.12+.53*fault
  risk.impact=c.pressure<.1?.38:.019
  return risk
}
export function eventChoice(r,t,k){
  const entries=Object.entries(exposure(r,t))
  let n=rand(k,528)*entries.reduce((s,[kind,w])=>s+w,0)
  for(const [kind,weight] of entries)if((n-=weight)<=0)return kind
  return entries.at(-1)?.[0]
}
// Stellar wind is shared by a system. Plasma reaches outer orbits later.
// A comet's stream or an eclipse has its own phase around an individual body.
export function stellarWindow(star,t,risk='normal'){
  const pace=risk==='wild'?.64:risk==='gentle'?1.34:1
  const period=Math.floor((143-star.activity*61)*pace)
  const phase=17+hash(star.weatherKey,33)%Math.max(1,period-37)
  const cycle=Math.floor((t-phase)/period)
  const at=phase+cycle*period
  const k=hash(star.weatherKey,cycle,400)
  const kind=(cycle+hash(star.weatherKey,329))%5===0?'burst':k%3===0?'flare':'cme'
  const level=clamp((.24+.48*star.activity+.42*rand(k,96))*intensityFor(risk),.09,1)
  return {at,until:at+(kind==='flare'?5:kind==='burst'?7:9),kind,k,level}
}
export function spaceEvent(m,t,risk='normal',lookAhead=0){
  const {star,k}=m
  const e=stellarWindow(star,t+lookAhead,risk)
  const travel=e.kind==='cme'?Math.min(6,Math.round(Math.sqrt(m.au))):0
  if(e.at>=0&&e.at+travel<=t+lookAhead&&t<e.until+travel){
    const base=climateOf(m)
    const flux=clamp(Math.sqrt(base.flux),.18,1.3)
    const shielding=1-base.field*.32
    const level=e.kind==='burst'?.14:clamp(e.level*flux*shielding,.04,1)
    return {...e,at:e.at+travel,until:e.until+travel,level}
  }
  const period=risk==='wild'?38:risk==='gentle'?99:64
  const phase=5+hash(k,725)%(period-8)
  const cycle=Math.floor((t+lookAhead-phase)/period)
  const at=phase+cycle*period
  if(at<0||at+8<=t)return null
  const canEclipse=!m.moon&&m.star.moons[m.ix].length>0
  const slot=(hash(k,39)+cycle)%5
  const kind=canEclipse&&slot===2?'eclipse':slot===3?'comet':'shower'
  const until=at+(kind==='eclipse'?3:7)
  if(t>=until)return null
  return {at,until,kind,k:hash(k,cycle,607),level:clamp((.24+rand(k,cycle,31)*.71)*intensityFor(risk))}
}
// A shattered moon cannot eclipse its former parent. Survey-only systems
// have no entries in the persistent universe's destruction register.
export function orbitalWeather(u,m,lookAhead=0,live=true){
  if(u.ended||u.t+lookAhead<=u.weatherSince)return null
  const e=spaceEvent(m,u.t,u.risk,lookAhead)
  if(!e||e.until<=u.weatherSince)return null
  if(e.kind==='eclipse'&&live&&m.star.moons[m.ix].every(ix=>u.lost(m.id,ix)))return null
  return e
}
export function orbitEffects(u,c,w,event){
  const shield=w.protect>u.t
  const age=c.age
  const defense=clamp((age-11)*.042+(c.gov.priority==='transit'?.12:0)+(c.grid.k>=2?.10:0),0,.48)
  const strain=event&&!shield?(event.kind==='cme'?event.level:event.kind==='flare'?.77*event.level:event.kind==='shower'?.28*event.level:event.kind==='eclipse'?.07:0)*(1-defense):0
  return {event,strain,shield,grounded:strain>=.55}
}
export const weatherIcon=w=>hazardIcons[w.kind]||(w.snow?'snow':w.rain?'rain':w.condition==='Cloudy'?'cloud':w.wind>37?'wind':'sun')
export const degree=temp=>Math.round(temp)+'°C'
