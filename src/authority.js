import {AGES,CIVS,clamp,hash,rand} from './core.js'
import {MODULE_LIMIT} from './energy.js'
import {grade} from './contest.js'
import {CODE_LIMIT} from './runes.js'

// A single, deterministic first transmission in each simulated universe.
// The state here governs game rules only. No platform privileges are involved.
export function complete(c){
  const last=AGES.at(-1)
  return !c.extinct&&c.age===last.i&&c.progress>=1&&c.tech===last.tech.length&&
    c.belief===3&&c.doubt>=100&&!!c.simulation&&c.station.count===MODULE_LIMIT&&
    c.settlements.length>=last.sites&&c.grid.peak>=4&&!c.available.length
}
export function listen(u){
  if(!u.allowOverride||u.authority||u.ended||!u.finalTime||u.t<=u.weatherSince||u.filled!==u.reachableGalaxies)return
  if(u.civs.some(c=>!c.extinct&&c.available.length)||u.regions.some((region,g)=>region&&region.count<u.systemLimits[g]))return
  const eligible=u.civs.filter(complete)
  if(!eligible.length)return
  // A species which has witnessed interventions has more evidence to work with.
  // Stable ties go to the first civilization to finish its universal network.
  const score=c=>Math.min(15,c.grace+c.wrath)*256-(c.grid.linkedAt||u.t)+rand(c.k,918)
  const c=eligible.sort((a,b)=>score(b)-score(a))[0]
  const leader=c.gov.leader
  const evidence=hash(u.seed,c.id,c.simulation.seed,191919)
  const trust=c.grace-c.wrath
  const despair=clamp(.18+(1-c.gov.trust)*.18+(leader?.ambition||0)*.08+clamp(-trust*.16,-.32,.58),.035,.92)
  const intent=trust<=-4||trust<4&&rand(evidence,77)<despair?'seal':'challenge'
  u.authority={id:c.id,at:u.t,world:c.origin.world,voice:leader?.given||c.people[0],avatar:leader?.k||c.k,
    evidence,intent,trust,mode:'signal',tier:0,attempt:0,grace:c.grace,wrath:c.wrath}
  u.changed++
}
export const statusTitle=mode=>({shared:'Shared power',observer:'Observer access',free:'Full control',legendary:'Legendary'})[mode]
export const canAppeal=u=>['observer','shared','free'].includes(u.authority?.mode)&&u.t>=u.authority.next&&!u.ended
export const validVerdict=target=>!!target&&Array.isArray(target.programs)&&target.programs.length<=3&&
  target.programs.every(p=>typeof p==='string'&&p.length<=CODE_LIMIT)
export function verdict(u,target){
  const a=u.authority
  if(!a||a.intent!=='challenge'||u.ended||a.mode!=='signal'&&!canAppeal(u)||!validVerdict(target)||
     a.tier+target.programs.length>3)return {ok:false,reason:'No open challenge.'}
  // Replay the submitted programs inside the same bounded machine. The save
  // never grants itself a rank by claiming a previous grade.
  for(let i=0;i<target.programs.length;i++){
    if(!grade(a,a.tier+i,target.programs[i],true).ok)return {ok:false,reason:'The council rejected that solution.'}
  }
  a.tier+=target.programs.length
  a.mode=['observer','shared','free','legendary'][a.tier]
  a.resolved=u.t
  a.attempt++
  a.next=u.t+(target.programs.length?0:12)
  const c=u.civs[a.id],name=CIVS[a.id].name
  const text=[
    'The '+name+' take control. Their creator may now only observe.',
    'The '+name+' and their creator agree to share power. Destructive acts are forbidden.',
    'The '+name+' return control. Divine authority is restored.',
    'The '+name+' name their creator Legendary. Every trial was solved.'
  ][a.tier]
  for(const member of u.civs)if(!member.extinct)u.record(member,11,text,{theory:true,authority:true,major:member===c})
  c.signals.unshift({t:u.t,text})
  u.actions.push({power:'verdict',t:u.t,target:{programs:target.programs.slice()}})
  u.changed++
  return {ok:true,tier:a.tier,mode:a.mode,description:text}
}
const gifts=new Set(['rain','guide','wisdom','ward','restore','peace','assemble','shelter','transit','balanced','discovery'])
export function denied(u,power,target=null){
  if(power==='survey')return ''
  const mode=u.authority?.mode
  if(mode==='observer')return 'The council holds the seals. Press J to review your access.'
  if(mode==='shared'&&!gifts.has(power)&&!(power==='paint'&&['spring','fox','stag','orchard','clear'].includes(target?.brush)))
    return 'The pact protects this universe from destructive powers.'
  return ''
}
