/* Compare the occupied areas of active controls, without relying on a
 * particular font rasterizer, screenshot scale or frame rate. */
const path=require('node:path')
const fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright')
const sizes=[
  [1280,720],[1920,1080],[1366,768],[1152,648],[1101,619],[1024,600],[960,540],[900,665],[824,540],[800,600],[390,844],
  [1280,800],[1536,864],[1920,1200],[2560,1080],[2560,1440],[3440,1440],[3840,2160]
]
const selected=process.argv[2]||'all'
const dir=path.resolve('preview/Layout')
fs.mkdirSync(dir,{recursive:true})
const target=pathToFileURL(path.resolve('preview/Test.html')).href
const issues=new Map(),errors=[]
function measure(scene){
  const result=[]
  const desktop=innerWidth>760
  const commands='button,input,select,textarea,summary'
  const shown=e=>e?.checkVisibility({checkVisibilityCSS:true,checkOpacity:true})&&e.getClientRects().length
  const bounds=e=>e.getBoundingClientRect()
  const name=e=>e.id||e.dataset.action||e.dataset.panel||e.getAttribute('aria-label')||e.classList[0]||e.tagName
  const overlaps=(a,b,pad=0)=>Math.min(a.right,b.right)>Math.max(a.left,b.left)+pad&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+pad
  const frame={left:0,right:innerWidth,top:0,bottom:innerHeight}
  const groups=['.brand','#utilities','#scopes','#powers','#climatePin','#quick','#camera','#time','#summary','#activity','#parent','.localTitle','.districtNav','#residentInfo','.walkerHelp','.walkerPrompt','.walkerTitle','.deckMap','#pilotInfo','#pilotNav','#velocity','#pilotGuide','#tour','#brushBar','#powerMode','#catchUp','#drawer']
  const areas=groups.map(s=>document.querySelector(s)).filter(shown).map(e=>[name(e),bounds(e)]).filter(([,b])=>b.width*b.height>0)
  for(let i=0;i<areas.length;i++){
    const [id,box]=areas[i]
    if(box.left<-1||box.top<-1||box.right>innerWidth+1||box.bottom>innerHeight+1)result.push(id+' extends outside')
    for(let j=0;j<i;j++){
      const [other,r]=areas[j]
    if(overlaps(box,r,4)){
      // Some areas are irregular (a title above several controls).
      const details=s=>s==='localTitle'||s==='walkerTitle'
      const fits=(s,target)=>details(s)&&![...document.querySelector('.'+s).querySelectorAll('button,strong,small,.caps')].some(el=>shown(el)&&overlaps(bounds(el),target,3))
      if(!fits(other,box)&&!fits(id,r))result.push(other+' × '+id)
    }
    }
  }
  const root=document.querySelector('#creation:not([hidden]),#transmission:not([hidden]),#drawer:not([hidden])')||document.getElementById('hud')
  if(root.id==='creation'){
    const start=bounds(document.querySelector('#startGame'))
    if(start.bottom>innerHeight+1)result.push('Begin below fold')
  }
  for(const b of root.querySelectorAll(commands)){
    if(!shown(b)||b.disabled)continue
    const rect=bounds(b)
    if(!rect.width||!rect.height||b.closest('#sights'))continue
    if(rect.left<-1||rect.right>innerWidth+1)result.push(name(b)+' horizontal cutoff')
    if(!overlaps(frame,rect))continue
    if(b.clientWidth+2<b.scrollWidth&&getComputedStyle(b).textOverflow!=='ellipsis'&&b.tagName==='BUTTON')
      result.push(name(b)+' text spill')
    if(b.closest('#panelBody,#pilotInfo,#pilotNav,.portCard,#walker,.overrideRule,.seedInput'))continue
    const scroll=b.closest('#trialGuide,#txPanel')
    if(scroll&&!overlaps(rect,bounds(scroll)))continue
    if(rect.width<3||rect.height<3||b.closest('#parent:empty'))continue
    const x=rect.left+rect.width/2,y=rect.top+rect.height/2
    if(y<0||y>=innerHeight)continue
    const top=document.elementFromPoint(x,y)
    if(!b.contains(top)&&top&&!top.closest('#loading,#tooltip'))result.push(name(b)+' covered by '+name(top.closest('button')||top))
  }
  for(const id of ['panelBody','trialGuide','creation','txPanel','pilotInfo','pilotNav']){
    const el=document.getElementById(id)
    if(shown(el)&&el.scrollWidth>el.clientWidth+2)result.push(id+' horizontal scroll')
  }
  const visible=[...document.querySelectorAll('#sights span')].filter(shown)
  if(visible.some(t=>areas.some(([,a])=>overlaps(a,bounds(t),2))))result.push('flight label obscured')
  return [...new Set(result)]
}
async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-first-run','--disable-extensions','--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage({viewport:{width:1280,height:720}})
    page.on('pageerror',e=>errors.push(e.message))
    const ev=(fn,a)=>page.evaluate(fn,a)
    const test=async(name,setup=null)=>{
      if(setup)await ev(setup)
      if(selected!=='all'&&!selected.split(',').includes(name))return
      for(const [width,height] of sizes){
        await page.setViewportSize({width,height})
        await ev(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))))
        await ev(()=>Promise.allSettled(document.querySelector('#drawer').getAnimations().map(a=>a.finished)))
        const problems=await ev(measure,name)
        if(problems.length){
          for(const p of problems){
            const k=name+' '+p
            if(!issues.has(k))issues.set(k,[])
            issues.get(k).push(width)
          }
          if(process.env.AEONS_SHOTS==='1')await page.screenshot({path:path.join(dir,name+'-'+width+'.png')})
        }
      }
      await page.setViewportSize({width:1280,height:720})
      console.log(name+' checked')
    }
    await page.goto(target);await page.waitForFunction(()=>window.ready)
    await page.waitForTimeout(550)
    await test('creation')
    await test('planet',()=>{show(5);game.prefs.motion=false})
    await test('watch',()=>game.tour.start())
    await test('city',()=>{game.tour.stop();show(947);game.visit(0)})
    await test('inside',()=>game.select({kind:'house',i:0}))
    await test('follow',()=>game.select({kind:'resident',i:0}))
    await test('watchResident',()=>{game.tour.start();game.tour.next()})
    await test('walk',()=>{game.tour.stop();game.walk(0)})
    await test('walkPowers',()=>game.panels.open('divinity'))
    await test('directory',()=>{game.panels.close();game.walk();game.panels.open('directory')})
    await test('late',()=>{show(970);game.civ.blessed=game.civ.blighted=game.civ.dark=game.u.t+30;game.refresh()})
    await test('target',()=>game.togglePower('rain'))
    await test('powers',()=>{game.togglePower(null);game.panels.open('divinity')})
    await test('climate',()=>game.panels.open('climate'))
    await test('station',()=>{game.panels.close();game.enterStation()})
    await test('manifest',()=>game.panels.open('manifest'))
    await test('aboard',()=>{game.panels.close();game.walk()})
    await test('deckManifest',()=>game.panels.open('manifest'))
    await test('system',()=>{show(970,1)})
    await test('universe',()=>{show(970,3)})
    await test('fly',()=>{show(970,0);game.startFlight()})
    await test('flightMenu',()=>game.panels.open('settings'))
    await test('returning',()=>{game.landFlight();show(1400,3);game.save();game.action('new')})
    if(selected==='all'||/code|card/.test(selected)){
      await ev(()=>{game.begin(1);show(1263,3)})
      await page.waitForFunction(()=>game.transmission)
      await test('card',()=>game.transmission.decision())
      await test('code',()=>{game.transmission.trial.show();game.transmission.trial.check(false)})
    }
  }finally{
    await browser.close()
    const log=JSON.stringify({issues:Object.fromEntries(issues),errors},null,1)
    fs.writeFileSync(path.join(dir,'result.json'),log)
    for(const [k,v] of issues)console.log(k+': '+v.join(','))
    if(issues.size||errors.length){console.log('Layout issues',issues.size,errors);process.exitCode=1}
    else console.log('PASS all requested layouts')
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
