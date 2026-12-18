import {clamp,hash} from './core.js'
import {incumbent,succession} from './civic.js'

// Offices occupy addresses in the ordinary census. Keep the first three
// addresses for the two founders and their first child whenever possible.
function assign(leader,office,id,ix,town,ordinal){
  return {...leader,office,id,ix,city:town.i,serial:town.serial??town.i,town:town.name,ordinal,
    role:office==='civ'?'Civilization leader':'City leader'}
}
export function civilizationLeader(c){
  if(!c.gov.leader||c.extinct||!c.settlements.length)return null
  const capital=c.settlements.find(s=>s.people>=5)||c.settlements[0]
  return assign(c.gov.leader,'civ',c.home,c.homeIx,capital,capital.people>=5?4:0)
}
// Most settlements never receive a divine intervention. Their local terms
// can be reconstructed on demand, including on distant colony worlds.
export function cityLeader(c,w,s,t){
  if(!s||s.people<4||c.extinct)return null
  const serial=s.serial??s.i,seed=hash(c.k,w.id,w.ix,serial,6221)
  const change=w.appointments?.[serial]
  const first=change?.at??s.t,term=27+seed%13
  const since=first+Math.floor((t-first)/term)*term
  const k=hash(seed,since,change?.order??0)
  return assign(incumbent(c,k,(k>>>7)%4,since),'city',w.id,w.ix,s,3)
}
export function localOffices(c,w,s,t){
  const city=cityLeader(c,w,s,t)
  const head=w.home?civilizationLeader(c):null
  return [city,head?.city===s.i?head:null].filter(Boolean)
}
export const leaderRef=l=>[l.office,l.id,l.ix,l.serial,l.k].join(',')
export const leaderTarget=l=>({ordinal:l.ordinal,office:l.office,serial:l.serial,leader:l.k})

// Pin the selection to a person. Settlement serials survive reordering of
// the town list after a disaster.
export function resolveLeader(u,ref,towns,allowSuccessor=false){
  const [office,id,ix,serial]=ref.split(',')
  const w=u.getWorld(+id,+ix)
  if(!w||!u.canSee(w.owner))return null
  const c=u.civs[w.owner]
  let leader
  if(office==='civ'&&w.home)leader=civilizationLeader(c)
  else if(office==='city'){
    const s=(w.home?c.settlements:towns(u.seed,w,u.t)).find(s=>(s.serial??s.i)===+serial)
    leader=cityLeader(c,w,s,u.t)
  }
  if(!leader||!allowSuccessor&&leaderRef(leader)!==ref)return null
  return leader
}
export function replaceLeader(u,c,w,s,leader,power){
  const national=leader.office==='civ',g=c.gov
  const unrest=(national?.16:.04)*(.65+leader.care*.7)
  g.unrest=clamp(g.unrest+unrest)
  g.trust=clamp(g.trust-(national?.07:.015))
  let next
  if(national){
    succession(u,c,power)
    next=civilizationLeader(c)
  }else{
    w.appointments??={}
    w.appointments[leader.serial]={at:u.t,order:u.actions.length+1}
    if(w.home)s.shock=Math.max(s.shock||0,6)
    next=cityLeader(c,w,s,u.t)
  }
  const event=power==='smite'?' was struck by starlight.':' vanished.'
  const transition=next?next.given+' takes office.':'The remaining residents share decisions.'
  return leader.role+' '+leader.given+' of '+leader.town+event+' '+transition
}
