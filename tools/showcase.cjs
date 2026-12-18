const fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright')
const fps=24
const project=path.resolve(__dirname,'..')
const preview=!process.argv.includes('--render')
const folder=path.resolve(project,'preview','Footage',preview?'boards':'frames')
fs.mkdirSync(folder,{recursive:true})
const clips=[
  ["orbit",5.5],
  ["founders",4],
  ["mira",3.5],
  ["inside",3],
  ["market",4],
  ["walk",3.5],
  ["bless",2.5],
  ["wrath",3.5],
  ["industry",3.5],
  ["aurora",3.5],
  ["creator",3],
  ["model",2.5],
  ["orbital",4],
  ["approach",4],
  ["solar",4],
  ["first",3.5],
  ["visitors",3.5],
  ["cosmic",6]
]
const width=preview?960:1920,height=preview?540:1080
const seconds=clips.reduce((n,c)=>n+c[1],0)
const seek=+(process.argv.find(x=>x.startsWith('--start='))||'--start=0').slice(8)
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-first-run','--disable-extensions','--enable-unsafe-swiftshader','--disable-background-timer-throttling']})
 try{
  const pg=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:preview?.5:1})
  const errors=[]
  pg.on('pageerror',err=>errors.push(err.message))
  pg.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
  await pg.goto(pathToFileURL(path.join(project,'preview','Test.html')).href)
  await pg.waitForFunction(()=>window.ready,undefined,{timeout:20000})
  await pg.evaluate(()=>{game.running=false;game.update=()=>{}})
  await pg.waitForTimeout(320)
  await pg.evaluate(async()=>{
    await document.fonts.ready
    const style=document.createElement('style')
    style.innerHTML='*,*:after,*:before{animation:none!important;transition:none!important}#effect,#exitCinema,#tooltip{display:none!important}'
    document.head.append(style)
    const fade=document.createElement('div')
    fade.id='fade'
    fade.style='position:fixed;inset:0;background:#040913;z-index:200;opacity:0;pointer-events:none'
    document.body.append(fade)
    const title=document.createElement('div')
    title.style='display:grid;place-content:center;text-align:center;justify-items:center;position:absolute;inset:0;pointer-events:none;z-index:170;background:radial-gradient(ellipse,#030918b0,#03081a57 53%,transparent);color:#ffde9b;opacity:0'
    title.innerHTML=document.querySelector('.brand svg').outerHTML+'<span style="font:600 120px var(--classic);letter-spacing:.24em;padding-left:.24em;text-shadow:0 4px 20px #080712,0 0 40px #eeaa4740">AEONS</span><span style="font:660 24px Manrope;letter-spacing:.36em;padding-left:.36em;color:#e5f7ff;text-shadow:0 4px 15px #050810">THE GOD SIMULATOR</span>'
    title.firstElementChild.style='height:126px;width:126px;filter:drop-shadow(0 3px 15px #f6c58050);margin-bottom:12px'
    document.body.append(title)
    const a=game,v=a.view
    a.begin(16)
    const c=a.u.observer
    const hud=on=>{
      a.cinema=v.cinema=!on
      document.body.classList.toggle('cinema',!on)
    }
    const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>.5-.5*Math.cos(Math.PI*clamp(x))
    const orbit=(z,y,p)=>{
      const n=v.nav
      if(p!=null)n.pitch=n.targetPitch=p
      if(y!=null)n.yaw=n.targetYaw=y
      n.zoom=n.targetZoom=z
      n.drift=0
    }
    const street=(yaw,pitch,distance,snap)=>{
      const d=v.detail
      d.goalYaw=yaw;d.goalPitch=pitch;d.goalDistance=distance
      if(snap){d.yaw=yaw;d.pitch=pitch;d.distance=distance}
    }
    const go=(t,mode=0,who=c)=>{
      if(a.worlds.depth)a.ascend()
      a.u.step(t-a.u.t)
      a.notice=null;a.unlocked=null
      a.open(mode,who.home,who.homeIx,null,false)
    }
    let yaw,pitch,houseYaw
    window.prepareScene=async(key)=>{
      document.querySelector('#toast').hidden=true
      a.panels.close()
      hud(true)
      if(key==='orbit'){
        go(6)
        v.focusSurface(v.object.sites[0],1,true)
        yaw=v.nav.yaw;pitch=v.nav.pitch
      }
      if(key==='founders'){
        go(9)
        a.visit(0);v.detail.hold=true;hud(false)
      }
      if(key==='mira'){v.detail.follow(0);hud(false)}
      if(key==='inside'){
        v.detail.enterHouse(0);houseYaw=v.detail.goalYaw
        hud(false)
      }
      if(key==='market'){
        go(402);a.visit(0)
        v.detail.hold=true
      }
      if(key==='walk'){
        a.walk(0);hud(false)
      }
      if(key==='bless'){
        v.detail.showPowers=true
        a.power='rain'
        a.usePower({kind:'city',i:0})
        clearTimeout(a.hud.toastTimer)
      }
      if(key==='wrath'){
        a.walk()
        a.impact('fracture',{kind:'lot',i:1,scale:1})
        hud(false)
      }
      if(key==='industry'){
        go(579)
        v.focusSurface(v.object.sites[0],20,true)
        yaw=v.nav.yaw;pitch=v.nav.pitch
      }
      if(key==='aurora'){go(638);hud(false)}
      if(key==='creator'){
        go(746)
        if(!c.simulation)throw Error('model not ready')
        a.panels.open('beliefs')
        v.pan=v.panel
      }
      if(key==='model'){
        await a.descend(0);v.pan=0
        clearTimeout(a.hud.toastTimer)
        document.querySelector('#toast').hidden=true
      }
      if(key==='orbital'){
        go(865);a.enterStation();hud(false)
      }
      if(key==='approach'){
        const status=v.station.toggleDock()
        if(v.station.dock<0)throw new Error(status)
        v.station.snap=true
      }
      if(key==='solar')go(878,1)
      if(key==='first')go(1000,2)
      if(key==='visitors'){
        go(1016,0,a.u.civs[[...a.u.known][1]])
        a.visit(0);v.detail.hold=true;hud(false)
      }
      if(key==='cosmic'){go(1208,3);hud(false)}
      if(key!=='bless')document.getElementById('toast').hidden=true
      a.clock.paused=false
      a.refresh()
      return [key,a.u.t,a.clock.year,a.civ.origin.world]
    }
    window.frame=(key,t,duration,dt,snap=false)=>{
      const s=t/duration,sm=ease(s),d=v.detail
      let visual=0
      title.style.opacity=key==='cosmic'?ease((t-1.24)/1.36):0
      fade.style.opacity=key==='orbit'?1-ease(t/.55):key==='cosmic'?ease((t-duration+1.05)/1.05):0
      switch(key){
        case 'orbit':{
          visual=14+t
          const dolly=ease((t-2.45)/3.55)
          orbit((.939+.133*ease(t/3))*Math.exp(3.5*dolly),yaw+(.133-.196*sm)*(1-dolly),pitch*(.59+.41*dolly))
          v.nav.tilt=.867+.225*dolly
          break
        }
        case 'founders':
          visual=.35+t
          street(-.28+.49*s,.39+.032*sm,14.8-2.5*s,snap)
          break
        case 'mira':
          visual=14.75+t
          street(-.57+.42*sm,.235+.082*sm,4.8+.6*sm,snap)
          break
        case 'inside':
          visual=21.85+t
          street(houseYaw-.18+.28*sm,.923-.16*sm,9.31-.85*sm,snap)
          break
        case 'market':
          visual=18+t
          street(-.455+.36*s,.729-.221*s,29.9-6.9*s,snap)
          break
        case 'walk':
          visual=22+t
          d.avatar.yaw=-.45+.84*sm
          d.avatar.pitch=-.107+.042*sm
          d.avatar.eye.z=7.8-1.5*s
          break
        case 'bless':
          visual=25.5+t
          d.avatar.yaw=.39-.35*sm
          d.avatar.pitch=-.065+.07*sm
          d.avatar.eye.z=6.3+.35*s
          break
        case 'wrath':
          visual=28+t
          street(.215+.43*s,.54+.18*sm,24.6+7.1*sm,snap)
          break
        case 'industry':
          visual=35+t
          orbit(19+9*sm,yaw+.0012*s,pitch)
          v.nav.tilt=1.126+.107*s
          break
        case 'aurora':
          visual=26+t
          orbit(1.29-.23*sm,.221+.345*s,.39-.21*sm)
          break
        case 'creator':
          visual=48+t
          orbit(1+s*.1,-.245+.22*s,0)
          break
        case 'model':
          visual=t
          orbit(1+.07*s,.118-.23*s,.01)
          break
        case 'orbital':
          visual=22+t
          v.station.yaw=-.35+.63*s
          v.station.pitch=.63-.28*sm
          v.station.zoom=1.16+.28*sm
          break
        case 'approach':
          visual=26+t
          if(snap)houseYaw=v.station.yaw
          v.station.yaw=houseYaw-.3*sm
          v.station.pitch=.41+.25*sm
          v.station.zoom=.96+.27*sm
          break
        case 'solar':
          visual=4.2+t*1.9
          orbit(1.35-.775*sm,-.345+.55*s,.64+.14*sm)
          break
        case 'first':
          visual=4.25+t
          orbit(1.2-.22*sm,-.24+.44*s,.925-.138*s)
          break
        case 'visitors':
          visual=31+t
          street(-.26+.35*s,.397+.172*sm,18.1+4*s,snap)
          break
        case 'cosmic':
          visual=6+t
          orbit(1.33-.45*sm,-.18+.34*s,1.16-.218*s)
          break
      }
      a.visualTime=visual
      v.draw(visual,a.u,dt)
      if(snap&&d){
        d.center.copy(d.wantCenter)
        v.draw(visual,a.u,0)
      }
      a.refresh()
      a.hud.drawLabels()
    }
  })
  let idx=0
  for(const [key,duration] of clips){
    const details=await pg.evaluate(k=>window.prepareScene(k),key)
    const start=Date.now()
    const count=duration*fps
    const frames=preview?[0,Math.floor(count*.5),count-1]:Array.from({length:count},(_,i)=>i)
    if(idx+count<seek){idx+=count;continue}
    for(const j of frames){
      const snap=j===0
      const i=idx+j
      await pg.evaluate(([k,t,d,dt,s])=>window.frame(k,t,d,dt,s),[key,j/fps,duration,preview&&j?duration/2:1/fps,snap])
      if(errors.length)throw Error(errors.join('\n'))
      if(i<seek)continue
      const name=preview?key+'-'+(j===0?'a':j===count-1?'c':'b')+'.png':String(i).padStart(5,'0')+'.jpg'
      await pg.screenshot({path:path.join(folder,name),...(preview?{type:'png'}:{type:'jpeg',quality:97})})
    }
    idx+=count
    console.log(...details,'through',idx,'of',seconds*fps,'frames',((Date.now()-start)/1000).toFixed(1)+'s')
  }
  fs.writeFileSync(path.join(folder,'render.json'),JSON.stringify({seconds,fps,width,height,clips},null,2))
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
