import {origins,DEFAULT_HOURS,validPace,PACES,worldMeta,format} from './core.js'
import {Multiverse} from './multiverse.js'
import {timeLabel} from './chronology.js'
import {mark,icon} from './icons.js'
import {$,esc,put} from './hud.js'
import {saveData,dataOf,unlocked,readData,isSealed} from './storage.js'

const presets=PACES.filter(([n])=>[1,4,12,24,68,168].includes(n))
export const randomSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0]
function originCard(origin,seed){
  const meta=worldMeta(seed,origin.home,origin.ix)
  return '<div class="origLabel">'+icon('locate',16)+' Starting planet</div><h2>'+esc(origin.world)+'</h2><p>'+esc(origin.star)+' system <i>✦</i> '+esc(origin.galaxy)+' galaxy</p><small>'+format(meta.radius)+' km radius &nbsp; · &nbsp; '+meta.star.count+' planets</small>'
}

export class Creation {
  constructor(game,seed,first=false) {
    this.a=game
    this.first=first
    this.before=first?null:dataOf(game)
    this.length=first?DEFAULT_HOURS:game.clock.length
    this.time=0
    this.seed=seed
    this.page=$('creation')
    game.panels.close()
    game.hud.hideTip()
    game.pressed.clear()
    game.power=null
    game.cinema=false
    document.body.classList.remove('cinema','aiming','showPowers','wake')
    document.body.classList.add('configuring')
    this.page.hidden=false
    this.page.innerHTML='<div class="newShell"><div class="newForm">'+
      '<div class="smallBrand">'+mark+'<span>AEONS<span class="epithet">The God Simulator</span></span></div>'+
      '<h1>Create a universe</h1><p class="newIntro">Two people start here. Eleven other civilizations begin among the stars. Watch them grow, intervene or explore whenever you like.</p>'+
      '<fieldset><legend>Game length <small>at 1× speed</small></legend>'+
      '<div class="lengths">'+presets.map(([hours,name])=>'<button data-pace="'+hours+'"><b>'+name+'</b><span>'+hours+'h</span></button>').join('')+'</div>'+
      '<label class="duration"><span>Custom hours</span><input id="newHours" type="number" aria-label="Custom game length in hours" value="'+this.length+'" min="1" max="720" step="1"/><span id="durationHint"></span></label>'+
      '<div class="fixedPace">'+icon('lock',13)+'Length is fixed at creation. Speed can change anytime.</div></fieldset>'+
      '<div class="newRows"><label for="strife">Conflict</label><select id="strife" aria-label="Conflict frequency"><option value="normal">Dynamic</option><option value="peaceful">Peaceful</option><option value="turbulent">Turbulent</option></select>'+
      '<label for="risk">Natural events</label><select id="risk" aria-label="Natural events"><option value="gentle">Gentle</option><option value="normal" selected>Natural</option><option value="wild">Volatile</option></select>'+
      '<label for="newSeed">Universe code</label><div class="seedInput"><input type="text" id="newSeed" autocomplete="off" spellcheck="false" maxlength="10" inputmode="numeric" value="'+seed+'"/><button data-gen="reroll" aria-label="Random starting planet" title="Random starting planet">'+icon('reset',16)+'</button></div></div>'+
      (unlocked()?'<label class="overrideRule" for="allowOverride"><input type="checkbox" id="allowOverride" checked><i></i><span><b>Civilization override</b><small>Allow the coding challenge and the sealed ending.</small></span></label>':'')+
      '<div id="creationStatus" role="status"></div>'+
      '<div class="newActions"><button id="startGame" data-gen="begin">'+icon('spark',21)+'Begin universe'+icon('forward',18)+'</button>'+
      (first?'<button class="cancelNew" data-gen="load">'+icon('load',16)+'Load save</button>':'<button class="cancelNew" data-gen="cancel">Cancel</button>')+'</div>'+
      (first?'':'<p class="preserve">Your current game will be kept in Previous universe.</p>')+
      '</div><div class="originPreview" id="originPreview"></div></div>'
    this.page.onclick=e=>{
      const b=e.target.closest('button')
      if(!b||b.disabled||game.replaying||game.waiting)return
      // Setup owns the click even when Begin replaces this screen.
      e.stopPropagation()
      if(b.dataset.pace)$('newHours').value=b.dataset.pace
      const act=b.dataset.gen
      if(act==='begin')return this.commit()
      if(act==='cancel')return this.cancel()
      if(act==='load')return this.savedGames()
      if(act==='browse')return $('import').click()
      if(act==='return')return this.hideSavedGames()
      if(b.dataset.resume)return game.resumeAtStart(readData(b.dataset.resume))
      if(act==='reroll'){
        let id
        do id=randomSeed()
        while(origins(id)[0].world===origins(this.seed)[0].world)
        $('newSeed').value=String(id)
        this.preview(id)
      }
      this.refresh()
    }
    $('newHours').oninput=()=>this.refresh()
    $('newSeed').oninput=()=>{
      this.refresh()
      clearTimeout(this.timer)
      if(this.validSeed())this.timer=setTimeout(()=>this.preview(Number($('newSeed').value)),365)
    }
    this.preview(seed,first)
    this.refresh()
    this.resize()
  }
  // A closed or cancelled universe can return its player to setup. Keep
  // unrelated snapshots accessible here without starting a new timeline.
  savedGames(){
    if(!this.first||$('savedGames'))return
    const slots=[['slot1','Snapshot 1'],['slot2','Snapshot 2'],['slot3','Snapshot 3'],['previous','Previous universe'],['mercy','Before destruction'],['reserve','Automatic backup']]
    const choices=[]
    for(const [key,label] of slots){
      const data=readData(key)
      if(!data?.save)continue
      const sealed=isSealed(data)
      if(key==='reserve'&&sealed)continue
      const date=new Date(+data.when).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
      const title=esc(label)+(sealed?' · Sealed':'')
      const description='Year '+format(+data.year||1)+' · '+date
      choices.push('<button data-resume="'+key+'" '+(sealed?'disabled':'')+'>'+icon(sealed?'lock':'save',18)+'<span><b>'+title+'</b><small>'+esc(description)+'</small></span>'+(sealed?'':icon('forward',16))+'</button>')
    }
    if(!choices.length)return $('import').click()
    const form=this.page.querySelector('.newForm')
    form.hidden=true
    $('originPreview').hidden=true
    const list=document.createElement('div')
    list.id='savedGames'
    list.className='newForm'
    list.innerHTML='<div class="smallBrand">'+mark+'<span>AEONS</span></div><h1>Load a universe</h1><div class="resumeChoices">'+choices.join('')+'</div><div id="resumeStatus" role="status"></div>'+
      '<div class="newActions"><button class="cancelNew" data-gen="return">'+icon('back',15)+'Back</button><button class="browseSave" data-gen="browse">'+icon('upload',17)+'Open save file</button></div>'
    form.after(list)
    this.page.scrollTop=0
    list.querySelector('button:enabled').focus({preventScroll:true})
  }
  hideSavedGames(){
    $('savedGames')?.remove()
    this.page.querySelector('.newForm').hidden=false
    $('originPreview').hidden=false
    this.page.querySelector('[data-gen=load]')?.focus()
  }
  message(value){
    const status=$('resumeStatus')||$('creationStatus')
    if(status){status.textContent=value;status.scrollIntoView({block:'nearest'})}
  }
  validSeed(){
    const s=$('newSeed').value
    return /^[0-9]{1,10}$/.test(s)&&Number(s)<=4294967295
  }
  refresh(){
    this.length=Number($('newHours').value)
    const valid=validPace(this.length),code=this.validSeed()
    for(const b of this.page.querySelectorAll('[data-pace]'))b.setAttribute('aria-pressed',Number(b.dataset.pace)===this.length)
    $('durationHint').textContent=valid?'≈ '+timeLabel(this.length*450).trim()+' at 8×':'1 to 720 hours'
    $('creationStatus').textContent=!valid?'Choose a whole number of hours from 1 to 720.':!code?'Choose a code between 0 and 4294967295.':''
    $('startGame').disabled=!(code&&valid)
  }
  resize(){
    const v=this.a.view,wide=v.w>760&&v.w/v.h>.8
    v.panel=v.pan=wide?-v.w*.537:0
    const target=Math.min(.97,v.w/v.h*.645)
    v.nav.targetZoom=v.nav.zoom=wide?target*.94:.91
    v.composing=wide
  }
  preview(seed,reuse=false){
    clearTimeout(this.timer)
    const v=this.a.view
    const p=origins(seed)[0]
    this.seed=seed
    this.previewWorld=reuse?this.a.u:new Multiverse(seed).active
    if(!reuse)v.open(this.previewWorld,0,p.home,p.ix)
    this.resize()
    v.nav.drift=0;v.nav.pitch=v.nav.targetPitch=.068
    put('originPreview',originCard(p,seed))
  }
  draw(dt){
    const v=this.a.view
    this.time+=dt
    if(this.a.prefs.motion)v.nav.targetYaw+=dt*.051
    v.draw(this.time,this.previewWorld,dt)
  }
  close(){
    clearTimeout(this.timer)
    this.page.hidden=true;this.page.onclick=null;this.page.innerHTML=''
    this.a.view.composing=false
    this.a.view.panel=this.a.view.pan=0
    this.a.setup=null
    this.a.realLast=Date.now()
    document.body.classList.remove('configuring')
    this.previewWorld=null
  }
  cancel(){
    if($('savedGames'))return this.hideSavedGames()
    if(this.first)return
    this.close()
    const v=this.before.view
    this.a.open(v.mode,v.id,v.ix,v,false)
    this.a.save()
  }
  commit(){
    this.refresh()
    if($('startGame').disabled)return
    const a=this.a,seed=Number($('newSeed').value),strife=$('strife').value,risk=$('risk').value,allowOverride=$('allowOverride')?.checked??true
    const go=()=>{
      this.close()
      // A freshly typed code may still be waiting for its preview timer.
      a.begin(seed,this.length,strife,risk,allowOverride,seed===this.seed?a.view.object:null)
      a.view.draw(0,a.u,.016)
      a.hud.drawLabels()
      a.save()
    }
    if(this.before&&!saveData(a,'previous',this.before)){
      a.confirm('Could not keep a copy','Your current universe could not be saved. Cancel to export it before starting a new game.','Continue without a copy',go)
    }else go()
  }
}
