import {exercise,grade,samples,prizes} from './contest.js'
import {icon} from './icons.js'
import {statusTitle} from './authority.js'
import {CODE_LIMIT} from './runes.js'
import {$,esc} from './hud.js'

const ranks=['Observer access','Shared power','Full control','Legendary']
const reward=[
  'Offer gifts and send relief. Harmful powers remain sealed.',
  'Use every divine power again, including destruction.',
  'An enduring title in this universe’s chronicle.'
]
const button=(key,label,symbol='',css='')=>'<button class="'+css+'" data-trial="'+key+'">'+(symbol?icon(symbol,16):'')+label+'</button>'
const language=[
  ['Read a signal','data[i] reads the value at index i. Indices start at zero. n holds the number of values. k holds the relay charge in round one.'],
  ['Write a program','Use one statement per line. Assign variables with = and finish with return. Indentation is optional. # starts a comment.'],
  ['Blocks','Use if, else, while and end. A loop can use break or continue. Use end once for every if and while.'],
  ['Numbers','Signed 32-bit integers wrap on overflow. Division rounds toward zero. Zero means false. Comparisons and logical tests return 1 or 0.'],
  ['Memory','mem[i] starts at zero. You may read and write indices from 0 through 4096 + 4 * n. Each test starts fresh.'],
  ['Budget','Each load, store, number, operation, branch, jump or return costs one operation. A test exceeding the budget stops immediately. Maximum 300 lines and 8,192 characters.']
]
function reference(){
  return '<h3>Language guide</h3><p>This small language runs inside Aeons. It only reads the numeric signal.</p>'+
    language.slice(0,2).map(([head,desc])=>'<h4>'+head+'</h4><p>'+desc+'</p>').join('')+
    '<h4>Example · Add positive values</h4><pre>'+esc('sum = 0\ni = 0\nwhile i < n\n    if data[i] > 0\n        sum = sum + data[i]\n    end\n    i = i + 1\nend\nreturn sum')+'</pre>'+
    language.slice(2).map(([head,desc],i)=>'<h4>'+head+'</h4><p>'+desc+'</p>'+(i===1?'<pre>'+esc('+  -  *  /  %\n<  <=  >  >=  ==  !=\nand  or  not\n&  |  ^  <<  >>\nmin(a,b)  max(a,b)  abs(a)')+'</pre>':'')).join('')
}
export class CodeTrial{
  constructor(scene,saved){
    this.scene=scene
    this.a=scene.a
    this.programs=[]
    this.errors=0
    this.source=null
    if(saved?.evidence===this.a.evidence&&saved?.attempt===this.a.attempt&&saved?.depth===scene.game.worlds.depth){
      if(Array.isArray(saved.programs))for(const code of saved.programs.slice(0,3-this.a.tier)){
        if(!grade(this.a,this.tier,code,true).ok)break
        this.programs.push(code)
      }
      if(Number.isInteger(saved.errors)&&saved.errors>=0&&saved.errors<=3)this.errors=saved.errors
      if(typeof saved.source==='string')this.source=saved.source.slice(0,CODE_LIMIT)
      this.resume=['coding','passed','failed','exit'].includes(saved.phase)?saved.phase:null
    }
  }
  get tier(){return this.a.tier+this.programs.length}
  get task(){return exercise(this.a,this.tier)}
  snapshot(){
    return {evidence:this.a.evidence,attempt:this.a.attempt,depth:this.scene.game.worlds.depth,phase:this.scene.phase,
      programs:this.programs.slice(),source:this.source,errors:this.errors}
  }
  show(){
    if(this.tier>=3)return this.success()
    if(this.errors>=3)return this.endAttempt()
    const t=this.tier,task=this.task
    this.scene.change('coding')
    this.scene.root.classList.add('editing')
    const panel=$('txPanel')
    const previous=t?'Keep '+ranks[t].toLowerCase():'Become an observer'
    panel.innerHTML='<div class="terminalHead"><span>'+icon('chip',21)+'Authority trial</span><div class="terminalRanks">'+prizes.map((p,i)=>'<span class="'+(i<t?'earned':i===t?'now':'')+'">'+
      (i<t?icon('check',14):'<b>0'+(i+1)+'</b>')+p+'</span>').join('')+'</div>'+button('exit',previous,'back','retire')+'</div>'+
      '<div class="codeBody"><div class="mission"><div class="trialTabs">'+button('task','Problem','book')+button('guide','Language','help')+'</div>'+
      '<div id="trialGuide" tabindex="0"></div></div>'+
      '<div class="editor"><div class="codeHead"><span>'+icon('layers',15)+'signal.ae</span><span id="charCount"></span></div>'+
      '<div class="textPanel"><pre aria-hidden="true" id="codeLines"></pre>'+
      '<textarea id="code" maxlength="'+CODE_LIMIT+'" aria-label="Program editor" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" wrap="off"></textarea></div>'+
      '<div id="testOutput" role="status" aria-live="polite"></div>'+
      '<div class="submitBar">'+button('test','Run examples','play')+button('submit','Submit','forward','primaryTrial')+'</div></div></div>'
    this.tab(false)
    const field=$('code')
    field.value=this.source??task.start.join('\n')
    this.source=field.value
    const number=()=>{
      const n=field.value.split('\n').length
      $('codeLines').textContent=Array.from({length:n},(_,i)=>i+1).join('\n')
      $('charCount').textContent=n+' / 300 lines'
      $('codeLines').scrollTop=field.scrollTop
    }
    field.oninput=()=>{
      this.source=field.value;number()
      clearTimeout(this.saveTimer)
      this.saveTimer=setTimeout(()=>{
        if(this.scene.game.transmission===this.scene&&this.scene.phase==='coding')this.scene.game.save()
      },900)
      this.result(null)
    }
    field.onscroll=()=>$('codeLines').scrollTop=field.scrollTop
    number()
    this.result(null)
    field.focus({preventScroll:true})
    field.setSelectionRange(0,0)
    this.scene.game.save()
  }
  tab(guide){
    this.guide=guide
    const task=this.task,t=this.tier
    const body=$('trialGuide')
    const controls=$('txPanel').querySelectorAll('.trialTabs button')
    controls.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===+guide)))
    body.innerHTML=guide?reference():'<small>Trial '+(t+1)+' of 3 · '+task.prize+'</small><h3>'+task.title+'</h3>'+
      '<div class="trialReward">'+icon(t===2?'star':'unlock',15)+reward[t]+'</div>'+
      '<p>'+task.description+'</p><p>'+task.brief+'</p><h4>Examples</h4><div class="examples">'+samples(this.a,t).map(({data,k,expected})=>
        '<div><code>['+data.join(', ')+']'+(t===0?' · k = '+k:'')+'</code><b>→ '+expected+'</b></div>').join('')+
      '</div><h4>Limits</h4><p>'+task.inputs+' Budget of <strong>'+task.limit+' × n + '+task.base+'</strong> operations per test.</p>'+
      (task.hint?'<details><summary>Show a hint</summary><p>'+task.hint+'</p></details>':'')
    body.scrollTop=0
  }
  result(r){
    const strikes=3-this.errors
    let message='Examples are free. Only a failed hidden test costs a try.'
    if(r)message=r.message
    $('testOutput').innerHTML='<div><span class="'+(r?r.ok?'good':'bad':'')+'">'+esc(message)+'</span><b>'+strikes+' '+(strikes===1?'try':'tries')+' left</b></div>'+
      (r?.rows.length?'<div class="testRows">'+r.rows.map((row,i)=>'<span class="'+(row.ok?'good':'bad')+'">'+icon(row.ok?'check':'close',13)+'Test '+(i+1)+' · '+row.ops+' ops</span>').join('')+'</div>':'')
  }
  check(submit){
    if(this.scene.phase!=='coding')return
    this.source=$('code').value
    const r=grade(this.a,this.tier,this.source,submit)
    if(r.ok&&submit){
      this.programs.push(this.source)
      this.source=null
      this.errors=0
      this.total=r.checked;this.peak=r.peak
      this.scene.game.music.cue('grace')
      return this.success()
    }
    if(!r.ok&&r.hidden){
      this.errors++
      this.scene.game.music.cue('wrath')
      if(this.errors>=3)return this.endAttempt()
    }else this.scene.game.music.cue(r.ok?'open':'tap')
    this.result(r)
    this.scene.game.save()
  }
  success(){
    const t=this.tier
    this.scene.change('passed')
    const summary=this.total?'All '+this.total+' signals passed. Your busiest test used '+Math.ceil(100*this.peak)+'% of its budget.':'The council has accepted your program.'
    this.scene.card('Trial '+t+' passed',ranks[t],summary+' '+reward[t-1],
      (t<3?button('next','Try for '+ranks[t+1],'chip','primaryTrial'):'')+
      button('keep',t===3?'Claim Legendary':'Keep '+ranks[t].toLowerCase(),t===3?'star':'check',t===3?'primaryTrial':'')+
      (t<3?'<small>This reward is yours even if the next trial fails.</small>':''))
    this.scene.game.save()
  }
  endAttempt(){
    this.scene.change('failed')
    const t=this.tier
    this.scene.card('Three hidden tests failed',ranks[t],t?reward[t-1]+' Your previous solution stands.':'The council has taken the seals. You can travel, watch and ask for a rematch in 12 turns.',
      button('keep','Return to the universe','back','primaryTrial'))
    this.scene.game.save()
  }
  confirm(){
    this.scene.change('exit')
    const t=this.tier
    this.scene.card('End this attempt?',ranks[t],t?'Your earned powers are safe. You can return to the challenge through Divine powers.':'You’ll be able to watch and travel. The council will accept another challenge after 12 turns.',
      button('resume','Keep coding','back','primaryTrial')+button('keep',t?'Keep '+ranks[t].toLowerCase():'Accept observer access','eye'))
  }
  key(e){
    if(e.key==='Escape'){this.confirm();return true}
    if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){this.check(false);return true}
    if(e.target!==$('code'))return false
    const field=e.target
    // Insert a single edit so Undo also rolls back auto-indentation.
    const insert=s=>{
      if(field.textLength-field.selectionEnd+field.selectionStart+s.length<=CODE_LIMIT){
        if(document.execCommand?.('insertText',false,s))return
        field.setRangeText(s,field.selectionStart,field.selectionEnd,'end')
        field.dispatchEvent(new Event('input'))
      }
    }
    if(e.key==='Tab'&&!e.shiftKey&&!e.ctrlKey&&!e.repeat&&field.selectionStart!==field.selectionEnd){
      const start=field.selectionStart
      const code=field.value.slice(start,field.selectionEnd)
      insert('    '+code.replaceAll('\n','\n    '))
      return true
    }
    if(e.key==='Enter'&&!e.repeat){
      const before=field.value.slice(0,field.selectionStart).split('\n').at(-1)
      const spaces=before.match(/^\s*/)[0]
      if(spaces||/^\s*(if|while|else)\b/.test(before)){
        insert('\n'+spaces+(/^\s*(if|while|else)\b/.test(before)?'    ':''))
        return true
      }
    }
    return false
  }
  click(key){
    if(key==='next'||key==='resume')this.show()
    if(key==='test'||key==='submit')this.check(key==='submit')
    if(key==='task'||key==='guide')this.tab(key==='guide')
    if(key==='exit')this.confirm()
    if(key==='keep')this.finish()
  }
  finish(){
    const result=this.scene.u.intervene('verdict',{target:{programs:this.programs}})
    if(!result.ok)return this.show()
    this.scene.outcome(statusTitle(result.mode),result.description)
  }
}
