const path=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const root=path.resolve(__dirname,'..')
const errors=[]
;(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-first-run','--disable-extensions','--enable-unsafe-swiftshader','--enable-precise-memory-info']})
  try{
    const page=await browser.newPage({viewport:{width:1200,height:730}})
    page.on('pageerror',e=>errors.push(String(e)))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))})
    await page.goto(pathToFileURL(path.join(root,'preview','Test.html')).href)
    await page.waitForFunction(()=>window.ready,undefined,{timeout:20000})
    const performanceLog=await page.evaluate(async()=>{
      const a=game,v=a.view
      const sample=async title=>{
        const start=performance.now(),until=start+1380
        let count=0,ms=0
        while(performance.now()<until) {
          const t=performance.now()
          await new Promise(requestAnimationFrame)
          ms=Math.max(ms,performance.now()-t)
          count++
        }
        const m=v.renderer.info
        return {title,rate:Math.round(count*1000/(performance.now()-start)),longest:Math.round(ms),shapes:m.memory.geometries,textures:m.memory.textures,draws:m.render.calls,triangles:m.render.triangles}
      }
      const results=[]
      show(4)
      results.push(await sample('founding planet'))
      a.visit(0)
      results.push(await sample('two founders'))
      show(406)
      a.visit(0)
      results.push(await sample('crowded town'))
      a.leaveVisit()
      show(1240)
      results.push(await sample('cosmic homeworld'))
      a.visit(0)
      results.push(await sample('space age village'))
      a.leaveVisit()
      a.switchScope(3)
      results.push(await sample('universe'))
      return results
    })
    console.table(performanceLog)
    console.log('Checking tours and release of graphics resources')
    const result=await page.evaluate(async()=>{
      const a=game,v=a.view,r=v.renderer
      a.goHome(a.u.observer)
      a.tour.start()
      const stages=new Set(),seeds=new Set(),rows=[]
      let loops=0
      for(let i=0;i<51;i++){
        const step=a.tour.step
        stages.add(step);seeds.add(a.civ.id)
        if(step==='globe'){
          loops++
          rows.push([loops,r.info.memory.geometries,r.info.memory.textures,Math.round(performance.memory.usedJSHeapSize/1048576)])
        }
        if(step==='universe'&&v.object.lanes.size!==71)throw new Error('Disconnected network')
        if(step==='streets'&&!v.detail)throw new Error('No neighborhood')
        if(step==='house'&&!v.detail.homes[v.detail.indoor])throw new Error('No house')
        if(step==='resident'&&!v.detail.watched)throw new Error('No subject')
        a.clock.paused=false
        a.tour.update(a.tour.duration/2)
        a.clock.paused=true
        v.draw(a.visualTime,a.u,.08);a.hud.drawLabels()
        await new Promise(requestAnimationFrame)
        a.tour.next()
      }
      a.tour.stop()
      return {rows,stages:[...stages],seeds:[...seeds],steps:a.u.t,actions:a.u.actions.length}
    })
    console.log(JSON.stringify(result))
    assert.ok(result.stages.length>=9)
    assert.ok(result.seeds.length>=2)
    assert.equal(result.actions,0)
    assert.ok(result.rows.at(-1)[1]<result.rows[1][1]+30,'Tour retained previous geometry')
    assert.ok(result.rows.at(-1)[2]<result.rows[1][2]+8,'Tour retained previous textures')
    await page.keyboard.press('Home')
    await page.keyboard.press('t')
    await page.waitForFunction(()=>game.tour.active)
    await page.mouse.move(600,355)
    await page.mouse.down()
    await page.mouse.move(611,367)
    await page.mouse.up()
    assert.equal(await page.evaluate(()=>game.tour.active),false)
    assert.deepEqual(errors,[])
    console.log('Tour, interruption and resource checks passed')
  }finally{await browser.close()}
})().catch(e=>{console.error(e,errors.slice(0,4));process.exitCode=1})
