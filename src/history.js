import {Multiverse} from './multiverse.js'
import {Universe} from './sim.js'
import {loadData,requireOpen} from './storage.js'
import {format,yearAt} from './core.js'

// A save is still a portable seed plus a validated command stream. A single
// disposable IndexedDB record speeds repeat visits to a large local game.
// Structured cloning preserves shared colony, front and war references.
// An imported file can never supply its own executable or cached world.
let dbPromise,writing=false
const rules=typeof __RULES__==='string'?__RULES__:'unbundled'
const threshold=760
const times=new WeakMap()
function db(){
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
    const req=indexedDB.open('Aeons replay cache',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('recent')
    req.onsuccess=()=>resolve(req.result)
    req.onerror=req.onblocked=()=>reject(new Error('No replay cache'))
  })
  return dbPromise
}
export async function remember(u){
  if(!u||u.t<threshold||writing||typeof indexedDB==='undefined')return
  const prev=times.get(u)
  if(prev&&u.t-prev.t<150&&u.actions.length===prev.actions)return
  if(prev&&performance.now()-prev.at<18000)return
  writing=true
  try{
    const store=await db()
    const {onEvent,onUnlock,ground,groundKey,wards,...copy}=u
    const tx=store.transaction('recent','readwrite')
    tx.objectStore('recent').put({rules,copy},'prime')
    const stamp={t:u.t,actions:u.actions.length,at:performance.now()}
    await new Promise((resolve,reject)=>{
      tx.oncomplete=resolve
      tx.onabort=tx.onerror=reject
    })
    times.set(u,stamp)
  }catch{}finally{writing=false}
}
export function verifyCheckpoint(data,copy){
  if(!copy||data.seed!==copy.seed||data.t<copy.t||!Number.isSafeInteger(copy.t)||copy.t<0||
    copy.allowOverride!==(data.allowOverride??true)||copy.weatherSince!==(data.weatherSince??data.t)||copy.risk!==(data.risk??'normal')||copy.strife!==(data.strife??'normal')||copy.since!==(data.since??data.t)||
    copy.civs.length!==(data.species??9)||!Array.isArray(data.actions)||data.actions.length<copy.actions.length)return null
  if(data.actions[copy.actions.length]?.t<copy.t)return null
  if(JSON.stringify(copy.actions)!==JSON.stringify(data.actions.slice(0,copy.actions.length)))return null
  if(!copy.civs.every((c,i)=>c.id===i&&c.worlds.every(w=>copy.systems[w.id]?.planets.includes(w))&&
      c.worlds.reduce((a,w)=>a+w.pop,0)===c.pop&&(!c.gov.war||c.gov.war.fronts.every(f=>copy.civs[f.civ]?.gov.war===c.gov.war))))return null
  const u=Object.assign(Object.create(Universe.prototype),copy,{onEvent:null,onUnlock:null,wards:[]})
  Object.defineProperty(u,'allowOverride',{value:copy.allowOverride,enumerable:true,writable:false})
  times.set(u,{t:u.t,actions:u.actions.length,at:performance.now()})
  return u
}
async function checkpoint(data){
  if(data?.t<threshold||typeof indexedDB==='undefined')return null
  try{
    const store=await db()
    const {copy,rules:savedRules}=await new Promise((resolve,reject)=>{
      const req=store.transaction('recent').objectStore('recent').get('prime')
      req.onsuccess=()=>resolve(req.result||{})
      req.onerror=reject
    })
    if(rules===savedRules)return verifyCheckpoint(data,copy)
  }catch{}
  return null
}
const yieldUI=()=>new Promise(r=>setTimeout(r,0))
export async function loadHistory(game,makeSteps,automatic=false){
  if(game.replaying)throw new Error('Already restoring history')
  game.replaying=true
  game.cancelLoad=false
  game.pressed.clear()
  game.view.detail?.avatar?.release()
  const node=document.getElementById('historyLoad')
  const cancel=document.getElementById('stopLoad')
  const status=node.querySelector('p'),bar=node.querySelector('progress')
  const active=document.activeElement
  const reset=()=>{
    node.hidden=false
    cancel.hidden=false
    cancel.textContent=automatic?'Return to creation':'Cancel'
    cancel.onclick=()=>{game.cancelLoad=true}
    cancel.focus({preventScroll:true})
  }
  try{
    const steps=await makeSteps()
    let start=performance.now()
    let last=start
    for(;;){
      const result=steps.next()
      if(result.done)return result.value
      const now=performance.now()
      if(now-last<21)continue
      if(now-start>190){
        if(node.hidden)reset()
        const {t,end}=result.value
        bar.value=end?t/end:1
        status.textContent='Year '+format(yearAt(t))+' of '+format(yearAt(end))
      }
      await yieldUI()
      if(game.cancelLoad){steps.return();throw new Error('Cancelled')}
      last=performance.now()
    }
  }finally{
    node.hidden=true
    cancel.onclick=null
    game.replaying=false
    game.realLast=Date.now()
    active?.focus?.({preventScroll:true})
  }
}
export async function prepareHistory(game,data,automatic=false){
  requireOpen(data)
  const start=Date.now()
  const worlds=await loadHistory(game,async()=>{
    const cached=await checkpoint(data.save)
    game.cachedAt=cached?.t||0
    return Multiverse.loadSteps(data.save,cached)
  },automatic)
  return loadData(data,game.prefs,automatic,worlds,start)
}
