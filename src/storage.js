import { Multiverse } from './multiverse.js'
import { Clock } from './chronology.js'

const base='aeons.1.'
export const native=!!globalThis.chrome?.webview
export function sendHost(command){
  if(native)globalThis.chrome.webview.postMessage(command)
}
export const defaults={quality:true,motion:!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches,sound:false,clouds:true,labels:true,spin:false,night:false,follow:true,away:false}
export function preferences() {
  try{return {...defaults,...JSON.parse(localStorage.getItem(base+'preferences')||'{}')}}
  catch{return {...defaults}}
}
export function storePreferences(prefs) {
  try{localStorage.setItem(base+'preferences',JSON.stringify(prefs))}catch{}
}
// The universe code chooses a map. The run key belongs to a single playthrough,
// including all its snapshots and nested models. It is never a file path.
let earned=globalThis.aeonsVeteran===true
export function unlocked(){
  if(earned)return true
  try{return localStorage.getItem(base+'veteran')==='1'}catch{return false}
}
export function recognizeVictory(u){
  if(earned||!u||!u.finalTime&&!u.authority)return
  earned=true
  try{localStorage.setItem(base+'veteran','1')}catch{}
  if(native)sendHost('milestone')
}
const runKey=/^[0-9a-f]{32}$/
const closed=new Set(Array.isArray(globalThis.aeonsClosed)?globalThis.aeonsClosed:[])
export const validRun=id=>typeof id==='string'&&runKey.test(id)
export function newRun(){
  const bytes=crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('')
}
export function isSealed(data){
  if(!data)return false
  if(data.sealed===true)return true
  if(!validRun(data.run))return false
  if(closed.has(data.run))return true
  try{return localStorage.getItem(base+'seal.'+data.run)==='1'}catch{return false}
}
export function requireOpen(data){
  if(isSealed(data))throw new Error('This universe was sealed by its inhabitants.')
}
export function closeRun(game){
  const a=game.u.authority
  if(!a||a.mode!=='signal'||a.intent!=='seal'||game.terminating||!validRun(game.run))return false
  recognizeVictory(game.u)
  game.terminating=true
  game.running=false
  game.clock.paused=true
  const data={...dataOf(game),sealed:true}
  closed.add(game.run)
  try{localStorage.setItem(base+'seal.'+game.run,'1')}catch{}
  // Keep the final history. Previous universes and older snapshots are
  // never removed or repurposed as part of the ending.
  saveData(game,'auto',data)
  if(native)sendHost('finishRun:'+game.run)
  else if(typeof window!=='undefined'){
    document.title='Aeons · Universe sealed'
    // A browser can refuse to close a tab that the player opened manually.
    if(window.opener||window.history.length===1)window.close()
    setTimeout(()=>{
      const dialog=document.getElementById('transmission')
      if(dialog)dialog.innerHTML='<p class="sealedTab" role="status">This universe is sealed. You can close this tab.</p>'
    },1800)
  }
  return true
}
export function dataOf(game){
  return {run:game.run,challenge:game.transmission?.snapshot()||game.pendingChallenge||undefined,save:game.worlds.save(),when:Date.now(),clock:game.clock.snapshot(),view:game.view?.snapshot(),ancestors:game.returnViews?.length?game.returnViews:undefined,watchTime:game.visualTime,name:game.worlds.name,year:game.clock.year,age:game.u.observer.age}
}
export function saveData(game,key='auto',data=dataOf(game)) {
  if(!data.sealed&&isSealed(data))return false
  const str=JSON.stringify(data)
  if(native&&key==='auto')sendHost('save:'+str)
  try{
    localStorage.setItem(base+key,str)
    // Keep a periodic restore point independent of the live copy and manual
    // snapshots. Its absence must never turn a successful save into a failure.
    if(key==='auto'&&!data.sealed&&str.length<250000&&data.when-(game.reserveAt||0)>300000) {
      try{
        localStorage.setItem(base+'reserve',str)
        game.reserveAt=data.when
      }catch{}
    }
    game.lastSaved=data.when
    return true
  }catch{return false}
}
export function readCandidates(key='auto'){
  const rows=[]
  const seen=new Set()
  const add=txt=>{
    if(!txt||seen.has(txt))return
    seen.add(txt)
    try{
      const data=JSON.parse(txt)
      if(data&&typeof data==='object')rows.push(data)
    }catch{}
  }
  try{add(localStorage.getItem(base+key))}catch{}
  if(key==='auto'){
    if(native&&typeof globalThis.aeonsRecovery==='string')add(globalThis.aeonsRecovery)
    rows.sort((a,b)=>(b.when||0)-(a.when||0))
    // Do not silently resume a periodic backup when the most recent run ended.
    if(isSealed(rows[0]))return []
    try{add(localStorage.getItem(base+'reserve'))}catch{}
    return rows.filter(r=>!isSealed(r))
  }
  return rows
}
export function readData(key='auto') {return readCandidates(key)[0]||null}
export function loadData(data,prefs,away=false,restored,now=Date.now()) {
  requireOpen(data)
  if(!data||!data.clock||typeof data.clock!=='object'||!data.save||!Number.isFinite(data.when))throw new Error('This file is not an Aeons save.')
  const worlds=restored||Multiverse.load(data.save)
  const clock=new Clock(worlds,{length:80,...data.clock})
  const held=data.view?.visit?.hold&&!data.view?.flight
  const interrupted=worlds.signalDepth>=0||(data.challenge&&worlds.active.authority)
  const elapsed=away&&!interrupted&&prefs.away&&!clock.paused&&!held&&!worlds.root.ended?Math.max(0,Math.min(604800,(now-data.when)/1000)):0
  if(elapsed)clock.advance(elapsed,24,true)
  return {worlds,clock,view:data.view,elapsed}
}
export function exportData(game) {
  const text=JSON.stringify(dataOf(game))
  if(native){sendHost('export:'+text);return}
  const blob=new Blob([text],{type:'application/json'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download='Aeons-year-'+game.clock.year+'.aeons'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
