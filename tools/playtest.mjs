// Optional creator-only checkpoints. Each import gets a new run key.
// Keep late-game reveals out of both the public examples and the player ZIP.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {Multiverse} from '../src/multiverse.js'
import {Clock} from '../src/chronology.js'
import {canDock} from '../src/orbit.js'
const dir=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../preview/Testing')
fs.mkdirSync(dir,{recursive:true})
for(const [seed,at,intent] of [[1,1263,'challenge'],[742913,1384,'seal']]){
  const m=new Multiverse(seed),u=m.root,c=u.observer,clock=new Clock(m)
  const reach=t=>{
    while(u.t<t)clock.advance(clock.interval)
    if(u.t!==t||u.authority)throw Error('Update test checkpoint for '+seed)
  }
  const snapshot=(name,view,near=false)=>{
    if(near)clock.advance(clock.interval*.999)
    const state={save:m.save(),clock:{...clock.snapshot(),paused:true},when:Date.now(),name:m.name,
      age:c.age,year:clock.year,watchTime:21.5,view:{id:c.home,ix:c.homeIx,mode:0,...view}}
    fs.writeFileSync(path.join(dir,name+'.aeons'),JSON.stringify(state))
    console.log(name,'year',clock.year,'turn',u.t)
  }
  if(seed===742913){
    reach(85)
    snapshot('Wildfire',{visit:{town:1,block:0,pitch:.66,distance:28,yaw:-.24,hold:false}})
    reach(810)
    if(!canDock(c.station,3))throw Error('Bay 04 unavailable')
    snapshot('Docking',{station:{kind:'module',i:3,yaw:.08,pitch:.55,zoom:1.12,dock:-1}})
  }
  reach(at-1)
  snapshot(intent==='challenge'?'Challenge':'Sealed ending',{mode:3},true)
  clock.advance(clock.interval*.01,1,true)
  if(u.t!==at||u.authority?.intent!==intent)throw Error('Incorrect branch for '+seed)
}
