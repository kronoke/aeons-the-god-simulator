const {chromium}=require('playwright')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const args=process.argv.slice(2)
 const [width='1440',height='900',...commands]=args
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-first-run','--disable-extensions','--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:+width,height:+height},deviceScaleFactor:1})
  page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log(m.type(),m.text().slice(0,2000))})
  page.on('pageerror',e=>console.error(e))
  await page.goto(pathToFileURL(path.resolve('preview/Test.html')).href)
  await page.waitForFunction(()=>window.ready,null,{timeout:25000})
  for(const action of commands) {
    const [name,cmd,ms]=action.split('|')
    if(cmd)console.log(name,await page.evaluate(cmd))
    await page.waitForTimeout(+ms||250)
    await page.screenshot({path:'preview/'+name+'.png'})
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
