const fs=require('node:fs'),path=require('node:path')
const {chromium}=require('playwright')
const {seconds,clips}=JSON.parse(fs.readFileSync(path.join(__dirname,'../preview/Footage/boards/render.json'),'utf8'))
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-extensions','--no-first-run']})
 try {
   const pg=await browser.newPage()
   await pg.addScriptTag({content:fs.readFileSync(path.join(__dirname,'../src/audio.js'),'utf8').replace('export class Ambience','window.Ambience=class Ambience')})
   const track=await pg.evaluate(async({seconds,clips})=>{
      const rate=48000
      const ctx=new OfflineAudioContext(1,rate*seconds,rate)
      const master=ctx.createGain(),filter=ctx.createBiquadFilter(),echo=ctx.createDelay(2),wet=ctx.createGain(),feedback=ctx.createGain()
      filter.type='lowpass';filter.frequency.value=3100
      master.connect(filter);filter.connect(ctx.destination)
      echo.delayTime.value=.627;wet.gain.value=.29;feedback.gain.value=.26
      echo.connect(feedback).connect(echo)
      master.connect(echo);echo.connect(wet).connect(filter)
      master.gain.setValueAtTime(0,0)
      master.gain.linearRampToValueAtTime(.7,.66)
      master.gain.setValueAtTime(.7,seconds-2.75)
      master.gain.linearRampToValueAtTime(0,seconds-.126)
      const ambience=new window.Ambience()
      Object.assign(ambience,{ctx,master,active:true})
      const tone=ambience.tone.bind(ambience)
      let start=0
      ambience.tone=(key,offset,...args)=>tone(key,start+offset,...args)
      for(start=0;start<seconds;start+=12)ambience.chord()
      start=.083
      const cues={orbit:'grace',founders:'open',mira:'tap',inside:'open',market:'age',walk:'tap',wrath:'wrath',aurora:'belief',approach:'open',bless:'grace',industry:'open',creator:'belief',model:'open',orbital:'age',solar:'open',first:'contact',visitors:'open',cosmic:'grace'}
      for(const [scene,length] of clips){
        if(cues[scene])ambience.cue(cues[scene])
        start+=length
      }
      const buf=await ctx.startRendering(),values=buf.getChannelData(0)
      let sum=0,peak=0
      for(const x of values){peak=Math.max(peak,Math.abs(x));sum+=x*x}
      const out=new Int16Array(values.length)
      for(let i=0;i<out.length;i++)out[i]=Math.round(.79*32767*values[i]/peak)
      const raw=new Uint8Array(out.buffer),parts=[]
      for(let j=0;j<raw.length;j+=16384)parts.push(String.fromCharCode(...raw.subarray(j,j+16384)))
      return {data:btoa(parts.join('')),peak,rms:Math.sqrt(sum/values.length)*.79/peak}
   },{seconds,clips})
   const render=Buffer.from(track.data,'base64')
   if(render.length!==48000*seconds*2||!(track.rms>.002))throw Error('Audio check failed')
   fs.writeFileSync(path.join(__dirname,'../preview/Footage/score.pcm'),render)
   console.log(seconds,'seconds, original peak',track.peak,'mastered rms',track.rms)
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
