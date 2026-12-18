import {clamp,hash,dot,unit,worldMeta,STARS,GALAXIES,starMeta} from './core.js'
import {Geography} from './geography.js'
import {worldKey} from './fate.js'
import {damageTown,putOut,restoreWork} from './damage.js'

export const BRUSHES=[
  {id:'orchard',name:'Star grove',icon:'wheat',color:'#94e4c6',desc:'Plant flowering trees. Nearby towns gather extra food for 48 turns.'},
  {id:'fox',name:'Foxes',icon:'spark',color:'#ffbb7c',desc:'Call a fox to the nearest town. Find it in the resident directory.'},
  {id:'stag',name:'Star harts',icon:'feather',color:'#e1bcf7',desc:'Bring a woodland grazer to a settlement and watch it explore.'},
  {id:'snow',name:'Frost',icon:'dry',color:'#9dd9ff',desc:'Coat the land in ice and reduce nearby harvests for 32 turns.'},
  {id:'wildfire',name:'Wildfire',icon:'flame',color:'#ff8f5f',desc:'Burn vegetation and nearby buildings. A larger brush spreads more damage.'},
  {id:'spring',name:'Healing rain',icon:'rain',color:'#75d7ff',desc:'Melt frost, extinguish fires and help local repair crews.'},
  {id:'clear',name:'Clear',icon:'close',color:'#e9c686',desc:'Remove painted terrain and summoned animals. Past events remain in history.'}
]
export const PAINT_LIMIT=28
export const lifeSpan={orchard:Infinity,fox:Infinity,stag:Infinity,snow:32,wildfire:8,spring:9}
export const marksAt=(u,id,ix)=>u.paint?.get(worldKey(id,ix))||[]
export const inSeason=(m,t)=>t-m.t<lifeSpan[m.id]
export const rangeOf=(size,local)=>[.011,.028,.057][size]*(local?.27:1)
export const wildlife=(u,w,s)=>marksAt(u,w.id,w.ix).filter(m=>(m.id==='fox'||m.id==='stag')&&m.town===(s.serial??s.i))
export function occupiedSites(geo,w,towns){
  if(!w?.erased?.length||w.home)return geo.sites
  const used=new Set(towns.map(t=>t.serial))
  return towns.map(t=>geo.sites[t.serial]).concat(geo.sites.filter((s,i)=>!used.has(i)))
}
const fail=reason=>({ok:false,reason})
const near=(p,q,r)=>dot(p,q)>1-r*r*.5
export function validStroke(target){
  const pts=target?.points
  return !!target&&BRUSHES.some(p=>p.id===target.brush)&&[0,1,2].includes(target.size)&&typeof target.local==='boolean'&&Array.isArray(pts)&&pts.length>0&&pts.length<=PAINT_LIMIT&&pts.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)&&Math.abs(Math.hypot(...p)-1)<.001)
}
export function paint(u,id,ix,target,towns){
  if(!Number.isInteger(id)||id<0||id>=STARS*GALAXIES||!Number.isInteger(ix)||ix<0||ix>=starMeta(u.seed,id).total||u.lost(id,ix))return fail('Choose a surviving world.')
  if(!validStroke(target))return fail('Select land with a brush.')
  const {brush,size,local}=target,t=u.t,radius=rangeOf(size,local)
  const meta=worldMeta(u.seed,id,ix),key=worldKey(id,ix)
  const w=u.getWorld(id,ix),c=w?u.civs[w.owner]:null
  if(meta.gas)return fail('Choose a solid world.')
  if(c&&!u.canSee(c.id))return fail('Visit the planet first.')
  const animal=brush==='fox'||brush==='stag',aid=brush==='spring',fire=brush==='wildfire',frost=brush==='snow'
  if(animal&&!w?.pop)return fail('Wildlife needs a settlement to visit.')
  if(u.groundKey!==key){
    u.groundKey=key;u.ground=new Geography(meta)
  }
  const geo=u.ground
  const sites=w?.home?c.settlements:towns(u.seed,w,t)
  const coords=w?.home&&c.sites?c.sites:occupiedSites(geo,w,sites)
  const previous=marksAt(u,id,ix)
  let list=previous.filter(m=>inSeason(m,t))
  const points=[],affected=new Map()
  const k=hash(u.seed,key,t,u.actions.length)
  for(const p of target.points){
    const point=unit(...p)
    const land=geo.sample(...point)
    if(!animal&&brush!=='clear'&&!aid&&land.f<.003&&!sites.some(s=>near(coords[s.i],point,.036)))continue
    if(points.some(q=>near(q,point,radius*.33)))continue
    points.push(point)
    let nearest=null,closest=-Infinity
    for(const town of sites){
      const v=dot(coords[town.i],point)
      if(v>closest){nearest=town;closest=v}
      if(animal||brush==='clear')continue
      if(near(coords[town.i],point,radius+(town.i===0?.073:.043)))affected.set(town.i,town)
    }
    if(animal&&nearest){
      affected.set(nearest.i,nearest)
      const town=nearest.serial??nearest.i
      if(list.filter(m=>m.town===town&&(m.id==='fox'||m.id==='stag')).length>=6)return fail('Six visitors live here already. Clear a wildlife mark to make room.')
      list.push({id:brush,t,k,town,point:coords[nearest.i].slice(),radius:.011})
      break
    }
    const remove=m=>brush==='clear'||aid&&(m.id==='snow'||m.id==='wildfire')||fire&&m.id==='orchard'||frost&&m.id==='wildfire'
    list=list.filter(m=>!remove(m)||!near(m.point,point,radius+m.radius))
    if(brush!=='clear')list.push({id:brush,t,k:hash(k,points.length),point,radius})
  }
  if(!points.length)return fail('Choose land above the waterline.')
  if(brush==='clear'&&list.length===previous.length)return fail('There are no brush marks here.')
  // Only visit each town once during a stroke, even if it covers many dots.
  for(const [i,s] of affected){
    const serial=s.serial??i
    if(fire){
      damageTown(s,t,[.19,.43,.82][size],hash(k,i))
      if(!w.home){w.damage??={};w.damage[serial]={scars:s.scars||[]};c.recoveries.add(w)}
    }
    if(aid){
      putOut(s,t);restoreWork(s,t,1+size*3)
      if(w.home){s.shock=0;s.rebuild=t+23;s.stores=1.14;s.frost=0}
      else if(w.burnt?.[serial])w.burnt[serial].burnUntil=t
    }
    if(w.home){
      if(brush==='orchard'){s.grove=t+48;s.frost=0;s.stores=clamp(s.stores+.28,0,1.16)}
      if(frost){s.frost=t+32;s.stores*=.69}
      if(fire)s.grove=0
    }
  }
  u.paint.set(key,list.slice(-440))
  const name=BRUSHES.find(p=>p.id===brush).name
  const count=affected.size
  const description=animal?(brush==='fox'?'A new fox':'A star hart')+' visits '+[...affected.values()][0].name+'.':
    brush==='clear'?'Brush marks cleared.':name+' on '+meta.name+(count?' · '+count+(count===1?' settlement':' settlements'):'')+'.'
  if(c&&brush!=='clear'){
    c[fire||frost?'wrath':'grace']++
    c.disturbed=t+96
    u.consider(c)
    u.record(c,fire||frost?10:9,description,{id,ix,...(count&&w.home?{city:affected.keys().next().value}:{})})
  }
  u.actions.push({t,id,ix,power:'paint',target:{brush,size,local,points:target.points.map(p=>p.slice())}})
  u.changed++
  return {ok:true,description,count,guest:animal?k:null}
}
