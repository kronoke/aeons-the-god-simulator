// Use a fresh, disposable browser profile for each creator checkpoint.
const {chromium}=require('playwright')
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const dir=path.resolve(__dirname,'../preview/Testing')
const url=pathToFileURL(path.resolve(__dirname,'../Aeons.html')).href

async function main(){
  const browser=await chromium.launch({headless:true,channel:'chrome',args:['--disable-extensions','--no-first-run','--enable-unsafe-swiftshader']})
  const errors=[]
  try{
    for(const name of ['Wildfire','Docking','Challenge','Sealed ending']){
      const p=await browser.newPage({viewport:{width:1366,height:768}})
      p.on('pageerror',e=>errors.push(String(e)))
      p.on('request',r=>{if(/^https?:/i.test(r.url()))errors.push('Network request '+r.url())})
      const source=path.join(dir,name+'.aeons')
      const file=JSON.parse(fs.readFileSync(source,'utf8'))
      const shot=key=>p.screenshot({path:path.join(dir,key+'.png')})
      const key=s=>p.keyboard.press(s)
      await p.goto(url)
      await p.waitForFunction(()=>window.ready)
      await p.locator('[data-gen="load"]').click()
      await p.setInputFiles('#import',source)
      await p.waitForFunction(t=>JSON.parse(localStorage.getItem('aeons.1.auto'))?.save.t===t,file.save.t,{timeout:50000})
      await p.waitForFunction(()=>document.getElementById('creation').hidden)
      const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('aeons.1.auto')))
      assert.equal(saved.clock.paused,true)
      assert.equal(saved.save.seed,file.save.seed)
      assert.equal(saved.year,file.year)
      assert.equal(saved.run.length,32)
      await p.mouse.move(4,375)
      await p.waitForTimeout(520)
      if(name==='Docking'){
        const dock=p.locator('#summary [data-action=dock]')
        assert.match(await dock.innerText(),/Dock at Bay 04/i)
        await shot('Station')
        await key('d')
        await p.waitForFunction(()=>document.querySelector('#summary [data-action=dock]')?.textContent.includes('Launch from'))
        await p.waitForTimeout(700)
        await shot('Docked')
        await key('d')
        await p.waitForFunction(()=>document.querySelector('#summary [data-action=dock]')?.textContent.includes('Dock at'))
      }else if(name==='Wildfire'){
        await key('l')
        await p.locator('#panelBody [data-action=ward]').waitFor()
        assert.match(await p.innerText('#panelBody'),/wildfire/i)
        await p.waitForTimeout(720)
        await shot('Fire')
      }else{
        await key('Space')
        await p.locator('#transmission[data-phase=story]').waitFor({state:'visible',timeout:18000})
        const data=await p.evaluate(()=>JSON.parse(localStorage.getItem('aeons.1.auto')))
        assert.equal(data.save.t,file.save.t+1)
        assert.equal(await p.evaluate(()=>localStorage.getItem('aeons.1.veteran')),'1')
        if(name==='Challenge'){
          await key('Escape')
          await p.locator('[data-tx=begin]').click()
          await p.locator('#code').waitFor()
          await p.waitForTimeout(500)
          await shot('Editor')
          const program='return n # test draft'
          await p.fill('#code',program)
          await p.waitForFunction(code=>JSON.parse(localStorage.getItem('aeons.1.auto'))?.challenge?.source===code,program)
          await p.reload()
          await p.locator('#code').waitFor({timeout:47000})
          assert.equal(await p.locator('#code').inputValue(),program)
        }else{
          await key('Escape')
          await p.waitForFunction(()=>document.querySelector('#txVoices').innerText.includes('We choose the ending.'))
          await p.waitForTimeout(920)
          await shot('Last message')
        }
      }
      await p.close()
      assert.deepEqual(errors,[])
      console.log('PASS release checkpoint',name)
    }
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
