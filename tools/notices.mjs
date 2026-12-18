import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const sdk=fs.existsSync(path.join(root,'vendor/webview2/LICENSE.txt'))?'vendor/webview2':'.cache/sdk/webview2'
const names=[
  ['Three.js 0.180.0','node_modules/three/LICENSE'],
  ['Manrope','node_modules/@fontsource-variable/manrope/LICENSE'],
  ['Cinzel','node_modules/@fontsource/cinzel/LICENSE'],
  ['IBM Plex Mono','node_modules/@fontsource/ibm-plex-mono/LICENSE'],
  ['Microsoft Edge WebView2 SDK 1.0.3537.50',sdk+'/LICENSE.txt'],
  ['WebView2 SDK notices',sdk+'/NOTICE.txt']
]
const notices=names.map(([title,relative])=>{
  const file=fs.readFileSync(path.join(root,relative),'utf8')
  return title+'\n'+'='.repeat(title.length)+'\n\n'+file.trim()
})
fs.writeFileSync(path.join(root,'THIRD-PARTY-NOTICES.txt'),notices.join('\n\n\n').replace(/\r?\n/g,'\r\n')+'\r\n')
