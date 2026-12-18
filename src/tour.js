import {CIVS, hash, pick, starMeta, worldMeta, galaxyMeta, STARS, clamp} from './core.js'

// The director only changes the camera. It never issues a command to a
// civilization or advances the clock. Every cut uses the live universe.
export class Tour {
  constructor(game) {
    this.game=game
    this.active=false
    this.queue=[]
  }
  start() {
    const a=this.game,v=a.view
    if(a.u.ended)return
    a.togglePower(null)
    // Give the camera back to the tour without leaving the settlement.
    if(v.detail){
      v.detail.endWalk()
      v.detail.showPowers=false
    }
    this.active=true
    this.loop=0
    this.elapsed=0
    this.queue=[]
    this.anchor=a.civ.id
    const world=v.mode===0&&v.object.settlements.length?v.object.w:null
    this.planet=world?{id:world.id,ix:world.ix}:null
    this.index=v.object.focus??0
    if(v.detail){
      this.index=v.detail.townIndex
      this.queue.push('streets','resident','house','resident')
    }else if(!world)this.queue.push('sky')
    this.next()
  }
  stop() {
    if(!this.active)return
    this.active=false
    this.queue=[]
    this.game.hud.tourStatus()
  }
  toggle() {if(this.active)this.stop();else this.start()}
  plan(){
    const a=this.game,u=a.u
    const n=this.loop++
    if(a.view.detail?.hold){
      this.queue.push('streets','resident','house','resident')
      return
    }
    // Every other circuit returns to the selected civilization. After contact
    // the intervening circuits can follow another species or a colony.
    let c=u.civs[this.anchor]
    if(n%2){
      const others=[...u.known].filter(id=>id!==this.anchor)
      if(others.length)c=u.civs[pick(others,hash(n,u.seed))]
    }
    if(c.extinct)c=u.civs.find(k=>!k.extinct&&u.canSee(k.id))
    if(!c){this.queue.push('sky');return}
    const colonies=c.worlds
    const home=colonies[0]
    const w=(n===0&&this.planet)?this.planet:n%3===2&&colonies.length>1?pick(colonies,hash(n,c.k,13)):home
    this.target={id:w.id,ix:w.ix}
    this.queue.push('globe','town','streets','resident','house')
    if(n%2===0)this.queue.push('resident')
    if(u.scope>=1)this.queue.push('system','orbit')
    if(u.scope>=2)this.queue.push('galaxy')
    if(u.scope>=3)this.queue.push('universe')
  }
  next() {
    if(!this.active)return
    const a=this.game,v=a.view,u=a.u
    if(!this.queue.length)this.plan()
    const step=this.step=this.queue.shift()
    this.elapsed=0
    this.duration=18
    const play=(mode,id,ix)=>{
      if(v.detail)a.leaveVisit()
      if(v.mode!==mode||v.id!==id||v.ix!==ix)a.open(mode,id,ix)
      else v.reset()
    }
    if(step==='globe'){
      const {id,ix}=this.target
      play(0,id,ix)
      const list=v.object.settlements
      if(list.length){
        const i=this.loop===1&&this.planet?Math.min(this.index,list.length-1):hash(u.seed,this.loop,317)%list.length
        this.index=i
        v.object.sync(u,i)
        v.focusSurface(v.object.sites[i],1)
      }
      this.title=v.object.meta.name+' · '+CIVS[a.civ.id].name
      this.duration=13
    }
    if(step==='town'){
      const i=Math.min(this.index,v.object.settlements.length-1)
      if(i<0)return this.next()
      this.index=i
      a.city(i,false)
      this.title=v.object.settlements[i].name+' · '+v.object.meta.name
      this.duration=14
    }
    if(step==='streets'){
      if(!v.detail)a.visit(Math.min(this.index,v.object.settlements.length-1))
      const d=v.detail
      if(!d){this.queue=[];return this.next()}
      d.reset()
      if(this.loop>1&&d.blocks>1)d.changeBlock(hash(u.seed,this.loop,118)%d.blocks)
      this.title=d.town.name+' · Neighborhood '+(d.block+1).toLocaleString('en-US')
      this.duration=16
    }
    if(step==='resident'&&v.detail) {
      const d=v.detail
      if(!d.rigs.length)return this.next()
      const eligible=d.rigs.filter(r=>r.citizen.years>=3&&r.citizen.ordinal!==this.lastId)
      const r=eligible.length?(this.loop<=1?eligible[0]:pick(eligible,hash(this.loop,u.t,this.queue.length))):d.rigs[0]
      d.follow(r.citizen.ordinal)
      this.lastId=d.personId
      this.title=r.citizen.name+' · '+r.citizen.role
      this.duration=24
    }
    if(step==='house'&&v.detail){
      const d=v.detail
      const inside=d.rigs.filter(r=>r.state?.indoor)
      const home=inside[0]?.citizen.house??d.watched?.citizen.house??0
      d.enterHouse(home)
      this.title=(d.rigs.find(r=>r.citizen.house===home)?.citizen.family||d.town.name)+' household'
      this.duration=inside.length?15:8
    }
    if(step==='system'){
      play(1,this.target.id,this.target.ix)
      this.title=starMeta(u.seed,v.id).sun+' system'
    }
    if(step==='orbit') {
      const sys=u.systems[v.id],items=sys?.planets||[]
      const ix=items.length?pick(items,hash(v.id,this.loop)).ix:v.ix
      v.nav.track=ix;v.nav.targetZoom=5.1
      this.title='Orbit of '+worldMeta(u.seed,v.id,ix).name
      this.duration=14
    }
    if(step==='galaxy'){
      play(2,this.target.id,this.target.ix)
      this.title=galaxyMeta(u.seed,Math.floor(v.id/STARS)).name
    }
    if(step==='universe') {
      play(3,this.target.id,this.target.ix)
      this.title='The known universe'
    }
    if(step==='sky'){
      this.title=v.mode===0?v.object.meta.name:v.mode===1?starMeta(u.seed,v.id).sun+' system':v.mode===2?galaxyMeta(u.seed,Math.floor(v.id/STARS)).name:'The known universe'
      this.duration=14
    }
    this.anchorYaw=v.detail?.goalYaw??v.nav.targetYaw
    this.anchorZoom=v.nav.targetZoom
    this.anchorPitch=v.nav.targetPitch
    a.refresh()
  }
  update(dt) {
    const a=this.game,v=a.view
    if(!this.active||a.waiting||a.panels.type||document.hidden||a.clock.paused)return
    this.elapsed+=dt
    if(this.elapsed>=this.duration){this.next();return}
    if(this.step==='resident'&&v.detail?.watched){
      const r=v.detail.watched.citizen
      const title=r.name+' · '+r.role
      if(this.title!==title){this.title=title;a.hud.tourStatus()}
    }
    if(!a.prefs.motion)return
    const t=clamp(this.elapsed/this.duration)
    const s=.5-.5*Math.cos(Math.PI*t)
    if(v.detail){
      const d=v.detail,arc=this.step==='streets'?.66:this.step==='house'?.16:.24
      d.goalYaw=this.anchorYaw+arc*Math.sin((t-.5)*Math.PI)
      if(this.step==='streets')d.goalPitch=.37+s*.258
    }else if(v.mode===0) {
      const n=v.nav
      if(this.step==='globe'){
        n.targetYaw=this.anchorYaw+.45*Math.sin(Math.PI*t)
        n.targetZoom=1+s*.234
      }else{
        n.targetZoom=this.anchorZoom*(1-.12*Math.sin(t*Math.PI))
        n.tilt=.91+.182*Math.cos(Math.PI*t)
      }
    }else{
      v.nav.targetYaw=this.anchorYaw+.8*s
      if(this.step==='system')v.nav.targetZoom=1-(1-v.object.overviewZoom())*s
    }
  }
}
