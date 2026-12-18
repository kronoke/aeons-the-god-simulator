// Render a store cover and screenshots directly from the offline game.
// No editor or external image assets are required.
const {chromium}=require('playwright')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const project=path.resolve(__dirname,'..'),folder=path.join(project,'Screenshots')
fs.mkdirSync(folder,{recursive:true})
const url=pathToFileURL(path.join(project,'preview','Test.html')).href

async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-first-run','--disable-extensions','--enable-unsafe-swiftshader']})
  const errors=[]
  async function initialize(width,height){
    const page=await browser.newPage({viewport:{width,height}})
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(url)
    await page.waitForFunction(()=>window.ready&&getComputedStyle(document.querySelector('#loading')).opacity==='0')
    await page.evaluate(async()=>{await document.fonts.ready;game.running=false;game.update=()=>{}})
    await page.waitForTimeout(220)
    return page
  }
  try{
    const cover=await initialize(1260,1000)
    await cover.evaluate(async()=>{
      const a=game,v=a.view
      a.begin(16)
      a.u.step(785)
      a.open(0,a.civ.home,a.civ.homeIx,null,false)
      document.body.classList.add('cinema')
      v.cinema=true
      const old=v.cam.setViewOffset.bind(v.cam)
      v.cam.setViewOffset=(w,h,x,y,p,q)=>old(w,h,0,-h*.428,p,q)
      const n=v.nav
      n.pitch=n.targetPitch=.064
      n.yaw=n.targetYaw=.148
      n.zoom=n.targetZoom=1.35
      n.drift=0
      const style=document.createElement('style')
      style.innerHTML=[
        '#hud,#effect,#exitCinema,#toast,#loading,#tooltip{display:none!important}',
        '#capsule{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;text-align:center;color:#ffe2a3;background:radial-gradient(ellipse at 50% 16%,#040618d9 2%,#0d0a252a 43%,transparent 64%),linear-gradient(transparent 78%,#01062957)}',
        '#capsule .seal{display:flex;justify-content:center;align-items:center;gap:24px;margin:42px 0 3px;filter:drop-shadow(0 0 20px #ffc47594)}',
        '#capsule svg{width:116px;height:116px}',
        '#capsule .seal:before,#capsule .seal:after{content:"";height:2px;width:180px;background:linear-gradient(90deg,transparent,#ffdd90a0)}',
        '#capsule .seal:after{transform:scaleX(-1)}',
        '#capsule strong{font:600 198px/.99 Cinzel,Georgia;letter-spacing:.118em;padding-left:.12em;background:linear-gradient(#fffce4 15%,#ffe9b3 54%,#ffc264);background-clip:text;color:transparent;filter:drop-shadow(0px 4px 4px #050a1b) drop-shadow(0 0 24px #ffac5361)}',
        '#capsule small{margin-top:15px;font:790 39px/1.18 Manrope;letter-spacing:.3em;padding-left:.3em;color:#ffefd2;text-shadow:0 4px 14px #0b061b,0 0 35px #0a071b}',
        '#capsule:after{content:"";position:absolute;inset:0;box-shadow:inset 0 0 70px #03030f75;pointer-events:none}'
      ].join('\n')
      const art=document.createElement('div')
      art.id='capsule'
      art.innerHTML='<div class="seal">'+document.querySelector('.brand svg').outerHTML+'</div><strong>AEONS</strong><small>THE GOD SIMULATOR</small>'
      document.head.append(style)
      document.body.append(art)
      await document.fonts.ready
      v.draw(341,a.u,.016)
    })
    await cover.waitForTimeout(250)
    await cover.screenshot({path:path.join(folder,'Aeons cover.png')})
    console.log('Rendered 1260 × 1000 game cover')
    await cover.close()
    if(!process.argv.includes('--cover')){
      const pg=await initialize(1600,900)
      await pg.evaluate(()=>{game.clock.paused=true;game.prefs.motion=false})
      const capture=async(name,setup)=>{
        await pg.evaluate(setup)
        await pg.evaluate(()=>{
          game.refresh()
          const v=game.view
          v.draw(game.visualTime,game.u,.12)
          game.refresh()
          game.hud.drawLabels()
          for(const id of ['toast','tooltip','effect','exitCinema'])document.getElementById(id).style.setProperty('display','none','important')
        })
        await pg.waitForTimeout(560)
        await pg.screenshot({path:path.join(folder,name+'.png')})
        console.log('Captured',name)
      }
      await capture('05 - Founders',()=>{show(4,0,0,2,1,3.1);game.visit(0);game.view.detail.goalDistance=13.2;game.view.detail.goalPitch=.29})
      await capture('06 - Inside a home',()=>{show(153,0,0,2,1,26.14);game.visit(0);game.view.detail.enterHouse(0)
        game.view.draw(game.visualTime,game.u,.04)
        const family=game.view.detail.rigs.filter(r=>r.citizen.house===0)
        const at=(plan,t)=>{
          let z=(t+plan.offset)%plan.duration
          for(const task of plan.tasks){
            if(z<task.duration)return task.indoor&&task.duration>2?1:0
            z-=task.duration
          }
          return 0
        }
        let best=0
        for(let t=0;t<160;t++){
          const present=family.reduce((n,r)=>n+at(r.plan,t),0)
          if(present>best){game.visualTime=t;best=present}
        }
      })
      await capture('07 - Walk among them',()=>{show(402,0,0,2,1,24.15);game.walk(0);game.view.detail.avatar.eye.z=7.6;game.view.detail.avatar.yaw=.1})
      await capture('08 - Climate and sky',()=>{show(475,0,0,2,1,20.3);game.panels.open('climate')})
      await capture('09 - Navigation',()=>{show(785,0,0,2,1,19.3);game.startFlight()})
      await capture('10 - How to play',()=>{show(785,0,0,2,1,5.1);game.panels.open('guide')})
      await capture('11 - Game menu',()=>{game.panels.open('settings')})
    }
    if(errors.length)throw Error(errors.join('\n'))
  }finally{await browser.close()}
}
main().catch(err=>{console.error(err);process.exitCode=1})
