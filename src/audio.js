// A quiet, generative score. No samples, services or files are needed.
export class Ambience {
  constructor(){
    this.seq=0
    this.active=false
  }
  toggle(enabled) {
    this.active=enabled
    if(enabled){
      this.ctx??=new AudioContext()
      this.ctx.resume().catch(()=>{})
      if(!this.master) {
        const ctx=this.ctx
        this.master=ctx.createGain()
        this.master.gain.value=0
        const filter=ctx.createBiquadFilter()
        filter.type='lowpass';filter.frequency.value=3100
        filter.connect(ctx.destination)
        this.master.connect(filter)
        const echo=ctx.createDelay(2),feedback=ctx.createGain(),wet=ctx.createGain()
        echo.delayTime.value=.627;feedback.gain.value=.26;wet.gain.value=.29
        echo.connect(feedback).connect(echo)
        echo.connect(wet).connect(filter)
        this.master.connect(echo)
      }
      this.master.gain.setTargetAtTime(.42,this.ctx.currentTime,.36)
      this.chord()
      this.timer=setInterval(()=>this.chord(),12000)
      this.cue('grace')
    }else{
      clearInterval(this.timer)
      if(this.master)this.master.gain.setTargetAtTime(0,this.ctx.currentTime,.063)
    }
  }
  tone(note,delay,duration,level,attack=.03,wave='sine'){
    if(!this.active)return
    const ctx=this.ctx,o=ctx.createOscillator(),env=ctx.createGain(),at=ctx.currentTime+delay
    o.type=wave;o.frequency.value=440*2**((note-69)/12)
    env.gain.setValueAtTime(.0001,at)
    env.gain.exponentialRampToValueAtTime(level,at+attack)
    env.gain.exponentialRampToValueAtTime(.0001,at+duration)
    o.connect(env).connect(this.master)
    o.start(at);o.stop(at+duration+.14)
  }
  chord(){
    const chords=[[38,45,52,57,62],[34,41,50,53,60],[41,48,52,57,65],[36,43,50,55,64],[38,45,53,60,65],[34,41,48,53,62],[36,43,50,55,67],[33,40,48,55,60]]
    const a=chords[this.seq++%chords.length]
    a.forEach((v,i)=>{
      this.tone(v,i*.42,19,i<2?.115:.059,4.3)
      if(i>1)this.tone(v+12,1+i*1.38,5,.025,.114)
    })
  }
  cue(type){
    const set=({age:[57,62,69,76],grace:[62,69,76],wrath:[43,37,31],contact:[62,65,72,81],open:[62,74],tap:[69],belief:[59,62,66,76]})[type]||[62]
    set.forEach((n,i)=>this.tone(n,i*.132,type==='tap'?.66:3.6,type==='tap'?.046:.111,.025,type==='wrath'?'triangle':'sine'))
  }
}
