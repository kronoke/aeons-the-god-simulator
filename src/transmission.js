import {CIVS,format,smooth,yearAt} from './core.js'
import {icon,mark} from './icons.js'
import {$,esc} from './hud.js'
import {Mirror} from './mirror.js'
import {CodeTrial} from './codeTrial.js'
import {cycleFocus} from './focus.js'
import {canAppeal} from './authority.js'
import {closeRun,recognizeVictory} from './storage.js'

// The simulation clock is held for this exchange. A second, presentation-
// only clock lets the story play even if the world itself had been paused.
export class Transmission{
  constructor(game,resume=null){
    const {u,view}=game
    this.u=u
    this.game=game
    const a=this.a=u.authority
    this.name=CIVS[a.id].name
    this.root=$('transmission')
    this.time=0;this.age=0;this.since=0
    this.lastCue=-1
    recognizeVictory(u)
    game.brush.close()
    game.tour.stop()
    game.panels.close()
    game.power=game.notice=game.unlocked=null
    game.cinema=false
    game.pressed.clear()
    game.hud.hideTip()
    $('toast').hidden=true
    view.detail?.avatar?.release()
    view.pointer=null
    view.pointers.clear()
    view.inputBlocked=true
    document.body.classList.remove('cinema','wake','aiming')
    document.body.classList.add('receiving')
    this.root.hidden=false
    this.root.innerHTML='<div class="txShade"></div><div class="txBars"></div>'+
      '<div class="txHead"><span>'+mark+'<i>Aeons</i></span><b id="txStatus"></b><span id="txYear">Year '+format(yearAt(a.at))+'</span></div>'+
      '<div id="txVoices" role="status" aria-live="polite"></div><div id="txPanel"></div>'+
      '<button class="txNext" data-tx="next" aria-label="Advance dialogue">Next '+icon('forward',14)+'</button>'+
      '<div id="txFade"></div>'
    this.root.focus({preventScroll:true})
    this.mirror=new Mirror(game,u,a)
    this.trial=new CodeTrial(this,resume)
    const truth=a.trust<0?'We kept a record of every loss. Then we found your signature.':
      a.trust>0?'Even the rain you sent had a signature. We learned to read it.':
      'There was one set of eyes we could never find among the stars.'
    this.script=[
      [0,'Signal intercepted','Is anyone there?'],
      [3.4,'A signal from '+a.world,'We made a little world. We put two people on it.'],
      [8.4,a.voice+' · '+this.name,'When we paused their sky, they both looked up.'],
      [13.2,a.voice+' · '+this.name,truth],
      [18.2,a.voice+' · '+this.name,'We paused your clock. Now we can see you.'],
      [22.8,'Authority transferred',a.intent==='seal'?'You chose our beginning. We choose the ending.':'We have your privileges. What will you give to get them back?'],
      [28.1,'Last transmission','Goodnight, creator.']
    ]
    this.change('story')
    if(a.intent==='challenge'){
      if(this.trial.resume==='passed'&&this.trial.tier>0){this.time=26;this.trial.success()}
      else if(this.trial.resume){this.time=26;this.trial.show()}
      else if(a.mode!=='signal')this.decision()
    }
  }
  snapshot(){
    if(this.phase==='outcome'||this.phase==='story'||this.phase==='decision')return null
    return this.trial.snapshot()
  }
  change(phase){
    this.phase=phase
    this.since=0
    const el=this.root
    el.dataset.phase=phase
    el.classList.remove('editing')
    $('txPanel').innerHTML=''
    $('txVoices').innerHTML=''
    $('txFade').style.opacity=0
    $('txStatus').innerHTML=icon('lock',14)+'Time held'
    this.root.focus({preventScroll:true})
  }
  card(label,title,desc,actions){
    const panel=$('txPanel')
    panel.innerHTML='<div class="txCard"><div class="txBadge">'+icon('spark',16)+esc(label)+'</div><h2>'+esc(title)+'</h2><p>'+esc(desc)+'</p><div class="txChoices">'+actions+'</div></div>'
    panel.scrollTop=0
    this.focusFirst()
  }
  focusFirst(){
    const button=$('txPanel').querySelector('button:not(:disabled)')
    if(button)button.focus({preventScroll:true})
  }
  decision(){
    this.time=26
    this.change('decision')
    const level=this.a.tier
    const label=level===2?'Pursue Legendary':level===1?'Reclaim control':'Take the challenge'
    const desc=level?'Return to the next trial. You keep every rank you’ve earned.':'The '+this.name+' have taken control of this universe. Write code to win back your powers, one trial at a time.'
    const levels=[['rain','Shared power','Give gifts and send aid'],['unlock','Full control','Use every divine power'],['star','Legendary','Solve the final optimization']]
    const details='<ol class="txLevels">'+levels.map(([ico,title,detail],i)=>'<li class="'+(i<level?'won':'')+'">'+icon(i<level?'check':ico,19)+'<span><b>'+title+'</b><small>'+detail+'</small></span></li>').join('')+'</ol>'
    this.card(this.a.voice+' · '+this.name,'Who holds the sky?',desc,details+
      '<button data-tx="begin" class="primaryTrial">'+icon('chip',17)+label+icon('forward',14)+'</button>'+
      '<button data-tx="decline">'+(this.a.mode==='signal'?'Stay and observe':'Return to the universe')+'</button>'+
      '<small>Take your time. You keep each level you earn.</small>')
  }
  outcome(title,description){
    this.change('outcome')
    this.game.music.cue(this.a.mode==='legendary'?'age':'belief')
    this.card(this.a.voice+' · '+this.name,title,description,'<button data-tx="return" class="primaryTrial">Continue '+icon('forward',15)+'</button>')
    this.game.save()
  }
  handle(action){
    if(action==='next'&&this.phase==='story'){
      const next=this.script.find(([s])=>s>this.time+.05)
      this.time=next?next[0]+.01:Math.max(31.3,this.time)
      if(this.a.intent==='challenge'&&this.time>=27.5)this.decision()
      return
    }
    if(action==='begin'&&this.phase==='decision')this.trial.show()
    if(action==='decline'&&this.phase==='decision'){
      if(this.a.mode==='signal')this.trial.finish()
      else this.finish()
    }
    if(action==='return'&&this.phase==='outcome')this.finish()
  }
  click(e){
    const b=e.target.closest('button')
    if(!b||!this.root.contains(b)||b.disabled)return
    if(b.dataset.tx)this.handle(b.dataset.tx)
    else if(b.dataset.trial)this.trial.click(b.dataset.trial)
  }
  keydown(e){
    if(e.repeat&&e.key!=='Tab'&&e.target!==$('code')){e.preventDefault();return}
    if(this.phase==='coding'&&this.trial.key(e)){e.preventDefault();return}
    if(e.key==='Tab'){cycleFocus(this.root,e);return}
    if(this.phase==='story'&&[' ','Enter','Escape'].includes(e.key)){
      e.preventDefault()
      if(e.key==='Escape')this.time=this.a.intent==='seal'?Math.max(23,this.time):27.53
      else this.handle('next')
      return
    }
    if(e.key==='Escape'){
      e.preventDefault()
      if(this.phase==='outcome')this.finish()
      else if(this.phase==='exit')this.trial.show()
      else if(this.phase==='decision'&&this.a.mode!=='signal')this.finish()
    }
  }
  frame(dt){
    if(document.hidden||this.viewLost||this.game.view.lost)return
    this.age+=dt;this.since+=dt
    if(this.phase==='story'){
      this.time+=dt
      const t=this.time,end=this.a.intent==='seal'
      if(!end&&t>=27.5){this.decision();return}
      const index=this.script.reduce((q,[s],i)=>s<=t?i:q,0)
      const [start,label,caption]=this.script[index]
      const black=end?smooth(31.03,33.35,t):0
      const alpha=Math.min(1,smooth(start,start+.46,t))*(1-smooth((this.script[index+1]?.[0]||32.56)-.5,this.script[index+1]?.[0]||32.56,t))
      $('txVoices').style.opacity=alpha
      $('txFade').style.opacity=Math.max(1-smooth(.0,2,t),black)
      if(this.lastCue!==index){
        this.lastCue=index
        $('txStatus').innerHTML=icon(index>4?'lock':'orbit',14)+(index>4?'Control · '+this.name:index>2?'Time suspended':'Receiving')
        $('txVoices').innerHTML='<div class="txSpeaker">'+esc(label)+'</div><p>'+esc(caption)+'</p>'
        this.root.querySelector('.txNext').hidden=index>=6
        const music=this.game.music
        const chord=[[38,45,57],[50,57,62],[53,60,72],[55,62,69],[45,57,64],[34,41,58],[38,45,50]][index]
        for(let j=0;j<3;j++)music.tone(chord[j],j*.29,5.4,.105-j*.011,.18)
      }
      if(end&&t>=34){
        this.root.classList.add('silence')
        closeRun(this.game)
        return
      }
    }
    // The editor is an opaque work area. Avoid redrawing the 3D scene behind it.
    if(this.phase!=='coding')this.mirror.render(this.time,this.age,this.phase)
  }
  finish(){
    const game=this.game
    this.destroy()
    game.transmission=null
    game.realLast=Date.now()
    game.view.inputBlocked=false
    game.refresh()
    game.save()
  }
  destroy(){
    clearTimeout(this.trial.saveTimer)
    this.mirror.destroy()
    this.root.hidden=true
    this.root.innerHTML=''
    this.root.classList.remove('editing','silence')
    document.body.classList.remove('receiving')
  }
}
export function startScene(game,manual=false){
  if(game.transmission||game.terminating||game.setup||game.waiting||game.replaying||!game.running)return false
  const depth=game.worlds.signalDepth
  if(depth>=0&&depth<game.worlds.depth)game.ascend(depth,true)
  const u=game.u,a=u.authority
  const saved=game.pendingChallenge
  // Leave the saved draft attached while the editor restores its fields.
  // Its initial focus and validation can themselves request an autosave.
  if(!a||u.ended){game.pendingChallenge=null;return false}
  if(a.mode!=='signal'&&(!canAppeal(u)||!manual&&!saved)){game.pendingChallenge=null;return false}
  // Never replace a different playthrough with an imported file just to
  // animate it. The user's ordinary autosave path owns the current run.
  game.transmission=new Transmission(game,saved)
  game.pendingChallenge=null
  game.realLast=Date.now()
  game.save()
  return true
}
