import test from 'node:test'
import assert from 'node:assert/strict'
import {Universe} from '../src/sim.js'
import {FIRST_SEED,STARS,GALAXIES,starMeta} from '../src/core.js'
import {address,compact,field,knownAddress,sector,solar} from '../src/space.js'
import {reachable,affected} from '../src/fate.js'

const restored=u=>{
  const d=JSON.parse(JSON.stringify(u.snapshot()))
  return Universe.restore(d.seed,d.t,d.actions,d.since,d.strife,d.species,null,d.risk,d.weatherSince,d.allowOverride)
}
const ok=r=>{assert.equal(r.ok,true,r.reason);return r}

test('Removing one populated system preserves its siblings, triggers succession and never resettles a dead sun',()=>{
  const u=new Universe(FIRST_SEED)
  u.step(1050)
  const c=u.observer,id=c.home,g=Math.floor(id/STARS),star=starMeta(u.seed,id)
  const survivor=c.worlds.find(w=>w.id!==id&&Math.floor(w.id/STARS)===g)
  const n=affected(u,'destroySystem',id,c.homeIx)
  const before=c.pop,old=u.regions[g].count
  assert.ok(survivor&&n>0&&u.systems[id].planets.length>1)
  const target=knownAddress(id,-1)
  const r=ok(u.intervene('destroySystem',{target}))
  assert.equal(r.lost,n)
  assert.equal(c.pop,before-n)
  assert.equal(u.systems[id],undefined)
  assert.equal(u.getWorld(survivor.id,survivor.ix),survivor)
  assert.equal(u.regions[g].count,old-1)
  assert.equal(u.systemLimits[g],STARS-1)
  assert.equal(c.worlds[0].home,true)
  assert.notEqual(c.home,id)
  assert.ok(!u.voids.has(g)&&!c.worlds.some(w=>w.id===id)&&!c.frontier.some(w=>w.id===id))
  for(let i=0;i<star.total;i++)assert.equal(u.lost(id,i),true)
  assert.equal(reachable(u,target),false)
  assert.equal(u.intervene('destroySystem',{target}).ok,false)
  assert.equal(u.intervene('guide',{id,ix:star.kind}).ok,false)
  u.step(246)
  assert.equal(u.systems[id],undefined)
  assert.equal(u.regions[g].count,STARS-1)
  assert.ok(u.civs.every(a=>a.worlds.reduce((t,w)=>t+w.pop,0)===a.pop&&!a.systems.includes(id)))
  const copy=restored(u)
  assert.equal(reachable(copy,target),false)
  assert.deepEqual(copy.observer,c)
  assert.ok(copy.finalTime)
})

test('Dead worlds and empty systems do not strand the surviving network or the finale',()=>{
  const u=new Universe(FIRST_SEED)
  const g=Array.from({length:GALAXIES},(_,i)=>i).find(i=>!u.regions[i])
  for(let i=0;i<STARS;i++){
    const id=g*STARS+i,ix=starMeta(u.seed,id).kind
    if(!i)ok(u.intervene('shatter',{id,ix}))
    ok(u.intervene('destroySystem',{id,ix}))
  }
  assert.equal(u.reachableGalaxies,GALAXIES-1)
  assert.equal(u.systemLimits[g],0)
  assert.equal(u.voids.has(g),false)
  assert.equal(reachable(u,compact(address(u.seed,g,field(u.seed,g,1)[0].index))),true)
  u.step(1550)
  assert.equal(u.filled,GALAXIES-1)
  assert.equal(u.regions[g],undefined)
  assert.ok(u.authority)
})

test('Survey addresses do not collide with one another, the active sky, or another planet model sharing the same seed index',()=>{
  const u=new Universe(FIRST_SEED),before=u.total,seed=u.seed
  const g=field(seed,null,200).find(q=>q.index>2**40).index
  const s=field(seed,g,100).find(q=>q.index>2**38).index
  const neighbor=sector(seed,g,solar(seed,g,s)).find(p=>p.index!==s).index
  const p=address(seed,g,s),elsewhere=address(seed,g,neighbor)
  const census=JSON.stringify(u.systems)
  assert.ok(reachable(u,p)&&reachable(u,elsewhere))
  for(const target of [{g,s,ix:0},{g,s:-1,ix:-1},{g,s:0,ix:-1},{g:-1,s,ix:-1},{g,s:2**53,ix:-1},{g,s:Infinity,ix:-1},{}])
    assert.equal(u.intervene('destroySystem',{target}).ok,false)
  ok(u.intervene('destroySystem',{target:compact(p)}))
  assert.equal(reachable(u,p),false)
  assert.equal(reachable(u,address(seed,g,s,0)),false)
  assert.equal(reachable(u,elsewhere),true)
  assert.equal(reachable(u,address(seed,0,s)),true)
  assert.equal(JSON.stringify(u.systems),census)
  assert.equal(u.total,before)
  const after=restored(u)
  assert.equal(reachable(after,p),false)
  assert.equal(reachable(after,elsewhere),true)
  ok(after.intervene('eclipseGalaxy',{target:compact(address(seed,g))}))
  assert.equal(reachable(restored(after),elsewhere),false)
  assert.equal(after.reachableGalaxies,GALAXIES)
  assert.equal(JSON.stringify(after.systems),census)
})
