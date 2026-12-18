import {CIVS, AGES, HOME, STARS, SCOPES, SPEEDS, UNLOCK, clamp, format, quantity, short, yearAt, galaxyMeta, starMeta, worldMeta, homeStar} from './core.js'
import { POWERS } from './sim.js'
import { census, ageFraction, timeLabel } from './chronology.js'
import { beliefName } from './multiverse.js'
import { habitability } from './geography.js'
import {icon,mark,eventIcon} from './icons.js'
import { BLOCK,HOUSES,HOUSE_SIZE } from './residents.js'
import {finishedLots,projectStage,projectProgress,projectNames} from './layout.js'
import {dockName,shipRole} from './orbit.js'
import {moduleInfo,watts} from './energy.js'
import {stateOf} from './damage.js'
import {forecast,conditionChip} from './forecast.js'
import {zones,wardNames} from './urban.js'
import {denied,statusTitle} from './authority.js'
import {readData,isSealed} from './storage.js'
import {captureFocus,restoreFocus} from './focus.js'
import {leaderRef} from './leadership.js'
import {coordinates,keyOf} from './space.js'

export const $=id=>document.getElementById(id)
export const esc=str=>String(str??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const attr=(heading,explanation='')=>' data-title="'+esc(heading)+'"'+(explanation?' data-desc="'+esc(explanation)+'"':'')
export const btn=(data,ico,title,desc='',cls='round',size=19)=>'<button class="'+cls+'" '+data+' aria-label="'+esc(title)+'"'+attr(title,desc)+'>'+icon(ico,size)+'</button>'
const titles=['Planet','System','Galaxy','Universe']
const types=['planet','system','galaxy','universe']
const colors={weather:'#9fdefc',spaceWeather:'#c6a7ff',politics:'#ffde9c',war:'#ff996a',energy:'#9cddec',settlement:'#e9bd79',people:'#91d7ba',travel:'#a9c5ff',fire:'#f5bc7c',contact:'#72e0e4',grace:'#94e4c4',wrath:'#fa9281',belief:'#ceacf4',tech:'#87dceb'}
// Live readouts update even when a counter only changed in its tooltip.
// Keep the same controls under a held pointer, including the progress bar
// and its hover state. A different command or target gets a fresh button.
const readouts=new Set(['summary','date','neighborhood','residentInfo','walker','tooltip'])
function patchReadout(node,next){
  let child=node.firstChild
  for(const fresh of next.childNodes){
    if(!child){node.appendChild(fresh.cloneNode(true));continue}
    const after=child.nextSibling
    if(!child.isEqualNode(fresh)){
      if(child.nodeName!==fresh.nodeName||child.id!==fresh.id||child.nodeName==='svg'||grants.has(child)||
        child.nodeName==='BUTTON'&&!sameCommand(child,fresh)){
        child.replaceWith(fresh.cloneNode(true))
      }else if(child.nodeType===Node.TEXT_NODE){
        child.data=fresh.data
      }else{
        for(const attr of Array.from(child.attributes))if(!fresh.hasAttribute(attr.name))child.removeAttribute(attr.name)
        for(const attr of fresh.attributes)if(child.getAttribute(attr.name)!==attr.value)child.setAttribute(attr.name,attr.value)
        patchReadout(child,fresh)
      }
    }
    child=after
  }
  while(child){const after=child.nextSibling;child.remove();child=after}
}
function sameCommand(a,b){
  const keys=new Set([...Object.keys(a.dataset),...Object.keys(b.dataset)])
  for(const key of keys)if(key!=='title'&&key!=='desc'&&a.dataset[key]!==b.dataset[key])return false
  return true
}
export function put(id,html,live=false) {
  const node=typeof id==='string'?$(id):id
  if(node._content!==html){
    const active=captureFocus(node)
    if((live||readouts.has(node.id))&&node.hasChildNodes()&&html){
      const template=document.createElement('template')
      template.innerHTML=html
      patchReadout(node,template.content)
    }else node.innerHTML=html
    node._content=html
    if(active&&!node.contains(document.activeElement))restoreFocus(node,active)
  }
}
// Reflect the same permission checks in every entry point, including
// contextual commands. Keep disabled states that already belong to the UI.
const grants=new WeakMap()
const powerButtons='button:is([data-power],[data-power-here],[data-fate],[data-order],[data-brush],[data-impact],[data-ark],[data-action="ward"])'
export function showAccess(node,u){
  const level=u.authority?.mode
  const restricted=level==='observer'||level==='shared'
  if(!restricted&&!node.classList.contains('hasLimits'))return
  node.classList.toggle('hasLimits',restricted)
  for(const el of node.querySelectorAll(powerButtons)){
    const d=el.dataset
    const id=d.power||d.powerHere||d.fate||d.impact||d.order||(d.brush?'paint':d.ark!=null?'guide':'ward')
    const reason=denied(u,id,d)
    const saved=grants.get(el)
    if(reason){
      if(!saved)grants.set(el,[el.disabled,d.title,d.desc])
      el.disabled=true
      el.classList.add('sealedPower')
      d.title='Power locked'
      d.desc=reason
    }else if(saved){
      el.disabled=saved[0]
      el.classList.remove('sealedPower')
      if(saved[1])d.title=saved[1];else delete d.title
      if(saved[2])d.desc=saved[2];else delete d.desc
      grants.delete(el)
    }
  }
}
export function recoveryAvailable(){
  const data=readData('mercy')
  return data&&!isSealed(data)
}
function recovery(){
  return recoveryAvailable()?'<button data-load="mercy" class="minorBtn">'+icon('back',15)+'Before destruction</button>':''
}
export function eventItem(e,i,other='',full=false) {
  const y=yearAt(e.t)
  return '<button data-event="'+i+'" class="event" '+other+' style="--accent:'+(colors[e.type]||'#ebc47e')+'">'+
    '<span class="orb">'+icon(eventIcon[e.type],16)+'</span><span class="copy"><time>Year '+format(y)+'</time><span class="words">'+esc(e.text)+'</span></span>'+(full?icon('forward',14):'')+'</button>'
}
function stat(ico,title,value,panel,number=false,cl='',desc='') {
  return '<button class="statline '+cl+'" data-panel="'+panel+'"'+attr(title,desc)+'>'+icon(ico,19)+title+'<strong class="'+(number?'digit':'')+'">'+esc(value)+'</strong></button>'
}
export class HUD {
  constructor(game) {
    this.game=game
    this.markers=new Map()
    this.lastTime=''
    put(document.querySelector('.brand'),mark+'<span>AEONS<span class="epithet">The God Simulator</span></span>')
    put(document.querySelector('.journalHeading'),icon('book',19)+'Chronicle <span class="bar"></span>'+icon('forward',14))
    put($('loading').querySelector('.loadMark'),mark)
    this.tip=null
    this.hover=null
    this.tooltipEvents()
    // More world facts, a wrapped era name or extra conditions can all
    // change the remaining height without a window resize.
    const rail=new ResizeObserver(()=>this.fitEvents())
    for(const id of ['stage','summary'])rail.observe($(id))
    rail.observe(document.querySelector('.journalHeading'))
    new MutationObserver(()=>this.fitEvents()).observe($('recent'),{childList:true})
  }
  fitEvents(){
    const activity=$('activity'),feed=$('recent')
    if(!activity.offsetHeight||!feed.offsetWidth)return
    const gap=innerHeight<710?14:22
    const header=feed.getBoundingClientRect().top-activity.getBoundingClientRect().top
    const room=activity.getBoundingClientRect().bottom-$('summary').getBoundingClientRect().bottom-gap-header
    let height=0,full=false
    for(const el of feed.children){
      const h=el.getBoundingClientRect().height
      if(height+h>room)full=true
      if(!full)height+=h
      el.inert=full
      el.setAttribute('aria-hidden',String(full))
    }
    feed.style.height=Math.ceil(height)+'px'
  }
  tooltipEvents() {
    const hide=()=>this.hideTip()
    document.addEventListener('pointerover',e=>{
      if(e.pointerType==='touch')return
      const button=e.target.closest('[data-title]')
      if(button&&button!==this.hover) {
        hide()
        this.hover=button
        this.timer=setTimeout(()=>this.showTip(button),button.dataset.desc?170:435)
      }
    })
    document.addEventListener('pointerout',e=>{
      const parent=e.target.closest('[data-title]')
      if(parent&&parent===this.hover&&!parent.contains(e.relatedTarget))hide()
    })
    document.addEventListener('pointerdown',hide)
    window.addEventListener('blur',hide)
    window.addEventListener('resize',hide)
  }
  hideTip(){clearTimeout(this.timer);this.hover=null;$('tooltip').hidden=true}
  showTip(b) {
    if(!b.isConnected||b!==this.hover||!b.dataset.title)return
    const el=$('tooltip'),rect=b.getBoundingClientRect()
    put(el,'<b>'+esc(b.dataset.title)+'</b>'+(b.dataset.desc?'<div>'+esc(b.dataset.desc)+'</div>':''))
    el.hidden=false
    const w=el.offsetWidth,h=el.offsetHeight
    let left=rect.x+(rect.width-w)/2,top=rect.bottom+12
    if(rect.bottom+h+25>innerHeight)top=rect.top-h-12
    if(b.classList.contains('power')&&innerWidth>760){left=rect.left-w-15;top=rect.top+(rect.height-h)/2}
    if(b.classList.contains('statline')||b.id==='era'){left=rect.right+16;top=rect.top+(rect.height-h)/2}
    el.style.left=clamp(left,8,innerWidth-w-8)+'px'
    el.style.top=clamp(top,8,innerHeight-h-8)+'px'
  }
  toast(message,ico='spark',ms=3300) {
    clearTimeout(this.toastTimer)
    const node=$('toast')
    node.innerHTML=icon(ico,19)+'<span>'+esc(message)+'</span>'
    node.hidden=false
    this.toastTimer=setTimeout(()=>node.hidden=true,ms)
  }
  top() {
    const a=this.game,{u,view,clock,prefs}=a
    put('scopes',SCOPES.map((name,i)=>{
      const selected=i===view.mode&&!view.flight
      const data=i===0?'Follow a settlement down to the surface.':i===1?'Visit planets, dwarf planets and moons.':i===2?'Follow ships between stars.':'Explore the full network of galaxies.'
      return '<button data-scope="'+i+'" class="'+(selected?'selected':'')+'" '+attr(name+' view',data)+' aria-label="'+name+'" aria-pressed="'+selected+'">'+icon(types[i],20)+'<span>'+name+'</span>'+'</button>'
    }).join('')+'<button data-action="fly" class="flyBtn '+(view.flight?'selected':'')+'" aria-label="Free flight" aria-pressed="'+!!view.flight+'"'+(view.flight?attr('Leave flight','V · Return to your previous view.'):attr('Free flight','V · Explore the stars while life continues at home.'))+'>'+icon('rocket',19)+'<span>Fly</span></button>')
    put('utilities',btn('data-action="audio"',prefs.sound?'sound':'muted',prefs.sound?'Mute audio':'Enable audio','M · Ambient music and event sounds')+
      btn('data-panel="guide"','help','How to play','Controls and the rules of the universe')+
      btn('data-action="full"',a.fullscreen?'restore':'full',a.fullscreen?'Leave fullscreen':'Fullscreen','F')+
      '<button data-panel="settings" class="round gameMenu" aria-label="Game menu" aria-haspopup="true" aria-controls="drawer"'+attr('Game menu','Save, load, explore or change settings.')+'>'+icon('settings',19)+'<span>Menu</span></button>')
    put('parent',a.worlds.depth?'<button class="worldPath" data-action="ascend">'+icon('back',15)+'<b>'+esc(a.worlds.name)+'</b> · Return to creator</button>':'')
    const date=(a.view.detail?.hold?'Held · ':clock.paused?'Paused · ':'')+'Year '+format(clock.year)
    $('date').classList.toggle('paused',clock.paused)
    put('date','<span class="gild"></span><span>'+date+'</span><span class="gild"></span>')
    put('controls',btn('id="pause" data-action="pause" aria-pressed="'+clock.paused+'"',clock.paused?'play':'pause',clock.paused?'Resume':'Pause','Space','',21)+'<span class="sep"></span>'+
      SPEEDS.map((s,i)=>'<button data-speed="'+s+'" class="'+(clock.speed===s?'selected':'')+'" aria-pressed="'+(clock.speed===s)+'"'+attr(s+'× speed','About '+(clock.length/s).toFixed(clock.length%s?1:0)+' hours to connect the universe from the beginning.')+'>'+s+'×</button>').join(''))
    this.tourStatus()
  }
  tourStatus(){
    const t=this.game.tour
    const label=t.active?'Stop tour':'World tour'
    const hint=t.active?'T · Stay here and control the camera.':'T · Follow life automatically. Drag to take over at any time.'
    const tour='<button class="round tourBtn" data-action="tour" aria-label="'+label+'" aria-pressed="'+t.active+'"'+attr(label,hint)+'>'+icon('compass',19)+'<span>'+label+'</span></button>'
    put('camera',tour+btn('data-action="cinema"','eye','Cinematic view','H · Hide the interface and watch')+btn('data-action="resetCamera"','locate','Recenter view','R · Reset orientation and zoom')+'<div class="pair">'+btn('data-action="zoomOut"','minus','Zoom out','−','iconBtn',18)+'<span></span>'+btn('data-action="zoomIn"','plus','Zoom in','+','iconBtn',18)+'</div>')
    $('tour').hidden=!t.active
    if(t.active)put('tour','<span>'+icon('compass',17)+esc(t.title)+'</span>'+btn('data-action="tourNext"','forward','Next stop','Continue the tour','iconBtn',17)+btn('data-action="tour"','close','Stop here','T · End the tour','iconBtn',17))
  }
  powers(){
    const a=this.game
    document.body.classList.toggle('showPowers',!!a.view.detail?.showPowers)
    const rank=statusTitle(a.u.authority?.mode)
    const title=rank?'Divine powers · '+rank:'Divine powers'
    const help=rank?'J · Review your privileges and rewards.':'J · Shape the world, visit a resident or end this universe.'
    const glyph=rank==='Legendary'?'star':rank==='Observer access'?'lock':'universe'
    put('powers','<span class="caps">Powers</span>'+btn('data-panel="divinity"',glyph,title,help,'power ultimate',25)+POWERS.map((p,i)=>{
      const data=a.powerData(p)
      return (i===3?'<i class="split"></i>':'')+'<button data-power="'+p.id+'" class="power '+(a.power===p.id?'chosen':'')+'" style="--p:'+p.color+'" aria-label="'+p.name+'" aria-pressed="'+(a.power===p.id)+'"'+attr(p.name,data.description)+'>'+icon(p.icon,26)+'</button>'
    }).join(''))
    const m=$('powerMode')
    m.hidden=!a.power
    document.body.classList.toggle('aiming',!!a.power)
    if(a.power) {
      const i=POWERS.findIndex(v=>v.id===a.power),p=POWERS[i],data=a.powerData(p)
      if(a.view.detail)data.target='Select the scene to use '+p.name+' in '+a.view.detail.town.name+'.'
      put(m,'<div class="chosenPower" style="--p:'+p.color+'">'+icon(p.icon,24)+'<div><b>'+p.name+'</b><span>'+data.target+'</span></div>'+btn('data-action="cancelPower"','close','Cancel','Esc','iconBtn',16)+'</div>')
    }
  }
  summary() {
    const a=this.game,{u,clock,view}=a
    const c=a.civ,mode=view.mode,obj=view.object
    const profile=CIVS[c.id],meta=worldMeta(u.seed,view.id,view.ix),sun=meta.star
    const body=mode===0,uninhabited=body&&!obj.w
    const galaxy=galaxyMeta(u.seed,sun.g)
    const title=body?meta.name:mode===1?sun.sun:mode===2?galaxy.name:'Universe'
    const subtitle=body?(meta.moon?'Natural satellite':obj.w?.home?'Homeworld':obj.w?'Colony':meta.gas?'Gas giant':'Frontier world'):mode===1?'Star system':mode===2?'Galaxy':'Known space'
    let html='<div class="eyebrow"><i class="mini"></i>'+subtitle+'</div>'+
      '<button class="title '+(title.length>7?'long':'')+'" data-panel="atlas"'+attr('Open atlas','Browse settlements, worlds and discovered civilizations.')+'><span>'+esc(title)+'</span>'+icon('down',17)+'</button>'
    if(u.ended){
      document.body.classList.add('ended')
      put('summary','<div class="caps">The last light</div><h2>The universe is silent</h2><p>Every star in '+esc(a.worlds.name)+' has faded.</p>'+(a.worlds.depth?'<button data-action="ascend" class="minorBtn">Return to creator</button>':'')+recovery()+'<button data-action="new" class="minorBtn">'+icon('spark',16)+'Create a universe</button>')
      return
    }
    document.body.classList.remove('ended')
    if(view.chart)return view.chart.summary()
    if(view.remote&&!view.flight)return this.remoteSummary(view.remote)
    if(view.station&&obj.port.state)return this.portSummary(view.station)
    if(body&&obj.vacant){
      put('summary','<div class="eyebrow">Debris field</div><div class="title">'+esc(meta.name)+'</div>'+recovery()+'<button data-scope="1" class="minorBtn">View system</button>')
      put('quick','');put('recent','')
      return
    }
    if(body&&obj.w?.home){
      html+='<div class="starAddress"><button data-panel="world"'+attr('Place of origin',meta.name+' orbits '+sun.sun+' in '+galaxy.name+'. Open the planet profile.')+'>'+icon('system',15)+'<span>'+esc(sun.sun)+'</span><i></i>'+icon('galaxy',15)+'<span>'+esc(galaxy.name)+'</span></button></div>'
    }
    const ag=AGES[c.age],pct=Math.min(100,Math.floor(ageFraction(c,u.t,clock.fraction)*100))
    if(!uninhabited){
      html+='<button id="era" data-panel="ages"'+attr('History of the ages',c.age===17?'The Cosmic Age has begun.':'Advancing toward the '+AGES[c.age+1].name+'.')+'><span class="eraHead">'+icon(ag.icon,20)+'<b>'+ag.name+'</b><span class="num">'+pct+'%</span></span><span class="track"><i style="width:'+pct+'%"></i></span></button>'
    }
    if(body) {
      if(obj.w) {
        const pop=census(c,u.t,clock.fraction,obj.w)
        html+=stat('people','Population',short(pop),'world',true,'',format(pop)+' inhabitants')
        html+=stat('town','Settlements',format(obj.settlements.length),'atlas',true,'','Open the settlement directory')
        html+=stat('tribe','Species',profile.name,'species',false,'','Inspect civilizations and first contacts')
        html+=stat('eye','Awareness',beliefName(c),'beliefs',false,c.belief?'aware':'','What the inhabitants believe about you')
      } else {
        html+=stat('earth','Terrain',habitability[meta.biome],'world')
        html+=stat('planet','Radius',format(meta.radius)+' km','world')
        html+=stat('system','Star',sun.sun,'atlas')
        html+=meta.gas?'':'<button class="minorBtn" data-ark="'+view.ix+'">'+icon('flag',16)+'Guide an ark</button>'
      }
    } else {
      const list=mode===1?[u.systems[view.id]].filter(w=>u.visible(w)):mode===2?u.systems.slice(sun.g*STARS,(sun.g+1)*STARS).filter(w=>u.visible(w)):null
      let total=0,count=0
      if(list)for(const star of list)for(const w of star.planets){total+=w.pop;count++}
      else {total=u.total;count=u.totalWorlds}
      html+=stat('people','Population',short(total),'species',true,'',format(total)+' known inhabitants')
      html+=stat('planet','Settled worlds',format(count),'atlas',true)
      if(mode===1)html+=stat('system','Moons',format(sun.satellites.length),'atlas',true)
      if(mode===2)html+=stat('system','Settled stars',format(list.length),'atlas',true)
      if(mode===3)html+=stat('galaxy','Galaxies',format(u.regions.filter(r=>u.visible(r)).length),'atlas',true)
      html+=stat('tribe','Known species',u.seen.size,'species',true)
    }
    if(!uninhabited)html+='<div class="govLinks"><button data-panel="'+(c.gov.war?'conflicts':'society')+'" '+(c.gov.war?'class="war"':'')+attr('Society','P · Inspect leaders, factions, unrest and conflicts.')+'>'+icon(c.gov.war?'flag':'columns',15)+(c.gov.war?'At war':'Society')+'</button><button data-panel="energy"'+attr('Kardashev scale','K · Power use, infrastructure and energy policy.')+'>'+icon('zap',15)+(c.grid.k<0?'Energy':'K '+c.grid.k.toFixed(2))+'</button></div>'
    const buffs=[['blessed','rain','Blessed','#8de5df'],['blighted','dry','Blight','#efac75'],['dark','eclipse','Dark age','#d8b4ff']]
    let conditions=''
    if(!uninhabited) for(const [k,s,name,hue] of buffs){
      if(c[k]>u.t)conditions+='<button class="buff" data-panel="beliefs" style="color:'+hue+'"'+attr(name,'Lasts until year '+format(yearAt(c[k]))+'.')+'>'+icon(s,13)+name+'</button>'
    }
    if(conditions)html+='<div id="conditions">'+conditions+'</div>'
    if(mode||view.id!==u.observer.home||view.ix!==u.observer.homeIx)html+='<button class="minorBtn originLink" data-action="origin"'+attr('Return to your homeworld','Home · '+u.observer.origin.galaxy+' / '+u.observer.origin.star)+'>'+icon('home',15)+esc(u.observer.origin.world)+'</button>'
    if(c.simulation&&!uninhabited)html+='<button class="minorBtn model" data-panel="beliefs">'+icon('layers',15)+'Visit simulation '+icon('forward',12)+'</button>'
    put('summary',html)
    const n=innerHeight<710?2:3
    put('recent',c.log.slice(0,n).map((e,i)=>eventItem(e,i)).join(''))
    if(!mode&&view.nav.zoom>8&&view.object.settlements[view.object.focus]) {
      const town=obj.settlements[obj.focus]
      put('quick','<button class="minorBtn smallPlace" data-city="'+view.object.focus+'">'+icon('town',16)+esc(town.name)+' '+icon('forward',12)+'</button>')
    }else if(obj.port?.state)put('quick','<button class="minorBtn smallPlace" data-action="station"'+attr('Space station','O · Visit, dock and inspect orbital operations.')+'>'+icon('orbit',16)+'Space station '+icon('forward',12)+'</button>')
    else if(mode===1)put('quick','<button class="minorBtn smallPlace" data-action="overview">'+icon('system',16)+(view.nav.targetZoom<.55?'Inner planets':'Full system')+'</button>')
    else put('quick','')
  }
  portSummary(v){
    const {port,current:m}=v,s=port.state
    const next=v.nextBay
    const bay=v.dock<0?(s.grounded?'Arrivals on weather hold':next<0?s.count<4?'Docks under development':'Docks offline':'Dock at '+dockName(next)):v.docked?'Launch from '+dockName(v.dock):'Abort docking'
    const outside='<button class="minorBtn" data-action="leaveStation">'+icon('back',15)+esc(port.planet.meta.name)+'</button>'
    let html='<div class="portCard">'+outside+'<div class="caps">Orbital settlement</div><button class="portTitle" data-panel="manifest">'+esc(port.name.split(' · ').at(-1))+icon('down',15)+'</button>'
    html+='<button class="portData" data-panel="manifest">'+icon('people',16)+format(s.crew)+' crew · '+quantity(s.count,'module')+icon('forward',13)+'</button>'
    html+='<button class="portData" data-panel="manifest">'+icon('rocket',16)+s.flights+' / '+quantity(s.fleet,'ship')+' active'+icon('forward',13)+'</button>'
    if(m){
      const note=m.kind==='module'?moduleInfo(m.i).job:shipRole(m.i)
      html+='<div class="portPart"><b>'+esc(m.name)+'</b><p>'+esc(note)+'</p><span class="'+(m.scar?'hurt':'')+'">'+(m.building?Math.round(s.work*100)+'% complete':stateOf(m.scar)+(m.scar?' · '+Math.round((1-m.scar.loss)*100)+'% intact':''))+'</span></div>'
    }else if(s.scars.length){
      html+='<div class="portPart hurt">'+s.scars.length+' damaged · '+quantity(s.offline,'module')+' offline</div>'
    }else if(s.count<s.demand){
      html+='<button class="portPart" data-node="module" data-id="'+s.count+'">Building '+moduleInfo(s.count).name.toLowerCase()+' · '+Math.floor(s.work*100)+'%<span class="track"><i style="width:'+s.work*100+'%"></i></span></button>'
    }else html+='<div class="portPart">'+watts(s.watts)+' · '+(s.count===61?'Fully built':'In service')+'</div>'
    html+='<div class="shipLine">'+icon('spark',14)+'Starling · '+(v.dock>=0?(v.docked?'Docked':'Approaching')+' · '+dockName(v.dock):'In flight')+'</div>'
    html+='<button class="dockButton" data-action="dock" '+(v.dock<0&&next<0?'disabled':'')+attr('Starling','D · Dock or launch your personal ship.')+'>'+icon('rocket',16)+esc(bay)+'</button>'
    html+='<button class="deckButton" data-action="walk">'+icon('person',16)+'Walk aboard · I</button>'
    html+='<div class="govLinks"><button data-panel="manifest">'+icon('book',15)+'Manifest</button><button data-panel="divinity">'+icon('spark',15)+'Powers</button></div>'
    put('summary',html+'</div>')
    put('quick',m?'<button class="minorBtn" data-action="resetCamera">'+icon('back',15)+'Whole station</button>':'')
    put('recent','')
  }
  remoteSummary(p){
    const a=this.game,v=a.view,u=a.u
    const sys=p.ix<0
    const saved=v.pins.some(t=>keyOf(t)===keyOf(p))
    const place=(ix,ico,name)=>'<button class="minorBtn" data-destination="'+keyOf({...p,ix})+'">'+icon(ico,15)+esc(name)+'</button>'
    let html='<div class="eyebrow"><i class="mini"></i>'+(sys?'Frontier system':p.m.moon?'Survey moon':p.m.gas?'Gas giant':'Survey planet')+'</div><div class="title '+(p.name.length>7?'long':'')+'">'+esc(p.name)+'</div>'
    html+='<button class="coordinate" data-panel="locations">'+esc(coordinates(p))+icon('forward',14)+'</button>'
    html+='<div class="mapLinks"><button data-scope="2">'+icon('galaxy',15)+esc(p.galaxy)+'</button>'+(!sys?place(-1,'sun',p.star.sun):'')+'</div>'
    if(sys){
      html+='<div class="bodyShelf">'
      for(let j=0;j<p.star.count;j++){
        const q=worldMeta(p.sysSeed,p.id,j)
        html+=place(j,'planet',q.name)
      }
      html+='</div>'
    }else{
      html+=stat('planet','Radius',format(p.radius)+' km','climate')+stat('orbit','Orbit',Number(p.m.au.toFixed(3))+' AU','climate')
    }
    html+='<div class="mapShelf"><button data-action="fly">'+icon('rocket',15)+'Fly</button><button data-action="saveRemote">'+icon(saved?'check':'star',15)+(saved?'Saved':'Save')+'</button><button data-panel="divinity">'+icon('spark',15)+'Powers</button><button data-action="origin">'+icon('home',15)+'Home</button></div>'
    put('summary',html);put('recent','');put('quick','')
  }
  update(){
    this.top();this.summary();this.powers()
    for(const id of ['powers','summary'])showAccess($(id),this.game.u)
    const {clock,u,view}=this.game
    const pin=$('climatePin'),climate=view.mode||view.flight||view.object.vacant?null:forecast(this.game)
    pin.hidden=!climate&&(!view.mode||!!view.flight||u.ended)
    if(climate)put(pin,conditionChip(climate,u.t))
    else if(!pin.hidden)put(pin,'<span class="climIcon cosmic">'+icon('cloud',17)+'</span>'+(view.mode===1?'System climates':'Climate & sky'))
    const bar=$('catchUp')
    bar.hidden=!clock.pending||u.ended
    if(!bar.hidden){
      const stopped=clock.paused||(!view.flight&&view.detail?.hold)
      bar.firstElementChild.textContent=(stopped?'Catch-up paused':'Catching up')+' · '+timeLabel(Math.ceil(clock.pending)).trim()+' left at 1×'
    }
    if(this.game.view.detail)this.neighborhood()
    if(this.hover&&!this.hover.isConnected)this.hideTip()
    else if(this.hover&&!$('tooltip').hidden)this.showTip(this.hover)
  }
  neighborhood() {
    const a=this.game,v=a.view,d=v.detail,s=d.town
    const back='<button data-action="backToMap" class="minorBtn">'+icon('back',15)+esc(v.object.meta.name)+'</button>'
    const count=d.population
    const plan=v.object.towns.plans[d.townIndex],current=plan.project
    const pct=Math.floor(100*projectProgress(s,a.clock.fraction))
    const damage=plan.damaged.length,flames=plan.damaged.filter(h=>h.damage.fire>a.u.t).length
    const progress=damage?' · '+(flames?flames+' burning':damage+' damaged'):current?' · '+projectNames[current.kind]+' '+pct+'%':plan.ruined?' · Recovering':''
    const lots='<button class="lotBtn" data-action="works" aria-pressed="'+!!d.tracking+'"'+attr(d.tracking?'Stop tracking construction':'Watch construction',current?projectStage(pct/100):'Look over the settlement and its streets.')+'>'+icon('town',15)+quantity(finishedLots(s),'lot')+progress+icon('locate',13)+'</button>'
    const blocks='<button class="lotBtn zoneBtn" data-panel="districts"'+attr('Districts and streets','Find a lot, inspect land use and check traffic flow.')+'>'+icon('layers',15)+'Districts'+(d.overlay?' · Map on':'')+'</button>'
    const hold='<button class="minorBtn holdYear" aria-pressed="'+d.hold+'" data-action="holdYear"'+attr(d.hold?'Let history continue':'Hold this year','Keep watching today’s routines while history stands still.')+'>'+icon('clock',14)+(d.hold?'Resume years':'Hold year')+'</button>'
    const powers='<button data-action="localPowers" class="minorBtn" aria-pressed="'+!!d.showPowers+'">'+icon('spark',14)+'Powers</button>'
    const walk='<button class="minorBtn" data-action="walk"'+attr('First person','I · Walk the settlement as a divine traveler.')+'>'+icon('person',15)+'Walk</button>'
    const block='<div class="districtNav">'+btn('data-action="prevBlock" '+(d.block?'':'disabled'),'back','Previous neighborhood','','iconBtn',16)+'<button data-panel="directory" class="areaName">Neighborhood '+format(d.block+1)+' <small>of '+format(d.blocks)+'</small></button>'+btn('data-action="nextBlock" '+(d.block+1>=d.blocks?'disabled':''),'arrow','Next neighborhood','','iconBtn',16)+'</div>'
    put('neighborhood','<div class="localTitle">'+back+'<div class="caps">'+AGES[d.civ.age].name+'</div><button data-panel="directory">'+esc(s.name)+icon('down',16)+'</button><button data-panel="directory" class="residentsBtn">'+icon('people',16)+quantity(count,'resident')+icon('forward',13)+'</button><div class="lotActions">'+lots+blocks+'</div><div class="localActions">'+hold+powers+walk+btn('data-panel="society"',d.civ.gov.war?'flag':'columns','Society','Politics, conflict and energy','minorBtn',16)+'</div></div>'+(d.blocks>1?block:''))
    const watched=d.watched
    let info=''
    if(d.lot!=null&&plan.plots[d.lot]){
      const h=plan.plots[d.lot],z=h.zone&&zones[h.zone]
      info='<div class="caps">'+(z?wardNames[h.ward]+' · '+z.title:'Town center')+'</div><h3>'+projectNames[h.kind]+' · '+(h.index+1)+'</h3>'
      info+='<div class="habit">'+(h.damage?stateOf(h.damage)+' · '+Math.round(100*h.damage.loss)+'% lost':h.underway?projectStage(pct/100):h.value?'Land value '+Math.round(h.value*100)+'% · '+h.nearby+' neighbors':h.finished?'In service':'Reserved')+'</div>'
      info+='<div class="localButtons"><button class="minorBtn" data-panel="districts">'+icon('town',14)+'Districts</button>'+(h.damage?'<button class="minorBtn" data-impact="restore">'+icon('rain',14)+'Repair</button>':h.finished?'<button class="minorBtn" data-panel="divinity">'+icon('spark',14)+'Powers</button>':'')+'<button class="minorBtn" data-action="district" aria-label="Clear selection">'+icon('close',13)+'</button></div>'
    }else if(d.companion){
      const r=d.companion
      info='<div class="caps">'+esc(r.species)+'</div><h3>'+esc(r.name)+'</h3><div class="habit">'+esc(r.activity)+'</div><div class="localButtons"><button class="minorBtn" data-action="district">'+icon('back',14)+'Stop following</button></div>'
    }else if(watched){
      const r=watched.citizen
      const habit=watched.state?.label||r.role
      const name=r.leader?'<button class="followLeader" data-leader="'+leaderRef(r.leader)+'">'+icon('crown',17)+esc(r.leader.given)+icon('forward',13)+'</button>':esc(r.name+' '+r.family)
      info='<div class="caps">Following · '+esc(r.role)+' · Age '+r.years+'</div><h3>'+name+'</h3><div class="habit">'+esc(habit)+'</div><div class="localButtons"><button class="minorBtn" data-node="house" data-id="'+r.house+'">'+icon('home',15)+'Home '+format(r.home+1)+'</button><button class="minorBtn" data-action="district">'+icon('back',14)+'Stop following</button></div>'
    }else if(d.indoor!==null){
      const index=d.block*HOUSES.length+d.indoor
      const household=d.rigs.filter(q=>q.citizen.house===d.indoor)
      const residents=household.map(({citizen:r,state})=>{
        const matches=household.filter(q=>q.citizen.name===r.name)
        const sameAge=matches.some(q=>q.citizen.ordinal!==r.ordinal&&q.citizen.years===r.years)
        const detail=matches.length<2?'':sameAge?' #'+(r.seat+1):' · '+r.years
        const who=r.name+' '+r.family+' · '+r.role+' · Age '+r.years
        const status=state?.indoor?'Inside':'Away'
        const desc='Resident '+format(r.ordinal+1)+' · '+(state?.label||status)
        return '<button class="roomMate" data-node="resident" data-id="'+r.ordinal+'" aria-label="'+esc(who+' · '+status+' · '+desc)+'"'+attr(who,desc)+'>'+esc(r.name)+'<small>'+status+detail+'</small></button>'
      }).join('')
      info='<div class="caps">'+esc(household[0]?.citizen.family)+' household</div><h3>Home '+format(index+1)+'</h3><div class="houseMembers">'+residents+'</div><button class="minorBtn" data-action="district">'+icon('back',14)+'Leave home</button>'
    }else{
      info='<button class="minorBtn" data-panel="directory">'+icon('book',16)+'Resident directory</button><p>Select a person to follow them or a home to see inside.</p>'
    }
    put('residentInfo',info)
    showAccess($('residentInfo'),a.u)
  }
  localLabels() {
    const a=this.game,d=a.view.detail,used=new Set(),boxes=[]
    const priority=n=>n.active?3:n.leader?2:n.kind==='resident'?1:0
    const nodes=a.view.nodes.slice().sort((x,y)=>priority(y)-priority(x))
    if(a.prefs.labels&&!a.cinema)for(const n of nodes) {
      const person=n.kind==='resident'||n.kind==='visitor',name=n.name
      if(!n.major||n.active||d.companion||d.watched&&person||d.indoor!==null)continue
      const x=Math.round(n.x),y=Math.round(n.y-(person?n.rad*.74:17))
      const half=person?Math.max(54,name.length*4+14):name.length*4.2+28
      if(x<half||x>a.view.w-half||y<102||y>a.view.h-115||boxes.some(([u,v])=>Math.abs(u-x)<98&&Math.abs(v-y)<39))continue
      if(x<Math.min(302,a.view.w*.38)&&(y<362||y>a.view.h-214))continue
      if(d.showPowers&&x>a.view.w-142&&y<a.view.h*.5+236&&y>a.view.h*.5-236)continue
      const key=n.kind+n.i
      let el=this.markers.get(key)
      if(!el){
        el=document.createElement('div');$('markers').append(el);this.markers.set(key,el)
      }
      used.add(key);boxes.push([x,y])
      el.style.transform='translate3d('+x+'px,'+y+'px,0)'
      el.className='mapPoint'
      if(n.leader){
        const l=n.leader
        put(el,'<button class="residentLabel official '+l.office+'" data-leader="'+leaderRef(l)+'"'+attr(l.given,l.role+' · Open profile')+'>'+icon('crown',13)+esc(name)+'</button>')
      }else put(el,'<button class="residentLabel '+(person?'citizen':'household')+'" data-node="'+n.kind+'" data-id="'+n.i+'">'+(person?'':icon('home',12))+esc(name)+'</button>')
    }
    for(const [id,m] of this.markers)if(!used.has(id)){m.remove();this.markers.delete(id)}
  }
  drawLabels() {
    if(this.hover&&!this.hover.isConnected)this.hideTip()
    const a=this.game,v=a.view
    if(v.flight){
      for(const m of this.markers.values())m.remove()
      this.markers.clear()
      return
    }
    if(v.detail){this.localLabels();return}
    const used=new Set(),boxes=[]
    const w=v.w,h=v.h,mobile=w<=760
    document.body.classList.toggle('local',v.mode===0&&v.nav.zoom>1.65)
    if(a.prefs.labels&&!a.cinema)for(const n of v.nodes){
      const city=n.kind==='city'
      if(n.x<4||n.x>w-4||n.y<5||n.y>h-6)continue
      let text=n.major
      const anchorX=city?n.x+80:n.x,anchorY=city?n.y-48:n.y+(n.rad||0)+16
      if(mobile&&n.kind!=='city'&&!n.active)text=false
      if(!city||!n.active) {
        if(anchorX<(mobile?110:287)||anchorX>w-(mobile?40:113)||anchorY<88||anchorY>h-90||Math.abs(anchorX-w*.5)<180&&anchorY>h-144||boxes.some(([x,y])=>Math.abs(anchorX-x)<(city?145:91)&&Math.abs(anchorY-y)<(city?49:33)))text=false
      }
      if(city&&!text&&v.nav.zoom<2&&v.nodes.length>21&&n.i%Math.ceil(v.nodes.length/19)!==0)continue
      if(city&&n.i===v.object.focus&&v.nav.zoom>8)continue
      if(!text&&!city)continue
      if(text)boxes.push([anchorX,anchorY])
      const key=n.kind+n.i
      let el=this.markers.get(key)
      if(!el){
        el=document.createElement('div')
        $('markers').append(el)
        this.markers.set(key,el)
      }
      used.add(key)
      el.style.transform='translate3d('+Math.round(n.x)+'px,'+Math.round(n.y)+'px,0)'
      el.className='mapPoint '+(!text?'small':'')+(n.active?' active':'')+(n.fire?' ablaze':n.damaged?' harmed':'')
      const data='data-node="'+n.kind+'" data-id="'+n.i+'" aria-label="'+esc(n.name)+'"'
      if(city){
        const right=anchorX>w-89
        const pop=n.i===0&&v.object.settlements.length===1?census(a.civ,a.u.t,a.clock.fraction,v.object.w):n.pop
        put(el,'<button class="cityPin" '+data+'></button>'+(text?'<button class="callout '+(right?'flip':'')+'" '+data+'>'+icon(n.fire||n.i===0&&a.civ.age===0?'flame':'town',16)+esc(n.name)+'<span class="headcount">'+icon('people',14)+short(pop)+'</span></button>':''))
      }else{
        put(el,'<button class="nodeTag '+(n.active?'owned':'')+(n.home?' birthStar':'')+(n.selected?' marked':'')+'" '+data+' style="--tag:'+(CIVS[n.owner]?.color||'#fce6b6')+'">'+(n.home?icon('home',12):'')+esc(n.name)+'</button>')
        el.firstChild.style.top=Math.min(55,Math.max(7,n.rad+4))+'px'
      }
    }
    for(const [id,m] of this.markers)if(!used.has(id)){m.remove();this.markers.delete(id)}
  }
}
