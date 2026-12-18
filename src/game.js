import {FIRST_SEED,HOME,STARS,GALAXIES,CIVS,AGES,SCOPES,UNLOCK,SPEEDS,DEFAULT_HOURS,origins,starMeta,galaxyMeta,worldMeta,format,quantity,yearAt,clamp,hash} from './core.js'
import {Multiverse} from './multiverse.js'
import {stationFor} from './energy.js'
import {prepareHistory,loadHistory,remember} from './history.js'
import {POWERS,Universe,colonyTowns} from './sim.js'
import {leaderRef,leaderTarget,resolveLeader} from './leadership.js'
import {Sparkle} from './ruinSpace.js'
import {affected,FATES,reachable} from './fate.js'
import {address,compact,knownAddress,keyOf,field} from './space.js'
import {Clock,timeLabel} from './chronology.js'
import {HUD,$,btn,esc} from './hud.js'
import {Panels} from './panels.js'
import {cycleFocus} from './focus.js'
import {View} from './view.js'
import {BrushTool} from './brushTool.js'
import {Tour} from './tour.js'
import {startScene} from './transmission.js'
import {denied} from './authority.js'
import {Creation,randomSeed} from './creation.js'
import {Ambience} from './audio.js'
import {icon} from './icons.js'
import {newRun,validRun,recognizeVictory,isSealed,requireOpen,native,sendHost,readCandidates,readData,saveData,loadData,exportData,preferences,storePreferences} from './storage.js'

const oneSecond=1000
export class Game {
  constructor() {
    this.prefs=preferences()
    this.hud=new HUD(this)
    this.panels=new Panels(this)
    this.music=new Ambience()
    this.tour=new Tour(this)
    this.power=null
    this.cinema=false
    this.lastSaved=0
    this.visualTime=0
    this.lastFrame=0
    this.lastUI=0
    this.activeId=0
    this.waiting=null
    this.unlocked=null
    this.fullscreen=false
    this.running=false
    this.wasHidden=false
    this.update=this.update.bind(this)
    this.savedNotice=false
    this.returnViews=[]
    this.pressed=new Set()
  }
  get u(){return this.worlds.active}
  get civ(){
    const obj=this.view.object
    return obj?.civ||this.u.civs[this.activeId]||this.u.observer
  }
  async start() {
    this.view=new View($('stage'),this.prefs)
    this.view.keys=this.pressed
    this.brush=new BrushTool(this)
    this.view.alert=message=>this.hud.toast(message,'rocket',4100)
    const candidates=readCandidates()
    this.bind()
    let resumed=false,recovered=false,cancelled=false
    for(const data of candidates) {
      try{this.restore(data,true,await prepareHistory(this,data,true));resumed=true;recovered=data!==candidates[0];break}
      catch(e){
        if(this.cancelLoad){cancelled=true;break}
        console.warn('Could not resume a local save',e)
        try{localStorage.setItem('aeons.1.recovery',JSON.stringify(data))}catch{}
      }
    }
    if(!resumed){
      this.begin(__DEV__?FIRST_SEED:randomSeed())
      this.setup=new Creation(this,this.u.seed,true)
      if(cancelled)this.setup.before=candidates[0]
    }
    this.running=true
    this.realLast=Date.now()
    this.lastSaved=this.realLast
    this.save()
    this.view.draw(this.visualTime,this.u,.016)
    this.hud.drawLabels()
    this.hud.update()
    requestAnimationFrame(this.update)
    setInterval(()=>{if(document.hidden&&this.running)this.advance()},5000)
    setInterval(()=>{if(this.running)this.save()},23000)
    setTimeout(()=>{
      $('loading').classList.add('done');window.ready=true
      sendHost('ready')
    },160)
    if(cancelled)this.hud.toast('Restore cancelled. Your saved universe is unchanged.','save',5400)
    else if(candidates.length&&!resumed)this.hud.toast('Your save could not be read. You can still load a snapshot or a file.','save',5400)
    if(recovered)this.hud.toast('Recovered your universe from the last intact save.','save',5400)
  }
  resetSession(){
    this.transmission?.destroy()
    this.transmission=this.pendingChallenge=null
    this.setup?.close()
    this.tour.stop()
    this.pressed.clear()
    this.view.pins=[]
    this.cinema=false
    document.body.classList.remove('cinema','wake')
    this.lastUI=0
  }
  begin(seed,length=DEFAULT_HOURS,strife='normal',risk='normal',allowOverride=true,preview=null) {
    this.resetSession()
    this.run=newRun()
    this.worlds=new Multiverse(seed,strife,risk,allowOverride)
    this.clock=new Clock(this.worlds,{length})
    this.returnViews=[]
    this.activeId=0
    this.visualTime=0
    this.realLast=Date.now()
    this.bindWorld()
    this.open(0,this.u.observer.home,this.u.observer.homeIx,null,false,preview)
  }
  bindWorld() {
    this.view.clock=this.clock
    for(const w of this.worlds.chain){w.onUnlock=null;w.onEvent=null}
    this.u.onUnlock=level=>{this.unlocked=level}
    this.u.onEvent=(c,event)=>{
      if(event.authority)return
      if(event.weather&&event.incident&&!this.notice&&!this.view.mode&&!this.view.flight&&this.view.id===event.id&&this.view.ix===event.ix){
        this.notice=event
      }
      if(event.type==='age'||event.type==='contact'||event.type==='belief') {
        if(c.id===this.civ.id||event.type==='contact')this.notice=event
      }
    }
    this.activeId=0
    this.notice=null
    this.unlocked=null
  }
  validView(mode,id,ix) {
    const u=this.u
    if(![0,1,2,3].includes(mode)||!Number.isInteger(id)||id<0||id>=STARS*GALAXIES||!Number.isInteger(ix)||ix<0||ix>=starMeta(u.seed,id).total)return false
    return true
  }
  restore(data,away=false,result=loadData(data,this.prefs,away)) {
    requireOpen(data)
    this.resetSession()
    this.run=validRun(data.run)?data.run:newRun()
    this.worlds=result.worlds;this.clock=result.clock
    recognizeVictory(this.worlds.root)
    recognizeVictory(this.u)
    this.pendingChallenge=data.challenge
    this.realLast=Date.now()
    this.visualTime=Number.isFinite(data.watchTime)&&data.watchTime>=0&&data.watchTime<1e11?data.watchTime:(this.clock.played*.12)%7200
    this.returnViews=Array.from({length:this.worlds.depth},(_,i)=>data.ancestors?.[i]||null)
    this.bindWorld()
    const v=result.view
    if(v&&this.validView(v.mode,v.id,v.ix))this.open(v.mode,v.id,v.ix,v,false)
    else this.open(0,this.u.observer.home,this.u.observer.homeIx,null,false)
    if(result.elapsed>90&&!this.clock.pending)this.hud.toast('While you were away, '+timeLabel(result.elapsed)+' passed.','clock',5300)
  }
  save(manual=false) {
    if(this.terminating||this.setup||this.replaying||!this.worlds)return
    recognizeVictory(this.worlds.root)
    recognizeVictory(this.u)
    const ok=saveData(this)
    if(ok)remember(this.worlds.root)
    if(manual||!ok&&!this.savedNotice) {
      this.hud.toast(ok?'Universe saved locally.':'Local storage is unavailable. Use Export to keep this game.','save')
      if(!ok)this.savedNotice=true
    }
  }
  setSpeed(speed) {
    if(!SPEEDS.includes(speed))return
    this.advance()
    if(this.view.detail)this.view.detail.hold=false
    this.clock.speed=speed;this.clock.paused=false
    this.refresh()
    this.save()
  }
  pause() {
    this.advance()
    this.clock.paused=!this.clock.paused
    this.refresh()
    this.save()
  }
  refresh() {
    this.hud.update()
    this.panels.refresh()
  }
  open(mode,id=this.view.id??0,ix=this.view.ix??HOME,state=null,effect=true,preview=null) {
    this.brush?.close()
    if(!this.validView(mode,id,ix)){
      this.hud.toast('This location is still beyond your reach.','lock');return
    }
    if(this.u.ended||this.u.voids.has(Math.floor(id/STARS))){
      mode=3
      const g=Array.from({length:GALAXIES},(_,i)=>i).find(i=>!this.u.voids.has(i))
      if(g!==undefined){id=g*STARS;ix=starMeta(this.u.seed,id).kind}
      if(state?.flight)state=null
    }
    if(!this.u.ended&&this.u.starLost(Math.floor(id/STARS),id%STARS)){
      const g=Math.floor(id/STARS)
      const sibling=Array.from({length:STARS},(_,i)=>i).find(i=>!this.u.starLost(g,i))
      if(mode<2){mode=2;state=null}
      if(sibling!==undefined){id=g*STARS+sibling;ix=starMeta(this.u.seed,id).kind}
    }
    this.power=null
    this.panels.close()
    if(effect&&this.prefs.motion){
      $('effect').classList.remove('reveal')
      void $('effect').offsetWidth
      $('effect').classList.add('reveal')
    }
    const owner=this.u.systems[id]?.owner
    if(!mode&&!state?.remote)this.observe(id,ix)
    if(this.u.canSee(owner))this.activeId=owner
    this.view.open(this.u,mode,id,ix,state,preview)
    if(mode===0&&Number.isInteger(state?.visit?.town)&&this.view.object.settlements[state.visit.town])this.view.visit(this.u,this.clock,state.visit.town,state.visit)
    if(state?.flight)this.view.launch(this.u,state.flight)
    this.hud.update()
    this.hud.hideTip()
    this.music.cue('open')
    this.lastUI=0
    if(this.running)this.save()
  }
  observe(id,ix){
    const world=this.u.getWorld(id,ix)
    if(!world||this.u.canSee(world.owner))return
    this.u.intervene('survey',{id,ix})
    this.activeId=world.owner
    this.hud.toast('You found the '+CIVS[world.owner].name+'.'+(this.u.observer.extinct?'':' Humanity has yet to make contact.'),'eye',5200)
  }
  walk(i){
    this.brush?.close()
    this.tour.stop()
    this.panels.close()
    if(this.view.station&&!this.view.flight&&!Number.isInteger(i)){
      const visit=this.view.station
      this.power=null
      if(visit.avatar)visit.endWalk()
      else visit.startWalk()
      this.refresh();this.save()
      return
    }
    if(this.view.flight){
      const p=this.view.flight.target
      if(!p.mapped||p.ix<0||!this.u.getWorld(p.id,p.ix)){
        this.hud.toast('Choose a charted planet or moon with a settlement to walk on.','person')
        return
      }
      this.open(0,p.id,p.ix)
    }
    this.power=null
    if(!this.view.detail||Number.isInteger(i)){
      if(this.view.mode||!this.view.object.w){
        if(this.civ.extinct){
          this.hud.toast('Choose a surviving civilization to visit.','people')
          this.panels.open('leaders')
          return
        }
        this.goHome()
      }
      this.visit(i??this.view.object.focus??0)
    }
    const d=this.view.detail
    if(!d)return
    if(d.avatar)d.endWalk()
    else d.startWalk()
    this.refresh();this.save()
  }
  impact(power,target){
    const v=this.view,u=this.u,d=v.detail
    const city=d?.townIndex??v.object.focus??0
    const here=d?.plan?.plots[d.lot]
    const asset=v.station?.current||(here&&(here.finished||here.damage)?{i:here.index}:null)
    const result=u.intervene(power,{id:v.id,ix:v.ix,city,target:target||{kind:v.station?asset?.kind||'module':'lot',i:asset&&!asset.building?asset.i:-1,scale:this.strength??.66}})
    this.hud.toast(result.description||result.reason,power==='restore'?'rain':'flame')
    if(!result.ok)return
    this.panels.close()
    this.music.cue(power==='restore'?'grace':'wrath')
    v.object.sync(u,city)
    v.station?.check()
    if(d){d.sync();d.showPowers=false}
    else if(!v.station&&v.object.sites[city])v.focusSurface(v.object.sites[city],24)
    this.refresh();this.save()
  }
  enterStation(){
    this.brush?.close()
    const v=this.view
    this.tour.stop()
    if(v.flight){
      const p=v.flight.target
      const world=p.mapped&&p.ix>=0&&this.u.getWorld(p.id,p.ix)
      if(!world||!stationFor(this.u,this.u.civs[world.owner],world)){
        this.hud.toast('Select a world with an operating station.','orbit');return
      }
      this.open(0,p.id,p.ix)
    }
    if(!v.object.port?.state&&this.civ.age>=12&&!this.civ.extinct)this.goHome()
    if(!v.object.port?.state){
      this.hud.toast('Stations appear in the Space Age. Watch their progress in Energy.','orbit',4200)
      return
    }
    this.power=null
    this.panels.close()
    v.enterStation(this.u)
    this.refresh();this.save()
  }
  leaveStation(){
    this.view.endStation()
    this.view.reset()
    this.panels.close()
    this.refresh();this.save()
  }
  leaderAction(action,ref){
    const u=this.u,v=this.view
    const leader=resolveLeader(u,ref,colonyTowns)
    if(!leader){
      this.hud.toast('That leader is no longer in office.','columns')
      this.panels.refresh(true)
      return
    }
    const {id,ix,city,ordinal}=leader
    const here=!v.mode&&v.id===id&&v.ix===ix
    if(action==='find'){
      if(!here||v.flight||v.station)this.open(0,id,ix)
      if(v.detail?.townIndex!==city)this.visit(city)
      this.panels.close()
      v.detail.endWalk()
      v.detail.follow(ordinal)
      this.refresh();this.save()
      return
    }
    if(action!=='smite'&&action!=='vanish')return
    const d=here&&v.detail?.townIndex===city?v.detail:null
    const point=d?.rigs.find(r=>r.citizen.leader?.k===leader.k)?.actor.position.clone()
    const result=u.intervene(action,{id,ix,city,target:leaderTarget(leader)})
    if(!result.ok){this.hud.toast(result.reason,'eye');return}
    this.panels.close()
    if(here&&!u.getWorld(id,ix))this.open(0,id,ix)
    else if(here||v.mode){
      v.object.sync(u,v.object.focus||0)
      if(d){
        if(d.personId===ordinal)d.reset()
        d.sync(true)
        d.showPowers=false
        if(point){
          d.flashes??=[]
          d.flashes.push(new Sparkle(d,point,action==='smite',hash(u.t,leader.k)))
        }
      }else if(here&&!v.detail&&!v.station)v.object.power(action,v.object.sites[city])
    }
    this.hud.toast(result.description,'spark',5500)
    this.music.cue('wrath')
    this.refresh();this.save()
  }
  catastrophe(power,ordinal,subject){
    const restriction=denied(this.u,power)
    if(restriction){this.hud.toast(restriction,'lock');return}
    const v=this.view,u=this.u,d=v.detail
    if(!FATES.includes(power)||u.ended)return
    let {id,ix}=v
    const system=power==='destroySystem',galaxy=power==='eclipseGalaxy'
    const focus=v.flight?.target||v.chart?.chosen||v.remote
    const dest=system||galaxy?address(u.seed,focus?.g??Math.floor(id/STARS),system?(focus?.s??id%STARS):-1):null
    if(dest&&(!reachable(u,dest)||system&&dest.s<0))return
    if(dest?.mapped){
      id=dest.g*STARS+Math.max(0,dest.s)
      ix=starMeta(u.seed,id).kind
    }
    const city=d?.townIndex??v.object.focus??0
    const town=!v.mode?v.object.settlements?.[city]:null
    const args={id,ix,city}
    if(dest)args.target=compact(dest)
    if(power==='smite'||power==='vanish'){
      if(!d)return
      const person=d.rigs.find(r=>r.citizen.ordinal===ordinal)
      if(!person){this.hud.toast('Point at a resident first.','person');return}
      if(subject!==undefined&&person.citizen.k!==Number(subject)){
        this.hud.toast('That resident is no longer here.','person')
        this.panels.refresh(true)
        return
      }
      if(person.citizen.leader)return this.leaderAction(power,leaderRef(person.citizen.leader))
      const point=person.actor.position.clone()
      const result=u.intervene(power,{...args,target:{ordinal}})
      if(!result.ok){this.hud.toast(result.reason,'eye');return}
      this.panels.close()
      this.hud.toast(person.citizen.name+(power==='smite'?' was struck by starlight.':' vanished.'),'spark')
      if(!town.people||!u.getWorld(id,ix)){
        this.open(0,id,ix)
      }else{
        v.object.sync(u,city)
        d.sync(true)
        d.showPowers=false
        d.flashes??=[]
        d.flashes.push(new Sparkle(d,point,power==='smite',hash(u.t,ordinal)))
      }
      this.music.cue('wrath');this.refresh();this.save()
      return
    }
    const scope={raze:['Raze',town?.name],erase:['Erase',town?.name],shatter:['Shatter',worldMeta(u.seed,id,ix).name],destroySystem:['Destroy',dest?.name+' system'],eclipseGalaxy:['Destroy',dest?.name+' galaxy'],unmake:['End',this.worlds.name]}[power]
    if(!scope[1])return
    const count=dest&&!dest.mapped?0:affected(u,power,id,ix,town)
    const message={raze:'Buildings will collapse and survivors will have to rebuild.',erase:'The settlement and its inhabitants will disappear.',shatter:'The planet and its stations will be lost. Other bodies in the system will remain.',destroySystem:'This star, its '+quantity(dest?.star?.count||0,'planet')+', moons, ships and stations will be lost. Every other star in '+dest?.galaxy+' will remain.',eclipseGalaxy:'Every star, world and station in this galaxy will disappear.',unmake:'All galaxies in this universe will disappear. A parent universe, if any, will survive.'}[power]
    const execute=()=>{
      const result=u.intervene(power,args)
      if(!result.ok){this.hud.toast(result.reason,'eye');return}
      this.panels.close()
      if(power==='raze'){
        v.object.sync(u,city)
        if(d){d.sync(true);d.showPowers=false;d.manifest('storm')}
        else {v.focusSurface(v.object.sites[city],26);v.object.power('storm',v.object.sites[city])}
      }else if(power==='erase'){
        const site=v.object.sites[city]
        this.open(0,id,ix)
        v.focusSurface(site,21,true)
        v.object.power('storm',site)
      }else{
        this.tour.stop()
        const chart=system?{g:dest.g,origin:compact(address(u.seed,dest.g))}:null
        this.open(power==='shatter'?0:system?2:3,id,ix,chart?{chart}:null,false)
        v.shatter(power,u.seed+u.t)
      }
      this.music.cue('wrath')
      this.refresh();this.save()
      this.hud.toast(result.description,'eclipse',4800)
    }
    this.confirm(scope[0]+' '+scope[1]+'?',quantity(count,'resident')+' in the selected area. '+message+' A recovery snapshot will replace the last one in Save and load.',scope[0],()=>{
      if(saveData(this,'mercy'))execute()
      else this.confirm('Recovery save unavailable','There is no room for a recovery snapshot. Continue without a backup?','Continue',execute)
    })
  }
  startFlight(ref){
    this.brush?.close()
    if(this.u.ended)return
    if(ref&&!reachable(this.u,ref)){this.hud.toast('That destination has gone dark.','eclipse');return}
    this.view.station?.endWalk()
    if(this.view.station?.dock>=0)this.view.station.toggleDock()
    this.view.avatar?.release()
    this.tour.stop();this.power=null;this.panels.close()
    this.pressed.clear()
    this.view.launch(this.u)
    const f=this.view.flight
    if(ref)f.travel(f.resolve(ref))
    this.refresh();this.save()
  }
  landFlight(map=false){
    const f=this.view.flight
    if(!f)return
    this.panels.close()
    const walking=!!this.view.detail?.avatar
    this.view.endFlight()
    const p=f.target
    if(map){
      this.openDestination(p)
      if(walking&&p.ix>=0&&this.view.object.w)this.walk(0)
    }else{if(!this.view.mode&&!this.view.remote)this.observe(this.view.id,this.view.ix);this.refresh();this.save()}
  }
  openDestination(ref){
    const v=this.view,u=this.u
    if(!reachable(u,ref)){
      this.hud.toast('That location is no longer available.','eclipse');return
    }
    const p=address(u.seed,ref.g,ref.s,ref.ix)
    if(p.s<0)return this.showChart(2,p)
    const mode=p.ix<0?1:0
    if(p.mapped)this.open(mode,p.id,mode?p.star.kind:p.ix)
    else this.open(mode,v.id,v.ix,{remote:compact(p)})
  }
  showChart(mode,p){
    const v=this.view,u=this.u
    const origin=v.flight?.anchor||v.chart?.origin||v.remote||knownAddress(v.id,v.ix)
    const g=p?.g??origin.g
    const id=g<GALAXIES?(p?.mapped&&p.s>=0?p.id:Math.floor(v.id/STARS)===g?v.id:g*STARS):v.id
    const chosen=mode===3?{g,s:-1,ix:-1}:p?.s>=0?{g,s:p.s,ix:-1}:undefined
    this.open(mode,id,id===v.id?v.ix:starMeta(u.seed,id).kind,{chart:{g,origin:compact(origin),chosen,free:v.chart?.free}})
  }
  switchScope(mode) {
    this.brush?.close()
    const v=this.view,u=this.u
    if(mode===v.mode&&!v.flight&&!v.station&&!v.detail){
      v.reset();this.panels.close();this.refresh();this.save();return
    }
    let p=v.flight?.target||v.chart?.chosen||v.remote
    if(mode>=2)return this.showChart(mode,p)
    if(p){
      // The scale buttons can skip a level. Prefer the world we came
      // from, then a settled star or a surviving survey star in that galaxy.
      if(p.s<0){
        const origin=v.chart?.origin||v.flight?.anchor
        if(origin?.g===p.g&&origin.s>=0&&reachable(u,origin))p=origin
        else{
          const g=p.g
          const known=Array.from({length:g<GALAXIES?STARS:0},(_,j)=>j).filter(j=>!u.starLost(g,j))
          const s=known.find(j=>u.visible(u.systems[g*STARS+j]))??known[0]??
            field(u.seed,g,32+u.deadStars.size).find(q=>!u.starLost(g,q.index))?.index
          if(s===undefined)return this.showChart(2,p)
          p=address(u.seed,g,s)
        }
      }
      const origin=v.chart?.origin
      const previous=origin?.g===p.g&&origin.s===p.s&&origin.ix>=0?origin.ix:p.mapped&&p.id===v.id?v.ix:-1
      const chosen=mode?-1:[p.ix,previous,p.star.kind,...p.star.solid,...Array.from({length:p.star.count},(_,i)=>i)]
        .find(ix=>ix>=0&&reachable(u,{g:p.g,s:p.s,ix}))??-1
      return this.openDestination({g:p.g,s:p.s,ix:chosen})
    }
    this.open(mode,v.id,v.ix)
  }
  goHome(c=this.civ) {this.open(0,c.home,c.homeIx)}
  city(i,details=true){
    this.brush?.close()
    this.view.endFlight()
    this.view.endStation()
    this.view.endVisit()
    if(this.view.mode||!this.view.object.w)this.goHome()
    if(this.view.mode)return
    const o=this.view.object
    if(!o.settlements[i])return
    o.sync(this.u,i)
    const zoom=o.age===0&&o.settlements[i].built<=3?37:o.age<8?24:18
    this.view.focusSurface(o.sites[i],zoom)
    if(details)this.panels.open('town',i)
    else this.panels.close()
    this.hud.summary()
  }
  select(n,point) {
    if(this.view.flight){if(n?.p)this.view.flight.travel(n.p);else if(n)this.view.flight.pick(n.i);return}
    if(this.view.chart&&n.kind==='beacon'){
      const chart=this.view.chart
      if(this.power){
        const p=chart.destination(n.i)
        if(!p.mapped){this.hud.toast('Select a charted star for the ark.','rocket');return}
        this.usePower(chart.all?{kind:'galaxy',i:p.g}:{kind:'system',i:p.id})
        return
      }
      if(n.i===chart.selected&&performance.now()-(chart.lastPick||-1000)<530){
        chart.command(this,'enter')
        return
      }
      this.tour.stop();chart.lastPick=performance.now()
      chart.choose(n.i,false)
      this.view.canvas.focus({preventScroll:true})
      this.refresh();this.save();return
    }
    if(n.kind==='station'){this.enterStation();return}
    if(this.view.station){
      this.view.station.select(n.kind,n.i)
      this.panels.close()
      this.refresh();this.save()
      return
    }
    if(this.view.detail) {
      const d=this.view.detail
      if(this.power){this.usePower({kind:'city',i:d.townIndex});return}
      if(n.kind==='house')d.enterHouse(n.i)
      if(n.kind==='resident'){
        const leader=d.rigs.find(r=>r.citizen.ordinal===n.i)?.citizen.leader
        if(leader){this.panels.open('office',leaderRef(leader));return}
        d.follow(n.i)
      }
      if(n.kind==='visitor')d.followVisitor(n.i)
      this.panels.close()
      this.refresh();this.save()
      return
    }
    if(this.power){this.usePower(n,point);return}
    if(n.kind==='city')this.city(n.i)
    if(n.kind==='planet'){
      if(this.view.remote)this.openDestination({...compact(this.view.remote),ix:n.i})
      else this.open(0,this.view.id,n.i)
    }
    if(n.kind==='system')this.open(1,n.i,starMeta(this.u.seed,n.i).kind)
    if(n.kind==='galaxy'){
      let id=n.i*STARS
      const region=this.u.systems.slice(id,id+STARS).find(s=>this.u.visible(s))
      if(region)id=region.id
      this.open(2,id,starMeta(this.u.seed,id).kind)
    }
  }
  visit(i,wheel=null) {
    this.brush?.close()
    if(this.view.mode||!this.view.object.settlements[i])return
    this.panels.close()
    this.power=null
    this.view.object.sync(this.u,i)
    this.view.visit(this.u,this.clock,i,null,wheel)
    this.refresh()
    this.save()
    this.music.cue('open')
  }
  leaveVisit(zoom=13){
    this.brush?.close()
    if(!this.view.detail)return
    const i=this.view.detail.townIndex
    this.power=null
    const v=this.view,d=v.detail
    v.endVisit(true)
    this.panels.close()
    v.focusSurface(v.object.sites[i],clamp(v.nav.baseDistance/Math.max(.01,d.distance*d.unit*d.fit-d.guard),16,46),true)
    v.focusSurface(v.object.sites[i],zoom)
    this.refresh()
    this.save()
  }
  selectEvent(index,civId=this.civ.id) {
    const c=this.u.civs[civId],e=c?.log[index]
    if(!e||!this.u.canSee(civId))return
    if(e.authority)this.panels.open('divinity')
    else if(e.weather){
      const v=this.view
      if(this.u.lost(e.id,e.ix)){this.hud.toast('This world no longer exists.','eclipse');return}
      if(v.mode||v.flight||v.id!==e.id||v.ix!==e.ix)this.open(0,e.id,e.ix)
      if(!v.mode&&Number.isInteger(e.city)&&v.object.settlements[e.city]&&v.detail?.townIndex!==e.city){
        if(!e.name||v.object.settlements[e.city].name===e.name)this.city(e.city,false)
      }
      this.panels.open('climate')
    }else if(e.society||e.energy){
      if(c.id!==this.civ.id)this.goHome(c)
      this.panels.open(e.energy?'energy':e.type==='war'?'conflicts':'society')
    }else if(e.theory) {
      if(c.id!==this.civ.id)this.goHome(c)
      this.panels.open('beliefs')
    }else if(e.type==='age'||e.type==='tech')this.panels.open('ages',e.age??c.age)
    else if(e.other!==undefined)this.goHome(this.u.civs[e.other])
    else if(e.city!==undefined) {
      if(this.view.mode!==0||this.view.id!==c.home||this.view.ix!==c.homeIx)this.goHome(c)
      this.city(e.city)
    }else if(e.id!==undefined)this.open(0,e.id,e.ix)
    else if(e.type==='people')this.panels.open('world')
    else this.panels.open('chronicle')
  }
  togglePower(id) {
    const reason=id&&denied(this.u,id)
    if(reason){this.hud.toast(reason,'lock');return}
    if(id)this.tour.stop()
    this.brush?.close()
    if(id&&this.view.flight)this.landFlight()
    if(id&&this.view.station)this.leaveStation()
    if(id&&this.view.remote)this.goHome()
    if(id&&this.view.detail) {
      const d=this.view.detail,i=d.townIndex
      this.panels.close()
      if(id!=='guide'){
        if(d.avatar){
          // In first person the location already identifies the target.
          d.showPowers=false
          this.power=id
          this.usePower({kind:'city',i})
          return
        }
        this.power=this.power===id?null:id
        this.hud.powers()
        return
      }
      this.leaveVisit()
      this.power=id
      this.view.focusSurface(this.view.object.sites[i],2)
      this.hud.powers()
      return
    }
    if(id&&this.view.mode) {
      const current=this.civ
      if(id!=='guide')this.goHome(current)
    }
    this.panels.close()
    this.power=this.power===id?null:id
    this.hud.powers()
  }
  powerData(p) {
    const c=this.civ,clock=this.clock,ag=AGES[c.age]
    const duration=count=>'about '+timeLabel(count*clock.interval/clock.speed)+' at '+clock.speed+'×'
    switch(p.id){
      case 'rain':return {target:'Select a settlement or its world to bless its people.',description:'Replenish food and accelerate growth for '+duration(55)+'.'}
      case 'wisdom':return {target:'Select the world to advance its knowledge by 40%.',description:p.hint}
      case 'guide':return {target:this.view.mode===0?(this.view.object.w?'Choose open land to '+(c.basePop<Math.max(8,c.settlements.length*3)||c.settlements.length>=208?'move a settlement.':'found a new settlement.'):'Select the rocky surface to settle this world.'):'Choose an uninhabited destination for an ark.',description:'Guide settlers to open land, or establish a colony on a new world.'}
      case 'drought':return {target:'Select the world to ruin its harvests and slow progress.',description:'Ruin harvests and slow growth and research for '+duration(65)+'.'}
      case 'storm':return {target:'Strike the closest settlement. Two people will survive.',description:'Damage a settlement and scatter up to 68% of its population. Survivors rebuild independently.'}
      case 'fall':return {target:c.age?'Select the world to send its people back to the '+AGES[c.age-1].name+'.':'Erase Stone Age progress and suspend research.',description:'Lose an age of technology and halt research for '+duration(24)+'. Explored maps stay open.'}
    }
  }
  usePower(n,point){
    const power=this.power
    if(!power)return
    const {view,u}=this
    let {id,ix}=view
    let city=n?.kind==='city'?n.i:0
    let by=this.civ.id
    if(view.mode===0){
      const o=view.object
      if(o.vacant){this.hud.toast('That world is gone. Choose a surviving planet.','planet');this.togglePower(null);return}
      if(n?.kind==='city')point=o.sites[city]
      if(!point){this.hud.toast('Select a point on the surface.','locate');return}
      city=o.nearest(point)
      if(power==='storm')point=o.sites[city]||point
    }else if(!n) {
      this.hud.toast('Select a destination on the map.','locate');return
    }else if(n.kind==='planet')ix=n.i
    else if(n.kind==='system'||n.kind==='galaxy') {
      id=n.kind==='system'?n.i:n.i*STARS
      const star=starMeta(u.seed,id)
      ix=star.kind
      if(u.getWorld(id,ix)||u.lost(id,ix)){
        ix=star.solid.find(i=>!u.getWorld(id,i)&&!u.lost(id,i))
        if(ix===undefined){this.hud.toast('All rocky worlds here are inhabited.','planet');return}
      }
    }
    const result=u.intervene(power,{id,ix,city,by,point})
    if(!result.ok){this.hud.toast(result.reason,'locate');return}
    this.music.cue(POWERS.findIndex(p=>p.id===power)<3?'grace':'wrath')
    this.hud.toast(result.description,POWERS.find(p=>p.id===power).icon,4100)
    this.power=null
    this.notice=null
    if(view.mode===0){
      view.object.sync(u,result.city??view.object.focus??0)
      if(view.detail){view.detail.sync();view.detail.manifest(power)}
      else view.object.power(power,point)
      if(power==='guide'&&view.nav.zoom>3&&result.city!==undefined)view.focusSurface(view.object.sites[result.city],view.nav.targetZoom)
    }else view.object.sync(u)
    this.refresh()
    this.save()
  }
  ark(ix){
    const m=worldMeta(this.u.seed,this.view.id,ix)
    const target=()=>{this.power='guide';this.usePower(this.view.mode===1?{kind:'planet',i:ix}:null,[0,0,1]);this.panels.close()}
    this.confirm('Guide an ark','Establish a new colony on '+m.name+' for the '+this.civProfile()+'.','Settle '+m.name,target)
  }
  civProfile(){return CIVS[this.civ.id].name}
  async descend(id) {
    if(!this.u.canSee(id)||!this.u.civs[id]?.simulation)return
    this.returnViews.push(this.view.snapshot())
    try{if(!await loadHistory(this,()=>this.worlds.enterSteps(id))){this.returnViews.pop();return}}
    catch{this.returnViews.pop();if(!this.cancelLoad)this.hud.toast('The simulation’s history could not be loaded.','save');return}
    this.bindWorld();this.open(0,this.u.observer.home,this.u.observer.homeIx)
    this.hud.toast('Inside the '+this.worlds.name+', created by the '+this.worlds.creator+'.','layers')
  }
  ascend(depth=this.worlds.depth-1,quiet=false){
    if(depth<0||depth>=this.worlds.depth||!this.worlds.exit(depth))return
    this.bindWorld()
    const state=this.returnViews[depth]
    this.returnViews.length=depth
    if(state&&this.validView(state.mode,state.id,state.ix))this.open(state.mode,state.id,state.ix,state)
    else this.open(0,this.u.observer.home,this.u.observer.homeIx)
    if(!quiet)this.hud.toast('Returned to the '+this.worlds.name+'.','layers')
  }
  confirm(title,body,accept,run) {
    this.brush?.close()
    this.view.avatar?.suspendLook()
    this.waiting=run
    this.beforeDialog=document.activeElement
    this.hud.hideTip()
    $('pop').innerHTML='<div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="dialogTitle" aria-describedby="dialogPrompt"><div class="caps">Aeons</div><h2 id="dialogTitle">'+esc(title)+'</h2><p id="dialogPrompt">'+esc(body)+'</p><div class="dialogActions"><button data-action="reject">Cancel</button><button data-action="accept" class="primary">'+esc(accept)+'</button></div></div>'
    $('pop').hidden=false
    $('pop').querySelector('button').focus()
  }
  reply(yes) {
    const action=this.waiting
    this.waiting=null;$('pop').hidden=true
    if(this.beforeDialog?.isConnected)this.beforeDialog.focus({preventScroll:true})
    this.beforeDialog=null
    if(yes&&action)action()
    this.realLast=Date.now()
  }
  setPref(k,val){
    if(!(k in this.prefs))return
    this.prefs[k]=val
    if(k==='quality')this.view.setQuality(val)
    if(k==='sound')this.music.toggle(val)
    if(k==='motion'&&!val)this.view.nav.drift=0
    storePreferences(this.prefs)
    this.refresh()
  }
  homeReset() {
    if(!this.view.flight&&this.view.avatar){this.view.avatar.reset();return}
    if(this.view.flight){this.view.flight.jump(this.view.flight.target);return}
    this.view.reset()
    if(this.view.station){this.panels.close();this.refresh();return}
    if(this.view.detail){this.panels.close();this.refresh();return}
    if(!this.view.mode&&this.view.object.settlements.length){
      this.view.object.sync(this.u,0)
      if(this.view.object.civ?.sites)this.view.focusSurface(this.view.object.sites[0],1)
    }
    this.panels.close()
  }
  action(a) {
    switch(a){
      case 'challenge':startScene(this,true);break
      case 'station':this.enterStation();break
      case 'ward':{
        const v=this.view
        if(v.mode||v.flight||!v.object.w||v.object.w.protect>this.u.t)return
        const result=this.u.intervene('ward',{id:v.id,ix:v.ix})
        this.hud.toast(result.description||result.reason,'shield',4000)
        if(!result.ok)return
        this.music.cue('grace')
        v.object.sync(this.u,v.object.focus||0)
        v.station?.check()
        v.detail?.sync()
        this.refresh();this.save()
        break
      }
      case 'leaveStation':this.leaveStation();break
      case 'dock':{
        if(!this.view.station||this.view.flight)return
        this.panels.close()
        this.hud.toast(this.view.station.toggleDock(),'rocket',2800)
        this.refresh();this.save()
        break
      }
      case 'walk':this.walk();break
      case 'phase':this.view.avatar?.toggle();break
      case 'interact':{
        const v=this.view,d=v.detail
        if(v.station?.avatar)return v.station.avatar.interact(this)
        if(!d?.avatar)return
        const star=d.weather.firmament.hit(d,v.w/2,v.h/2)
        if(star&&!d.avatar.neighbor&&!d.avatar.door)this.startFlight(star)
        else d.avatar.interact()
        break
      }
      case 'fly':this.view.flight?this.landFlight():this.startFlight(this.view.chart?.chosen);break
      case 'saveRemote':{
        const {remote,pins}=this.view
        if(!remote)break
        const idx=pins.findIndex(t=>keyOf(t)===keyOf(remote))
        if(idx>=0)pins.splice(idx,1)
        else {pins.unshift(compact(remote));if(pins.length>42)pins.length=42}
        this.refresh();this.save();break
      }
      case 'flightPowers':
        if(this.view.flight?.target?.mapped)this.landFlight(true)
        this.panels.open('divinity')
        break
      case 'tour':
        if(this.u.ended)break
        this.brush.close()
        if(this.view.flight)this.landFlight()
        if(this.view.station)this.leaveStation()
        this.tour.toggle()
        this.save()
        break
      case 'tourNext':this.tour.next();break
      case 'pause':this.pause();break
      case 'stay':
        this.clock.pending=0;this.clock.paused=true
        this.hud.toast('Time paused here. The rest of the catch-up was skipped.','pause')
        this.refresh();this.save()
        break
      case 'audio':this.setPref('sound',!this.prefs.sound);break
      case 'zoomIn':this.view.zoomBy(1.62);break
      case 'zoomOut':this.view.zoomBy(1/1.62);break
      case 'resetCamera':this.homeReset();break
      case 'backToMap':this.leaveVisit();break
      case 'localPowers':{
        const d=this.view.detail
        if(!d)return
        this.panels.close()
        this.power=null
        d.showPowers=!d.showPowers
        this.refresh()
        break
      }
      case 'holdYear':{
        const d=this.view.detail
        if(!d)return
        this.advance()
        d.hold=!d.hold
        this.clock.paused=false
        this.hud.toast(d.hold?'The year is held. Daily life continues.':'History is moving again.','clock',2600)
        this.refresh();this.save()
        break
      }
      case 'works':this.view.detail?.trackWork();this.refresh();this.save();break
      case 'district':this.view.detail?.reset();this.refresh();break
      case 'nextBlock':this.view.detail?.changeBlock(this.view.detail.block+1);this.refresh();break
      case 'prevBlock':this.view.detail?.changeBlock(this.view.detail.block-1);this.refresh();break
      case 'about':this.panels.open('guide');break
      case 'close':this.panels.close();break
      case 'backPanel':this.panels.back();break
      case 'ascend':this.ascend();break
      case 'home':this.goHome();break
      case 'origin':this.goHome(this.u.observer);break
      case 'full':{
        if(native)sendHost('fullscreen')
        else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
        else document.documentElement.requestFullscreen().catch(()=>this.hud.toast('Fullscreen is unavailable here.','full'))
        break
      }
      case 'cinema':
        this.cinema=!this.cinema
        this.panels.close()
        this.togglePower(null)
        document.body.classList.toggle('cinema',this.cinema)
        this.wake()
        break
      case 'overview':{
        const nav=this.view.nav
        nav.track=null;nav.center.set(0,0,0);nav.targetPitch=.698
        nav.targetZoom=nav.targetZoom>.55?this.view.object.overviewZoom():1
        this.hud.summary()
        break
      }
      case 'save':this.save(true);this.panels.refresh(true);break
      case 'export':exportData(this);break
      case 'import':$('import').click();break
      case 'new':this.newOrigin();break
      case 'reject':this.reply(false);break
      case 'accept':this.reply(true);break
      case 'putAway':this.brush.close();break
      case 'cancelPower':this.togglePower(null);break
      case 'escape':
        if(this.waiting)this.reply(false)
        else if(this.brush.tool)this.brush.close()
        else if(this.power)this.togglePower(null)
        else if(this.panels.type)this.panels.close()
        else if(this.cinema)this.action('cinema')
        else if(this.view.flight){
          if(this.view.flight.course)this.view.flight.course=null
          else this.landFlight()
        }
        else if(this.tour.active)this.tour.stop()
        else if(this.view.chart?.free)this.view.chart.command(this,'free')
        else if(this.view.station){
          if(this.view.station.avatar)this.walk()
          else if(this.view.station.selection)this.homeReset()
          else this.leaveStation()
        }
        else if(this.view.detail){
          const v=this.view.detail
          if(v.showPowers){v.showPowers=false;this.refresh()}
          else if(v.avatar){v.endWalk();this.refresh()}
          else if(v.indoor!==null||v.personId!==null||v.companion||v.tracking||v.lot!=null)this.homeReset()
          else this.leaveVisit()
        }
        else if(this.fullscreen)this.action('full')
        else if(this.view.nav.zoom>1.16)this.homeReset()
        break
    }
  }
  preserveThen(run){
    if(saveData(this,'previous'))run()
    else this.confirm('Could not keep a copy','There is no room to save Previous universe. Cancel and export your current game first if you want to keep it.','Continue without a copy',run)
  }
  newOrigin(code){
    this.brush?.close()
    this.advance()
    if(this.worlds.signalDepth>=0){startScene(this);return}
    if(code===undefined){
      const previous=this.u.observer.origin
      do code=randomSeed()
      while(origins(code)[0].world===previous.world)
    }
    if(!Number.isInteger(code)||code<0||code>4294967295)return
    this.save()
    this.setup=new Creation(this,code)
  }
  async resumeAtStart(data){
    const screen=this.setup
    if(!screen?.first||this.replaying)return
    if(isSealed(data))return screen.message('This universe was sealed by its inhabitants.')
    try{
      const result=await prepareHistory(this,data)
      if(this.setup!==screen)return
      if(screen.before&&!saveData(this,'previous',screen.before)){
        screen.message('The previous universe could not be backed up. Close and reopen Aeons to retry.')
        return
      }
      this.restore(data,false,result)
      this.save()
    }catch{
      if(this.setup===screen)screen.message(this.cancelLoad?'Load cancelled.':'This save could not be opened. Select another Aeons save.')
    }
  }
  promptRestore(data,slot='file') {
    if(isSealed(data)){this.hud.toast('Its inhabitants sealed this universe.','lock');return}
    if(!data){this.hud.toast('This save slot is empty.','save');return}
    this.confirm('Load universe?','The game will resume from year '+format(+data.year||1)+'. Your current universe will be saved in Previous universe.','Load',async()=>{
      try {
        const prev=JSON.parse(JSON.stringify(data))
        const prepared=await prepareHistory(this,prev)
        this.preserveThen(()=>{
          this.restore(prev,false,prepared)
          this.save()
          this.hud.toast('Universe restored.','save')
        })
      }catch(e){if(!this.cancelLoad)this.hud.toast('Could not read that universe. Choose a valid Aeons save.','save')}
    })
  }
  click(e) {
    if(this.replaying||!this.running)return
    if(this.transmission){this.transmission.click(e);return}
    if(!this.setup&&this.worlds.signalDepth>=0&&startScene(this))return
    const b=e.target.closest('button')
    if(this.setup&&!this.waiting)return
    if(!b||b.disabled){
      if(e.target===$('pop'))this.reply(false)
      return
    }
    const d=b.dataset
    if(this.tour.active&&!d.speed&&!['tour','tourNext','cinema','pause','audio','full'].includes(d.action))this.tour.stop()
    if(this.waiting&&d.action!=='accept'&&d.action!=='reject')return
    this.hud.hideTip()
    if(this.prefs.sound&&d.action!=='audio')this.music.cue('tap')
    if(this.view.flight&&['look','hop','pilot','bearing','beacon'].some(k=>d[k]!==undefined)){
      if(d.pilot==='back'||d.pilot==='map')this.landFlight(d.pilot==='map')
      else {this.view.flight.click(d);this.save()}
      return
    }
    if(d.chart&&this.view.chart)return this.view.chart.command(this,d.chart)
    if(d.destination!==undefined){
      const [g,s,ix]=d.destination.split('/').map(Number)
      return this.openDestination({g,s,ix})
    }
    if(d.brush)this.brush.select(d.brush)
    else if(d.radius!==undefined){this.brush.size=clamp(+d.radius,0,2);this.brush.menu();this.panels.refresh(true)}
    else if(d.urban!==undefined){
      if(!this.view.detail)this.visit(+d.urban)
      if(this.view.detail)this.panels.open('districts')
    }
    else if(d.overlay!==undefined&&this.view.detail){
      this.view.detail.overlay=!this.view.detail.overlay
      this.panels.refresh(true);this.hud.neighborhood()
    }
    else if(d.lot!==undefined&&this.view.detail){
      this.view.detail.showLot(+d.lot)
      this.panels.close()
      this.refresh();this.save()
    }
    else if(d.strength){this.strength=Number(d.strength);this.panels.refresh(true)}
    else if(d.impact)this.impact(d.impact)
    else if(d.official)this.leaderAction(d.fate||'find',d.official)
    else if(d.leader){
      if(b.closest('#panelBody'))this.panels.navigate('office',b,d.leader)
      else this.panels.open('office',d.leader)
    }
    else if(d.fate)this.catastrophe(d.fate,Number(d.ordinal),d.subject)
    else if(d.action)this.action(d.action)
    else if(d.scope!==undefined)this.switchScope(+d.scope)
    else if(d.speed)this.setSpeed(+d.speed)
    else if(d.power)this.togglePower(d.power)
    else if(d.node)this.select({kind:d.node,i:+d.id})
    else if(d.walk!==undefined)this.walk(+d.walk)
    else if(d.flightWorld!==undefined&&this.view.remote&&!this.view.flight){
      this.openDestination({...compact(this.view.remote),ix:Number(d.flightWorld)})
    }
    else if(d.flightWorld!==undefined&&this.view.flight){
      const f=this.view.flight,{g,s}=f.target
      const planet=f.resolve({g,s,ix:Number(d.flightWorld)})
      if(planet){this.panels.close();f.travel(planet);this.save()}
    }
    else if(d.forecast!==undefined){
      const [id,ix]=d.forecast.split(',').map(Number)
      if(!this.validView(0,id,ix)||this.u.lost(id,ix))return
      this.open(0,id,ix)
      this.panels.open('climate')
    }
    else if(d.thermal!==undefined){
      const v=this.view
      if(!v.mode&&!v.detail&&!v.station&&v.object.weather){
        v.object.weather.layer=clamp(+d.thermal,0,2)
        if(+d.thermal&&v.nav.zoom>5.5)v.nav.targetZoom=1.65
        this.hud.update()
        this.panels.refresh(true)
      }
    }
    else if(d.visit!==undefined)this.visit(+d.visit)
    else if(d.follow!==undefined){this.visit(this.panels.i);if(this.view.detail)this.select({kind:'resident',i:+d.follow})}
    else if(d.city!==undefined)this.city(+d.city)
    else if(d.event!==undefined)this.selectEvent(+d.event,d.civ!==undefined?+d.civ:this.civ.id)
    else if(d.panel){
      if(b.closest('#panelBody'))this.panels.navigate(d.panel,b)
      else this.panels.open(d.panel)
    }
    else if(d.pref)this.setPref(d.pref,!this.prefs[d.pref])
    else if(d.enter!==undefined)this.descend(+d.enter)
    else if(d.goto)this.open(...d.goto.split(',').map(Number))
    else if(d.ark!==undefined)this.ark(+d.ark)
    else if(d.track!==undefined) {
      this.view.nav.track=+d.track
      this.view.nav.targetZoom=6.5
      this.panels.close()
    }
    else if(d.load)this.promptRestore(readData(d.load),d.load)
    else if(d.slot){
      const save=()=>{if(saveData(this,d.slot)){this.panels.refresh(true);this.hud.toast('Snapshot saved.','save')}else this.hud.toast('Could not save a snapshot. Export a file to keep this game.','save',5200)}
      if(readData(d.slot))this.confirm('Replace this snapshot?','This will replace the selected save with the current universe.','Replace',save)
      else save()
    }
    else this.panels.click(d)
  }
  wake(){
    if(!this.cinema)return
    document.body.classList.add('wake')
    clearTimeout(this.wakeTimer)
    this.wakeTimer=setTimeout(()=>document.body.classList.remove('wake'),2200)
  }
  syncInput(gesture=false) {
    const v=this.view,d=v.detail
    v.inputBlocked=!!(this.panels.type||this.waiting||this.setup||this.replaying||this.transmission||this.terminating||d?.avatar&&d.showPowers)
    if(!v.avatar||v.flight)return
    if(v.inputBlocked)v.avatar.suspendLook()
    // Request mouse look while the click or key that dismissed the final
    // menu still counts as a user gesture. Rendering cannot do this later.
    else if(gesture)v.avatar.resumeLook()
  }
  bind() {
    this.view.enterDetail=(i,wheel)=>this.visit(i,wheel)
    const takeControl=e=>{
      if(e.target.closest('#stage,#markers'))this.tour.stop()
    }
    document.addEventListener('pointerdown',takeControl,true)
    document.addEventListener('wheel',takeControl,{capture:true,passive:true})
    this.view.leaveDetail=zoom=>this.leaveVisit(zoom)
    window.addEventListener('resize',()=>{this.view.resize();if(this.running&&!this.replaying)this.refresh()})
    window.addEventListener('resize',()=>this.setup?.resize())
    document.addEventListener('click',e=>{
      this.click(e)
      this.syncInput(e.isTrusted)
    })
    document.addEventListener('pointerdown',()=>{
      if(this.prefs.sound&&!this.music.active)this.music.toggle(true)
    },{once:true})
    document.addEventListener('pointermove',()=>this.wake())
    document.addEventListener('mousemove',e=>{
      if(document.pointerLockElement===this.view.canvas&&!this.view.inputBlocked&&this.view.avatar&&!this.view.flight)this.view.avatar.look(e.movementX,e.movementY)
    })
    document.addEventListener('fullscreenchange',()=>{this.fullscreen=!!document.fullscreenElement;this.hud.top()})
    window.addEventListener('keydown',e=>{
      if(this.transmission){this.transmission.keydown(e);return}
      if(this.running&&!this.setup&&this.worlds.signalDepth>=0&&startScene(this)){e.preventDefault();return}
      if(this.replaying){
        if(e.key==='Escape')this.cancelLoad=true
        if(e.key==='Tab'){e.preventDefault();$('stopLoad').focus()}
        return
      }
      if(!this.running)return
      if(e.key==='Tab'){
        if(this.waiting)cycleFocus($('pop'),e)
        else if(this.panels.type)cycleFocus($('drawer'),e)
        return
      }
      if(this.setup&&!this.waiting){
        if(e.key==='Escape')this.setup.cancel()
        return
      }
      if(e.key==='Escape'&&document.pointerLockElement){this.view.avatar?.release();return}
      if(e.key==='Escape'){this.action('escape');return}
      if(e.ctrlKey||e.metaKey||e.altKey||this.waiting||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return
      // Let native disclosures use Space and Enter without advancing the clock.
      if(e.target.tagName==='SUMMARY'&&(e.key===' '||e.key==='Enter'))return
      const s=e.key.toLowerCase()
      const chart=this.view.chart
      if(chart&&!this.panels.type){
        if(s==='x'||s==='backspace'||s==='enter'&&(e.target===document.body||e.target===this.view.canvas)){
          e.preventDefault()
          if(!e.repeat)chart.command(this,s==='x'?'free':s==='backspace'?'up':'enter')
          return
        }
        if(['w','s','d','e','q'].includes(s)&&!chart.free)chart.command(this,'free')
        if(chart.free&&['w','a','s','d','e','q','shift'].includes(s)){
          this.tour.stop()
          e.preventDefault();this.pressed.add(s);return
        }
      }
      if(!this.view.flight&&this.view.avatar){
        if(['w','a','s','d','q','e','shift'].includes(s)){
          e.preventDefault();this.pressed.add(s);return
        }
        if(s==='n'||s==='f'){
          if(!e.repeat)this.action(s==='n'?'phase':'interact')
          e.preventDefault();return
        }
      }
      if(this.view.flight){
        if(s==='backspace'&&!e.repeat){e.preventDefault();this.view.flight.back();return}
        if(['w','a','s','d','q','e','shift'].includes(s)){
          e.preventDefault();this.pressed.add(s);return
        }
        if(s==='enter'&&!e.repeat&&e.target===document.body){this.view.flight.click({pilot:'course'});return}
      }
      if(this.tour.active&&['arrowup','arrowdown','arrowleft','arrowright','a','b','c','g','j','p','k','l','w','home','+','-','=','?','r'].includes(s))this.tour.stop()
      // Space always controls time. Focused buttons remain accessible with Enter.
      if(['arrowup','arrowdown','arrowleft','arrowright'].includes(s)){
        e.preventDefault();this.pressed.add(s);return
      }
      if(e.repeat)return
      if(this.u.ended&&!['home','m','f','h'].includes(s))return
      const acts={o:'station',d:'dock',v:'fly',i:'walk',' ':'pause',home:'origin',t:'tour',h:'cinema',f:'full',r:'resetCamera',m:'audio','+':'zoomIn','=':'zoomIn','-':'zoomOut','?':'about'}
      if(acts[s]){e.preventDefault();this.action(acts[s]);return}
      if(s==='j')this.panels.open('divinity')
      else if(s==='['||s===']')this.setSpeed(SPEEDS[clamp(SPEEDS.indexOf(this.clock.speed)+(s==='['?-1:1),0,SPEEDS.length-1)])
      else if(SPEEDS.includes(Number(s)))this.setSpeed(+s)
      else if(s==='p')this.panels.open('society')
      else if(s==='k')this.panels.open('energy')
      else if(s==='l'){if(this.panels.type==='climate')this.panels.close();else{this.togglePower(null);this.panels.open('climate')}}
      else if(s==='w')this.panels.open('conflicts')
      else if(s==='c')this.panels.open('chronicle')
      else if(s==='b')this.panels.open('beliefs')
      else if(s==='a')this.panels.open('atlas')
      else if(s==='g')this.city(0)
    })
    window.addEventListener('keydown',e=>this.syncInput(e.isTrusted))
    window.addEventListener('keyup',e=>this.pressed.delete(e.key.toLowerCase()))
    window.addEventListener('blur',()=>{
      this.pressed.clear()
      this.view.avatar?.release()
    })
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)this.view.avatar?.release()
      this.advance();this.save()
      this.realLast=Date.now()
    })
    window.addEventListener('pagehide',()=>this.save())
    $('import').addEventListener('change',async e=>{
      const f=e.target.files?.[0];e.target.value=''
      if(!f)return
      try{
        if(f.size>8000000)throw new Error('Save file is too large')
        const data=JSON.parse(await f.text())
        if(isSealed(data)){
          if(this.setup)this.setup.message('This universe was sealed by its inhabitants.')
          else this.hud.toast('Its inhabitants sealed this universe.','lock')
          return
        }
        if(this.setup?.first)await this.resumeAtStart(data)
        else this.promptRestore(data)
      }catch{
        const msg='This file is not a valid Aeons save.'
        if(this.setup)this.setup.message(msg)
        else this.hud.toast(msg,'save')
      }
    })
    this.view.onTap=(x,y,n)=>{
      if(this.cinema){this.wake();return}
      if(this.panels.type){this.panels.close();return}
      if(this.view.flight){if(n?.p)this.view.flight.travel(n.p);else if(n)this.view.flight.pick(n.i);return}
      if(this.view.detail){
        const d=this.view.detail
        const sky=!this.power&&!n&&d.weather.firmament.hit(d,x,y)
        if(sky&&!document.pointerLockElement){this.startFlight(sky);return}
        if(this.power)this.usePower({kind:'city',i:this.view.detail.townIndex})
        else if(d.avatar){
          const hit=document.pointerLockElement?d.hit(this.view.w/2,this.view.h/2):n
          const leader=hit?.kind==='resident'&&d.rigs.find(r=>r.citizen.ordinal===hit.i)?.citizen.leader
          if(leader)this.panels.open('office',leaderRef(leader))
          else d.avatar.capture()
        }
        else if(n)this.select(n)
        return
      }
      if(this.view.station){
        if(this.view.station.avatar)return this.view.station.avatar.capture()
        if(n)this.select(n)
        else{
          const ref=this.view.starAt(x,y)
          if(ref)this.startFlight(ref)
          else this.homeReset()
        }
        return
      }
      const point=!this.view.mode?this.view.object.surfacePoint(x,y):null
      if(n)this.select(n,point)
      else if(this.power)this.usePower(null,point)
      else if(!point){
        const ref=this.view.starAt(x,y)
        if(ref)this.startFlight(ref)
      }
      else if(point) {
        const o=this.view.object
        const i=o.nearest(point)
        if(o.sites[i]&&o.settlements[i]&&o.sites[i].reduce((v,x,k)=>v+(x-point[k])**2,0)<.00145)this.city(i)
        else this.view.focusSurface(point,this.view.nav.targetZoom<1.4?2.7:this.view.nav.targetZoom)
      }
    }
    this.view.onHover=(x,y)=>{
      const n=this.view.hit(x,y)
      this.view.canvas.style.cursor=this.power?'crosshair':n?'pointer':''
    }
    this.view.onLost=()=>{this.save();this.hud.toast('Graphics paused. Restoring the 3D view…','planet',12000)}
    this.view.onRestore=()=>this.hud.toast('Graphics restored.','planet')
    if(native)globalThis.chrome.webview.addEventListener('message',e=>{
      if(e.data==='save'){this.save();sendHost('saved')}
      if(e.data==='exported')this.hud.toast('Save file exported.','save')
      if(e.data==='saveError')this.hud.toast('Could not write a backup file. Use a different location.','save')
      if(e.data==='fullscreen'||e.data==='windowed'){this.fullscreen=e.data==='fullscreen';this.hud.top()}
    })
  }
  advance() {
    if(!this.running||this.setup||this.replaying)return
    if(this.transmission||this.worlds.signalDepth>=0){this.realLast=Date.now();return}
    const now=Date.now()
    const dt=clamp((now-this.realLast)/oneSecond,0,604800)
    this.realLast=now
    if(this.waiting)return
    const held=!this.view.flight&&this.view.detail?.hold
    const delayed=this.clock.pending>0||dt>600||dt*this.clock.speed>this.clock.interval*120
    const limit=delayed?(document.hidden?64:Math.max(2,Math.ceil(10/this.worlds.chain.length))):96
    const steps=held?0:this.clock.advance(dt,limit,true)
    if(steps){
      this.lastUI=0
      recognizeVictory(this.worlds.root)
      recognizeVictory(this.u)
      if(!this.view.mode&&!this.view.flight&&!this.view.remote)this.observe(this.view.id,this.view.ix)
      this.view.object.sync(this.view.survey||this.u,this.view.object.focus||0)
      this.view.station?.check()
      if(this.worlds.signalDepth>=0){this.save();return}
    }
    if(this.unlocked!==null){
      const scope=this.unlocked
      this.unlocked=null
      const v=this.view
      if(this.prefs.follow&&!v.remote&&(!v.chart||v.chart.following)&&!v.flight&&!v.station&&!this.tour.active&&!this.panels.type&&!this.power&&!this.brush.tool&&!this.cinema&&!v.detail&&v.nav.zoom<2&&scope>v.mode){
        this.open(scope,this.u.observer.home,this.u.observer.homeIx,{chart:{following:true}})
      }
      this.hud.toast('Human exploration reaches the '+SCOPES[scope].toLowerCase()+' scale.','universe',6600)
      this.music.cue('age')
      this.notice=null
      this.save()
    } else if(this.notice){
      const e=this.notice
      this.notice=null
      this.hud.toast(e.text,e.weather?e.sky?'meteor':'cloud':e.type==='age'?'sun':e.type==='belief'?'eye':'planet',6100)
      if(!e.weather)this.music.cue(e.type)
    }
  }
  update(time) {
    requestAnimationFrame(this.update)
    if(this.replaying||this.terminating)return
    if(time-this.lastFrame<1000/Math.max(12,this.prefs.quality?61:36)&&this.lastFrame)return
    const dt=clamp((time-this.lastFrame)/1000,.001,.1)
    this.lastFrame=time
    if(this.setup){this.setup.draw(dt);return}
    if(this.transmission){this.transmission.frame(dt);return}
    if((this.worlds.signalDepth>=0||this.pendingChallenge)&&startScene(this))return
    this.advance()
    if((this.worlds.signalDepth>=0||this.pendingChallenge)&&startScene(this))return
    if(!this.clock.paused&&!this.waiting)this.visualTime+=dt*(1+Math.log2(this.clock.speed)*.42)
    if(!this.lastUI||time-this.lastUI>392){
      this.refresh()
      this.lastUI=time
    }
    if(this.pressed.size) {
      const x=+this.pressed.has('arrowright')-Number(this.pressed.has('arrowleft'))
      const y=+this.pressed.has('arrowdown')-Number(this.pressed.has('arrowup'))
      if(x||y)this.view.orbit(x*dt*278,y*dt*278)
    }
    this.syncInput()
    this.view.cinema=this.cinema
    this.tour.update(dt)
    this.view.draw(this.visualTime,this.u,dt)
    this.hud.drawLabels()
  }
}
