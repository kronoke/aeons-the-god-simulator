import {clamp,format,short,hash,STARS,GALAXIES,worldMeta,starMeta,galaxyMeta,CIVS,origins} from './core.js'
import {settle} from './civic.js'
import {localOffices,leaderTarget,replaceLeader} from './leadership.js'
import {Geography} from './geography.js'
import {stationFor,createStation,stabilizeGrid} from './energy.js'
import {orbitalWeather,orbitEffects} from './climate.js'
import {finishedLots} from './layout.js'
import {address,active,validAddress,compact} from './space.js'

export const FATES=['smite','vanish','raze','erase','shatter','destroySystem','eclipseGalaxy','unmake']
export const worldKey=(id,ix)=>id*128+ix
// The two coordinates are independent 42- and 39-bit values. A Number
// containing their product would silently destroy *other* stars too.
export const starKey=(g,s)=>g+'/'+s
export const starLost=(u,g,s)=>!!(u.ended||u.voids.has(g)||u.deadStars.size&&s>=0&&u.deadStars.has(starKey(g,s)))
export const lost=(u,id,ix)=>!!(starLost(u,Math.floor(id/STARS),id%STARS)||u.remnants.has(worldKey(id,ix)))
export function reachable(u,p){
  return validAddress(u.seed,p)&&!starLost(u,p.g,p.s)&&(p.ix<0||!active(p.g,p.s)||!u.remnants.has(worldKey(p.g*STARS+p.s,p.ix)))
}
function countSurvivors(u,g){
  let n=0
  if(!u.voids.has(g))for(let id=g*STARS;id<(g+1)*STARS;id++){
    if(starMeta(u.seed,id).solid.some(j=>!lost(u,id,j)))n++
  }
  u.systemLimits[g]=n
  u.reachableGalaxies=u.systemLimits.filter(Boolean).length
}
export function affected(u,power,id,ix,town){
  if(power==='unmake')return u.civs.reduce((n,c)=>n+c.pop,0)
  if(power==='destroySystem')return u.systems[id]?.planets.reduce((n,w)=>n+w.pop,0)||0
  if(power==='eclipseGalaxy'){
    const g=Math.floor(id/STARS)
    let n=0
    for(const s of u.systems.slice(g*STARS,(g+1)*STARS))if(s)for(const w of s.planets)n+=w.pop
    return n
  }
  if(power==='shatter')return u.getWorld(id,ix)?.pop||0
  return town?.people||0
}
const failed=reason=>({ok:false,reason})
function countAfter(c,w,loss){
  w.pop-=loss;c.pop-=loss
  if(w.home)c.basePop-=loss
  else {
    c.colonyPop-=loss
    if(w.pioneers!==undefined)w.pioneers=Math.max(0,w.pioneers-loss)
    if(w.recover){
      w.recoveryFrom=Math.max(1,w.recoveryFrom-loss)
      w.original=Math.max(1,w.original-loss)
    }
  }
}
function removeTown(u,c,w,town){
  if(w.appointments)delete w.appointments[town.serial??town.i]
  if(c.gov.war)settle(u,c.gov.war)
  const i=town.i
  const meta=worldMeta(u.seed,w.id,w.ix)
  if(w.home){
    const sites=c.sites?.slice()||new Geography(meta).sites.slice()
    const point=sites.splice(i,1)[0]
    sites.push(point)
    c.sites=sites
    c.settlements.splice(i,1)
    c.settlements.forEach((s,j)=>{s.serial??=s.i;s.i=j})
    c.nextSerial??=Math.max(1000,c.settlements.length+1)
    c.nextTown=u.t+34
    c.lastCity=u.t
  }else{
    if(!w.erased)w.erased=[]
    const serial=town.serial??i
    w.erased.push(serial)
    if(w.damage)delete w.damage[serial]
    if(w.burnt)delete w.burnt[serial]
    if(w.addresses)delete w.addresses[serial]
  }
}
function adoptHome(u,c,w,towns){
  const meta=worldMeta(u.seed,w.id,w.ix)
  const port=stationFor(u,c,w)
  c.home=w.id;c.homeIx=w.ix;c.sites=null;c.basePop=w.pop
  const g=meta.star.g
  c.origin={...c.origin,world:meta.name,home:w.id,ix:w.ix,g,s:w.id%STARS,galaxy:galaxyMeta(u.seed,g).name,star:meta.star.sun,biome:meta.biome}
  c.settlements=towns(u.seed,w,u.t).map(s=>({...s,weight:s.people/w.pop,settled:1}))
  if(w.erased?.length){
    const sites=new Geography(meta).sites
    const assigned=new Set(c.settlements.map(s=>s.serial))
    c.sites=[...c.settlements.map(s=>sites[s.serial]),...sites.filter((p,i)=>!assigned.has(i))]
  }
  for(const s of c.settlements){delete s.before;delete s.count}
  c.station=port||createStation()
  stabilizeGrid(c)
  c.space=orbitEffects(u,c,w,orbitalWeather(u,meta))
  c.nextTown=u.t+6
  c.nextSerial=Math.max(1000,c.nextSerial||0)
  w.home=true
  w.recover=0
  c.frontier=c.frontier.filter(p=>p!==w)
  c.recoveries.delete(w)
  u.record(c,7,meta.name+' is now the home of the '+CIVS[c.id].name+'.',{id:w.id,ix:w.ix})
}
function reconcile(u,towns){
  for(const c of u.civs){
    const missing=c.worlds.filter(w=>!w.pop||lost(u,w.id,w.ix))
    const removed=missing.length>0
    if(removed){
      if(c.gov.war)settle(u,c.gov.war)
      const group=new Set(missing)
      for(const w of missing)c.recoveries.delete(w)
      c.worlds=c.worlds.filter(w=>!group.has(w))
      c.frontier=c.frontier.filter(w=>!group.has(w))
      if(!c.worlds.length){
        c.extinct=true;c.basePop=c.pop=c.colonyPop=0
        c.settlements=[];c.frontier=[]
        c.station=createStation()
        c.grid.k=0;c.grid.power=0;c.grid.capacity=0
        u.record(c,10,'The last settlement of the '+CIVS[c.id].name+' disappears.')
      }else if(!c.worlds[0].home){
        const largest=c.worlds.reduce((a,b)=>a.pop>b.pop?a:b)
        c.worlds.splice(c.worlds.indexOf(largest),1)
        c.worlds.unshift(largest)
        adoptHome(u,c,largest,towns)
      }
      c.pop=c.worlds.reduce((n,w)=>n+w.pop,0)
      c.territory=c.worlds.reduce((n,w)=>n+w.max,0)
      c.colonyPop=c.pop-(c.worlds[0]?.pop||0)
    }
    c.available=[]
    c.systems=c.systems.filter(id=>{
      if(u.voids.has(Math.floor(id/STARS)))return false
      const system=u.systems[id]
      system.planets=system.planets.filter(w=>w.pop&&!lost(u,w.id,w.ix))
      if(!system.planets.length){u.systems[id]=undefined;return false}
      system.max=starMeta(u.seed,id).solid.filter(j=>!lost(u,id,j)).length
      if(system.planets.length<system.max&&!c.extinct)c.available.push(id)
      return true
    })
    const held=new Set(c.systems.map(id=>Math.floor(id/STARS)))
    c.galaxies=c.galaxies.filter(g=>held.has(g))
  }
  // A vanished capital cannot remain the owner of a vacant network. Keep
  // an allied or competing civilization's surviving systems in the chart.
  for(let g=0;g<GALAXIES;g++){
    if(u.voids.has(g)){
      u.systems.fill(undefined,g*STARS,(g+1)*STARS)
      u.regions[g]=undefined
      continue
    }
    const region=u.regions[g]
    if(!region)continue
    const remaining=u.systems.slice(g*STARS,(g+1)*STARS).filter(Boolean)
    if(!remaining.length){u.regions[g]=undefined;continue}
    region.count=remaining.length
    if(!remaining.some(s=>s.owner===region.owner))region.owner=remaining[0].owner
    for(const sys of remaining)if(!u.systems[sys.from])sys.from=-1
  }
  for(const r of u.regions)if(r&&!u.regions[r.from])r.from=-1
  u.filled=u.regions.filter(Boolean).length
  u.finalTime=0
}
// Large judgements modify the same census, chart and supply routes used by
// autonomous growth. Replaying the command reconstructs the missing bodies.
export function judge(u,power,{id,ix,city=0,target},towns){
  if(u.ended)return failed('This universe has ended.')
  const system=power==='destroySystem',galaxy=power==='eclipseGalaxy'
  // A survey star's small model id is a geometry seed. It never indexes
  // the census. Validate and persist the actual address instead.
  if((system||galaxy)&&target!=null){
    if(!validAddress(u.seed,target)||target.ix!==-1||(system?target.s<0:target.s!==-1))return failed('Choose a valid destination.')
    if(starLost(u,target.g,target.s))return failed('That place is already gone.')
    const p=address(u.seed,target.g,target.s)
    if(!p.mapped){
      if(system)u.deadStars.add(starKey(p.g,p.s))
      else u.voids.add(p.g)
      const description=system?'The '+p.name+' system goes dark in '+p.galaxy+'.':p.name+' has vanished with all its stars.'
      u.actions.push({t:u.t,power,target:compact(p)})
      u.record(u.observer,10,description,{remote:compact(p)})
      u.changed++
      return {ok:true,description,lost:0}
    }
    id=p.g*STARS+(system?p.s:0);ix=starMeta(u.seed,id).kind;city=0
  }
  if(!Number.isInteger(id)||id<0||id>=STARS*GALAXIES||!Number.isInteger(ix)||ix<0||ix>=starMeta(u.seed,id).total||!Number.isInteger(city)||city<0||city>=220)return failed('Select a location.')
  const g=Math.floor(id/STARS)
  if(power!=='unmake'&&(u.voids.has(g)||!galaxy&&(system?starLost(u,g,id%STARS):lost(u,id,ix))))return failed('That place is already gone.')
  const w=u.getWorld(id,ix),c=w?u.civs[w.owner]:system&&u.systems[id]?u.civs[u.systems[id].owner]:u.observer
  const townsHere=w&&(w.home?c.settlements:towns(u.seed,w,u.t))
  const s=townsHere?.[city]
  const count=affected(u,power,id,ix,s)
  const t=u.t
  let description,leader
  const data={power,id,ix,city,t}
  if(power==='unmake'||galaxy||system||power==='shatter'){
    if(power==='unmake'){
      u.ended=true
      u.systemLimits.fill(0);u.reachableGalaxies=0
      for(let i=0;i<GALAXIES;i++)u.voids.add(i)
      description='The last stars fade. This universe is silent.'
    }else if(galaxy){
      u.voids.add(g)
      description=galaxyMeta(u.seed,g).name+' has vanished with '+short(count)+' inhabitants.'
    }else if(system){
      u.deadStars.add(starKey(g,id%STARS))
      description='The '+starMeta(u.seed,id).sun+' system goes dark in '+galaxyMeta(u.seed,g).name+'.'
    }else{
      u.remnants.add(worldKey(id,ix))
      description=worldMeta(u.seed,id,ix).name+' has broken apart.'
    }
    if(!u.ended)countSurvivors(u,g)
    reconcile(u,towns)
  }else{
    if(!w||!s||!u.canSee(w.owner))return failed('Select an inhabited settlement.')
    if(power==='raze'){
      const loss=Math.min(s.people-1,Math.ceil(s.people*.86))
      countAfter(c,w,loss)
      if(w.home){
        s.people-=loss;s.weight*=.14
        s.loss=Math.max(s.loss||0,finishedLots(s))
        s.scars=[];s.stores=.06;s.shock=50;s.ruined=t+28;s.hit=t;s.burnUntil=t+8
        s.built=s.outskirts=s.work=s.rate=s.materials=0
      }else{
        const serial=s.serial??city
        w.burnt??={}
        w.burnt[serial]={hit:t,burnUntil:t+8,ruined:t+28,loss:finishedLots(s)}
      }
      description='The streets of '+s.name+' lie in ruins.'
    }else if(power==='erase'){
      countAfter(c,w,s.people)
      removeTown(u,c,w,s)
      if(!w.pop)reconcile(u,towns)
      description=s.name+' disappears from the world.'
    }else{
      const i=target?.ordinal
      if(!Number.isSafeInteger(i)||i<0||i>=s.people)return failed('Aim at a resident.')
      const serial=s.serial??city
      // Untagged targets in older saves remain ordinary resident actions.
      if(target.office!==undefined||target.leader!==undefined){
        leader=localOffices(c,w,s,t).find(l=>l.office===target.office&&l.k===target.leader&&l.serial===target.serial&&l.ordinal===i)
        if(!leader)return failed('That leader is no longer in office.')
      }
      data.target=leader?leaderTarget(leader):{ordinal:i}
      const address=w.home?s:(w.addresses??={})[serial]??={}
      const people=address.seats??={}
      // Fill the vacant seat with the last resident. If population grows
      // again, a new identity is born there instead of resurrecting a victim.
      const end=s.people-1
      if(i!==end)people[i]=people[end]??end
      people[end]=-(1+u.actions.length)
      countAfter(c,w,1)
      s.people--
      if(!s.people)removeTown(u,c,w,s)
      if(!w.pop)reconcile(u,towns)
      description=power==='smite'?'A flash of starlight strikes '+s.name+'.':'A resident vanishes in a shower of stars.'
      if(leader)description=replaceLeader(u,c,w,s,leader,power)
    }
    c.disturbed=t+112
  }
  c.wrath++
  u.actions.push(data)
  u.record(c,10,description,{id,ix,...(leader?{leader:leader.given,office:leader.office}:null)})
  if(!c.extinct)u.consider(c)
  u.changed++
  return {ok:true,description,c:c.id,city,lost:power==='smite'||power==='vanish'?1:count}
}
