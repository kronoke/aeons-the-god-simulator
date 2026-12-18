import test from 'node:test'
import assert from 'node:assert/strict'
import {Multiverse} from '../src/multiverse.js'
import {Universe,colonyTowns} from '../src/sim.js'
import {Clock,secondsPerStep} from '../src/chronology.js'
import {loadData} from '../src/storage.js'
import {verifyCheckpoint} from '../src/history.js'
import {FIRST_SEED,worldMeta,unit} from '../src/core.js'
import {Geography} from '../src/geography.js'
import {marksAt,wildlife} from '../src/sandbox.js'

const ok=r=>{assert.equal(r.ok,true,r.reason);return r}
const home=u=>u.observer.worlds[0]
function roundTrip(m){
  return Multiverse.load(JSON.parse(JSON.stringify(m.save())))
}
function metadata(u){
  const {onEvent,onUnlock,groundKey,ground,wards,...copy}=u
  return copy
}
test('Offline time is bounded, can pause, persists while queued and keeps its original multiplier',()=>{
  const a=new Multiverse(FIRST_SEED),b=new Multiverse(FIRST_SEED)
  const live=new Clock(a,{length:4,speed:16})
  const accelerated=new Clock(b,{length:4,speed:16})
  const time=192.32
  accelerated.advance(time)
  const steps=live.advance(time,8)
  assert.equal(steps,8);assert.ok(live.pending>0)
  const stored=JSON.parse(JSON.stringify({save:a.save(),clock:live.snapshot(),when:123}))
  const {clock:copy,worlds}=loadData(stored,{away:false})
  assert.equal(copy.pending,live.pending)
  copy.paused=true;copy.advance(1234)
  assert.equal(copy.pending,live.pending)
  copy.paused=false;copy.speed=2
  copy.advance(3.5,3);accelerated.speed=2;accelerated.advance(3.5)
  let count=0
  while(copy.pending&&count++<800)copy.advance(0,7)
  assert.equal(copy.pending,0)
  assert.equal(worlds.root.t,b.root.t)
  assert.equal(copy.year,accelerated.year)
  assert.ok(Math.abs(copy.played-accelerated.played)<1e-7)
  assert.ok(Math.abs(copy.fraction-accelerated.fraction)<1e-7)
  assert.deepEqual(worlds.root.observer,b.root.observer)
  const old=loadData({...stored,clock:{}},{away:false})
  assert.equal(old.clock.length,80)
  const backlog=loadData({...stored,clock:{length:1,speed:32}},{away:true},true)
  assert.ok(backlog.clock.pending>19000000)
  assert.equal(backlog.worlds.root.t,stored.save.t+24)
  assert.equal(backlog.elapsed,604800)
  const held=loadData({...stored,view:{visit:{hold:true}}},{away:true},true)
  assert.equal(held.elapsed,0)
})
test('Single brush strokes never double-charge a town, summoned visitors are stable, and current rules replay exactly',()=>{
  const m=new Multiverse(FIRST_SEED),u=m.root
  u.step(230)
  const w=home(u),c=u.observer,meta=worldMeta(u.seed,w.id,w.ix)
  const geo=new Geography(meta),pos=geo.sites[0],s=c.settlements[0]
  const pts=[pos,unit(pos[0]+.011,pos[1],pos[2]),unit(pos[0]-.012,pos[1],pos[2])]
  const paint=(brush,points=pts)=>u.intervene('paint',{id:w.id,ix:w.ix,target:{brush,size:1,local:true,points}})
  assert.equal(paint('orchard',[[NaN,1,2]]).ok,false)
  assert.equal(paint('orchard',[[0,0,0]]).ok,false)
  assert.equal(paint('fox',Array(29).fill(pos)).ok,false)
  const base=roundTrip(m)
  ok(paint('orchard'))
  assert.equal(s.grove,278)
  ok(paint('snow'))
  assert.equal(s.frost,262)
  const clone=roundTrip(m)
  const r=ok(paint('wildfire'))
  assert.equal(r.count,1)
  ok(clone.root.intervene('paint',{target:{brush:'wildfire',size:1,local:true,points:[pos]}}))
  assert.deepEqual(s.scars,clone.root.observer.settlements[0].scars)
  assert.ok(s.scars.length>0)
  ok(paint('spring'))
  assert.equal(s.frost,0)
  assert.ok(s.scars.every(d=>d.fire<=u.t))
  const a=ok(paint('fox')),b=ok(paint('stag'))
  assert.notEqual(a.guest,b.guest)
  assert.equal(wildlife(u,w,s).length,2)
  for(let i=0;i<4;i++)ok(paint('fox'))
  assert.equal(paint('stag').ok,false)
  assert.equal(wildlife(u,w,s).length,6)
  const replay=roundTrip(m)
  assert.deepEqual(replay.root.paint,u.paint)
  assert.deepEqual(replay.root.observer,c)
  assert.deepEqual(base.root.paint,new Map())
  ok(paint('clear'))
  assert.equal(marksAt(u,w.id,w.ix).length,0)
  assert.deepEqual(roundTrip(m).root.paint,u.paint)
})
test('A local replay cache requires identical rules, history prefix, and shared references',()=>{
  const m=new Multiverse(13984,'turbulent'),u=m.root
  u.step(802)
  ok(u.intervene('rain'))
  const prior=structuredClone(metadata(u))
  u.step(21)
  ok(u.intervene('drought'))
  u.step(9)
  const data=JSON.parse(JSON.stringify(m.save()))
  assert.equal(verifyCheckpoint({...data,seed:55},prior),null)
  assert.equal(verifyCheckpoint({...data,species:9},prior),null)
  assert.equal(verifyCheckpoint({...data,strife:'peaceful'},prior),null)
  assert.equal(verifyCheckpoint({...data,t:1},prior),null)
  assert.equal(verifyCheckpoint({...data,actions:[]},prior),null)
  assert.equal(verifyCheckpoint({...data,actions:data.actions.slice().reverse()},prior),null)
  assert.equal(verifyCheckpoint({...data,actions:[...prior.actions,{power:'rain',t:70}]},prior),null)
  const broken=structuredClone(prior)
  broken.civs[0].worlds[0]=structuredClone(broken.civs[0].worlds[0])
  assert.equal(verifyCheckpoint(data,broken),null)
  let checkpoint=verifyCheckpoint(data,prior)
  assert.equal(checkpoint.t,802)
  const steps=Multiverse.loadSteps(data,checkpoint)
  let p=steps.next()
  while(!p.done)p=steps.next()
  assert.deepEqual(metadata(p.value.root),metadata(u))
  p.value.step(7)
  m.step(7)
  assert.deepEqual(metadata(p.value.root),metadata(u))
})
test('A colony losing its first district can still be painted, repaired and visited after becoming capital',()=>{
  const m=new Multiverse(FIRST_SEED),u=m.root
  u.step(865)
  const c=u.observer,w=c.worlds[1],h=c.worlds[0]
  assert.ok(colonyTowns(u.seed,w,u.t).length>=2)
  const {id,ix}=w
  ok(u.intervene('erase',{id,ix,city:0}))
  const p=new Geography(worldMeta(u.seed,id,ix)).sites[1]
  const paint=brush=>u.intervene('paint',{id,ix,target:{brush,size:1,local:true,points:[p]}})
  ok(paint('stag'));ok(paint('wildfire'))
  const towns=colonyTowns(u.seed,w,u.t)
  assert.ok(towns[0].scars?.length)
  assert.equal(wildlife(u,w,towns[0]).length,1)
  ok(paint('spring'))
  ok(u.intervene('shatter',{id:h.id,ix:h.ix}))
  assert.equal(c.extinct,false)
  if(w.home)assert.deepEqual(c.sites[0],p)
  assert.equal(wildlife(u,w,w.home?c.settlements[0]:colonyTowns(u.seed,w,u.t)[0]).length,1)
  assert.deepEqual(roundTrip(m).root.observer,c)
})


test('The same storm over different towns follows the actual station layout and available capacity',()=>{
  const stationStates=[]
  for(const times of [0,1,3]){
    const m=new Multiverse(FIRST_SEED),u=m.root
    u.step(225)
    for(let i=0;i<times;i++)ok(u.intervene('rain'))
    u.step(585)
    const s=u.observer.station
    const initial={crew:s.crew,fleet:s.fleet,flights:s.flights,count:s.count,capacity:s.capacity}
    stationStates.push(initial)
    ok(u.intervene('fracture',{target:{kind:'module',i:3,scale:1}}))
    assert.equal(s.fleet,initial.fleet)
    assert.equal(s.count,initial.count)
    assert.ok(s.flights<initial.flights)
    assert.ok(s.scars.some(d=>d.kind==='module'&&d.i===3&&d.loss>.42))
    assert.equal(s.crew<initial.crew,s.capacity<initial.capacity)
    assert.ok(s.crew<=s.capacity)
    ok(u.intervene('restore',{target:{kind:'module',i:3,scale:1}}))
    assert.equal(s.crew,initial.crew)
    assert.equal(s.flights,initial.flights)
    assert.deepEqual(roundTrip(m).root.observer.station,s)
  }
  assert.ok(new Set(stationStates.map(s=>s.count)).size>=2)
})
test('Divine transport preserves the population and lets a stranded colony build after losing its original world',()=>{
  const m=new Multiverse(FIRST_SEED),u=m.root
  const c=u.observer
  while(c.pop<4)u.tick()
  const total=c.pop
  assert.equal(c.age,0)
  ok(u.intervene('guide',{id:c.home,ix:12}))
  assert.equal(c.pop,total)
  assert.equal(c.worlds.reduce((sum,w)=>sum+w.pop,0),total)
  ok(u.intervene('shatter'))
  assert.equal(c.homeIx,12)
  assert.equal(c.age,0)
  u.step(50)
  assert.ok(c.pop>=2&&c.settlements.length)
  assert.ok(c.settlements[0].built>0)
  assert.deepEqual(roundTrip(m).root.observer,c)
})
