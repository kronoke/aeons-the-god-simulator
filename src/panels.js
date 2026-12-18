import {CIVS,AGES,STARS,GALAXIES,HOME,SCOPES,SPEEDS,paceName,UNLOCK,yearAt,short,format,quantity,clamp,hash,starMeta,galaxyMeta,homeStar,worldMeta} from './core.js'
import {townRole,POWERS,colonyTowns} from './sim.js'
import {parseCoordinates,coordinates,address,keyOf} from './space.js'
import {reachable} from './fate.js'
import {cityLeader,civilizationLeader,leaderRef,resolveLeader} from './leadership.js'
import {BRUSHES,marksAt,inSeason} from './sandbox.js'
import {government,PARTIES,reputation,ranked} from './civic.js'
import {typeName,milestones,watts,priorityNames,moduleInfo} from './energy.js'
import {shipRole,dockName,canDock} from './orbit.js'
import {stateOf} from './damage.js'
import {zones,wardNames} from './urban.js'
import {finishedLots,projectStage,projectProgress,projectNames,neighborhood} from './layout.js'
import {beliefName} from './multiverse.js'
import {ageFraction,census,timeLabel} from './chronology.js'
import {forecastPanel,skyIndex} from './forecast.js'
import {icon} from './icons.js'
import {$,attr,esc,btn,eventItem,put,recoveryAvailable,showAccess} from './hud.js'
import {statusTitle,canAppeal} from './authority.js'
import {captureFocus,restoreFocus} from './focus.js'
import {habitability} from './geography.js'
import {readData,native,isSealed} from './storage.js'
import {residentCount,resident,rosterYear,schedule,emergencyPlan,motion,BLOCK,HOUSE_SIZE,HOUSES} from './residents.js'

const segment=(s)=>'<div class="caps blockHead">'+esc(s)+'</div>'
function row(label,v,ico='') {
  return '<div class="infoLine">'+(ico?icon(ico,17):'')+'<span>'+esc(label)+'</span><strong>'+esc(v)+'</strong></div>'
}
function action(label,data,ico,cl=''){
  return '<button class="wideBtn '+cl+'" '+data+'>'+icon(ico,17)+'<span>'+esc(label)+'</span>'+icon('forward',14)+'</button>'
}
function powerList(a,atTown=false){
  const buttons=POWERS.map(p=>{
    const target=atTown&&p.id!=='guide'?'data-power-here':'data-power'
    return '<button '+target+'="'+p.id+'" style="color:'+p.color+'"'+attr(p.name,a.powerData(p).description)+'>'+icon(p.icon,17)+p.name+'</button>'
  })
  return '<div class="powerList">'+buttons.join('')+'</div>'
}
function authorityCard(u){
  const a=u.authority,title=statusTitle(a?.mode)
  if(!title)return ''
  const {tier}=a
  const description=[
    'Watch, travel and visit your people. The council holds the divine powers.',
    'Send gifts and relief. The pact forbids destructive powers.',
    'All powers restored. One trial remains for the Legendary title.',
    'All three trials solved. You have every divine power.'
  ][tier]
  const name=CIVS[a.id].name
  const badge=icon(['lock','rain','unlock','star'][tier],20)
  let card='<div class="feature council"><div class="featureTitle">'+badge+title+'</div>'+text(description)
  card+=row(name+' council',tier+' / 3 trials')
  if(canAppeal(u))card+=action(['Challenge the council','Try for full control','Try for Legendary'][tier],'data-action="challenge"','chip')
  else if(tier<3)card+=text('Challenge the council again in year '+format(yearAt(a.next))+'.')
  return card+'</div>'
}
function nav(label,meta,data,ico='planet',color='#eec782',tail=''){
  return '<div class="navLine"><button class="navItem" '+data+'><i class="navIcon" style="color:'+color+'">'+icon(ico,20)+'</i><span><b>'+esc(label)+'</b><small>'+esc(meta)+'</small></span>'+icon('forward',15)+'</button>'+tail+'</div>'
}
function leaderLink(l){
  if(!l)return ''
  return '<button class="leaderLink '+l.office+'" data-leader="'+leaderRef(l)+'">'+
    icon('crown',20)+'<span><small>'+l.role+'</small><b>'+esc(l.given)+'</b></span>'+icon('forward',15)+'</button>'
}
function meter(v,color){
  return '<span class="track" style="--fill:'+color+'"><i style="width:'+clamp(v*100,0,100)+'%"></i></span>'
}
function tabs(values,id,prop) {
  return '<div class="tabs">'+values.map((v,i)=>'<button data-'+prop+'="'+i+'" aria-pressed="'+(i===id)+'" class="'+(i===id?'current':'')+'">'+esc(v)+'</button>').join('')+'</div>'
}
function toggle(label,key,value,desc='') {
  return '<button class="option" role="switch" aria-checked="'+value+'" data-pref="'+key+'"><span>'+esc(label)+(desc?'<small>'+esc(desc)+'</small>':'')+'</span><i></i></button>'
}
const text=s=>'<p>'+esc(s)+'</p>'
function heading(big,small){
  return '<div class="caps">'+esc(small)+'</div><h2>'+esc(big)+'</h2>'
}
const bullet=(s)=>'<li>'+esc(s)+'</li>'
const when=t=>new Date(t).toLocaleString('en-US',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})
const descriptions=[
  'Fire, stone and shared stories bind the first families.',
  'Farmers domesticate crops and settle close to fertile soil.',
  'Makers trade new alloys. Written records outlast their authors.',
  'Tools reshape the hills, and roads carry goods between towns.',
  'Cities build public works and formal schools of thought.',
  'Mills, guilds and libraries draw villages into larger communities.',
  'Artists study light as printers carry ideas across borders.',
  'Long journeys bring distant coasts into the same atlas.',
  'Steam and rail transform the rhythm of the working day.',
  'Streetlights spill into the night as voices cross the air.',
  'Small particles reveal a source of energy. Rocket tests begin.',
  'Networks link distant laboratories and make artificial worlds possible.',
  'Crews leave the atmosphere. The local system comes into view.',
  'Colonists and cargo ships move between nearby worlds.',
  'Fleets cross the distance between stars. Other voices can reach home.',
  'Star systems exchange energy, people and knowledge through a shared network.',
  'Arks make their first crossings between galaxies.',
  'The people tend their own stars, preserve ancient cultures and imagine new realities.'
]
export class Panels {
  constructor(a){
    this.a=a;this.type=''
    this.atlasTab=0
    this.filter=0
    this.openedAt=0
    this.lastStamp=''
    this.plans=new Map()
    $('drawer').addEventListener('submit',e=>{
      if(e.target.id==='chartJump'){
        e.preventDefault()
        const u=this.a.u,p=parseCoordinates(u.seed,$('chartCode').value)
        if(!p||!reachable(u,p)){
          this.a.hud.toast('Enter a valid location in this universe.','compass');return
        }
        this.a.openDestination(p)
        return
      }
      if(e.target.id==='replayStart'){
        e.preventDefault()
        const code=$('originCode').value.trim()
        if(!/^[0-9]{1,10}$/.test(code)||Number(code)>4294967295){
          this.a.hud.toast('Enter a universe code between 0 and 4294967295.','system')
          return
        }
        this.a.newOrigin(Number(code))
        return
      }
      if(e.target.id!=='residentJump')return
      e.preventDefault()
      const d=this.a.view.detail
      if(!d)return
      const n=Number($('number').value)
      if(!Number.isSafeInteger(n)||n<=0||n>d.population)return
      this.a.select({kind:'resident',i:n-1})
    })
    $('drawer').addEventListener('input',e=>{
      if(e.target.id==='atlasSearch') {
        this.query=e.target.value.trim().toLowerCase()
        this.search()
      }
    })
  }

  ages(a,u,v,c){
    const ag=AGES[c.age],frac=ageFraction(c,u.t,a.clock.fraction)
    let html='<div class="feature"><div class="featureTitle">'+icon(ag.icon,22)+ag.name+'<span>'+Math.floor(frac*100)+'%</span></div>'+meter(frac,'#ebbe7d')+text(descriptions[c.age])+'</div>'
    html+=segment('Discoveries')
    for(let j=0;j<3;j++){
      html+='<div class="tech '+(c.tech>j?'learned':'')+'">'+icon(c.tech>j?'check':'spark',16)+ag.tech[j]+'</div>'
    }
    html+=segment('The ages')
    for(const ar of AGES){
      const active=c.age===ar.i,known=c.highest>=ar.i
      const unlock=UNLOCK.indexOf(ar.i)
      const state=active?'In progress':known?'Year '+format(yearAt(c.entered[ar.i])):ar.i===c.age+1?'Next age':''
      html+='<div class="ageItem '+(active?'active':known?'past':'future')+'"><i>'+icon(ar.icon,18)+'</i><div><b>'+ar.name+'</b>'+(unlock>0?'<small>'+SCOPES[unlock]+' exploration</small>':'')+'</div><span>'+state+'</span></div>'
    }
    return ['Ages',CIVS[c.id].name+' · '+(c.age+1)+' of '+AGES.length,html]
  }
  climate(a){return forecastPanel(a)}
  skyIndex(a){return skyIndex(a)}
  chronicle(a,u,v,c){
    let html=tabs(['All','Milestones','Powers','Beliefs','Sky'],this.filter,'filter')
    const lines=[]
    c.log.forEach((e,i)=>{
      if(this.filter===1&&!e.major)return
      if(this.filter===2&&!['grace','wrath'].includes(e.type))return
      if(this.filter===3&&!e.theory)return
      if(this.filter===4&&!e.weather)return
      lines.push(eventItem(e,i,'data-civ="'+c.id+'"',true))
    })
    html+='<div class="journal">'+(lines.length?lines.join(''):text('No entries yet.'))+'</div>'
    return ['Chronicle',CIVS[c.id].name+' · Year '+format(a.clock.year),html]
  }
  time(a,u,v,c) {
    const {clock}=a
    let html='<div class="feature"><div class="featureTitle">'+icon('clock',21)+(clock.paused?'Paused':clock.speed+'× speed')+'</div>'+text('The first generations move quickly. Later ages take longer, giving settlements and space travel time to unfold.')+'</div>'
    html+=row('Year',format(clock.year),'clock')+row('Current era',AGES[c.age].name,'sun')+row('Elapsed at 1×',timeLabel(clock.played),'compass')
    html+=segment('Game length')+row(paceName(clock.length),clock.length+'h at 1×','lock')+text('Set when this universe began. Use the speed controls to change how quickly time passes.')
    html+=segment('Estimated full playthrough')
    for(const n of SPEEDS)html+=row('At '+n+'×',timeLabel(clock.length*3600/n),'play')
    html+=text('Estimates assume no divine intervention. Life continues after every galaxy is connected.')
    html+=toggle('Continue while closed','away',a.prefs.away,'On reopening, simulate up to seven days away at your chosen speed. A paused game stays paused.')
    html+=action(clock.paused?'Resume':'Pause','data-action="pause"',clock.paused?'play':'pause')
    return ['World time',a.worlds.name,html]
  }
  credits(){
    return ['Credits','Aeons: The God Simulator · 1.2.0','<pre class="legal">'+esc($('credits').textContent)+'</pre>']
  }
  settings(a,u,v,c) {
    const title=a.worlds.name+' · Year '+format(a.clock.year)
    let html=action('Save and load','data-panel="saves"','save','primary')+action('Pace and speed','data-panel="time"','clock')
    if(!u.ended){
      const links=[
        ['action','tour','World tour','compass','T'],['action','fly',v.flight?'Leave flight':'Free flight','rocket','V'],
        ['panel','divinity','Powers','spark','J'],['panel','atlas','Atlas','planet','A'],
        ['panel','chronicle','Chronicle','book','C'],['panel','leaders','Top 10','star','']
      ]
      html+=segment('Universe')+'<div class="menuGrid">'+links.map(([type,id,title,symbol,key])=>
        '<button data-'+type+'="'+id+'">'+icon(symbol,17)+'<span>'+title+'</span>'+(key?'<kbd>'+key+'</kbd>':'')+'</button>').join('')+'</div>'
    }
    html+=segment('Game')+action('Settings','data-panel="options"','settings')+action('How to play','data-panel="guide"','help')
    html+=action('New universe','data-action="new"','reset')+'<button class="menuCredits" data-panel="credits">Credits and licenses</button>'
    return ['Game menu',title,html]
  }
  options(a,u,v,c) {
    const p=a.prefs
    let html=segment('Simulation')+toggle('Continue while closed','away',p.away,'Catch up on up to seven days when you return.')+toggle('Follow expansion','follow',p.follow,'Zoom out as humanity reaches new parts of the universe.')
    html+=segment('Presentation')+toggle('Ambient music and sounds','sound',p.sound)+toggle('Detailed graphics','quality',p.quality,'Higher resolution and real-time shadows.')+toggle('Clouds','clouds',p.clouds)+toggle('Day and night','night',p.night)+toggle('Map labels','labels',p.labels)+toggle('Rotate planet','spin',p.spin)+toggle('Camera animation','motion',p.motion)
    html+='<div class="footnote">Aeons · '+(native?'Windows':'Browser')+' · World '+u.seed+'</div>'
    return ['Settings',native?'Windows edition':'Offline edition',html]
  }
  saves(a,u,v,c) {
    let html=text('Aeons saves as you play. Snapshots preserve the entire universe, its simulations and your interventions.')
    html+=action('Save now','data-action="save"','save','primary')
    html+=segment('Local snapshots')
    for(const key of ['slot1','slot2','slot3','previous','mercy']) {
      const data=readData(key)
      if(!data&&['previous','mercy'].includes(key))continue
      const label=key==='mercy'?'Before destruction':key==='previous'?'Previous universe':'Snapshot '+key.slice(-1)
      html+='<div class="slot"><div><b>'+label+'</b><span>'+(data?'Year '+format(data.year)+' · '+when(data.when):'Empty')+'</span></div>'
      if(isSealed(data))html+='<span class="sealTag" title="Closed by its inhabitants">'+icon('lock',14)+'Sealed</span>'
      else if(data)html+='<button data-load="'+key+'">Load</button>'
      if(!['previous','mercy'].includes(key))html+='<button data-slot="'+key+'">Save</button>'
      html+='</div>'
    }
    html+=segment('Portable saves')+text('Move between the Windows and browser versions using a .aeons file.')
    html+=action('Export a save file','data-action="export"','download')+action('Import a save file','data-action="import"','upload')
    html+=segment('Replay a starting point')+text('The code below recreates '+u.observer.origin.world+' in year 1. Use it to try a different path, or enter another universe code.')
    html+='<form class="jump" id="replayStart"><input id="originCode" type="text" inputmode="numeric" aria-label="Universe code" autocomplete="off" required value="'+u.seed+'"><button type="submit">Replay</button></form>'
    if(a.lastSaved)html+='<div class="footnote">Last saved '+when(a.lastSaved)+'</div>'
    return ['Save and load',a.worlds.name,html]
  }
  guide(a,u,v,c) {
    const topic=(id,title,symbol,key,content)=>'<details class="guideTopic" data-topic="'+id+'"><summary data-guide="'+id+'">'+
      icon(symbol,18)+'<span>'+esc(title)+'</span>'+(key?'<kbd>'+esc(key)+'</kbd>':'')+icon('down',15)+'</summary><div>'+content+'</div></details>'
    const list=items=>'<ul>'+items.map(bullet).join('')+'</ul>'
    let html=text('Your people build on their own. Watch from here or let the camera follow them. Press J to intervene or V to fly. Life continues while you travel.')+
      action('Start world tour','data-action="tour"','compass','primary')
    html+=segment('Learn the controls')
    html+=topic('village','Visit a settlement','town','G',list([
      'Drag to rotate the planet. Scroll or pinch to zoom. Right-drag close to the ground to tilt the view.',
      'Select a marker, then Enter settlement. Choose a person to follow them or a home to look inside.',
      'Open the resident directory to find someone by number. Hold year keeps daily life moving while the calendar stands still.',
      'Press Esc to step back. Press Home to return to your original planet.'
    ]))
    html+=topic('walk','Walk in first person','person','I',list([
      'Press I to enter the settlement in your own body. Drag to look around or click to capture the mouse. Esc releases it.',
      'Move with WASD. Hold Shift to run. Face a door and press F to interact.',
      'Press N to pass through obstacles. Use E to rise and Q to descend. Press I again to leave first person.',
      'Press J to open Powers. Local powers take effect in this settlement immediately. If the mouse was captured, you can look around again as soon as you finish.'
    ]))
    html+=topic('flight','Fly and dock','rocket','V',list([
      'Explore from the first year. Your travels can reveal a world before its people make contact with yours.',
      'Press V and select a star to travel. Use Fly to for a gradual approach or Jump to arrive immediately. Backspace retraces your route.',
      'Choose Visit world to stay at your destination. Press V again to leave flight and return to the view you started from.',
      'At a settled planet with a station, choose Approach station. Press D to dock or launch. The first bay opens when the fourth module is finished.',
      'Press I to appear aboard the selected module or your docked ship. Walk through the marked skybridges, or select a module in the manifest to jump there.',
      'Press F near crew, terminals and Starling to interact. In first person D moves right. Press I again to use the external docking controls.',
      'If the bay is offline, check the manifest for damage or a weather delay.'
    ]))
    let powers=text('Select a power, then its target. Press Esc to cancel. Open Powers to paint a world, help a town recover or set its people back.')
    for(const p of POWERS)powers+='<div class="powerGuide"><i style="color:'+p.color+'">'+icon(p.icon,21)+'</i><div><b>'+esc(p.name)+'</b>'+text(a.powerData(p).description)+'</div></div>'
    html+=topic('powers','Divine powers','spark','J',powers+action('Open powers','data-panel="divinity"','spark'))
    html+=topic('climate','Climate and disasters','cloud','L',text('Open a local forecast to see hazards and climate maps. Disasters can displace residents and disrupt harvests. Flares and magnetic storms can delay ships.')+
      text('Use Shelter world and orbit to send relief and protect an inhabited planet for 48 turns.')+action('Climate & sky','data-panel="climate"','cloud'))
    html+=topic('civilizations','Civilizations','people','P',list([
      'Press P to meet the leaders, W for wars and treaties, or K for the Kardashev scale and energy priorities.',
      'Select a crowned name in a settlement or Society to follow that leader or smite them. A new leader can take office immediately. Your intervention increases unrest.',
      'Press B to follow what people believe about you. If they create a simulation, you can enter it. Their own history keeps running while you visit.',
      'The Top 10 shows how the leading civilizations compare. The chronicle records important events.'
    ])+action('Universe Top 10','data-panel="leaders"','star'))
    html+=topic('time','Time and saves','clock','Space',text('Choose a length when creating a universe. Saga takes about 68 hours at 1× or 8½ hours at 8×. The speed controls stay available throughout play.')+
      text('Space pauses time. Press T to start or stop a tour. Use the arrow on the tour to skip ahead, or drag the view to stay where you are.')+
      text('Aeons saves automatically. Save a snapshot to keep a favorite moment or export a file to move your history to another device.')+
      action('Pace and speed','data-panel="time"','clock')+action('Save and load','data-panel="saves"','save'))
    const shortcuts=[['Pause or resume','Space'],['Set speed','1, 2, 4, 8'],['Slower or faster','[ or ]'],['Divine powers','J'],['Society','P'],['War and treaties','W'],['Kardashev scale','K'],['Move camera','Arrow keys'],['Zoom','+ / −'],['First settlement','G'],['Original homeworld','Home'],['Atlas','A'],['Chronicle','C'],['Awareness','B'],['Climate & sky','L'],['Space station','O'],['Dock or launch','D'],['First person','I'],['Free flight','V'],['Recenter','R'],['World tour','T'],['Hide controls','H'],['Sound','M'],['Fullscreen','F'],['How to play','?'],['Close or cancel','Esc']]
    html+=topic('keys','Keyboard shortcuts','list','',text('While walking or flying, movement keys take priority over map shortcuts.')+shortcuts.map(([name,key])=>row(name,key)).join(''))
    html+='<div class="footnote">Aeons: The God Simulator · 1.2.0</div>'
    return ['How to play','Guide',html]
  }

  navigate(type,button,i){
    if(type===this.type){
      if(type==='office'&&i!==this.i)this.open(type,i,{})
      return
    }
    const previous=this.stack.findLastIndex(e=>e.type===type)
    if(previous!==-1){
      this.stack.length=previous+1
      this.back()
      return
    }
    this.stack.push({type:this.type,i:this.i,filter:this.filter,atlasTab:this.atlasTab,query:this.query,
      topics:this.type==='guide'?this.openTopics():undefined,
      scroll:$('panelBody').scrollTop,citizen:this.citizen,focus:captureFocus($('panelBody'),button)})
    this.open(type,i,{})
  }
  openTopics(){
    return Array.from(document.querySelectorAll('#panelBody details[data-topic][open]'),el=>el.dataset.topic)
  }
  back(){
    const prev=this.stack.pop()
    if(!prev)return this.close()
    this.open(prev.type,prev.i,prev)
  }
  open(type,i,navigation){
    const a=this.a
    const root=$('drawer')
    if(!navigation){
      this.stack=[]
      if(!root.contains(document.activeElement)){
        this.opener=document.activeElement
        this.command=captureFocus($('hud'))
      }
    }
    a.brush?.close()
    if(a.power){a.power=null;a.hud.powers()}
    if(a.view.detail?.avatar)a.view.detail.showPowers=false
    a.view.avatar?.suspendLook()
    this.type=type;this.i=i;this.citizen=navigation?.citizen
    this.plans.clear()
    this.query=navigation?.query??''
    this.filter=navigation?.filter??0
    this.openedAt=performance.now()
    this.atlasTab=navigation?.atlasTab??(a.view.mode===0&&!a.view.object.w?1:a.view.mode)
    this.lastStamp=''
    const back=this.stack.length?btn('data-action="backPanel"','back','Back','Previous panel','round',17):''
    root.hidden=false
    root.innerHTML='<div class="drawerTitle">'+back+'<div id="drawerHeading" tabindex="-1"></div>'+btn('data-action="close"','close','Close panel','Esc','round',17)+'</div><div id="panelBody"></div>'
    this.refresh(true)
    if(!this.type)return
    document.body.classList.add('withPanel')
    if(navigation?.topics)for(const el of $('panelBody').querySelectorAll('details[data-topic]'))el.open=navigation.topics.includes(el.dataset.topic)
    if(navigation?.scroll)$('panelBody').scrollTop=navigation.scroll
    if(!restoreFocus($('panelBody'),navigation?.focus))$('drawerHeading').focus({preventScroll:true})
    if(type==='ages'&&!navigation?.scroll)requestAnimationFrame(()=>{
      const active=$('panelBody')?.querySelector('.ageItem.active')
      if(active&&active.offsetTop>425)$('panelBody').scrollTop=active.offsetTop-265
    })
  }
  close(){
    const hadFocus=$('drawer').contains(document.activeElement)
    this.type='';$('drawer').hidden=true;this.a.view.panel=0
    document.body.classList.remove('withPanel')
    if(hadFocus){
      if(this.opener?.isConnected)this.opener.focus({preventScroll:true})
      else restoreFocus($('hud'),this.command)
    }
    this.stack=[]
    this.opener=this.command=null
  }
  refresh(force=false){
    if(!this.type)return
    const a=this.a,u=a.u,v=a.view,c=a.civ
    if(['districts','directory'].includes(this.type)&&!v.detail)return this.close()
    if(this.type==='manifest'&&!v.station?.port.state)return this.close()
    if(this.type==='town'&&(v.mode||!v.object.settlements[this.i]))return this.close()
    v.panel=innerWidth>880?$('drawer').offsetWidth+24:0
    const stamp=[this.type,this.i,u.t,u.changed,a.clock.speed,a.clock.paused,a.clock.length,JSON.stringify(a.prefs),this.atlasTab,this.filter,
      (['time','world','ages'].includes(this.type)||this.type==='climate'&&!v.mode)?Math.floor(a.clock.played):0,
      ['town','directory'].includes(this.type)?Math.floor(a.visualTime*2):0,v.detail?.block,v.detail?.hold,v.object.focus,v.nav.track,
      this.type==='climate'&&!v.mode?[v.object.weather?.layer||!v.object.w?v.nav.pitch?.toFixed(3):'',v.object.weather?.layer||!v.object.w?v.nav.yaw?.toFixed(3):'',v.station?.dock,v.object.weather?.layer].join(','):''].join('-')
    if(!force&&document.activeElement?.id==='number'&&this.type==='directory'){
      $('number').max=String(v.detail.population)
      return
    }
    if(stamp===this.lastStamp&&!force)return
    if(this.type==='saves'&&!force&&document.activeElement?.id==='originCode')return
    if(this.type==='locations'&&!force&&document.activeElement?.id==='chartCode')return
    this.lastStamp=stamp
    const fn=this[this.type]
    if(!fn)return this.close()
    const [title,kicker,html]=fn.call(this,a,u,v,c)
    const body=$('panelBody')
    if(!body)return
    const top=body.scrollTop
    const number=$('number')?.value
    const replay=$('originCode')?.value
    const searching=document.activeElement?.id==='atlasSearch'
    const pos=searching?document.activeElement.selectionStart:0
    put('drawerHeading',heading(title,kicker))
    const expanded=Array.from(body.querySelectorAll('details[open][data-satellites]'),e=>e.dataset.satellites)
    const topics=this.type==='guide'?this.openTopics():[]
    put(body,html,['divinity','town','office','society','leaders'].includes(this.type))
    if(topics.length)for(const el of body.querySelectorAll('details[data-topic]'))el.open=topics.includes(el.dataset.topic)
    showAccess(body,u)
    for(const id of expanded){const group=body.querySelector('details[data-satellites="'+id+'"]');if(group)group.open=true}
    if(number&&$('number'))$('number').value=number
    if(replay!==undefined&&$('originCode'))$('originCode').value=replay
    if(searching&&$('atlasSearch')){
      $('atlasSearch').focus({preventScroll:true});$('atlasSearch').setSelectionRange(pos,pos)
    }
    this.search()
    body.scrollTop=top
  }
  search(){
    if(this.type!=='atlas')return
    let n=0
    for(const el of $('panelBody').querySelectorAll('.navLine')){
      const show=!this.query||el.textContent.toLowerCase().includes(this.query)
      el.hidden=!show
      if(show)n++
    }
    if($('noResults'))$('noResults').hidden=n>0
  }
  click(d) {
    const a=this.a
    if(d.choose!==undefined){
      this.citizen=+d.choose;this.refresh(true)
    }else if(d.revealRanks!==undefined){
      this.revealRanks=this.revealRanks===a.u?null:a.u
      this.refresh(true)
    }else if(d.ranked!==undefined){
      this.rankFocus=this.rankFocus===+d.ranked?-1:+d.ranked
      this.refresh(true)
    }else if(d.order){
      const c=a.civ
      if(d.order===c.gov.priority)return
      a.advance()
      const result=a.u.intervene(d.order,{id:c.home,ix:c.homeIx,by:c.id})
      a.hud.toast(result.description||result.reason,result.ok?'spark':'flag',3500)
      if(result.ok){
        a.view.object.sync(a.u,a.view.object.focus||0)
        a.refresh();a.save()
      }
    }else if(d.front!==undefined){
      const c=a.civ
      a.goHome(c)
      a.city(+d.front)
    }else if(d.tab!==undefined){
      this.atlasTab=+d.tab;this.query=''
      this.refresh(true);$('panelBody').scrollTop=0
    }else if(d.filter!==undefined){
      this.filter=+d.filter;this.refresh(true);$('panelBody').scrollTop=0
    }else if(d.changeBlock!==undefined){
      a.view.detail?.changeBlock(a.view.detail.block+Number(d.changeBlock))
      this.refresh(true)
      a.hud.neighborhood()
    }else if(d.watch!==undefined) {
      const o=a.view.object
      const i=+d.watch
      this.close()
      a.view.focusSurface(o.sites[i],Math.min(58,a.view.limits()[1]))
      a.hud.toast('Scroll to zoom or drag to explore.','locate',2200)
    }else if(d.powerHere){
      const i=this.i
      this.close()
      a.power=d.powerHere
      a.usePower({kind:'city',i})
    }
  }
  world(a,u,v,c) {
    const m=worldMeta(u.seed,v.id,v.ix)
    const o=v.object
    let html=''
    if(o.w){
      const n=census(c,u.t,a.clock.fraction,o.w)
      html+='<div class="bigNumber">'+format(n)+'</div><div class="description">Inhabitants on '+m.name+'</div>'
      html+=row('Species',CIVS[c.id].name,'people')+row('Settled','Year '+format(yearAt(o.w.t)),'flag')+row('Settlements',format(o.settlements.length),'town')+row('Current age',AGES[c.age].name,'sun')
      html+=action('Browse settlements','data-panel="atlas"','town')
      if(o.w.home)html+=segment('Place of origin')+row('Galaxy',c.origin.galaxy,'galaxy')+row('Star system',c.origin.star,'system')+row('Homeworld',m.name,'planet')
    }else if(!m.gas)html+=action('Guide an ark','data-ark="'+m.ix+'"','flag')
    html+=action('Climate & sky','data-panel="climate"','cloud')
    html+=segment('Geography')+row('Landscape',habitability[m.biome],'earth')+row('Mean radius',format(m.radius)+' km','planet')+row('Surface area',short(4*Math.PI*m.radius**2)+' km²','compass')
    {
      html+=segment('In the '+m.star.sun+' system')+row('Orbit',m.au.toFixed(2)+' AU','orbit')
      if(!m.moon)html+=row('Mapped moons',m.star.moons[m.ix].length,'planet')
      else html+=row('Orbits',worldMeta(u.seed,v.id,m.moon.parent).name,'planet')
      html+=action('View system','data-scope="1"','system')
    }
    if(o.w)html+=action('Civilization and beliefs','data-panel="beliefs"','eye')
    return [m.name,m.moon?'Natural satellite':'Planet profile',html]
  }
  town(a,u,v,c){
    const o=v.object,s=o.settlements[this.i]
    const m=o.meta,pop=residentCount(u,o.w,s,a.clock.fraction)
    let html='<div class="bigNumber">'+format(pop)+'</div><div class="description">People living here</div>'
    html+=action('Enter settlement','data-visit="'+this.i+'"','people','primary')+action('Walk in first person','data-walk="'+this.i+'"','person')
    html+=leaderLink(cityLeader(c,o.w,s,u.t))
    html+=row('Founded','Year '+format(yearAt(s.t)),'flag')+row('Way of life',c.age===0?'Foraging':townRole(s),'wheat')
    html+=row('Food stores',Math.min(100,Math.round(s.stores*100))+'%','wheat')+meter(s.stores,'#86cf9d')
    const plan=o.towns.plans[s.i],progress=projectProgress(s,a.clock.fraction)
    html+=action('Climate & sky','data-panel="climate"','cloud')
    html+=row('Developed lots',finishedLots(s),'town')
    html+=action('Districts and streets','data-urban="'+this.i+'"','town')
    if(s.shock>0)html+=text('The community is drawing on its reserves after hardship.')
    if(plan.damaged.length){
      html+=row('Damaged lots',plan.damaged.length,'flame')
      if(plan.project?.damage)html+=text('Crews will restore lot '+(plan.project.index+1)+' as soon as it is safe.')
    }else if(plan.project){
      html+=row(projectNames[plan.project.kind],Math.floor(progress*100)+'%','settings')+meter(progress,'#ffce85')
      html+=text(projectStage(progress)+' on lot '+(plan.project.index+1)+'.')
    }else if(plan.ruined)html+=text('Crews are clearing rubble before they rebuild.')
    if(s.materials!==undefined)html+=row('Stored materials',Math.floor(s.materials*100/2.5)+'%','layers')
    html+=segment('Life in '+s.name)
    const homes=Math.ceil(Math.min(BLOCK,pop)/HOUSE_SIZE)
    for(let i=0;i<Math.min(pop,3);i++){
      const r=resident(c,o.w,s,i,rosterYear(u,a.clock))
      const hazard=emergencyPlan(o.w,s,u.t)
      const key=[plan.key,homes,c.age,r.k,r.job,r.years<3,hazard].join('/')
      if(!this.plans.has(key)){
        if(this.plans.size>18)this.plans.clear()
        this.plans.set(key,schedule(r,neighborhood(plan,0,homes),c.age,hazard))
      }
      const now=motion(this.plans.get(key),a.visualTime)
      html+=nav(r.name+' '+r.family,r.role+' · '+now.label,'data-follow="'+i+'"','person')
    }
    html+=action('Society and government','data-panel="society"','columns')+action('Kardashev scale','data-panel="energy"','zap')
    html+=segment('Divine intervention')
    html+=powerList(a,true)
    return [s.name,m.name+' · '+AGES[c.age].name,html]
  }
  districts(a,u,v,c){
    const d=v.detail,{plan}=d,data=plan.urban,s=d.town
    const pct=r=>Math.round(100*r)+'%'
    let html=row('People',format(d.population),'people')+row('Finished lots',finishedLots(s)+' / 90','town')
    const button=h=>'<button data-lot="'+h.index+'" class="landCell '+(h.damage?'broken':'')+'" style="--use:'+(h.zone?'#'+zones[h.zone].color.toString(16):'#eebd71')+'" '+attr('Lot '+(1+h.index)+' · '+projectNames[h.kind],h.damage?stateOf(h.damage):h.underway?'Under construction':h.value?'Land value '+pct(h.value):'Town center')+' aria-label="Lot '+(1+h.index)+' · '+projectNames[h.kind]+'">'+(h.index+1)+'</button>'
    if(plan.project)html+=action((plan.project.damage?'Repair ':'Construction · ')+'Lot '+(plan.project.index+1),'data-lot="'+plan.project.index+'"','locate')
    if(plan.damaged.length){
      html+=segment('Damaged lots')+'<div class="landCells">'+plan.damaged.map(button).join('')+'</div>'
    }
    if(data.wards.length){
      html+='<button class="option" role="switch" aria-checked="'+!!d.overlay+'" data-overlay><span>Show land use<small>Highlight the outer districts on the ground.</small></span><i></i></button>'
      html+=row('Road access',pct(data.access))+row('Quality of life',pct(data.care))+row('Supply rate',pct(data.supply))
      html+='<div class="legend">'+Object.values(zones).map(q=>'<span style="--use:#'+q.color.toString(16)+'">'+q.title+'</span>').join('')+'</div>'
    }else html+=text('The first 18 lots form the town center. As demand rises, new roads and neighborhoods will grow outward.')
    html+=segment('Town center')+'<div class="landCells">'+plan.plots.slice(0,18).map(button).join('')+'</div>'
    for(let i=0;i<data.wards.length;i++){
      const q=data.wards[i]
      if(!q.total)continue
      html+=segment(wardNames[i]+' · '+quantity(q.total,'lot'))
      html+=row('Traffic flow',pct(q.flow))+meter(q.flow,q.flow<.58?'#ff8967':'#7fdfb5')
      html+=row('Homes · shops',q.homes+' · '+q.shops)+row('Industry · services',q.work+' · '+q.civic)
      if(q.lost)html+=row('Damaged lots',q.lost,'flame')
      html+='<div class="landCells">'+plan.plots.filter(p=>p.ward===i).sort((a,b)=>a.row-b.row||a.u-b.u).map(button).join('')+'</div>'
    }
    if(data.wards.length)html+=text('Shops need customers. Services increase nearby land value. Factory smoke and damage lower it. Busy streets slow trade and construction.')
    html+=action('Resident directory','data-panel="directory"','people')
    return [s.name,'Districts and streets',html]
  }
  directory(a,u,v,c){
    const d=v.detail
    const n=d.population
    let html=text('Every resident has a number. Select a name to follow them or open a home for a cutaway view.')
    html+=d.offices.map(leaderLink).join('')
    html+=row('Residents',format(n),'people')+row('Homes',format(Math.ceil(n/HOUSE_SIZE)),'home')
    html+=action('Districts and streets','data-panel="districts"','town')
    html+='<form class="jump" id="residentJump"><input id="number" aria-label="Resident number" type="number" required min="1" max="'+n+'" step="1" placeholder="Resident number"><button type="submit">Find</button></form>'
    html+='<div class="pager">'+btn('data-change-block="-1" '+(d.block?'':'disabled'),'back','Previous','','iconBtn',17)+'<span>Neighborhood '+format(d.block+1)+' of '+format(d.blocks)+'</span>'+btn('data-change-block="1" '+(d.block+1>=d.blocks?'disabled':''),'arrow','Next','','iconBtn',17)+'</div>'
    for(const h of d.homes){
      const index=d.block*HOUSES.length+h.index+1
      html+='<button data-node="house" data-id="'+h.index+'" class="homeEntry" '+(h.h.damage?'disabled':'')+'>'+icon('home',16)+'Home '+format(index)+'<span>'+(h.h.damage?'Under repair':'Enter '+icon('forward',12))+'</span></button>'
      for(const rig of d.rigs.filter(q=>q.citizen.house===h.index)){
        const r=rig.citizen
        html+=nav(r.name+' '+r.family,'No. '+format(r.ordinal+1)+' · '+r.role+' · '+(rig.state?.label||'At home'),'data-node="resident" data-id="'+r.ordinal+'"','person')
      }
    }
    if(d.life.members.length){
      html+=segment('Creatures and machines')
      for(const r of d.life.members)html+=nav(r.name,r.species+' · '+(r.activity||'Resting'),'data-node="visitor" data-id="'+r.index+'"','spark')
    }
    return [d.town.name,'Resident directory',html]
  }
  office(a,u){
    const l=resolveLeader(u,this.i,colonyTowns,true)
    if(!l||leaderRef(l)!==this.i){
      const message=l?'Their term has ended. You can meet their successor.':'This office is now vacant.'
      return ['Out of office','Leadership',text(message)+leaderLink(l)]
    }
    const world=worldMeta(u.seed,l.id,l.ix)
    const owner=u.getWorld(l.id,l.ix).owner
    const ref='data-official="'+leaderRef(l)+'"'
    const pct=n=>Math.round(n*100)+'%'
    let html='<div class="feature officialCard '+l.office+'"><div class="featureTitle">'+icon('crown',21)+esc(l.town)+'</div>'+text(world.name+' · '+CIVS[owner].name)+
      row('In office since','Year '+format(yearAt(l.since)))+row('Reputation',reputation(l))+row('Leadership',l.style)+row('Faction',PARTIES[l.party].name)+'</div>'
    html+=action('Follow '+l.given,ref,'locate','primary')
    html+=action('Smite '+l.given,'data-fate="smite" '+ref,'zap','warning')
    html+=text(l.office==='civ'?'A strike ends this administration and unsettles the civilization. The surviving factions choose a new leader.':'A strike leaves this town without its leader. Residents choose a successor if enough people remain.')
    html+=segment('Character')
    html+=row('Competence',pct(l.skill))+row('Integrity',pct(l.honesty))+row('Care for people',pct(l.care))+row('Ambition',pct(l.ambition))
    return [l.given,l.role,html]
  }
  society(a,u,v,c){
    const g=c.gov,L=g.leader,war=g.war,pct=n=>Math.round(n*100)+'%'
    const party=PARTIES[g.party]
    let html='<div class="atlasBar"><button data-panel="society" aria-pressed="true">Society</button><button data-panel="conflicts">Wars'+(war?' •':'')+'</button><button data-panel="energy">Energy</button></div>'
    if(war)html+=nav(war.scale,war.names.join(' & ')+' · '+war.phase,'data-panel="conflicts"','flag','#ff9973')
    if(L){
      html+='<div class="feature">'+leaderLink(civilizationLeader(c))+'<p>'+reputation(L)+' · '+L.style+' · '+party.name+' faction</p>'+row('Took office','Year '+format(yearAt(L.since)))+row('Competence',pct(L.skill))+row('Integrity',pct(L.honesty))+row('Care for people',pct(L.care))+row('Ambition',pct(L.ambition))+'</div>'
    }else html+=text('The founders share decisions. The first factions form once 24 people live on the homeworld.')
    if(!v.mode&&!v.flight&&!v.station&&v.object.w){
      const s=v.object.settlements[v.detail?.townIndex??v.object.focus??0]
      const l=cityLeader(c,v.object.w,s,u.t)
      if(l)html+=segment(s.name)+leaderLink(l)
    }
    html+=segment(government(c))
    html+=row('Public trust',pct(g.trust),'people')+meter(g.trust,'#79dbbc')+row('Unrest',pct(g.unrest),'flag')+meter(g.unrest,'#f59073')
    html+=row('Tax rate',pct(g.levy))+row('Reserves',pct(g.treasury))+row('Local construction',pct(g.industry*c.grid.build))
    if(L){
      html+=segment('Support by faction')
      for(let i=0;i<4;i++){
        const p=PARTIES[i]
        html+=row(p.name,pct(g.support[i]),g.party===i?'check':'')+meter(g.support[i],p.color)+'<div class="chartHint">'+p.pledge+'</div>'
      }
      html+=text('An assembly gives the most popular faction a new leader. A scandal or failed mandate can bring an early change.')
      html+=action('Call an assembly','data-order="assemble"','columns')
      if(g.previous.length){
        html+=segment('Past administrations')
        for(const old of g.previous)html+=row(old.given,(old.source==='smite'?'Smitten':old.source==='vanish'?'Vanished':reputation(old))+' · '+pct(old.trust))
      }
    }
    html+=action('Conflicts and treaties','data-panel="conflicts"','flag')
    return ['Society',CIVS[c.id].name+' · '+government(c),html]
  }
  conflicts(a,u,v,c){
    const g=c.gov,w=g.war
    let html='<div class="atlasBar"><button data-panel="society">Society</button><button data-panel="conflicts" aria-pressed="true">Wars</button><button data-panel="energy">Energy</button></div>'
    if(w){
      const f=w.fronts.find(x=>x.civ===c.id)
      html+='<div class="feature"><div class="featureTitle">'+icon('flag',19)+w.scale+'</div>'+text(w.names.join(' and ')+' are at war over '+w.issue+'.')+row('Phase',w.phase)+row('Began','Year '+format(yearAt(w.since)))+row('Exhaustion',Math.round(w.exhaustion*100)+'%')+meter(w.exhaustion,'#ffa883')+'</div>'
      html+=row('Lives lost',short(f.lost),'people')+row('Displaced people',short(f.displaced),'home')+row('Damaged lots',format(w.damage),'town')+row('Trade capacity',Math.round(100*g.trade)+'%','system')
      html+=action('Broker peace','data-order="peace"','feather','primary')
      html+=segment('Affected territory')
      if(f.world)html+=nav(worldMeta(u.seed,...f.world).name,'Orbital supply disrupted','data-goto="0,'+f.world.join(',')+'"','planet')
      for(const i of f.cities){
        const s=c.settlements[i]
        html+=nav(s.name,quantity(s.people,'person','people',short)+' · '+Math.round(100*s.stores)+'% stores','data-front="'+i+'"','town','#ffad86')
      }
    }else{
      const truce=g.peaceUntil>u.t
      html+='<div class="feature"><div class="featureTitle">'+icon('feather',19)+(truce?'Sacred truce':'At peace')+'</div>'+text(truce?'Protected until year '+format(yearAt(g.peaceUntil))+'.':'Shortages, rival claims and unpopular leaders raise the risk of war. Conflict disrupts trade and can force people to leave their homes.')+'</div>'
      html+=row('Unrest',Math.round(g.unrest*100)+'%','flag')+meter(g.unrest,'#ee986f')
      html+=row('Conflicts',g.clashes)+row('Treaties',g.treaties)+row('Lives lost',short(g.losses))+row('Displaced',short(g.displaced))
      html+=action('Proclaim a truce','data-order="peace"','feather')
      if(c.settlements.length>1&&c.basePop>=55){
        html+=action('Sow division','data-order="division"','eclipse','caution')
        html+=text('Break the truce and provoke an immediate crisis between communities.')
      }else html+=text('The first local conflicts require at least two settlements and 55 people.')
    }
    if(g.conflicts.length){
      html+=segment('History')
      for(const report of g.conflicts)html+='<div class="signal"><small>Year '+format(yearAt(report.ended))+' · '+report.scale+'</small>'+text(report.names.join(' and ')+' · '+report.outcome+'. '+short(report.displaced)+' displaced.')+'</div>'
    }
    return ['Conflict',CIVS[c.id].name+' · '+(u.strife==='normal'?'Dynamic':u.strife)+' world',html]
  }
  energy(a,u,v,c){
    const g=c.grid,k=g.k
    const next=milestones.find(m=>m.type>k)
    let html='<div class="atlasBar"><button data-panel="society">Society</button><button data-panel="conflicts">Wars</button><button data-panel="energy" aria-pressed="true">Energy</button></div>'
    html+='<div class="feature"><div class="featureTitle">'+icon('zap',22)+'Type '+typeName(k)+'<span>K '+k.toFixed(3)+'</span></div>'+row('Power in use',watts(g.power))+row('Primary source',g.source)
    if(next)html+=meter(Math.max(0,k-(next.type-1)),'#86daf0')+text('Next at '+watts(next.power)+' · '+next.name)
    html+='</div>'
    html+=segment('Energy allocation')
    html+='<div class="splitBar">'+g.split.map((f,i)=>'<i style="width:'+f*100+'%;background:'+PARTIES[i].color+'"></i>').join('')+'</div>'
    for(let i=0;i<4;i++){
      const share=g.split[i]
      if(i===3&&c.age<12)continue
      html+='<div class="allocation"><i style="background:'+PARTIES[i].color+'"></i>'+['Public needs','Construction','Research','Transport'][i]+'<span>'+Math.round(share*100)+'%</span><b>'+watts(g.power*share)+'</b></div>'
    }
    html+=segment('Priority · '+priorityNames[c.gov.priority])
    html+=text('Give one sector a larger share, or let the ruling faction decide. Changes take effect on the next simulation step.')
    html+='<div class="orders">'+Object.entries(priorityNames).map(([id,name])=>'<button data-order="'+id+'" aria-pressed="'+(c.gov.priority===id)+'" '+(id==='transit'&&c.age<12?'disabled':'')+'>'+name+'</button>').join('')+'</div>'
    html+=row('Research rate',Math.round(g.research*c.gov.research*100)+'%','spark')
    if(!v.mode)html+=action('Climate & sky','data-panel="climate"','cloud')
    if(c.age>=12)html+=row('Transport rate',Math.round(g.travel*100)+'%','rocket')+action('Inspect space station','data-action="station"','orbit')
    html+=segment('Kardashev scale')
    for(const m of milestones)html+=row(m.name,watts(m.power),k>=m.type?'check':'lock')+text(m.use)
    html+=text('Each whole step means ten billion times more power. Founders start below K 0, which represents one megawatt.')
    return ['Energy',CIVS[c.id].name+' · '+g.source,html]
  }
  beliefs(a,u,v,c) {
    const name=CIVS[c.id].name
    const description=[
      'Life follows a familiar rhythm. The inhabitants have no reason yet to suspect an unseen hand.',
      'Stories of an unseen power pass from one generation to the next.',
      'People suspect their world is being directed. Scholars compare unusual events and debate the evidence.',
      c.wrath>c.grace?'They fear the force controlling their lives. Fear slows their research.':c.grace>c.wrath?'They see a guardian in the patterns of their history. Shared purpose speeds their research.':'They believe a higher reality surrounds their own. Researchers try to reach it.'
    ]
    let html='<div class="feature"><div class="featureTitle">'+icon('eye',21)+beliefName(c)+'<span>'+c.doubt+'%</span></div>'+meter(c.doubt,'#c09fe9')+text(description[c.belief])+'</div>'
    html+=row('Benevolent acts',c.grace,'spark')+row('Wrathful acts',c.wrath,'storm')
    html+=segment('A world within a world')
    if(c.simulation) {
      const t=u.t-c.simulation.t
      html+=text('In year '+format(yearAt(c.simulation.t))+', the '+name+' created a simulation with its own founders and hidden civilizations.')
      html+=row('Their world','Year '+format(yearAt(t)),'clock')
      html+=action('Enter '+c.simulation.name,'data-enter="'+c.id+'"','layers','primary')
      html+=text('This universe will continue while you visit. Powers used inside affect only that simulation.')
    }else html+=text('When the '+name+' question their reality and master computing, they can start a simulation of their own. Interventions make them question it sooner.')
    if(c.signals.length){
      html+=segment('How belief grew')
      for(const e of c.signals)html+='<div class="signal"><small>Year '+format(yearAt(e.t))+'</small>'+text(e.text)+'</div>'
    }
    if(a.worlds.depth)html+=action('Return to the '+a.worlds.creator,'data-action="ascend"','back')
    return ['Awareness',name+' · '+c.origin.world,html]
  }
  manifest(a,u,v,c){
    const visit=v.station,port=visit.port,s=port.state
    let html=visit.avatar?action('Return to station view · I','data-action="walk"','orbit'):
      action('Walk aboard · I','data-action="walk"','person')+action('Whole station','data-action="resetCamera"','orbit')
    html+=row('Founded','Year '+format(yearAt(s.founded)))+row('Crew',format(s.crew)+' / '+format(s.capacity),'people')
    html+=row('Solar power',watts(s.watts),'zap')+row('Material reserve',s.cargo.toFixed(1)+' loads','layers')
    html+=row('Working modules',s.count-s.offline+' / '+s.count)+row('Ships in service',s.flights+' / '+s.fleet,'rocket')
    html+=action('Energy and transport','data-panel="energy"','zap')
    html+=action('Climate & sky','data-panel="climate"','cloud')
    html+=segment('Starling · Your ship')
    if(visit.dock>=0)html+=action((visit.docked?'Launch from ':'Cancel approach to ')+dockName(visit.dock),'data-action="dock"','rocket')
    else if(visit.nextBay>=0)html+=action('Dock at '+dockName(visit.nextBay),'data-action="dock"','rocket')
    else html+=text(s.grounded?'Space weather has paused arrivals. Wait for clear skies or use Shelter world and orbit.':s.count<4?'A docking port opens when module four is complete.':'The docks are offline. Send a repair crew or wait for reconstruction.')
    html+=action('Station powers','data-panel="divinity"','spark')
    if(s.count<s.demand)html+=segment('Expansion')+action(moduleInfo(s.count).name+' · '+Math.floor(s.work*100)+'%','data-node="module" data-id="'+s.count+'"','town')+meter(s.work,'#86cebc')
    html+=segment('Fleet · '+s.fleet)
    for(const m of port.ships)html+=nav(m.name,shipRole(m.i)+' · '+stateOf(m.scar),'data-node="ship" data-id="'+m.i+'"','rocket',m.scar?'#ff926a':'#95d6ed')
    html+=segment('Modules · '+s.count)
    if(visit.avatar)html+=text('Select a completed module to walk there. Selecting a ship or construction site returns you to station view.')
    for(const m of port.list){
      if(m.building)continue
      const spec=moduleInfo(m.i)
      html+=nav((m.i+1)+' · '+spec.name,canDock(s,m.i)?dockName(m.i)+(visit.dock===m.i?' · Starling':' · Open') :stateOf(m.scar),'data-node="module" data-id="'+m.i+'"',spec.key==='dock'?'rocket':'orbit',m.scar?'#ff926a':'#'+spec.color.toString(16).padStart(6,'0'))
    }
    return ['Station manifest',port.name,html]
  }
  brushes(a,u,v,c){
    const count=marksAt(u,v.id,v.ix).filter(m=>inSeason(m,u.t)).length
    let html=action('Divine powers','data-panel="divinity"','back')+
      text('Select a brush, then click or drag on the surface. Right drag moves the camera. Press Esc to put the brush away.')
    html+=segment('Brush size')+'<div class="orders">'+['Small','Medium','Large'].map((s,i)=>'<button data-radius="'+i+'" aria-pressed="'+(a.brush.size===i)+'">'+s+'</button>').join('')+'</div>'
    html+=segment('Shape this world')
    for(const b of BRUSHES)html+=nav(b.name,b.desc,'data-brush="'+b.id+'"',b.icon,b.color)
    html+=row('Active marks',count+' / 440','brush')+text('New marks replace the oldest at the limit. A single stroke can touch several towns, each just once. Use the clear brush near a town center to release summoned animals.')
    return ['World brushes',v.object.meta.name,html]
  }
  locations(a,u,v,c){
    const focus=v.flight?.target||v.chart?.chosen||v.remote||address(u.seed,Math.floor(v.id/STARS),v.id%STARS,v.mode?-1:v.ix)
    let html=segment('Location code')+text('Codes belong to this universe. Enter a galaxy, star or planet code to visit it directly.')
    html+='<form class="jump" id="chartJump"><input id="chartCode" type="text" maxlength="48" aria-label="Location code" autocomplete="off" required value="'+esc(coordinates(focus))+'"><button type="submit">Visit</button></form>'
    html+=segment('Saved locations · '+v.pins.length+' / 42')
    const entry=ref=>{
      const p=address(u.seed,ref.g,ref.s,ref.ix)
      const prefix=p.s<0?'Galaxy':p.ix<0?'Star':p.kind==='moon'?'Moon':'Planet'
      return nav(p.name,prefix+' · '+coordinates(p),'data-destination="'+keyOf(p)+'"',p.s<0?'galaxy':p.ix<0?'system':'planet',p.color)
    }
    html+=v.pins.map(entry).join('')||text('Select Save on the map or Save location in flight to keep a favorite destination here.')
    html+=segment('The civilization network')+text('Civilizations grow and spread across '+GALAXIES+' charted galaxies. The surrounding universe streams in as you explore. Survey worlds have climates and terrain of their own.')
    html+=action('Browse the atlas','data-panel="atlas"','book')
    return ['Locations','Universe '+u.seed,html]
  }
  divinity(a,u,v,c){
    const meta=worldMeta(u.seed,v.id,v.ix),d=v.detail
    const town=!v.mode&&v.object.settlements?.[d?.townIndex??v.object.focus??0]
    const g=galaxyMeta(u.seed,meta.star.g)
    const aim=v.flight?.target||v.chart?.chosen||v.remote
    const sun=aim?aim.star:meta.star
    const cosmic=(sun?action('Destroy '+sun.sun+' system','data-fate="destroySystem"','system','warning'):'')+
      action('Destroy '+(aim?.galaxy||g.name)+' galaxy','data-fate="eclipseGalaxy"','galaxy','warning')+
      action('End this universe','data-fate="unmake"','universe','warning')
    let html=action('Universe Top 10','data-panel="leaders"','universe')+action('Travel among the stars','data-action="fly"','rocket')
    if(v.flight||v.remote){
      const p=v.flight?.target||v.remote
      html=action('Universe Top 10','data-panel="leaders"','universe')
      html+=p.mapped?action('Powers at '+p.name,'data-action="flightPowers"','spark'):text('Exploring '+p.galaxy+'. No known settlements here.')
      html+=(v.flight?action('Return to the map','data-action="fly"','back'):action('Explore galaxy','data-scope="2"','galaxy'))+segment('Cosmic powers')+cosmic
      if(recoveryAvailable())html+=action('Return to before destruction','data-load="mercy"','back')
      return ['Divine powers',p.name,authorityCard(u)+html]
    }
    if(town&&!v.station)html=(d?.avatar?segment('Cast here · '+town.name):'')+powerList(a)+html
    if(!v.mode&&!v.object.vacant)html+=action('Climate & sky','data-panel="climate"','cloud')
    if(!v.flight&&!v.mode&&!v.station&&!v.object.vacant&&!meta.gas)html+=action('World brushes','data-panel="brushes"','brush')
    const strength='<div class="orders">'+[.18,.66,1].map((f,i)=>'<button data-strength="'+f+'" aria-pressed="'+((a.strength??.66)===f)+'">'+['Light','Heavy','Extreme'][i]+'</button>').join('')+'</div>'
    if(v.station){
      const m=v.station.current
      html+=segment(m&&!m.building?m.name:v.station.port.name)+strength
      html+=text('Stronger storms can damage adjacent modules and ships. A disabled dock releases your ship automatically.')
      html+=action('Send repair crews','data-impact="restore"','rain')+action('Solar storm','data-impact="fracture"','flame','warning')
      html+=action('Choose a ship or module','data-panel="manifest"','orbit')
      html+=action('Return to '+meta.name,'data-action="leaveStation"','planet')
    }else if(town){
      if(!d?.avatar)html+=action('Walk in '+town.name,'data-walk="'+town.i+'"','person')
      html+=leaderLink(cityLeader(c,v.object.w,town,u.t))+leaderLink(civilizationLeader(c))
      if(d){
        const r=d.avatar?.neighbor||d.watched||d.rigs.find(t=>t.actor.visible)
        const target=this.citizen??r?.citizen.ordinal??0
        const who=d.rigs.find(r=>r.citizen.ordinal===target)?.citizen||r?.citizen
        html+=segment('Individual')
        if(who){
          html+='<div class="feature"><div class="featureTitle">'+icon('person',19)+esc(who.name+' '+who.family)+'</div>'+row(who.role,'Age '+who.years)
          const targetData=' data-ordinal="'+who.ordinal+'" data-subject="'+who.k+'"'+(who.leader?' data-official="'+leaderRef(who.leader)+'"':'')
          html+='<div class="choiceActions"><button data-fate="smite"'+targetData+'>'+icon('zap',15)+'Smite</button><button data-fate="vanish"'+targetData+'>'+icon('spark',15)+'Vanish</button></div></div>'
          html+='<div class="persons">'+d.rigs.map(r=>'<button data-choose="'+r.citizen.ordinal+'" aria-pressed="'+(r.citizen.ordinal===who.ordinal)+'">'+esc(r.citizen.name)+' '+(r.citizen.ordinal+1)+'</button>').join('')+'</div>'
        }
      }
      html+=segment(town.name+' · '+quantity(town.people,'person','people'))+strength
      if(d?.lot!=null)html+=text('Targeting lot '+(d.lot+1)+'. A stronger fire can spread to other lots.')
      html+=action('Send relief','data-impact="restore"','rain')+action('Start a fire','data-impact="fracture"','flame')
      html+=action('Raze settlement','data-fate="raze"','storm','warning')+action('Erase settlement','data-fate="erase"','eclipse','warning')
    }
    if(!v.station&&v.object.port?.state)html+=action('Visit space station','data-action="station"','orbit')
    html+=segment('Cosmic powers')
    if(!v.mode&&!v.object.vacant)html+=action('Shatter '+meta.name,'data-fate="shatter"','planet','warning')
    html+=cosmic
    if(recoveryAvailable())html+=action('Return to before destruction','data-load="mercy"','back')
    html+=text('A large cast creates one recovery snapshot. Each new one replaces the previous snapshot.')
    return ['Divine powers',a.worlds.name,authorityCard(u)+html]
  }
  leaders(a,u,v,c){
    const table=ranked(u),top=table.slice(0,10),local=table.find(r=>r.c.id===c.id)
    const reveal=this.revealRanks===u,missing=u.seen.size<u.civs.length
    const rank=local?.rank||'–',score=local?.score||0
    let html='<div class="feature"><div class="featureTitle">'+icon('universe',18)+esc(a.worlds.name)+'</div>'+row(CIVS[c.id].name,'#'+rank+' · '+score+' pts')+text('All '+table.length+' active civilizations across '+GALAXIES+' galaxies. Select a row to see its score.')+'</div>'
    if(missing)html+=action(reveal?'Hide undiscovered names':'Reveal names on this board','data-reveal-ranks','eye')
    const labels=['Technology','Expansion','Energy','Population','Wellbeing'],weights=[350,200,180,150,120]
    for(const entry of top){
      const {c:other,score,rank,parts}=entry
      const known=u.canSee(other.id)||reveal
      const name=known?other.origin.name:'Unknown species'
      const show=this.rankFocus===other.id||this.rankFocus===undefined&&entry===top[0]
      const ink=known?other.origin.color:'#8e9bad'
      html+='<div class="rankEntry" style="--hue:'+ink+'"><button data-ranked="'+other.id+'" aria-expanded="'+show+'"><i>'+rank+'</i><span><b>'+esc(name)+'</b><small>'+esc(known?AGES[other.age].name+' · '+other.origin.galaxy:'Unexplored region')+'</small></span><strong>'+score+'</strong>'+icon(show?'up':'down',14)+'</button>'
      if(show){
        html+='<div class="rankParts">'
        for(let i=0;i<5;i++)html+='<span>'+labels[i]+meter(parts[i]/weights[i],ink)+'<b>'+parts[i]+'</b></span>'
        html+='</div>'+(u.canSee(other.id)?leaderLink(civilizationLeader(other)):'')+action(known?'Visit '+other.origin.world:'Discover this civilization','data-goto="0,'+other.home+','+other.homeIx+'"','planet')
      }
      html+='</div>'
    }
    html+=text('Highest possible score is 1,000. Technology contributes 350 points, expansion 200, energy 180, population 150 and wellbeing 120. Ties share a rank.')
    html+=action('Civilizations','data-panel="species"','people')
    return ['Universe Top 10','Live standings',html]
  }
  species(a,u,v,c) {
    let html=action('Universe Top 10','data-panel="leaders"','universe','primary')+text(u.known.size===1?'No contact with other civilizations yet. First contact requires interstellar travel.':'Each species has its own history, beliefs, technology and settlements.')
    for(const id of u.seen) {
      const other=u.civs[id],p=other.origin
      html+='<div class="species" style="--hue:'+p.color+'"><div class="caps">'+p.world+' · '+p.star+'</div><h3>'+p.name+'</h3>'
      html+=row('Era',AGES[other.age].name)+row('Population',short(other.pop))+row('Settled worlds',format(other.worlds.length))+row('Awareness',beliefName(other))
      if(id>0)html+=row('First contact',u.known.has(id)?'Year '+format(yearAt(u.observer.contacts[id])):'Only you know them')
      if(other.extinct)html+=text('No surviving settlements.')
      else html+=action('Visit '+p.world,'data-goto="0,'+other.home+','+other.homeIx+'"','planet')
      if(other.simulation)html+=action('Enter '+other.simulation.name,'data-enter="'+id+'"','layers')
      html+='</div>'
    }
    return ['Civilizations',u.seen.size+' observed species',html]
  }
  atlas(a,u,v,c) {
    const m=worldMeta(u.seed,v.id,v.ix)
    const g=m.star.g
    const target=galaxyMeta(u.seed,g)
    const scopes=['Towns','Worlds','Stars','Galaxies']
    let html=tabs(scopes,this.atlasTab,'tab')
    const list=[]
    let title=''
    if(this.atlasTab===0) {
      const site=v.mode===0&&v.object.w
      const towns=site?v.object.settlements:c.settlements
      title=site?m.name:c.origin.world
      for(const s of towns)list.push(nav(s.name,quantity(s.people,'person','people',short)+' · Year '+format(yearAt(s.t)),'data-city="'+s.i+'"','town'))
      if(u.scope===0)html+=text(c.origin.world+' orbits '+c.origin.star+' in '+c.origin.galaxy+'. Use the tabs above to travel anywhere, even before the first crew reaches space.')
    }
    if(this.atlasTab===1) {
      title=m.star.sun+' system'
      for(let ix=0;ix<m.star.count;ix++) {
        for(const j of [ix,...m.star.moons[ix]]) {
          const p=worldMeta(u.seed,v.id,j)
          const planet=u.getWorld(v.id,j),w=u.visible(planet)?planet:null
          const desc=(p.moon?'Moon of '+worldMeta(u.seed,v.id,ix).name:habitability[p.biome])+(w?' · '+quantity(w.pop,'person','people',short):p.moon?'':' · '+p.au.toFixed(2)+' AU')
          const tail=v.mode===1?btn('data-track="'+j+'"','locate','Follow orbit','Track '+p.name+' in this system.','iconBtn',17):''
          list.push(nav(p.name,u.lost(v.id,j)?'Debris field':desc,'data-goto="0,'+v.id+','+j+'"',p.moon?'orbit':'planet',w?CIVS[w.owner].color:'#9aadc9',tail))
        }
      }
    }
    if(this.atlasTab===2) {
      title=target.name
      for(let i=0;i<STARS;i++){
        if(u.starLost(g,i))continue
        const id=g*STARS+i,sys=u.visible(u.systems[id])?u.systems[id]:null,sm=starMeta(u.seed,id)
        const detail=sys?CIVS[sys.owner].name+' · '+sys.planets.length+' settled':sm.count+' planets'
        list.push(nav(sm.sun,detail,'data-goto="1,'+id+','+sm.kind+'"','system',sys?CIVS[sys.owner].color:'#9aadc9'))
      }
    }
    if(this.atlasTab===3){
      title='Universe'
      for(let i=0;i<GALAXIES;i++){
        if(u.voids.has(i))continue
        const r=u.visible(u.regions[i])?u.regions[i]:null
        const sys=u.systems.slice(i*STARS,(i+1)*STARS).find(s=>u.visible(s))
        const id=sys?.id??i*STARS
        const detail=r?r.count+' settled stars':'Open frontier'
        list.push(nav(galaxyMeta(u.seed,i).name,detail,'data-goto="2,'+id+','+starMeta(u.seed,id).kind+'"','galaxy',r?CIVS[r.owner].color:'#9aadc9'))
      }
    }
    html+=segment(title+' · '+list.length)
    if(list.length>5)html+='<label class="search">'+icon('search',17)+'<input id="atlasSearch" type="search" aria-label="Find by name" placeholder="Find by name" value="'+esc(this.query)+'" autocomplete="off"></label>'
    html+=list.join('')+'<p id="noResults" hidden>No matches in this region.</p>'
    if(v.id!==u.observer.home||v.ix!==u.observer.homeIx||v.mode)html+=action('Return to '+u.observer.origin.world,'data-goto="0,'+u.observer.home+','+u.observer.homeIx+'"','home')
    html+=action('Universe Top 10','data-panel="leaders"','universe')
    html+=action('Known civilizations','data-panel="species"','people')
    return ['Atlas','Explore',html]
  }
}
