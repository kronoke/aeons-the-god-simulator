import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {Multiverse} from '../src/multiverse.js'
import {Clock} from '../src/chronology.js'
import {AGES,GALAXIES} from '../src/core.js'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const folder=path.join(root,'Examples')
fs.mkdirSync(folder,{recursive:true})

// Four optional snapshots of the same naturally developing civilization.
// No inventions, population counts or events are injected into its history.
const m=new Multiverse(16)
const u=m.root,c=u.observer,clock=new Clock(m)
function save(name,condition,mode,visualTime,visit=null){
  while(!condition()&&u.t<2100)clock.advance(clock.interval)
  if(!condition())throw new Error('Cannot reach '+name)
  const snapshot={save:m.save(),clock:{...clock.snapshot(),paused:true},when:Date.now(),
    name:m.name,age:c.age,year:clock.year,watchTime:visualTime,
    view:{id:c.home,ix:c.homeIx,mode,focus:0,visit}}
  fs.writeFileSync(path.join(folder,name+'.aeons'),JSON.stringify(snapshot))
  console.log(name,'—',AGES[c.age].name,'— year',clock.year,'—',u.known.size,'known species')
}
save('01 - A medieval neighborhood',()=>c.age===5&&c.progress>=.35,0,21.32,{town:0,block:0,pitch:.417,distance:19,yaw:-.09,hold:true})
save('02 - The first simulation',()=>!!c.simulation,0,52.24)
save('03 - First contact',()=>u.known.size>=2,2,4.7)
// Let players see all 72 galaxies without granting a milestone on import.
save('04 - The connected universe',()=>u.filled===GALAXIES&&c.age===AGES.length-1&&!u.finalTime&&!u.authority,3,6.18)
