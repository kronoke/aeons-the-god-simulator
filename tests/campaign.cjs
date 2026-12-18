/* Exercise the offline production interface, including visibility changes and
   session reloads. Only Date.now is scaled. Rendering and user input stay live. */
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const root=path.resolve(__dirname,'..')
const file=path.join(root,'Aeons.html')
const errors=[]
const automatic='aeons.1.auto'
;(async()=>{
  const {Multiverse}=await import('../src/multiverse.js')
  const {Clock}=await import('../src/chronology.js')
  const {worldMeta}=await import('../src/core.js')
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-extensions','--enable-unsafe-swiftshader','--no-first-run']})
  try{
    const pg=await browser.newPage({viewport:{width:1180,height:730}})
    pg.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
    pg.on('pageerror',e=>errors.push(e.message))
    pg.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('Network access '+req.url())})
    await pg.addInitScript(()=>{
      const key='clock-integration-test'
      let now=Number(sessionStorage.getItem(key))||Date.now()
      Date.now=()=>now
      window.addInterval=ms=>{now+=ms;sessionStorage.setItem(key,String(now))}
    })
    const ready=()=>pg.waitForFunction(()=>window.ready,undefined,{timeout:26000})
    const state=()=>pg.evaluate(k=>JSON.parse(localStorage.getItem(k)),automatic)
    const jump=async seconds=>pg.evaluate(async dt=>{
      window.addInterval(dt*1000)
      document.dispatchEvent(new Event('visibilitychange'))
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      // Large time jumps drain in batches. Wait for the HUD's catch-up
      // indicator to clear, then persist exactly that instant before reload.
      const pending=document.querySelector('#catchUp')
      for(let frames=0;!pending.hidden&&frames<120;frames++)await new Promise(requestAnimationFrame)
      if(!pending.hidden)throw Error('Catch-up did not finish')
      document.dispatchEvent(new Event('visibilitychange'))
    },seconds)
    await pg.goto(pathToFileURL(file).href)
    await ready()
    await pg.locator('#startGame').click()
    await pg.locator('[data-speed="8"]').click()
    const first=await state()
    const history=new Multiverse(first.save.seed),u=history.root,c=u.observer
    const reference=new Clock(history,{speed:8})
    assert.equal(first.save.t,0)
    assert.equal(first.view.id,c.home)
    assert.equal(first.view.ix,c.homeIx)
    assert.equal(worldMeta(u.seed,c.home,c.homeIx).origin,0)
    console.log('Testing a new random game on',c.origin.world,c.origin.star,c.origin.galaxy)
    const ages=new Set([0]),scopes=new Set([0])
    const advance=async(seconds,reload=false)=>{
      reference.advance(seconds)
      await jump(seconds)
      const saved=await state()
      assert.equal(saved.save.seed,u.seed)
      assert.equal(saved.save.t,u.t)
      assert.equal(saved.year,reference.year)
      assert.equal(saved.age,c.age)
      assert.equal(saved.view.mode,u.scope)
      assert.deepEqual(saved.save.actions,[])
      assert.ok(Math.abs(saved.clock.fraction-reference.fraction)<1e-6)
      assert.equal(saved.clock.played,reference.played)
      ages.add(c.age);scopes.add(u.scope)
      if(reload){
        await pg.reload()
        await ready()
        const after=await state()
        assert.deepEqual(after.save,saved.save)
        assert.equal(after.year,saved.year)
        assert.equal(after.view.mode,saved.view.mode)
        assert.equal(after.clock.speed,8)
        console.log('Resumed at year',after.year,'after',saved.clock.played/8/60,'minutes at 8×')
      }
    }
    await advance(2)
    assert.equal(u.total,2)
    await advance(1)
    assert.equal(u.total,3)
    await advance(57)
    for(let i=1;i<7;i++)await advance(60)
    // Finish the exploration campaign. Further time may trigger a live
    // transmission, where the clock must wait for the player.
    for(let i=7;i<638&&(!u.finalTime||c.age<17||u.totalWorlds<60000);i+=5)
      await advance(300,[97,277,387,447].includes(i))
    assert.equal(ages.size,18)
    assert.deepEqual([...scopes],[0,1,2,3])
    assert.equal(u.filled,72)
    assert.equal(u.known.size,u.civs.length)
    assert.ok(u.totalWorlds>=60000)
    assert.ok(u.finalTime)
    assert.equal(await pg.evaluate(()=>localStorage.getItem('aeons.1.veteran')),'1')
    await pg.waitForFunction(()=>document.querySelector('#summary').innerText.includes('72'))
    assert.match(await pg.innerText('#summary'),/Cosmic Age/)
    assert.match(await pg.innerText('#summary'),/Known species\s*12/)
    const end=await state()
    await pg.locator('#pause').click()
    await jump(604800)
    assert.equal((await state()).save.t,end.save.t)
    assert.deepEqual(errors,[])
    console.log('Release UI completed all 18 ages and 4 maps. Final census',u.total,'on',u.totalWorlds,'worlds. Pausing held the year through another week.')
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
