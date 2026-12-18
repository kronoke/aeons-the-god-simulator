import test from 'node:test'
import assert from 'node:assert/strict'
import {Universe,colonyTowns} from '../src/sim.js'
import {Multiverse} from '../src/multiverse.js'
import {resident} from '../src/residents.js'
import {cityLeader,civilizationLeader,leaderRef,leaderTarget,localOffices,resolveLeader} from '../src/leadership.js'
import {starMeta} from '../src/core.js'

const target=l=>({id:l.id,ix:l.ix,city:l.city,target:leaderTarget(l)})
const find=(u,l)=>resolveLeader(u,leaderRef(l),colonyTowns)
test('City and civilization leaders have different addresses and immediate, replayable successions',()=>{
  const worlds=new Multiverse(742913),u=worlds.active,c=u.observer,w=c.worlds[0],s=c.settlements[0]
  assert.deepEqual(localOffices(c,w,s,u.t),[])
  worlds.step(152)
  const officials=localOffices(c,w,s,u.t)
  const [city,head]=officials
  assert.deepEqual(officials.map(l=>l.office),['city','civ'])
  assert.notEqual(city.ordinal,head.ordinal)
  assert.equal(head.given,c.gov.leader.given)
  const present=c.pop
  for(const l of officials){
    const r=resident(c,w,s,l.ordinal,u.year,officials)
    assert.equal((r.name+' '+r.family).trim(),l.given)
    assert.equal(r.leader.k,l.k)
    const counts=[s.people,w.pop,c.pop,c.basePop],unrest=c.gov.unrest
    const res=u.intervene('smite',target(l))
    assert.equal(res.ok,true)
    assert.equal(res.lost,1)
    assert.deepEqual([s.people,w.pop,c.pop,c.basePop],counts.map(n=>n-1))
    assert.ok(c.gov.unrest>=unrest)
    const event=c.log.find(e=>e.office===l.office&&e.leader===l.given)
    assert.ok(event?.text.includes(l.given))
    assert.equal(find(u,l),null)
    const replacement=resolveLeader(u,leaderRef(l),colonyTowns,true)
    assert.ok(replacement&&replacement.k!==l.k)
    assert.ok(event.text.includes(replacement.given))
    assert.equal(u.intervene('smite',target(l)).ok,false)
  }
  assert.equal(c.pop,present-2)
  assert.equal(c.belief,2)
  assert.equal(c.gov.previous[0].given,head.given)
  assert.equal(c.gov.previous[0].source,'smite')
  assert.equal(u.actions.length,2)
  assert.deepEqual(Multiverse.load(worlds.save()).active.observer,c)
  worlds.step(49)
  assert.deepEqual(Multiverse.load(worlds.save()).active.observer,c)
})
test('A leader command cannot change target on re-election, town reindex, or loss of privileges',()=>{
  const u=new Universe(8021),c=u.observer,w=c.worlds[0]
  u.step(266)
  const original=civilizationLeader(c)
  assert.equal(u.intervene('assemble').ok,true)
  assert.equal(u.intervene('smite',target(original)).ok,false)
  const mayor=cityLeader(c,w,c.settlements[2],u.t)
  assert.equal(u.intervene('erase',{city:1}).ok,true)
  assert.equal(u.intervene('smite',target(mayor)).ok,false)
  const moved=find(u,mayor)
  assert.equal(moved.city,1)
  assert.equal(moved.k,mayor.k)
  const total=c.pop
  for(const mode of ['shared','observer']){
    u.authority={mode}
    assert.equal(u.intervene('smite',target(moved)).ok,false)
    assert.equal(c.pop,total)
  }
  u.authority=null
  assert.equal(u.intervene('vanish',target(moved)).ok,true)
  assert.equal(c.pop,total-1)
  const successor=cityLeader(c,w,c.settlements[1],u.t)
  u.step(40)
  assert.equal(find(u,successor),null)
  assert.equal(u.intervene('smite',target(successor)).ok,false)
})
test('Official targeting works for an alien city and the local office in an off-world settlement',()=>{
  const worlds=new Multiverse(742913),u=worlds.active,c=u.observer
  worlds.step(298)
  const alien=u.civs[2],l=civilizationLeader(alien)
  assert.ok(l)
  assert.equal(find(u,l),null)
  assert.equal(u.intervene('survey',{id:l.id,ix:l.ix}).ok,true)
  const atHome=c.pop
  assert.equal(find(u,l).given,l.given)
  assert.equal(u.intervene('smite',target(l)).ok,true)
  assert.equal(c.pop,atHome)
  const id=c.home,ix=starMeta(u.seed,id).solid.find(i=>!u.getWorld(id,i))
  assert.equal(u.intervene('guide',{id,ix}).ok,true)
  const w=u.getWorld(id,ix),town=()=>colonyTowns(u.seed,w,u.t)[0]
  const leader=cityLeader(c,w,town(),u.t)
  assert.ok(leader)
  const before=[w.pop,c.colonyPop,c.pop]
  assert.equal(u.intervene('smite',target(leader)).ok,true)
  assert.deepEqual([w.pop,c.colonyPop,c.pop],before.map(n=>n-1))
  const next=cityLeader(c,w,town(),u.t)
  assert.notEqual(next.k,leader.k)
  const copy=Multiverse.load(worlds.save()).active
  assert.deepEqual(find(copy,next),next)
  assert.deepEqual(copy.civs[2].gov,alien.gov)
})
