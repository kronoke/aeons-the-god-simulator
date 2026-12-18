const {chromium}=require('playwright')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const args=process.argv.slice(2)
 const [file='start',width='1440',height='900',run='',wait='500']=args
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-first-run','--disable-extensions','--enable-unsafe-swiftshader']})
 try{
  const p=await browser.newPage({viewport:{width:+width,height:+height},deviceScaleFactor:1})
  p.on('console',m=>console.log(m.type(),m.text().slice(0,2500)))
  p.on('pageerror',e=>console.error(e))
  await p.goto(pathToFileURL(path.resolve('preview/Test.html')).href)
  await p.waitForFunction(()=>window.ready,null,{timeout:18000})
  if(run)console.log(await p.evaluate(run))
  if(+wait)await p.waitForTimeout(+wait)
  await p.screenshot({path:'preview/'+file+'.png'})
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
