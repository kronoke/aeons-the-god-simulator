import {clamp,hash,rand} from './core.js'

// The simulation owns damage. A scar is attached to a fixed address, never
// a mesh, so viewing a different town or saving cannot repair a structure.
export const damageLevel=d=>!d?0:d.loss>.8?3:d.loss>.42?2:1
export const stateOf=d=>['Operational','Damaged','Severely damaged','Wrecked'][damageLevel(d)]
export const burning=(d,t)=>!!d&&d.fire>t
export const scarAt=(asset,i,kind='lot')=>asset?.scars?.find(d=>d.i===i&&d.kind===kind)
export const damageKey=(asset,t)=>asset?.scars?.map(d=>[d.kind,d.i,d.seed,damageLevel(d),+burning(d,t),+(d.loss<d.initial)].join('.')).join(',')||''
export function impact(asset,i,kind,t,loss,k) {
  if(!asset.scars)asset.scars=[]
  let d=scarAt(asset,i,kind)
  if(!d){
    d={i,kind,loss:0}
    asset.scars.push(d)
  }
  d.at=t
  d.seed=k
  d.fire=t+Math.max(2,Math.ceil(loss*5))
  d.initial=d.loss=clamp(d.loss+loss,.08,1)
  return d
}
export function putOut(asset,t){
  if(asset?.scars)for(const d of asset.scars)d.fire=Math.min(t,d.fire)
  if(asset?.burnUntil>t)asset.burnUntil=t
}
export function prioritizeRepair(asset,kind,i){
  const list=asset?.scars
  if(!list||i<0)return
  const n=list.findIndex(d=>d.kind===kind&&d.i===i)
  if(n>0)list.unshift(list.splice(n,1)[0])
}
export function restoreWork(asset,t,budget){
  if(!asset?.scars?.length||budget<=0)return 0
  let remaining=budget
  for(const d of asset.scars){
    if(burning(d,t))continue
    const spend=Math.min(remaining,d.loss)
    remaining-=spend
    d.loss-=spend
    if(remaining<.000001)break
  }
  for(let i=asset.scars.length-1;i>=0;i--)if(asset.scars[i].loss<.000001)asset.scars.splice(i,1)
  return budget-remaining
}
// A disturbance is concentrated in one part of town. The same address
// retains its shape when the rest of the town grows around it.
export function damageTown(s,t,level,k,target=null){
  const total=s.built+(s.outskirts||0)
  if(!total||s.ruined>t)return 0
  const center=target!==null&&target>=0&&target<total?target:k%total
  const count=Math.min(total,Math.max(1,Math.ceil((total*.36+1)*level**1.54)))
  for(let n=0;n<count;n++){
    const i=(total+center+(n%2?1:-1)*Math.ceil(n*.5))%total
    const l=.155+level*(n===0?1:.91)*(1-.34*n/count)*(.77+.51*rand(k,i,56))
    impact(s,i,'lot',t,l,hash(k,i))
  }
  s.shock=Math.max(s.shock,3+Math.floor(level*12))
  s.stores*=1-.44*level
  s.materials*=1-.52*level
  return count
}

// Minor damage reduces throughput. Severe damage takes a module offline.
// Keep the operating count separate from the physical docks and ships.
export function functioning(s,counts,moduleId) {
  const current=counts[s.count]
  if(!s.scars?.length)return current
  const online=current.slice()
  for(const d of s.scars)if(d.kind==='module'&&d.i<s.count)online[moduleId(d.i)]-=d.loss>.42?1:d.loss
  return online
}
export function damagePort(s,t,intensity,k,kind='module',target=-1) {
  if(!s?.count)return {modules:0,ships:0}
  const ships=Math.max(1,s.fleet||s.flights)
  const size=clamp(intensity,.1,1)
  const m=kind==='ship'&&size<.7?0:Math.min(s.count,1+Math.floor((s.count*.33)*size**1.31))
  const n=kind==='module'&&size<.3?0:Math.min(ships,1+Math.floor(ships*.55*size**1.42))
  const hit=(kind,count,max,center)=>{
    for(let j=0;j<count;j++){
      const i=(center+j)%max
      const loss=(j===0?.22:.12)+size*(.63+rand(k,i,54)*.59)*(1-.34*j/count)
      impact(s,i,kind,t,loss,hash(k,kind==='ship'?83:92,i))
    }
  }
  hit('module',m,s.count,kind==='module'&&target>=0?target:k%s.count)
  hit('ship',n,ships,kind==='ship'&&target>=0?target:(k>>>8)%ships)
  s.cargo*=1-size*.46
  return {modules:m,ships:n}
}
