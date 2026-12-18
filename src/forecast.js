import {worldMeta,starMeta,STARS,format,short,yearAt} from './core.js'
import {Geography} from './geography.js'
import {climateOf,regionAt,localIncident,activeIncident,weatherAt,orbitalWeather,weatherIcon,hazardNames,hazardIcons,degree,exposure,riskLabels,orbitEffects} from './climate.js'
import {icon} from './icons.js'

const stories={
  flood:'High water cuts off streets and washes out fields. Drainage and public works limit the losses.',
  cyclone:'A rotating storm has drawn heat from warm seas. Strong winds damage buildings and slow deliveries.',
  landslide:'A saturated slope has given way. Roads and buildings below it need repairs.',
  wildfire:'Wind is carrying fire through dry vegetation. Healing rain helps crews extinguish local fires.',
  heat:'Intense heat lowers harvests and makes outdoor work harder.',
  drought:'Water reserves are running low. Food deliveries and irrigation help households through the dry season.',
  quake:'The ground has shifted. Inspect damaged structures and interrupted roads in Districts.',
  eruption:'A volcanic vent is ejecting ash. Hot debris can ignite buildings far from the vent.',
  impact:'A space rock reached the surface. Fragments can also damage infrastructure in orbit.',
  blizzard:'Heavy snow and strong winds slow construction and interrupt food supplies.',
  dust:'Wind lifts loose particles, reducing visibility and delaying deliveries.',
  flare:'A burst of stellar radiation interferes with electronics, power transmission and orbital traffic.',
  cme:'A plasma cloud is passing through the system. Strong disturbances can interrupt power and close the docks.',
  eclipse:'A moon briefly blocks the sun. Solar power is reduced until it passes.',
  shower:'The world is crossing a debris stream. Small pieces make bright streaks in the atmosphere. Larger fragments can strike spacecraft.',
  comet:'A comet sweeps through this system, leaving a bright trail in the sky.',
  burst:'A distant star has brightened. The light is visible across this entire system.'
}
const inTurns=n=>n+' turn'+(n!==1?'s':'')
const detail=(name,v)=>'<div class="climData"><span>'+name+'</span><b>'+v+'</b></div>'
const segment=s=>'<div class="caps blockHead">'+s+'</div>'
const btn=(symbol,title,data)=>'<button class="wideBtn" '+data+'>'+icon(symbol,17)+'<span>'+title+'</span>'+icon('forward',14)+'</button>'
const badge=(e)=>'<b>'+icon(hazardIcons[e.kind]||'wind',19)+hazardNames[e.kind]+'</b>'
const fmt=(n,digits=1)=>n.toLocaleString('en-US',{maximumFractionDigits:digits})
const coordinate=(v,dir)=>fmt(Math.abs(v))+'° '+dir[+(v<0)]
export function forecast(a){
  const v=a.view,u=a.u
  if(u.ended)return null
  const target=v.flight?.target||v.remote
  if(target&&target.ix<0)return null
  const seed=target?target.sysSeed:u.seed
  const id=target?.id??v.id
  const ix=target?.ix??(v.mode===1&&Number.isInteger(v.nav.track)&&v.object.points.some(p=>p.n.ix===v.nav.track)?v.nav.track:v.ix)
  const live=!target||target.mapped
  if(live&&u.lost(id,ix))return null
  const current=!v.flight&&!v.mode
  const planet=current?v.object:null
  const m=planet?.meta||target?.m||worldMeta(seed,id,ix)
  const w=live?u.getWorld(id,ix):null
  const c=w&&u.canSee(w.owner)?u.civs[w.owner]:null
  const i=v.detail&&current?v.detail.townIndex:planet?.focus||0
  const selected=planet?.settlements?.[i]
  const survey=!!planet&&!v.detail&&!v.station&&(!selected||planet.weather.layer>0)
  const s=survey?null:selected
  const {pitch,yaw}=v.nav
  const p=survey?[-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)]:planet?.sites[i]||null
  const geo=planet?.geo||new Geography(m,false)
  const center=p||geo.camp
  const b=climateOf(m)
  const region=regionAt(b,center,geo)
  const event=c?activeIncident(w,u.t):null
  const nearby=event&&survey&&Math.hypot(...event.point.map((x,i)=>x-p[i]))<=event.radius
  const worldWeather=s?localIncident(w,s,u.t):nearby?event:null
  const sky=orbitalWeather(u,m,0,live)
  const next=sky?null:orbitalWeather(u,m,5,live)
  const local=weatherAt(region,u.t+a.clock.fraction,worldWeather)
  const effects=c?orbitEffects(u,c,w,sky):null
  return {m,b,w,c,s,i,survey,map:planet?.weather.layer,geo,center,region,local,sky,next,event,effects,current,live,worldWeather}
}
export function conditionChip(r,t){
  const {s,local,sky,event,w,next}=r
  const big=event||sky||next
  const ico=big?hazardIcons[big.kind]:weatherIcon(local)
  const line=event?hazardNames[event.kind]:sky?hazardNames[sky.kind]:next?hazardNames[next.kind]+' in '+inTurns(next.at-t):local.condition
  const layer=r.current&&r.survey&&r.map
  const flag=event||r.effects?.grounded?' active':sky||next?' cosmic':''
  const where=event&&!r.worldWeather?' · '+event.name:null
  const info=where?'<span>'+line+where+'</span>':'<span>'+(layer?(layer===1?'Heat':'Moisture')+' · ':'')+line+'</span><b>'+degree(local.temp)+'</b>'
  return '<span class="climIcon'+flag+'">'+icon(ico||'cloud',17)+'</span>'+info+(w?.protect>t?icon('shield',14):'')
}
function almanacRow(u,m,moon=false,destination=null){
  const live=!destination||destination.mapped
  const b=climateOf(m),w=live?u.getWorld(m.id,m.ix):null
  const e=w&&u.canSee(w.owner)?activeIncident(w,u.t):null
  const current=orbitalWeather(u,m,0,live)
  const q=e||current||orbitalWeather(u,m,5,live)
  const target=destination?'data-flight-world="'+m.ix+'"':'data-forecast="'+m.id+','+m.ix+'"'
  const ico=q?hazardIcons[q.kind]:b.mean< -20?'snow':b.mean>50?'sun':moon?'orbit':'planet'
  const status=q?hazardNames[q.kind]+(q.at>u.t?' in '+inTurns(q.at-u.t):''):b.regime
  return '<button class="almanacRow'+(moon?' moon':'')+(q?' alerted':'')+'" '+target+'>'+
    icon(ico,18)+'<span><b>'+m.name+'</b><small>'+status+'</small></span><strong>'+degree(b.mean)+'</strong>'+icon('forward',12)+'</button>'
}
export function skyIndex(a){
  const {u,view:v}=a
  const destination=v.flight?.target||v.remote
  if(!v.flight&&v.mode===1||destination?.s>=0){
    const id=destination?.id??v.id,seed=destination?.sysSeed??u.seed
    const live=!destination||destination.mapped
    const m=destination?.star||starMeta(seed,id)
    const present=ix=>!live||!u.lost(id,ix)
    let h=detail('Stellar luminosity',m.luminosity.toFixed(2)+' × Sol')+detail('Stellar activity',m.activity>.69?'High':m.activity>.34?'Moderate':'Low')
    const alerts=[]
    for(let i=0;i<m.total;i++){
      if(!present(i))continue
      const x=worldMeta(seed,id,i),e=orbitalWeather(u,x,0,live)
      if(e&&['flare','cme','burst'].includes(e.kind)&&!alerts.some(a=>a.k===e.k))alerts.push(e)
    }
    for(const q of alerts)h+='<div class="weatherNotice spaceNotice">'+badge(q)+'<p>'+stories[q.kind]+'</p></div>'
    h+=segment('Mean temperature')+'<p class="climNote">Select a world to visit. Gas giants show cloud temperatures. Expand a planet’s moons to compare their climates.</p>'
    for(let i=0;i<m.count;i++){
      const meta=worldMeta(seed,id,i)
      if(present(i))h+=almanacRow(u,meta,false,destination)
      const moons=m.moons[i].filter(present)
      if(moons.length)h+='<details class="skyMoons" data-satellites="'+i+'"><summary>'+moons.length+(moons.length===1?' moon':' moons')+' of '+meta.name+'</summary>'+moons.map(ix=>almanacRow(u,worldMeta(seed,id,ix),true,destination)).join('')+'</details>'
    }
    return ['Climate & sky',m.sun+' system',h]
  }
  const list=[]
  for(const id of u.seen){
    const c=u.civs[id]
    if(!c||c.extinct)continue
    if(v.mode===2&&!v.flight&&Math.floor(c.home/STARS)!==Math.floor(v.id/STARS))continue
    list.push(worldMeta(u.seed,c.home,c.homeIx))
  }
  let h=segment('Known homeworlds')+'<p class="climNote">Compare mean temperatures and follow active or approaching events. Select a world to visit and send aid.</p>'
  h+=list.map(m=>almanacRow(u,m)).join('')||'<p class="climNote">No known homeworlds in this region.</p>'
  return ['Climate & sky',v.mode===2&&!v.flight?'This galaxy':'Universe',h]
}
export function forecastPanel(a){
  const p=a.view.flight?.target||a.view.remote
  if(!p&&a.view.mode||p&&p.ix<0)return skyIndex(a)
  const v=a.view,u=a.u,r=forecast(a)
  if(!r)return ['Climate','Forecast unavailable','<p class="description">Choose a surviving planet or moon to view local conditions.</p>']
  const {b,m,w,c,s,region,center,local,next,sky,event,effects,current,live}=r
  const station=current&&v.object.port?.state
  const name=s?.name||(m.gas?'Cloud tops':r.survey?'Map center':'Reference site')
  const lat=coordinate(region.lat,'NS'),lon=coordinate(Math.atan2(center[0],center[2])*180/Math.PI,'EW')
  const ward=w?.protect>u.t
  let h='<div class="forecastNow"><small>'+name+' · '+lat+' · '+lon+'</small><div>'+icon(weatherIcon(local),35)+'<strong>'+degree(local.temp)+'</strong><b>'+local.condition+'</b></div>'+
    '<p>'+local.season+' · '+region.zone+'</p></div>'
  if(event){
    const index=v.object?.settlements?.findIndex(t=>(t.serial??t.i)===event.anchor)
    const damage=event.loss+' '+(event.loss===1?'lot':'lots')+' damaged'
    h+='<div class="weatherNotice">'+badge(event)+'<p>'+event.name+' · '+inTurns(event.until-u.t)+' left</p>'+
      '<p>'+stories[event.kind]+'</p>'+detail('In the affected area',short(event.impacted))+
      detail('At the onset',event.loss?damage:event.protected&&!event.relieved?'Protected':'No structural damage')+
      (event.displaced?detail('Displaced',format(event.displaced)):'')+'</div>'
    if(current&&index>=0&&(!v.detail||v.detail.townIndex!==index))h+=btn('town','Visit '+v.object.settlements[index].name,'data-visit="'+index+'"')
  }
  if(sky||next){
    const q=sky||next
    h+='<div class="weatherNotice spaceNotice">'+badge(q)+'<p>'+(sky?inTurns(q.until-u.t)+' left':'Arrives in '+inTurns(q.at-u.t))+' · '+m.star.sun+' system</p><p>'+stories[q.kind]+'</p>'
    if(sky&&effects&&c.age>=9){
      if(w.home)h+=detail('Grid power lost',Math.round(100*(c.grid.gridLoss||0))+'%')
      if(station)h+=detail('Operating ships',station.flights+' of '+station.fleet)+detail('Space weather',station.grounded?'Arrivals on hold':ward?'Protected':'Flights permitted')
    }
    h+='</div>'
    if(station&&!v.station)h+=btn('orbit','Visit orbital settlement','data-action="station"')
  }
  if(current&&w&&c)h+=ward?'<div class="warded">'+icon('shield',16)+'Protected for '+inTurns(w.protect-u.t)+'</div>':
    btn('shield','Shelter world and orbit','data-action="ward"')+'<p class="climNote">Send relief and prevent natural disaster damage for 48 turns. This counts as a blessing.</p>'
  if(current&&!v.detail&&!v.station&&!m.gas){
    const layer=v.object.weather.layer
    h+=segment('Surface layer')+'<div class="orders climateSwitch">'+['Landscape','Heat','Moisture'].map((name,i)=>'<button data-thermal="'+i+'" aria-pressed="'+(layer===i)+'">'+name+'</button>').join('')+'</div>'
    if(layer)h+='<p class="climNote">Rotate the planet to sample the map center. Choose Landscape to return to the local forecast.</p><div class="thermalScale '+(layer===1?'hot':'wet')+'"></div><div class="thermalValues">'+(layer===1?'<span>−32°C</span><span>0°C</span><span>14°C</span><span>24°C</span><span>38°C</span>':'<span>Dry</span><span>Moist</span><span>Wet</span>')+'</div>'
  }else if(live&&!current)h+=btn('planet','Visit '+m.name,'data-goto="0,'+m.id+','+m.ix+'"')
  h+=segment('Local conditions')+detail('Wind',local.wind+' km/h')
  if(!m.gas){
    h+=detail('Elevation',fmt(region.elevation,2)+' km')+detail('Precipitation',format(region.rain)+' mm per year')
    if(s){
      h+=detail('Food stores',Math.round(Math.min(1,s.stores)*100)+'%')
      if(s.grove>u.t)h+=detail('Star grove',inTurns(s.grove-u.t)+' of extra food')
      if(s.frost>u.t)h+=detail('Frost',inTurns(s.frost-u.t)+' of lost harvests')
    }
  }
  h+='<div class="forecastStrip">'+[1,3,6].map(n=>{
    const q=weatherAt(region,u.t+n,r.worldWeather?.until>u.t+n?r.worldWeather:null)
    return '<div title="'+q.condition+'"><small>+'+inTurns(n)+'</small>'+icon(weatherIcon(q),23)+'<b>'+degree(q.temp)+'</b></div>'
  }).join('')+'</div>'
  h+=segment('Planetary climate')+detail('Climate',b.regime)+detail(m.gas?'Mean cloud temperature':'Global mean',degree(b.mean))+
    detail('Starlight',fmt(b.flux,4)+' × Terra')+detail('Axial tilt',fmt(b.tilt)+'°')+detail('Reflected light',Math.round(100*b.albedo)+'%')
  if(!m.gas)h+=detail('Surface pressure',b.pressure?fmt(b.pressure,5)+' bar':'Vacuum')+detail('Greenhouse warming','+'+fmt(b.greenhouse)+'°C')+
    detail('Surface water',b.vapour?Math.round(b.water*100)+'% potential cover':'No open water')+detail('Magnetic shielding',Math.round(b.field*100)+'%')
  h+=detail('Natural events',riskLabels[u.risk])
  if(b.shelter)h+='<p class="climNote">Surface conditions are extreme. Settlers depend on protected habitats and imported supplies.</p>'
  if(!m.gas){
    const risks=Object.entries(exposure(region,u.t)).sort((a,b)=>b[1]-a[1]).slice(0,4)
    h+=segment('Regional hazards')+'<div class="climRisks">'+risks.map(([kind])=>'<span>'+icon(hazardIcons[kind],15)+hazardNames[kind]+'</span>').join('')+'</div>'
  }
  h+='<p class="climNote">The forecast samples a local year over '+b.year+' simulation turns. Each turn can represent many historical years. Estimates change with the seasons.</p>'
  if(v.flight&&m)h+=btn('system','Compare this system','data-panel="skyIndex"')
  if(c&&current){
    const history=c.log.filter(q=>q.weather&&q.id===w.id&&q.ix===w.ix).slice(0,5)
    if(history.length)h+=segment('Recent events')+history.map(q=>'<p class="climNote"><strong>Year '+format(yearAt(q.t))+'</strong> · '+q.text+'</p>').join('')
    h+=btn('planet','Compare homeworlds','data-panel="skyIndex"')
    h+=btn('book','Open chronicle','data-panel="chronicle"')
  }
  return ['Climate & sky',m.name,h]
}
