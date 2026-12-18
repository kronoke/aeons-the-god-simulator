import assert from 'node:assert/strict'
import test from 'node:test'
import {Universe,colonyTowns} from '../src/sim.js'
import {Multiverse} from '../src/multiverse.js'
import {Clock,census} from '../src/chronology.js'
import {loadData} from '../src/storage.js'
import {FIRST_SEED,STARS,GALAXIES,CIVS,hash,starMeta,worldMeta} from '../src/core.js'
import {finishedLots,sitePlan} from '../src/layout.js'
import {CORE,districts} from '../src/urban.js'
import {stationFor,kardashev,moduleInfo} from '../src/energy.js'
import {ranked} from '../src/civic.js'
import {scarAt} from '../src/damage.js'
import {resident,residentCount} from '../src/residents.js'
const ok=r=>{assert.equal(r.ok,true,r.reason);return r}
const duplicate=x=>JSON.parse(JSON.stringify(x))
const restore=u=>{const d=duplicate(u.snapshot());return Universe.restore(d.seed,d.t,d.actions,d.since,d.strife,d.species)}
const sum=(arr,fn)=>arr.reduce((a,b)=>a+fn(b),0)
const world=w=>({id:w.id,ix:w.ix})
const inspect=(u,all=false)=>{
  const roster=new Set()
  for(const c of u.civs){
    const given=c.worlds[0]
    const place=' t='+u.t+' species='+c.id
    assert.equal(Number.isSafeInteger(c.pop),true,place)
    assert.equal(c.pop,sum(c.worlds,w=>w.pop),place)
    assert.equal(c.colonyPop,sum(c.worlds,w=>w.home?0:w.pop),place)
    assert.equal(c.worlds.filter(w=>w.home).length,c.extinct?0:1,place)
    assert.equal(new Set(c.available).size,c.available.length,place)
    assert.equal(new Set(c.frontier).size,c.frontier.length,place)
    assert.ok(!c.gov.war||c.gov.war.fronts.every(f=>u.civs[f.civ].gov.war===c.gov.war),place)
    if(c.extinct){assert.equal(c.settlements.length,0);continue}
    const s=c.settlements
    assert.equal(sum(s,t=>t.people),given.pop,place)
    assert.equal(Math.floor(c.basePop),given.pop,place)
    assert.equal(new Set(s.map(t=>t.serial??t.i)).size,s.length,place)
    assert.ok(Number.isFinite(c.grid.k)&&c.grid.power>0,place)
    assert.ok(s.every((t,i)=>t.i===i&&Number.isInteger(t.people)&&t.people>=1&&finishedLots(t)<=90&&t.materials>=-1e-8),place)
    for(const town of s){
      assert.ok(town.work>=0&&town.work<1,place)
      assert.ok(town.scars?.every(d=>d.i>=0&&d.i<finishedLots(town)&&d.loss>0&&d.loss<=1)??true,place)
    }
    if(c.age>=12){
      const o=c.station
      assert.ok(o.count>=1&&o.count<=61&&o.flights>=0&&o.flights<=o.fleet&&o.cargo>=-1e-8&&o.crew>=0&&o.crew<=o.capacity,place)
    }
    for(const w of all?c.worlds:c.worlds.slice(0,4)){
      const key=w.id*128+w.ix
      assert.ok(!roster.has(key)&&!u.lost(w.id,w.ix),place)
      roster.add(key)
      assert.equal(u.getWorld(w.id,w.ix),w)
      assert.ok(w.pop>=1&&Number.isSafeInteger(w.pop),place)
      if(w.home||all&&w!==c.worlds[1])continue
      const towns=colonyTowns(u.seed,w,u.t)
      assert.equal(sum(towns,p=>p.people),w.pop,place)
      assert.equal(sum(towns,p=>residentCount(u,w,p,.52)),census(c,u.t,.52,w),place)
    }
  }
  assert.ok(u.regions.filter(Boolean).length===u.filled)
  assert.ok(ranked(u).every(({score,rank},i,all)=>score>=0&&score<=1000&&(!i||all[i-1].score>=score&&rank>=all[i-1].rank)))
}
test('Direct observation reveals one alien to the player without creating diplomatic contact',()=>{
  const u=new Universe(FIRST_SEED)
  assert.equal(ranked(u).length,12)
  const c=u.civs[11],w=c.worlds[0]
  ok(u.intervene('survey',world(w)))
  ok(u.intervene('rain',world(w)))
  assert.equal(c.grace,1)
  assert.deepEqual([...u.known],[0])
  assert.deepEqual([...u.seen],[0,11])
  assert.equal(u.observer.contacts[11],undefined)
  assert.deepEqual([...restore(u).seen],[0,11])
  const old=Multiverse.load({version:1,t:15,seed:33,path:[],branches:[],actions:[]})
  assert.equal(old.active.civs.length,9)
  assert.equal(old.active.since,15)
})
test('Civic orders, displacement, damage, truce, rebuilding, fixed pace and a replay agree',()=>{
  const m=new Multiverse(2433,'peaceful'),u=m.active,c=u.observer
  const clock=new Clock(m,{length:12,speed:8})
  assert.throws(()=>{clock.length=1})
  while(u.t<335)clock.advance(clock.interval/8)
  assert.equal(c.gov.clashes,0)
  const old=c.gov.leader
  ok(u.intervene('assemble'))
  assert.notEqual(c.gov.leader.given,old.given)
  ok(u.intervene('division'))
  u.step(3)
  const war=c.gov.war
  assert.ok(war?.damage&&war.displaced)
  const t=c.settlements.find(s=>s.scars?.length)
  assert.ok(t)
  inspect(u)
  ok(u.intervene('peace'))
  assert.equal(c.gov.war,null)
  assert.equal(c.gov.conflicts[0].outcome,'Divine mediation')
  ok(u.intervene('fall'))
  inspect(u)
  ok(u.intervene('shelter'))
  u.step(66)
  assert.equal(t.scars?.length||0,0)
  const data=duplicate({save:m.save(),clock:clock.snapshot(),when:Date.now()})
  const result=loadData(data,{away:false})
  assert.equal(result.clock.length,12)
  assert.equal(result.worlds.active.strife,'peaceful')
  assert.deepEqual(result.worlds.active.observer,c)
})
test('Lot types persist as the road extends and a damaged entrance reduces access in that ward',()=>{
  const s={i:0,people:29000000,built:18,outskirts:52,role:0,work:0}
  const a=sitePlan(123,s,10,420)
  const b=sitePlan(123,{...s,outskirts:57},10,428)
  for(const h of a.plots)assert.deepEqual([h.x,h.z,h.kind],[b.plots[h.index].x,b.plots[h.index].z,b.plots[h.index].kind])
  const old=districts(s,10)
  const damaged=districts({...s,scars:[{i:CORE,loss:1}]},10)
  assert.ok(old.wards[0].flow>damaged.wards[0].flow)
  assert.deepEqual(old.wards.slice(1),damaged.wards.slice(1))
  assert.equal(old.wards[0].lost,0)
  assert.equal(damaged.wards[0].lost,1)
})
test('Divine intervention changes identities, erases a town and never duplicates a permanent address',()=>{
  const u=new Universe(3,0,'peaceful'),c=u.observer
  const id=()=>resident(c,c.worlds[0],c.settlements[0],0,u.year)
  const old=id()
  ok(u.intervene('smite',{target:{ordinal:0}}))
  assert.equal(c.pop,1)
  assert.notEqual(id().k,old.k)
  assert.equal(id().name,'Oren')
  u.step(12)
  assert.equal(c.pop,2)
  u.step(159)
  inspect(u)
  const keep=c.settlements[2]
  ok(u.intervene('erase',{city:1}))
  assert.equal(c.settlements[1],keep)
  assert.equal(keep.serial,2)
  u.step(140)
  inspect(u)
  ok(u.intervene('raze',{city:0}))
  assert.equal(finishedLots(c.settlements[0]),0)
  u.step(57)
  assert.ok(finishedLots(c.settlements[0])>0)
  assert.deepEqual(restore(u).observer,c)
})
test('Orbital damage, repairs, policy and destroyed capitals agree between local and galaxy views',()=>{
  const u=new Universe(FIRST_SEED,0,'peaceful'),c=u.observer
  u.step(810)
  const s=c.station
  assert.equal(moduleInfo(3).key,'dock')
  const fleet=s.flights,crew=s.crew
  ok(u.intervene('fracture',{target:{kind:'module',i:3,scale:1}}))
  assert.ok(s.flights<fleet&&s.crew<crew&&s.offline&&scarAt(s,3,'module'))
  ok(u.intervene('restore',{target:{kind:'module',i:3,scale:1}}))
  assert.equal(s.flights,fleet)
  assert.equal(s.crew,crew)
  const idle=c.grid.travel
  ok(u.intervene('transit'));u.step(2)
  assert.ok(c.grid.travel>idle)
  assert.equal(kardashev(1e16),1);assert.equal(kardashev(1e26),2);assert.equal(kardashev(1e36),3)
  u.step(137)
  const other=c.worlds[1],w=world(other)
  const port=stationFor(u,c,other)
  assert.ok(port&&port.count>=4)
  ok(u.intervene('fracture',{...w,target:{kind:'ship',i:0,scale:.61}}))
  assert.ok(scarAt(stationFor(u,c,other),0,'ship'))
  ok(u.intervene('fracture',{...w,city:3,target:{kind:'lot',i:0,scale:.6}}))
  const damaged=colonyTowns(u.seed,other,u.t)[3]
  ok(u.intervene('erase',{...w,city:1}))
  const shifted=colonyTowns(u.seed,other,u.t)[2]
  assert.equal(shifted.name,damaged.name)
  assert.equal(shifted.t,damaged.t)
  assert.equal(shifted.scars[0].seed,damaged.scars[0].seed)
  const first=world(c.worlds[0])
  ok(u.intervene('shatter',first))
  assert.equal(u.lost(first.id,first.ix),true)
  assert.ok(c.worlds[0].home&&c.worlds[0].pop)
  inspect(u)
  u.step(100)
  inspect(u,true)
  assert.equal(u.getWorld(first.id,first.ix),undefined)
  const copy=restore(u)
  assert.deepEqual(copy.observer,c)
})
test('Destroying a galaxy never restores it through a fleet, map or replay',()=>{
  const u=new Universe(404,0,'turbulent')
  u.step(1110)
  const c=u.observer,id=c.home,g=Math.floor(id/STARS)
  ok(u.intervene('eclipseGalaxy'))
  assert.equal(u.voids.size,1)
  u.step(190)
  inspect(u,true)
  assert.equal(u.regions[g],undefined)
  assert.ok(!u.systems.slice(g*STARS,(g+1)*STARS).some(Boolean))
  assert.equal(u.intervene('guide',{id,ix:starMeta(u.seed,id).kind}).ok,false)
  ok(u.intervene('unmake'))
  assert.equal(u.total,0)
  assert.equal(u.voids.size,GALAXIES)
  inspect(u)
  assert.equal(restore(u).ended,true)
})
test('Losing every original founder does not end other species or make contact on their behalf',()=>{
  const u=new Universe(26)
  ok(u.intervene('vanish',{target:{ordinal:1}}))
  ok(u.intervene('vanish',{target:{ordinal:0}}))
  u.step(90)
  assert.equal(u.observer.extinct,true)
  assert.equal(u.observer.pop,0)
  assert.equal(ranked(u).length,CIVS.length-1)
  assert.ok(u.civs[1].pop>2)
  assert.equal(u.known.size,1)
  inspect(u)
  assert.deepEqual(restore(u).observer,u.observer)
})
