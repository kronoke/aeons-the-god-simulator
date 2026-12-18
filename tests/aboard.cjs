// Exercise the first-person station with actual mouse capture and keyboard input.
const assert=require('node:assert/strict')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright')
const url=pathToFileURL(path.resolve(__dirname,'../preview/Test.html')).href
const pass=msg=>console.log('PASS '+msg)

async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-first-run','--disable-extensions','--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e);console.error(e)})
  page.setDefaultTimeout(13000)
  const ev=fn=>page.evaluate(fn),click=s=>page.click(s),key=k=>page.keyboard.press(k)
  const wait=fn=>page.waitForFunction(fn)
  const locked=()=>wait(()=>document.pointerLockElement===game.view.canvas&&!game.view.inputBlocked)
  try{
    await page.goto(url);await wait(()=>window.ready)
    await ev(()=>{show(810);game.prefs.motion=false;game.prefs.sound=false})
    await key('o')
    await click('#summary [data-action=dock]')
    await wait(()=>game.view.station.docked)
    await click('#summary [data-action=walk]')
    await wait(()=>game.view.avatar?.room.i===3&&document.body.classList.contains('aboard'))
    assert.ok(await ev(()=>game.view.avatar.decks.get(3).resources.some(r=>r.kind==='ship')))
    assert.equal(await page.isVisible('#summary'),false)
    assert.equal(await page.isVisible('#walker .deckMap'),true)
    const x=await ev(()=>game.view.avatar.eye.x)
    await page.keyboard.down('d')
    await page.waitForFunction(x=>game.view.avatar.eye.x>x+.61,x)
    await page.keyboard.up('d')
    assert.equal(await ev(()=>game.view.station.docked),true)
    await key('n')
    const saved=await ev(()=>{game.save();return [game.u.t,game.view.station.snapshot()]})
    await page.reload();await wait(()=>window.ready&&game.view.station?.avatar)
    assert.deepEqual(await ev(()=>[game.u.t,game.view.station.snapshot()]),saved)
    await key('n')
    pass('Dock, enter Bay 04, strafe with D and restore position, phase and ship on reload')
    await page.mouse.click(680,373);await locked()
    await key('j')
    await wait(()=>game.panels.type==='divinity'&&!document.pointerLockElement)
    await click('#panelBody [data-strength="1"]')
    await click('#panelBody [data-impact="fracture"]')
    await locked()
    await wait(()=>game.view.avatar?.decks.get(3)?.fire&&game.view.station.dock<0)
    assert.equal(await ev(()=>!!game.view.avatar.decks.get(3).ship),false)
    assert.equal(await ev(()=>game.u.actions.at(-1).target.i),3)
    await key('j')
    await click('#panelBody [data-impact="restore"]')
    await locked()
    await wait(()=>game.view.avatar.room.level===0&&!game.view.avatar.decks.get(3).fire)
    await key('Escape')
    await wait(()=>!document.pointerLockElement)
    pass('A storm releases Starling, damage and repair appear on deck, and powers return to mouse look')
    await click('#walker .deckMap')
    await click('#panelBody [data-node="module"][data-id="0"]')
    await wait(()=>game.view.avatar?.room.i===0)
    const before=await ev(()=>{
      const a=game.view.avatar,door=a.room.doors.find(d=>d.to.i===4)
      a.eye.set(12*Math.sin(door.angle),1.66,12*Math.cos(door.angle))
      a.yaw=door.angle+Math.PI
      return a.plan.rooms.length
    })
    await page.keyboard.down('w')
    const trip=await ev(()=>{
      const a=game.view.avatar,seen=[]
      for(let i=0;i<170;i++){
        a.update(4,.08)
        if(a.link&&a.decks.has(0)&&a.decks.has(4))seen.push(a.room.i)
        if(a.room.i===4&&!a.link)break
      }
      return [seen.includes(0),seen.includes(4),a.room.i,!!a.link,game.view.station.selection.i,a.decks.size]
    })
    await page.keyboard.up('w')
    assert.deepEqual(trip,[true,true,4,false,4,1])
    await ev(()=>{
      game.u.step(29)
      game.view.object.sync(game.u)
      game.view.draw(3,game.u,.02)
    })
    assert.ok(await ev(()=>game.view.avatar.plan.rooms.length)>before)
    assert.equal(await ev(()=>game.view.avatar.room.i),4)
    await ev(()=>{
      const a=game.view.avatar
      const m=a.decks.get(4).crew.people[0]
      a.eye.x=m.x;a.eye.z=m.z+1.36;a.yaw=0
    })
    await wait(()=>game.view.avatar.target?.kind==='crew')
    await key('f')
    await wait(()=>game.view.avatar.note.includes('tree'))
    pass('Walk from command to the garden, talk to the crew and stay aboard as new modules open')
    await key('i')
    await wait(()=>!game.view.avatar&&!document.body.classList.contains('embodied'))
    await key('i')
    await wait(()=>game.view.avatar?.room.i===4)
    await key('v')
    await wait(()=>game.view.flight&&!game.view.avatar)
    await key('v')
    await wait(()=>!game.view.flight&&game.view.station&&!game.view.avatar)
    await key('i')
    await key('Escape')
    await wait(()=>!game.view.avatar)
    await click('#summary [data-action=leaveStation]')
    assert.equal(await ev(()=>!!game.view.station||document.body.classList.contains('inOrbit')),false)
    pass('Exit, return to the same deck, fly and leave the station with clean input and HUD state')
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
