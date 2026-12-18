/* Guard the handoff between the displayed starting planet and a new game. */
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const assert=require('node:assert/strict')
const url=pathToFileURL(path.resolve(__dirname,'../preview/Test.html')).href
async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-first-run','--disable-extensions','--enable-unsafe-swiftshader']})
  const errors=[]
  try{
    for(const fallback of [false,true]){
      const p=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:fallback?'reduce':'no-preference'})
      p.on('pageerror',e=>errors.push(e.message))
      if(fallback)await p.addInitScript(()=>{
        // Also cover the ordinary WebGL path with no parallel compilation.
        const get=WebGL2RenderingContext.prototype.getExtension
        WebGL2RenderingContext.prototype.getExtension=function(name){
          return name==='KHR_parallel_shader_compile'?null:get.call(this,name)
        }
      })
      await p.goto(url)
      const ev=fn=>p.evaluate(fn)
      await p.waitForFunction(()=>window.ready)
      assert.equal(await ev(()=>game.prefs.motion),!fallback)
      assert.equal(await ev(()=>localStorage.getItem('aeons.1.auto')),null)
      await p.selectOption('#strife','turbulent')
      await p.selectOption('#risk','gentle')
      await p.fill('#newHours','53')
      const start=await ev(async()=>{
        const temp=game.setup.previewWorld,planet=game.view.object,original=game.run
        const t=performance.now()
        document.querySelector('#startGame').click()
        const ms=Math.round(performance.now()-t)
        game.clock.paused=true
        const ready=game.view.object
        const different=game.run!==original&&temp!==game.u
        const correct=ready.civ===game.u.observer&&ready.w===game.u.getWorld(ready.meta.id,ready.meta.ix)&&ready.settlements===game.u.observer.settlements
        const time=game.u.t
        await new Promise(requestAnimationFrame)
        return {ms,time,cached:planet===ready,different,correct,rules:[game.clock.length,game.u.strife,game.u.risk],actions:game.u.actions.length}
      })
      assert.deepEqual(start,{ms:start.ms,time:0,cached:true,different:true,correct:true,rules:[53,'turbulent','gentle'],actions:0})
      const frames=await ev(async()=>{
        const frame=()=>new Promise(requestAnimationFrame)
        for(let i=0;i<45;i++)await frame()
        const t=performance.now()
        game.visit(0)
        await frame();await frame();await frame()
        return Math.round(performance.now()-t)
      })
      assert.equal(await ev(()=>game.view.detail.population),2)
      assert.equal(await ev(()=>game.u.actions.length),0)
      console.log('PASS',fallback?'Reduced motion and WebGL fallback':'Default launch','· Begin',start.ms,'ms · visit through three frames',frames,'ms')
      const rapid=await ev(()=>{
        const prior=game.run
        game.newOrigin(16)
        const preview=game.view.object
        const input=document.getElementById('newSeed')
        input.value='0'
        input.dispatchEvent(new Event('input'))
        document.getElementById('startGame').click()
        const saved=JSON.parse(localStorage.getItem('aeons.1.previous'))
        return [preview!==game.view.object,game.u.seed,game.view.object.civ===game.u.observer,game.view.id===game.u.observer.home,
          game.run!==prior,prior===saved.run,saved.clock.length,saved.view.visit.town]
      })
      assert.deepEqual(rapid,[true,0,true,true,true,true,53,0])
      await p.waitForTimeout(670)
      assert.equal(await ev(()=>game.u.seed===0&&!game.setup&&game.view.id===game.u.observer.home),true)
      assert.deepEqual(errors,[])
      console.log('PASS Typed code committed before preview refresh. Previous universe retained its run and street.')
      await p.close()
    }
    // Every new universe opens on a living planet. Watching, intervening,
    // walking and flying all share this same history and clock.
    for(const mouse of [true,false]){
      const p=await browser.newPage({viewport:{width:1024,height:600},offline:true,reducedMotion:'reduce'})
      p.on('pageerror',e=>errors.push(e.message))
      await p.goto(url)
      await p.waitForFunction(()=>window.ready&&getComputedStyle(document.getElementById('loading')).opacity==='0')
      const tabTo=async selector=>{
        for(let i=0;i<25;i++){
          if(await p.evaluate(s=>document.activeElement.matches(s),selector))return
          await p.keyboard.press('Tab')
        }
        throw Error('Could not reach '+selector+' with Tab')
      }
      const choose=async(selector,key='Enter')=>{
        if(mouse)return p.click(selector)
        await tabTo(selector)
        await p.keyboard.press(key)
      }
      assert.equal(await p.locator('#creation [data-start],#startDesc,.startKinds').count(),0)
      assert.doesNotMatch(await p.innerText('#creation'),/How will you begin|game mode/i)
      await choose('[data-pace="4"]','Space')
      assert.equal(await p.inputValue('#newHours'),'4')
      if(!mouse){
        await tabTo('#newHours')
        for(const hours of ['721','24']){
          await p.keyboard.press('Control+a')
          await p.keyboard.type(hours)
          assert.equal(await p.isDisabled('#startGame'),hours==='721')
        }
      }
      await choose('#startGame')
      const ev=fn=>p.evaluate(fn)
      const key=s=>p.keyboard.press(s)
      const click=s=>p.locator(s).first().click({timeout:12000})
      const menu=async selector=>{
        await click('#utilities .gameMenu')
        await click('#panelBody '+selector)
      }
      const tour=p.locator('#tour')
      const pilot=p.locator('#pilotInfo')
      const initial=await ev(()=>{
        const {run,u,clock,view}=game
        window.originRun={run,u,clock,planet:view.object}
        return [clock.length,clock.paused,view.mode,view.id===u.observer.home,view.ix===u.observer.homeIx,
          !!view.flight,game.tour.active,game.power,u.actions.length]
      })
      assert.deepEqual(initial,[mouse?4:24,false,0,true,true,false,false,null,0])
      if(mouse)await click('#camera [data-action=tour]')
      else await key('t')
      await tour.waitFor({state:'visible',timeout:9000})
      if(mouse)await click('[data-speed="4"]')
      else await key('4')
      assert.equal(await ev(()=>game.tour.active&&game.clock.speed===4),true)
      if(mouse){
        await click('#tour [data-action=tourNext]')
        assert.equal(await ev(()=>game.tour.step),'town')
        await click('#tour [data-action=tourNext]')
        await menu('[data-panel=divinity]')
      }else await key('j')
      assert.equal(await ev(()=>!game.tour.active&&game.panels.type==='divinity'),true)
      await choose('#panelBody [data-power=rain]')
      if(mouse)await p.mouse.click(502,318)
      else await click('.callout')
      assert.deepEqual(await ev(()=>game.u.actions.map(a=>a.power)),['rain'])
      if(mouse)await click('#neighborhood [data-action=walk]')
      else await key('i')
      assert.equal(await ev(()=>!!game.view.detail?.avatar),true)
      await ev(()=>{window.originRun.street=game.view.detail})
      if(mouse)await menu('[data-action=tour]')
      else await key('t')
      await tour.waitFor({state:'visible',timeout:9000})
      assert.equal(await ev(()=>!game.view.detail.avatar&&game.view.detail===originRun.street),true)
      if(mouse)await menu('[data-action=fly]')
      else await key('v')
      await pilot.waitFor({state:'visible',timeout:9000})
      assert.equal(await ev(()=>!game.tour.active&&!game.panels.type),true)
      const inFlight=await ev(()=>game.u.t)
      await p.waitForFunction(t=>game.u.t>t,inFlight,{timeout:15000})
      if(mouse)await menu('[data-action=fly]')
      else await key('v')
      await pilot.waitFor({state:'hidden',timeout:9000})
      assert.equal(await ev(()=>game.view.detail===originRun.street&&game.view.object===originRun.planet&&
        game.run===originRun.run&&game.u===originRun.u&&game.clock===originRun.clock&&!game.panels.type),true)
      const persisted=await ev(()=>JSON.parse(localStorage.getItem('aeons.1.auto')))
      assert.equal(persisted.clock.length,mouse?4:24)
      assert.equal(persisted.clock.speed,4)
      assert.deepEqual(persisted.save.actions.map(a=>a.power),['rain'])
      assert.equal(await ev(()=>localStorage.getItem('aeons.1.previous')),null)
      await key('?')
      await p.locator('[data-guide=time]').waitFor({timeout:9000})
      assert.deepEqual(errors,[])
      console.log('PASS',mouse?'Menu':'Shortcuts','· planet, tour, blessing, walk, tour, flight and back to the same live street')
      await p.close()
    }
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
