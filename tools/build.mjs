import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
process.chdir(root)
const dev=process.argv.includes('--test')
if(dev)fs.mkdirSync('preview',{recursive:true})
const rules=createHash('sha256')
for(const file of fs.readdirSync('src').sort())if(file.endsWith('.js'))rules.update(fs.readFileSync('src/'+file))
const result=await build({entryPoints:['src/main.js'],write:false,format:'iife',minify:true,bundle:true,target:'es2021',legalComments:'none',define:{__DEV__:JSON.stringify(dev),__RULES__:JSON.stringify(rules.digest('hex'))}})
let css=['style.css','details.css','compact.css','new.css','bridge.css','transmission.css','layout.css','explore.css'].map(name=>fs.readFileSync('src/'+name,'utf8')).join('\n')
for(const [key,dir,font] of [
  ['text','@fontsource-variable/manrope','manrope-latin-wght-normal'],
  ['title','@fontsource/cinzel','cinzel-latin-600-normal'],
  ['numbers','@fontsource/ibm-plex-mono','ibm-plex-mono-latin-500-normal']]){
    if(css.includes('__'+key+'__'))css=css.replaceAll('__'+key+'__',fs.readFileSync('node_modules/'+dir+'/files/'+font+'.woff2').toString('base64'))
}
const notices=fs.readFileSync('THIRD-PARTY-NOTICES.txt','utf8').replaceAll('&','&amp;').replaceAll('<','&lt;')
let html=fs.readFileSync('src/index.html','utf8').replace('<!--notices-->',()=>'<div hidden id="credits">'+notices+'</div>')
html=html.replace('<!--style-->',()=>'<style>'+css+'</style>').replace('<!--game-->',()=>'<script>'+result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>')
fs.writeFileSync(dev?'preview/Test.html':'Aeons.html',html)
console.log('Built '+(dev?'test':'offline')+' game ('+Math.ceil(html.length/1024)+' KiB)')
